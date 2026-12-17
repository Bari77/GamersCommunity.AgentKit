#!/usr/bin/env node
// Sync AgentKit's Claude Code setup into a product repository.
//
// Usage (from the product-repo root):
//   node AgentKit/scripts/sync-claude.mjs            apply
//   node AgentKit/scripts/sync-claude.mjs --check    exit 1 if the repo is out of date (CI)
//   node AgentKit/scripts/sync-claude.mjs --repo <path>
//
// What it writes in the product repo:
//   .claude/rules/agentkit/*.md        AgentKit rules (always loaded, or by `paths`)
//   .claude/hooks/agentkit/*.mjs       guard (PreToolUse) and session-start hooks
//   .claude/settings.json              AgentKit hook entries merged in; other settings kept
//   CLAUDE.md                          created if missing; always imports @AGENTS.md (+ @AGENTS.override.md)
//   .gitignore                         ignores .claude/settings.local.json and CLAUDE.local.md
//   .githooks/post-{merge,rewrite,checkout}  run agentkit-update.mjs after a pull; git config core.hooksPath
//                                      is set to .githooks in this clone when it is unset
// and migrates the old Cursor setup: AgentKit .mdc copies are removed, repo-local .mdc rules
// become .claude/rules/<name>.md (globs -> paths).

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, rmdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const agentKit = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const check = args.includes("--check");
const repoArg = args.indexOf("--repo");
const repo = resolve(repoArg >= 0 ? args[repoArg + 1] : join(agentKit, ".."));
const LEGACY_CURSOR = ["agent-operating-rules.mdc", "engineering-standards.mdc", "cross-game-ux-consistency.mdc"];

const changes = [];
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8").replace(/\r\n/g, "\n") : null);
function write(f, content, mode) {
    if (read(f) === content) return;
    changes.push(`write ${rel(f)}`);
    if (check) return;
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, content);
    if (mode) chmodSync(f, mode);
}
function remove(f) {
    if (!existsSync(f)) return;
    changes.push(`remove ${rel(f)}`);
    if (!check) rmSync(f, { recursive: true, force: true });
}
const rel = (f) => f.slice(repo.length + 1).replace(/\\/g, "/");
const files = (d, ext) => (existsSync(d) ? readdirSync(d).filter((n) => n.endsWith(ext)).sort() : []);

if (repo === agentKit) {
    console.error("Run this from a product repo (AgentKit/ is its submodule), or pass --repo <path>.");
    process.exit(2);
}

// 1. Rules and hooks: mirror AgentKit exactly.
function mirror(src, dst, ext, skip = () => false, mode) {
    const wanted = files(src, ext).filter((n) => !skip(n));
    for (const n of files(dst, ext)) if (!wanted.includes(n)) remove(join(dst, n));
    for (const n of wanted) write(join(dst, n), read(join(src, n)), mode);
}
mirror(join(agentKit, "claude", "rules"), join(repo, ".claude", "rules", "agentkit"), ".md");
mirror(join(agentKit, "claude", "hooks"), join(repo, ".claude", "hooks", "agentkit"), ".mjs", (n) => n.endsWith(".test.mjs"));

// Git hooks: AgentKit owns the whole .githooks folder (core.hooksPath points at it).
mirror(join(agentKit, "githooks"), join(repo, ".githooks"), "", () => false, 0o755);
if (!check) {
    const hooksPath = spawnSync("git", ["config", "--local", "core.hooksPath"], { cwd: repo, encoding: "utf8" });
    const current = (hooksPath.stdout ?? "").trim();
    if (!current) {
        spawnSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd: repo });
        console.log("git config core.hooksPath .githooks");
    } else if (current !== ".githooks") {
        console.warn(`core.hooksPath is "${current}": AgentKit's .githooks will not run. Set it to .githooks to enable automatic updates.`);
    }
}

// 2. Settings: replace AgentKit hook groups, keep everything else.
const settingsPath = join(repo, ".claude", "settings.json");
const settings = JSON.parse(read(settingsPath) ?? "{}");
const template = JSON.parse(read(join(agentKit, "claude", "settings.json")));
const isAgentKit = (group) =>
    (group.hooks ?? []).some((h) => JSON.stringify([h.command, h.args]).includes(".claude/hooks/agentkit/"));
