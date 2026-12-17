// Run: node --test scripts/agentkit-update.test.mjs
// Builds a throwaway AgentKit remote with releases v1.0.0, v1.1.0 and v2.0.0, and a product repo
// pinned at v1.0.0, then checks what agentkit-update.mjs and the git hooks do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const source = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cwd, cmd, ...args) => {
    const r = spawnSync(cmd, args, {
        cwd,
        encoding: "utf8",
        env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_ALLOW_PROTOCOL: "file", AGENTKIT_NO_AUTO_UPDATE: "" },
    });
    assert.equal(r.status, 0, `${cmd} ${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
    return r.stdout.trim();
};
const git = (cwd, ...a) => run(cwd, "git", "-c", "protocol.file.allow=always", ...a);

function fixture() {
    const root = mkdtempSync(join(tmpdir(), "akupd-"));
    const kit = join(root, "kit");
    cpSync(source, kit, { recursive: true, filter: (p) => !p.includes(`${"/"}.git${"/"}`) && !p.endsWith("/.git") });
    git(kit, "init", "-q", "-b", "main");
    const release = (v) => {
        writeFileSync(join(kit, "VERSION"), `${v}\n`);
        writeFileSync(join(kit, "CHANGELOG.md"), readFileSync(join(kit, "CHANGELOG.md"), "utf8").replace("## [", `## [${v}] - test\n\nRelease ${v}.\n\n## [`));
        git(kit, "add", "-A");
        git(kit, "commit", "-q", "-m", v);
        git(kit, "tag", `v${v}`);
    };
    release("1.0.0");
    const remote = join(root, "kit.git");
    git(root, "clone", "-q", "--bare", kit, remote);

    const product = join(root, "product");
    git(root, "init", "-q", "-b", "main", product);
    writeFileSync(join(product, "AGENTS.md"), "# Agent guidelines\n");
    git(product, "submodule", "add", "-q", remote, "AgentKit");
    git(product, "add", "-A");
    git(product, "commit", "-q", "-m", "init");

    release("1.1.0");
    release("2.0.0");
    git(kit, "push", "-q", "--tags", remote, "main");
    return { product };
}

test("updates to the newest release of the same major, then syncs", () => {
    const { product } = fixture();
    const out = run(product, process.execPath, "AgentKit/scripts/agentkit-update.mjs");
    assert.equal(readFileSync(join(product, "AgentKit", "VERSION"), "utf8").trim(), "1.1.0");
    assert.match(out, /updated 1\.0\.0 -> 1\.1\.0/);
    assert.match(out, /Release 1\.1\.0/);
    assert.match(out, /v2\.0\.0 is a major release/);
    assert.ok(existsSync(join(product, ".claude", "hooks", "agentkit", "guard.mjs")));
    assert.ok(existsSync(join(product, ".githooks", "post-merge")));
    assert.equal(git(product, "config", "core.hooksPath"), ".githooks");
    assert.match(out, /git commit -m "Bump AgentKit to 1\.1\.0"/);
});

test("--allow-major goes to the newest major", () => {
    const { product } = fixture();
    run(product, process.execPath, "AgentKit/scripts/agentkit-update.mjs", "--allow-major");
    assert.equal(readFileSync(join(product, "AgentKit", "VERSION"), "utf8").trim(), "2.0.0");
});

test("git pull runs the update through the post-merge hook", () => {
    const { product } = fixture();
    run(product, process.execPath, "AgentKit/scripts/agentkit-update.mjs", "--no-fetch");
    git(product, "add", "-A");
    git(product, "commit", "-q", "-m", "sync");
    const root = dirname(product);
    git(root, "clone", "-q", product, "clone");
    const clone = join(root, "clone");
    git(clone, "submodule", "update", "-q", "--init");
    git(clone, "config", "core.hooksPath", ".githooks");
    writeFileSync(join(product, "README.md"), "x\n");
    git(product, "add", "README.md");
    git(product, "commit", "-q", "-m", "readme");
    const out = spawnSync("git", ["-c", "protocol.file.allow=always", "pull", "--no-rebase", "-q"], { cwd: clone, encoding: "utf8" });
    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout + out.stderr, /updated 1\.0\.0 -> 1\.1\.0/);
    assert.equal(readFileSync(join(clone, "AgentKit", "VERSION"), "utf8").trim(), "1.1.0");
});
