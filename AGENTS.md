# VilaFive — coding agent entrypoint

N2-04B: CVAT-first landmark/pose QC; offline public-data workbench secondary. Extension is read-only, CPU/browser-first. Current implementation status: README and source/tests, not assumptions.

## First contact / repo summary
If a member asks what this repo does, what to work on, or requests a general summary, use the read-only member briefing in docs/START_HERE.md (sections 1–2). Resolve their GitHub username against the Lead-approved assignment in PLAN.md/issue, read their own role card in full, and explain their work in plain Vietnamese. If unassigned, show only available role options and ask for a preference; do not authorize work. No tooling inventory, other-role implementation details or automatic edits in a briefing.

## Start / resume / switch branch
1. Read docs/START_HERE.md and docs/AGENT_POLICY.md. Run `git status --short --branch`, `git branch --show-current`, `git log -1 --oneline`.
2. Confirm human-assigned VF task, role, branch and allowed paths (.github/scope.json). Read only your docs/roles/<role>.md, relevant docs/PLAN.md task, docs/CONTRACTS.md and applicable docs/DESIGN.md sections. Missing/conflicting assignment: read-only. State role/task, planned paths, next unchecked role-card checkpoint and tests before edits. Lean execution is default; guided explanations optional (START_HERE).
3. One writer per task/worktree. Read other modules as needed; do not edit them or shared contracts/config without explicit lead approval. Never push main, force-push, auto-merge, change settings or discard others' edits.

## Context and repo hygiene
- Use git ls-files / git grep (or rg if installed), symbol search and small diffs first. Read targeted sections, not entire repo, logs or datasets. Reuse already-read unchanged context. docs/CHAT_HANDOFF.md is for the Lead's chat, not mandatory agent context.
- Optional tools: docs/AGENT_TOOLING.md (RTK, Graphify local code-only, Context7 public docs). No automatic installs, hooks, agents, MCP or dependencies. Use existing tools if available; fallback to Git. docs/REFERENCES.md is a role-indexed lookup, not a required full read.
- Keep source/tests in owned paths. No new root files/folders, nested repos, duplicate agent instructions, generated reports/cache, private data, credentials, model weights or archives. Use ignored .local/ or a directory outside repo for experiments; never place school data in the repo or index it. No external transmission or unauthorized CVAT access.
- Follow exact profile IDs/visibility exceptions; no fake QC, benchmark results or auto-write/save. Typed mocks are explicitly synthetic. Never blindly trust graph/LLM suggestions.

## Before PR
Inspect staged/unstaged diff; run relevant tests and `python scripts/check_scope.py --layout` (tracked/staged paths). After committing, run `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. Report real results, limitations and handoff in PR/issue. CI + human review required. Instructions are coordination, not a security sandbox.
