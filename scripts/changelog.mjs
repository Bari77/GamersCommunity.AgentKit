#!/usr/bin/env node
// CHANGELOG.md and SemVer helpers shared by the release workflow and agentkit-update.mjs.
//
// CLI:
//   node scripts/changelog.mjs notes <version>   print that version's section (exit 1 if missing)

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function parseVersion(v) {
    const m = String(v ?? "").trim().replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)$/);
    return m ? m.slice(1).map(Number) : null;
}

export function compareVersions(a, b) {
    const x = parseVersion(a) ?? [0, 0, 0];
    const y = parseVersion(b) ?? [0, 0, 0];
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
}

/** Sections of CHANGELOG.md keyed by version, in file order (newest first). */
export function sections(text) {
    const out = [];
    const re = /^## \[(\d+\.\d+\.\d+)\][^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/gm;
    for (const m of text.replace(/\r\n/g, "\n").matchAll(re)) {
        out.push({ version: m[1], heading: m[0].split("\n")[0], body: m[2].trim() });
    }
    return out;
}

/** Changelog sections with from < version <= to, newest first. */
export function entriesBetween(text, from, to) {
    return sections(text).filter((s) => compareVersions(s.version, from) > 0 && compareVersions(s.version, to) <= 0);
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("/changelog.mjs");
if (isMain) {
    const [cmd, version] = process.argv.slice(2);
    if (cmd !== "notes" || !version) {
        console.error("Usage: node scripts/changelog.mjs notes <version>");
        process.exit(2);
    }
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    const section = sections(readFileSync(join(root, "CHANGELOG.md"), "utf8")).find((s) => s.version === version);
    if (!section) {
        console.error(`CHANGELOG.md has no "## [${version}]" section. Add one before bumping VERSION.`);
        process.exit(1);
    }
    console.log(section.body);
}
