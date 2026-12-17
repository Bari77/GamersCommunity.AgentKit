# Sync AgentKit's Claude Code setup (rules, hooks, settings, CLAUDE.md) into the host repository.
# Thin wrapper around sync-claude.mjs, which also runs on Linux/macOS and in cloud sessions.

# Usage (from product-repo root):
#   ./AgentKit/scripts/Sync-ClaudeConfig.ps1
#   ./AgentKit/scripts/Sync-ClaudeConfig.ps1 -Check

param(
    [string] $RepoRoot = "",
    [switch] $Check
)

$ErrorActionPreference = "Stop"

$script = Join-Path $PSScriptRoot "sync-claude.mjs"
$nodeArgs = @($script)

if ($RepoRoot) {
    $nodeArgs += @("--repo", $RepoRoot)
}

if ($Check) {
    $nodeArgs += "--check"
}

& node @nodeArgs
exit $LASTEXITCODE
