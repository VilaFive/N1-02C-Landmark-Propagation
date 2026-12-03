# Agent tooling — optional, local-first

Goal: less repeated context and less terminal noise, without adding runtime dependencies or mandatory setup. Do not install tools just because this file exists. Ask the human before any install or configuration; do not enable hooks, cloud indexing, MCP, telemetry or provider proxies automatically. Keep tool-specific config outside Git. Tools may be used only on permitted code/data. No school/DMD annotation, guideline originals, screenshots, credentials, private repo content or identifiers in third-party tooling/indexing. Restricted Drive data handoff is separate and only if permitted per DATA_HANDOFF. Normal approved coding-agent use is separate from third-party indexing.

## Default: no installation
- `git ls-files` (or `git ls-files <owned path>`), `git grep -n "symbol" -- <path>`, `git diff --stat`, then targeted diffs/reads; use rg/symbol tools if already available.
- Read current role/task and only relevant guideline/contract sections. Avoid dependency trees, lockfiles, huge logs, generated output, and unchanged files. Do not skip actual tests or critical error context.
- Keep progress in task issue/PR, not scattered markdown files. When resuming, inspect current diff and latest test results. Search public docs by version and one focused question.

## RTK — first optional install for terminal output
Upstream: https://github.com/rtk-ai/rtk ; Windows setup: https://github.com/rtk-ai/rtk/blob/develop/INSTALL.md .
If the human wants it, use official release or Windows `winget install rtk-ai.rtk`. Verify `rtk --version` and `rtk gain`. Use explicit wrappers only, e.g. `rtk git status`, `rtk git diff --stat`; consult installed help for supported npm/pytest commands. Do not run rtk init, install hooks, enable API proxy or change model routing in this project. Keep native exit status and full raw output available; re-run native command when debugging errors or verifying test evidence. RTK gain is its estimate, not provider billing.

## Graphify — optional code navigation after repo grows
Upstream: https://github.com/Graphify-Labs/graphify ; package: https://pypi.org/project/graphifyy/ .
Install only if needed and approved, in an isolated user tool environment (e.g. `uv tool install graphifyy` if uv is already installed). Verify the installed version and help before use. For an approved clean checkout with no private data, PowerShell:
```powershell
$env:GRAPHIFY_BACKEND = 'none'
$env:GRAPHIFY_QUERY_LOG_DISABLE = '1'
graphify extract . --code-only
graphify query "Where is LandmarkFrame defined?" --budget 1200
```
On bash use export for the same environment variables. Verify the installed release supports code-only and backend none; if not, skip rather than use semantic extraction. Do not run /graphify, graphify install, hook install, watch, semantic extraction, cloud backends, memory/reflection or MCP setup by default. No index of external clones, school data or secrets. .graphifyignore and .gitignore reduce accidental scans, but are not a privacy boundary. Index only permitted checkout code; local graph outputs must remain ignored. Refresh on branch/source changes when needed, not every prompt. Graph is a navigation hint, not proof; inspect authoritative source before editing. Never load whole graph into the context. No shared generated graph or automated installation.

## Context7 — optional public documentation only
Upstream: https://github.com/upstash/context7 ; setup: https://github.com/upstash/context7/tree/master/packages/mcp ; privacy: https://github.com/upstash/context7/blob/master/docs/security/overview.mdx .
If already connected and approved, resolve the public library then ask a small version-specific question. Context7 is an external service: send only public library names and generic queries, never project code, paths, private repository names, data or secrets. No project-wide index. No mandatory MCP config or keys in Git. Fallback: official docs links in REFERENCES.md.

## Other tools / hygiene
Serena (https://github.com/oraios/serena) and GitNexus (https://github.com/abhigyanpatwari/GitNexus) are alternatives only; do not stack tools with overlapping features. Repolinter (https://github.com/todogroup/repolinter) inspired the layout rules but is archived; no dependency or clone required. VilaFive uses its existing Python scope script with a layout gate. Do not install a repo cleaner that automatically deletes/restructures files.
Check `python scripts/check_scope.py --layout` after staging; check committed scope before PR. If a rule blocks legitimate work, ask Lead instead of bypassing it.

## Evidence
These tool commands are documented examples, not yet validated on VilaFive member machines. Record tool version, task, observed savings and any missing context when evaluating; do not claim a percentage without measured comparable tasks. Tools remain optional and are not part of npm/Python product dependencies.

## Execution workflow without extra plugins
Apply selected ideas from Superpowers (small plan, test-first for pure logic where practical, verify before claiming done) and Agent Skills (progressive disclosure: load role/context only when needed). Do not install either workflow, create a parallel agent swarm or generate new SKILL.md copies. Follow START_HERE (single intake prompt) and role-card evidence gates. One checkpoint per iteration, targeted tests then full required checks. Keep raw diagnostic evidence available, avoid huge copied logs. Browser/property testing tools are references in REFERENCES.md, not approved additions. No measured token savings yet.
