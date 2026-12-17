// Run: node --test claude/hooks/guard.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { decide } from "./guard.mjs";

const bash = (command, env = {}) => decide({ tool_name: "Bash", tool_input: { command } }, env)?.permissionDecision ?? "pass";
const write = (file_path, content) => decide({ tool_name: "Write", tool_input: { file_path, content } }, {})?.permissionDecision ?? "pass";
const edit = (file_path, old_string, new_string) =>
    decide({ tool_name: "Edit", tool_input: { file_path, old_string, new_string } }, {})?.permissionDecision ?? "pass";

test("long-lived servers are refused", () => {
    for (const c of [
        "dotnet run --project Platform.Consumer",
        "cd Gateway && dotnet watch",
        "npm start",
        "npm run start",
        "npm run serve:mock",
        "pnpm dev",
        "npx ng serve --port 4300",
        "docker compose up -d",
        "docker-compose -f compose.yml up",
    ]) {
        assert.equal(bash(c), "deny", c);
    }
});

test("one-shot builds and tests pass", () => {
    for (const c of [
        "dotnet build",
        "dotnet test --filter Unit",
        "npm ci",
        "npm test",
        "npm run lint",
        "npm run dev-tools-build",
        "ng build",
        "docker compose -f compose.yml config",
        "git status",
        "git log --oneline",
    ]) {
        assert.equal(bash(c), "pass", c);
    }
});

test("servers allowed with the developer's escape hatch", () => {
    assert.equal(bash("ng serve", { AGENTKIT_ALLOW_SERVERS: "1" }), "pass");
});

test("commit and push need confirmation", () => {
    assert.equal(bash("git commit -m 'x'"), "ask");
    assert.equal(bash("git -C Core push origin main"), "ask");
    assert.equal(bash("git add . && git commit -m x && git push"), "ask");
    assert.equal(bash("git push", { AGENTKIT_ALLOW_GIT: "1" }), "pass");
});

test("synced AgentKit files are protected", () => {
    assert.equal(write("/r/.claude/settings.json", "{}"), "deny");
    assert.equal(write("C:\\r\\.claude\\hooks\\agentkit\\guard.mjs", ""), "deny");
    assert.equal(write("/r/.claude/rules/agentkit/x.md", ""), "deny");
    assert.equal(bash("echo '{}' > .claude/settings.local.json"), "deny");
    assert.equal(bash("cat .claude/settings.json"), "pass");
    assert.equal(write("/r/.githooks/post-merge", ""), "deny");
    assert.equal(bash("rm .githooks/post-merge"), "deny");
    assert.equal(write("/r/.claude/rules/loading-skeletons.md", "x"), "pass");
});

test("node_modules and migrations are refused", () => {
    assert.equal(write("/r/Front/node_modules/x/index.js", ""), "deny");
    assert.equal(write("/r/Platform.Database/Migrations/20261217_Add.cs", ""), "deny");
    assert.equal(write("C:\\r\\Wow.Database\\Migrations\\ModelSnapshot.cs", ""), "deny");
});

test("new HasData / InsertData is refused", () => {
    const dir = mkdtempSync(join(tmpdir(), "ak-"));
    const f = join(dir, "Ctx.cs");
    writeFileSync(f, "class C { void M() { b.Entity<X>(); } }");
    assert.equal(edit(f, "b.Entity<X>();", "b.Entity<X>().HasData(new X());"), "deny");
    assert.equal(edit(f, "b.Entity<X>();", "b.Entity<X>().HasKey(x => x.Id);"), "pass");
});

test("package.json rules", () => {
    const dir = mkdtempSync(join(tmpdir(), "ak-"));
    const f = join(dir, "package.json");
    const base = { scripts: { build: "ng build" }, dependencies: { "@bari77/gc-ui": "2.2.0", "@bari77/gc-sdk": "2.2.0" } };
    writeFileSync(f, JSON.stringify(base, null, 2));
    const w = (pkg) => write(f, JSON.stringify(pkg, null, 2));

    assert.equal(w({ ...base, scripts: { ...base.scripts, postinstall: "node patch.js" } }), "deny");
    assert.equal(w({ ...base, dependencies: { ...base.dependencies, "@bari77/gc-ui": "file:../DevKit/dist/ui" } }), "deny");
    assert.equal(w({ ...base, dependencies: { ...base.dependencies, "@bari77/gc-ui": "2.3.0" } }), "deny");
    assert.equal(w({ ...base, dependencies: { "@bari77/gc-ui": "2.3.0", "@bari77/gc-sdk": "2.3.0" } }), "pass");
    assert.equal(w({ ...base, dependencies: { ...base.dependencies, rxjs: "7.8.2" } }), "pass");
    assert.equal(edit(f, '"build": "ng build"', '"build": "ng build", "postinstall": "patch-package"'), "deny");
});

test("hook process prints a deny decision", () => {
    const r = spawnSync(process.execPath, [new URL("./guard.mjs", import.meta.url).pathname], {
        input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "ng serve" } }),
        encoding: "utf8",
    });
    assert.equal(r.status, 0);
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
});