settings.hooks ??= {};
for (const [event, groups] of Object.entries(settings.hooks)) {
    settings.hooks[event] = groups.filter((g) => !isAgentKit(g));
    if (settings.hooks[event].length === 0) delete settings.hooks[event];
}
for (const [event, groups] of Object.entries(template.hooks)) {
    settings.hooks[event] = [...(settings.hooks[event] ?? []), ...groups];
}
write(settingsPath, JSON.stringify(settings, null, 4) + "\n");

// 3. CLAUDE.md imports the repo's AGENTS files (Claude Code skips AGENTS.md once a CLAUDE.md exists).
const claudeMdPath = join(repo, "CLAUDE.md");
const imports = ["@AGENTS.md", ...(existsSync(join(repo, "AGENTS.override.md")) ? ["@AGENTS.override.md"] : [])];
let claudeMd =
    read(claudeMdPath) ??
    [
        `# Claude Code — ${basename(repo).replace(/^GamersCommunity\./, "")}`,
        "",
        "<!-- Kept in step by AgentKit/scripts/sync-claude.mjs. Shared rules load from .claude/rules/agentkit/;",
        "     repo-only rules go in AGENTS.md, AGENTS.override.md or .claude/rules/<name>.md. -->",
        "",
        "",
    ].join("\n");
const missing = imports.filter((i) => !new RegExp(`^${i.replace(/\./g, "\\.")}\\s*$`, "m").test(claudeMd));
if (missing.length) claudeMd = claudeMd.replace(/\n*$/, "\n\n") + missing.join("\n") + "\n";
write(claudeMdPath, claudeMd);

// 4. .gitignore: personal Claude files stay local.
const gitignorePath = join(repo, ".gitignore");
let gitignore = read(gitignorePath) ?? "";
const ignores = [".claude/settings.local.json", "CLAUDE.local.md"].filter(
    (l) => !gitignore.split("\n").some((x) => x.trim() === l),
);
if (ignores.length) {
    gitignore = gitignore.replace(/\n*$/, gitignore ? "\n\n" : "") + "# Claude Code (personal)\n" + ignores.join("\n") + "\n";
    write(gitignorePath, gitignore);
}

// 5. Cursor migration.
const cursorRules = join(repo, ".cursor", "rules");
for (const n of LEGACY_CURSOR) remove(join(cursorRules, n));
for (const n of files(cursorRules, ".mdc")) {
    if (LEGACY_CURSOR.includes(n)) continue;
    write(join(repo, ".claude", "rules", n.replace(/\.mdc$/, ".md")), cursorToClaude(read(join(cursorRules, n))));
    remove(join(cursorRules, n));
}
if (!check) {
    for (const d of [cursorRules, join(repo, ".cursor")]) {
        if (existsSync(d) && readdirSync(d).length === 0) rmdirSync(d);
    }
}

function cursorToClaude(text) {
    const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!m) return text;
    const fm = Object.fromEntries(
        m[1].split("\n").map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim()]),
    );
    const body = text.slice(m[0].length);
    // Cursor separates globs with commas; commas inside {a,b} belong to the glob.
    const globs = (fm.globs ?? "").split(/,(?![^{]*\})/).map((g) => g.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    if (fm.alwaysApply === "true" || globs.length === 0) return body.replace(/^\n+/, "");
    return `---\npaths:\n${globs.map((g) => `  - "${g}"`).join("\n")}\n---\n\n${body.replace(/^\n+/, "")}`;
}

for (const c of changes) console.log(c);
if (check) {
    if (changes.length) {
        console.error(`Claude Code setup is out of date with AgentKit (${changes.length} change(s)). Run: node AgentKit/scripts/sync-claude.mjs`);
        process.exit(1);
    }
    console.log("Claude Code setup matches AgentKit.");
} else {
    console.log(changes.length ? `Done: ${repo}` : `Already up to date: ${repo}`);
}
