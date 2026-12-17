#!/usr/bin/env node
// Keep a product repo's AgentKit submodule and its synced Claude Code setup current.
//
// Run by the git hooks AgentKit installs (.githooks/post-merge, post-rewrite, post-checkout),
// or by hand from the product-repo root:
//   node AgentKit/scripts/agentkit-update.mjs              update to the latest release, then sync
//                                                          (run it once per clone: the sync points git at .githooks)
//   node AgentKit/scripts/agentkit-update.mjs --no-fetch   only follow the commit the repo pins, then sync
//   node AgentKit/scripts/agentkit-update.mjs --allow-major
//
// Steps:
//   1. Check out the submodule if it is empty, or follow the pinned commit when a pull moved it ahead.
//   2. Unless --no-fetch: fetch AgentKit tags and move to the newest vX.Y.Z of the same major version
//      (a newer major is only announced). The new changelog entries are printed.
//   3. Run sync-claude.mjs from the (possibly new) AgentKit checkout.
// It never commits: when the submodule moved, it prints the command to commit the bump.
// Set AGENTKIT_NO_AUTO_UPDATE=1 to turn the hooks off on one machine.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compareVersions, entriesBetween, parseVersion } from "./changelog.mjs";

const args = process.argv.slice(2);
const opt = (name) => args.includes(name);
const fromHook = opt("--from-hook");

if (process.env.AGENTKIT_NO_AUTO_UPDATE === "1" && fromHook) process.exit(0);

const git = (cwd, ...a) => {
    const r = spawnSync("git", a, { cwd, encoding: "utf8", timeout: 60_000 });
    return { ok: r.status === 0, out: (r.stdout ?? "").trim(), err: (r.stderr ?? "").trim() };
};
const say = (msg) => console.log(`[AgentKit] ${msg}`);

const top = git(process.cwd(), "rev-parse", "--show-toplevel");
if (!top.ok) {
    say("not inside a git repository.");
    process.exit(fromHook ? 0 : 1);
}
const repo = top.out;
const kit = join(repo, "AgentKit");

if (!existsSync(join(repo, ".gitmodules")) || !/path\s*=\s*AgentKit\b/.test(readFileSync(join(repo, ".gitmodules"), "utf8"))) {
    say("this repository has no AgentKit submodule.");
    process.exit(fromHook ? 0 : 1);
}

const readVersion = () => (existsSync(join(kit, "VERSION")) ? readFileSync(join(kit, "VERSION"), "utf8").trim() : "0.0.0");

async function main() {
    // 1. Submodule present and following the pinned commit.
    const pinned = git(repo, "ls-tree", "HEAD", "AgentKit").out.split(/\s+/)[2];
    if (!existsSync(join(kit, ".git"))) {
        const r = git(repo, "submodule", "update", "--init", "AgentKit");
        if (!r.ok) {
            say(`could not check out the submodule: ${r.err.split("\n")[0]}`);
            return 1;
        }
        say(`submodule checked out at the pinned commit (${readVersion()}).`);
    } else if (pinned) {
        const current = git(kit, "rev-parse", "HEAD").out;
        if (current !== pinned && git(kit, "merge-base", "--is-ancestor", current, pinned).ok) {
            if (dirty()) return 1;
            git(repo, "submodule", "update", "AgentKit");
            say(`submodule moved to the pinned commit (${readVersion()}).`);
        }
    }

    // 2. Latest release of the same major.
    const before = readVersion();
    if (!opt("--no-fetch")) {
        const f = git(kit, "fetch", "--quiet", "--tags", "origin");
        if (!f.ok) {
            say("could not fetch AgentKit (offline?); keeping the current version.");
        } else {
            const tags = git(kit, "tag", "--list", "v*").out.split("\n").filter((t) => parseVersion(t));
            tags.sort((a, b) => compareVersions(b, a));
            const major = parseVersion(before)?.[0] ?? 0;
            // 0.0.0 means the pinned AgentKit predates versioning: any release is an upgrade.
            const target = opt("--allow-major") || major === 0 ? tags[0] : tags.find((t) => parseVersion(t)[0] === major);
            if (tags[0] && compareVersions(tags[0], before) > 0 && tags[0] !== target) {
                say(`AgentKit ${tags[0]} is a major release: read AgentKit/CHANGELOG.md, then run node AgentKit/scripts/agentkit-update.mjs --allow-major`);
            }
            if (target && compareVersions(target, before) > 0) {
                if (dirty()) return 1;
                const c = git(kit, "checkout", "--quiet", target);
                if (!c.ok) {
                    say(`could not check out ${target}: ${c.err.split("\n")[0]}`);
                    return 1;
                }
            }
        }
    }
    const after = readVersion();

    // 3. Sync from whatever AgentKit is now checked out.
    const sync = spawnSync(process.execPath, [join(kit, "scripts", "sync-claude.mjs")], {
        cwd: repo,
        encoding: "utf8",
    });
    const synced = (sync.stdout ?? "").split("\n").filter((l) => /^(write|remove) /.test(l));
    if (sync.status !== 0) {
        say(`sync failed: ${(sync.stderr || sync.stdout).trim().split("\n")[0]}`);
        return 1;
    }

    if (compareVersions(after, before) > 0) {
        say(`updated ${before} -> ${after}.`);
        for (const s of entriesBetween(readFileSync(join(kit, "CHANGELOG.md"), "utf8"), before, after)) {
            console.log(`\n${s.heading}\n${s.body}`);
        }
        console.log("");
    }
    if (synced.length) say(`synced ${synced.length} file(s) into .claude/ and friends.`);

    const moved = pinned && git(kit, "rev-parse", "HEAD").out !== pinned;
    if (moved || synced.length) {
        say(
            `review and commit: git add AgentKit .claude .githooks CLAUDE.md .gitignore && git commit -m "Bump AgentKit to ${after}"`,
        );
    }
    return 0;
}

function dirty() {
    if (git(kit, "status", "--porcelain").out) {
        say("AgentKit/ has local changes; not moving it. Commit or discard them in AgentKit first.");
        return true;
    }
    return false;
}

const code = await main();
process.exit(fromHook ? 0 : code);
