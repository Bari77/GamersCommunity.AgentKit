# Agent guidelines — shared base (AgentKit)

English. Claude Code loads these rules from `.claude/rules/agentkit/` (synced from `claude/rules/`); hard rules are enforced by `claude/hooks/guard.mjs`. Product repos keep a **thin** root `AGENTS.md` that points here and may add `AGENTS.override.md`.

## Always

- **Never start servers** (`dotnet run`, `npm start`, `ng serve`, app Compose stacks). The developer owns terminals. One-shot builds/tests are OK.
- **Never commit/push** unless the developer explicitly asks.
- Follow **`ENGINEERING_STANDARDS.md`** in this module for architecture, packaging, federation DI, migrations, and seeds.
- Prefer each repo’s thin `AGENTS.md` + overrides for repo-only details; do not fork this file for one-off exceptions — use `AGENTS.override.md`.

## Cross-cutting

- **Migrations** → Database project `Add-Migration.ps1` only; **no** seed rows in migrations.
- **Seeds** → class-based under `Seed/`; framework in **Core**.
- **Front** → Nebular; English `$localize` / `i18n`; **published** `@bari77/*` only (lockstep versions); no `postinstall` package hacks; workspace grids on player/guild/team sheets.
- **SemVer (DevKit / Core)** → patch = fix only; minor = additive, backward compatible; major = breaking. Lockstep tag follows the most severe change. See ENGINEERING_STANDARDS §5.3.
- **Loading states** → structure stays, server data renders as `gc-skeleton`. See `claude/rules/agentkit-loading-skeletons.md`.
- **Cross-game UX** → same player job = same interaction model across LoL / WoW / Template (search the sibling before inventing; Nebular/`@bari77/*` already used on that surface wins; port twin UX in the same change set). See `claude/rules/agentkit-cross-game-ux.md`.
- **Shared code** → Core (generic .NET) or DevKit (generic Angular). Game pillars → also update **Games.Template**.
- **Federation** → `provideGameRemoteKernel` on remote `app.config` **and** exported route `providers`; no `providedIn: "root"` for kernel-dependent services.
- **Authorization** → Platform Nebular ACL = shell only (`accessControlGlobal`); game remotes own ranks/capabilities; never add per-game security matrices into Platform. See ENGINEERING_STANDARDS §5.7.

## Chat language

Reply to each developer in the language they write in (the team is English- and French-speaking). Everything committed stays in **English**: code, comments, docs, `AGENTS*` files, rules, commit messages and user-facing product strings (i18n source).
