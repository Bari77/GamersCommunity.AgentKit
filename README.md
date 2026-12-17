# GamersCommunity.AgentKit

Shared **engineering standards**, **agent guidelines** and the **Claude Code setup** (rules + enforcement hooks) for every GamersCommunity repository.

Consumed as a **Git submodule** at `AgentKit/` in each product repo. Optional per-repo overrides stay outside the submodule (`AGENTS.override.md`).

## Contents

| Path | Role |
|------|------|
| `ENGINEERING_STANDARDS.md` | Canonical engineering conditions |
| `AGENTS.base.md` | Shared agent checklist (index for any agent) |
| `POLICY.md` | Precedence / overrides |
| `claude/rules/` | Claude Code rules, synced to `.claude/rules/agentkit/` |
| `claude/hooks/` | Claude Code hooks (`guard.mjs`, `session-start.mjs`), synced to `.claude/hooks/agentkit/` |
| `claude/settings.json` | Hook entries merged into each repo's `.claude/settings.json` |
| `scripts/sync-claude.mjs` | Sync the Claude Code setup into the host repo (`Sync-ClaudeConfig.ps1` wraps it) |
| `lint/`, `scripts/Sync-Lint.ps1` | Shared lint baseline |
| `templates/` | Skeletons for thin root `AGENTS.md` / overrides / feature specs |

## Add to a product repo

```powershell
cd <product-repo>
git submodule add https://github.com/Bari77/GamersCommunity.AgentKit.git AgentKit
git submodule update --init --recursive
node AgentKit/scripts/sync-claude.mjs     # or ./AgentKit/scripts/Sync-ClaudeConfig.ps1
```

Replace the fat root `AGENTS.md` with the thin template in `templates/AGENTS.repo.md`. Commit everything the sync writes: the synced copies are what Claude Code reads, so they work even where the submodule is not checked out (cloud sessions, plain clones).

## Update after an AgentKit change

```powershell
git submodule update --remote AgentKit
node AgentKit/scripts/sync-claude.mjs
git add AgentKit .claude CLAUDE.md .gitignore
```

`node AgentKit/scripts/sync-claude.mjs --check` exits 1 when a repo is out of step (usable in CI).

## How Claude Code picks this up

| File in the product repo | Loaded | Role |
|------|------|------|
| `CLAUDE.md` | every session | imports `@AGENTS.md` and `@AGENTS.override.md` (Claude Code stops reading `AGENTS.md` on its own once a `CLAUDE.md` exists, hence the import) |
| `.claude/rules/agentkit/agentkit-operating-rules.md`, `agentkit-engineering-standards.md` | every session | shared rules |
| `.claude/rules/agentkit/agentkit-cross-game-ux.md` | when Claude reads/edits a front file (`paths`) | cross-game UX |
| `.claude/rules/<name>.md` | as its `paths` say | repo-only rules (e.g. `loading-skeletons.md`) |
| `.claude/settings.json` → `guard.mjs` | before every Bash / PowerShell / Write / Edit call | **enforcement** (below) |
| `.claude/settings.json` → `session-start.mjs` | session start | checks out an empty `AgentKit/` submodule |

Rules are **context**: Claude follows them, nothing forces it. Only the hook is a hard gate.

## What is enforced vs advisory

| Rule | Enforcement |
|------|------|
| No long-lived servers (`dotnet run/watch`, `npm start/serve/dev`, `ng serve`, `docker compose up`) | **Hook: refused** |
| Commit / push only when asked | **Hook: developer confirmation prompt** |
| No `preinstall` / `install` / `postinstall` scripts, no `npm pkg set scripts.postinstall` | **Hook: refused** |
| No edits under `node_modules/` | **Hook: refused** |
| Migrations only through `Add-Migration.ps1` (no hand edits under `Migrations/`) | **Hook: refused** |
| No new `HasData` / `InsertData` seed rows | **Hook: refused** |
| `@bari77/*` from the registry only (no `file:`, path, `.tgz`, `dist`) | **Hook: refused** on `package.json` edits by Write/Edit |
| Lockstep `@bari77/gc-*` versions | **Hook: refused** on `package.json` edits by Write/Edit |
| Synced files (`.claude/settings*.json`, `.claude/{rules,hooks}/agentkit/`) | **Hook: refused** |
| Federation DI, authorization ownership, SemVer choice, cross-game UX, Template parity, code placement | Advisory (rules) |

Limits: the guard reads tool inputs, so a determined workaround (a script that writes `package.json`, `npm install ../x.tgz`) is not caught; the rules tell Claude not to try. Hooks are skipped if the developer sets `disableAllHooks`. With `"onFailure": "block"`, a missing `node` or a missing synced hook blocks every Bash/Edit call (re-run the sync).

Developer escape hatches, in the untracked `.claude/settings.local.json`:

```json
{ "env": { "AGENTKIT_ALLOW_SERVERS": "1", "AGENTKIT_ALLOW_GIT": "1" } }
```

## Override model

1. Current chat instruction
2. Repo `AGENTS.override.md`
3. Repo thin `AGENTS.md`
4. This module (`claude/rules` + `AGENTS.base.md` + standards)

See `POLICY.md`.

## Related (orchestration, not in this repo)

- Tech pause / evolution roadmaps live in **GamersCommunity.Local** (`docs/SPEC_TECH_*.md`, `docs/SPEC_AGENTKIT.md`).
- Package release / federation how-to stay in **GamersCommunity.DevKit** docs.
