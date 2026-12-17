# Changelog

All notable changes to AgentKit. Versions follow SemVer:

- **patch**: wording fixes, a hook bug fix that refuses nothing new.
- **minor**: a new rule, a new hook check, a new synced file; product repos pick it up automatically after `git pull`.
- **major**: a change that needs action in product repos (renamed paths, removed files, new required tooling). The automatic update stops before a major version and asks for `--allow-major`.

To release: bump `VERSION`, add its section below, push to `main`. The release workflow tags `vX.Y.Z` and publishes the GitHub release from this section.

## [1.1.0] - 2026-12-17

### Added

- Versioning: `VERSION`, this changelog and a release workflow that tags `vX.Y.Z` when `VERSION` changes on `main`.
- `scripts/agentkit-update.mjs`: brings the AgentKit submodule to the latest release of the same major version, prints the changelog entries in between and re-runs the sync.
- Git hooks (`githooks/`, synced to `.githooks/` with `core.hooksPath`): after `git pull` (merge or rebase) and on branch checkout, run the update so the submodule and `.claude/` stay current.

## [1.0.0] - 2026-12-17

### Changed

- Rules move from Cursor (`cursor/rules/*.mdc`, `Sync-CursorRules.ps1`) to Claude Code: `claude/rules/` synced to `.claude/rules/agentkit/`, `CLAUDE.md` importing `AGENTS.md` / `AGENTS.override.md`.

### Added

- `claude/hooks/guard.mjs` (PreToolUse) enforces the hard rules: no server start, commit/push need confirmation, no `node_modules` or `Migrations/` edits, no new `HasData`/`InsertData`, no install scripts, registry-only and lockstep `@bari77/*`.
- `claude/hooks/session-start.mjs` checks out an empty `AgentKit/` submodule.
- `scripts/sync-claude.mjs` (`--check` for drift).

## Before 1.0.0

Unversioned history (2026-09 to 2026-12): engineering standards, agent base rules, Cursor rules, shared lint baseline, OpenTelemetry and logging standards, game self-description in `game.json`. See `git log`.
