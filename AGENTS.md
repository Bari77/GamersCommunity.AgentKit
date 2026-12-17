# Agent guidelines — AgentKit

You are editing the **shared** engineering / agent module itself.

- Prefer updating `ENGINEERING_STANDARDS.md`, `AGENTS.base.md`, `POLICY.md`, `claude/rules/` or `claude/hooks/` here rather than duplicating rules in product repos.
- Product repos consume this tree as submodule `AgentKit/`.
- After meaningful changes: bump awareness in Local `docs/SPEC_AGENTKIT.md` / changelog if needed; product repos update themselves through their `.githooks` (or `node AgentKit/scripts/agentkit-update.mjs`).
- Hook / script changes: keep the tests green (`node --test claude/hooks/guard.test.mjs scripts/agentkit-update.test.mjs`).
- Release every change product repos should get: bump `VERSION` (SemVer rules at the top of `CHANGELOG.md`) and add its `CHANGELOG.md` section in the same commit. The release workflow tags it; product repos pick it up on their next `git pull`.
- Never start servers; commit/push only when asked.
