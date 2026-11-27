# Agent policy — detailed shared contract

N2-04B, CVAT-first. One floating V icon + hollow warning rings; advisory suggestions; no forced correction. Offline workbench is public-data benchmark only. CPU-first; no mandatory GPU or Docker for extension use. Browser extension currently has a synthetic-only scaffold; real QC rules and Online integration are NOT implemented yet.
Read README.md, the assigned task in docs/PLAN.md, relevant sections of docs/DESIGN.md, and .github/scope.json before editing. Read docs/CONTRACTS.md for interfaces and only docs/roles/<role>.md for the human-assigned role; verify against the branch prefix. For benchmark read docs/BENCHMARK.md. Use existing contracts; do not infer APIs or guideline rules.

## Session startup / resume (mandatory)
Read docs/START_HERE.md at the start of every new agent session, after switching branches, or before resuming after context loss. For first contact or a repo-summary request, follow START_HERE sections 1–2: read-only role-specific member briefing, not a repo-wide survey or tool inventory. Verify GitHub handle and assigned role/task with the Lead-approved PLAN roster/issue; branch naming, self-reported identity and Git config alone do not authorize work. Never ask for student IDs or credentials. Unassigned role preference is not permission to edit. If missing or conflicting, stay read-only. Before edits, briefly state role, task, allowed paths, next step and planned tests. Use the copyable startup prompt in START_HERE.md when client auto-loading is uncertain.

## Before writing
1. Run git status --short --branch, git branch --show-current, git log -1 --oneline. Never discard edits, stash/reset another agent's changes or switch a shared checkout.
2. Require a specific VF task ID and assigned role from docs/PLAN.md or a maintainer-approved issue. Branch: role/VF-NNN-short-title. One task and one writer per branch/worktree. Role names are lead, face, pose, extension, benchmark.
3. Read exactly your role card; if branch role conflicts with explicit assignment, stop. State planned files, tests and dependencies. Verify allowed paths using .github/scope.json; if missing contract, unclear task/ownership or out-of-scope fix, report blocker and continue independent assigned work. Do not create divergent production types or fake production behavior. Typed mocks and independent fixture tests are encouraged.
4. Do not edit shared contracts, root/CI/build manifests, adapters, other roles' files, or instructions unless assigned a lead integration task and approved by lead. Lead branch is not permission to bypass human approval. Never push directly to main, force-push, auto-merge or change GitHub settings.

## While working
- Only your task's allowlisted files. Independent implementation choices inside module are encouraged. Do not wait for other roles to merge to develop against agreed contract; only integration and real measurements require the relevant completed modules. Do not refactor unrelated code, upgrade dependencies, rename paths or change public signatures without approval. Prefer minimal diff. Read other modules but do not edit them.
- Follow exact profile IDs, visibility semantics and guideline exceptions; use original image coordinates. Rule warnings are not ground truth. Never invent annotation state or actual occlusion. No automatic write/save in Online MVP. No bypass of CVAT policy, export, external traffic, token collection or dataset commits.
- Include tests for positive/negative/edge cases. No fake test/benchmark outcomes, placeholders masquerading as features or dead UI buttons.
- Do not commit data/images, private feedback, credentials, generated build output or worktree artifacts.

## Before PR/handoff
Run relevant tests plus scope check from repo root:
`python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`
(check committed diff; also inspect git diff and git diff --cached before committing).
PR must include task ID, scope, actual commands/results, limitations, contract changes requested, and handoff. Do not claim done until checks pass and human review. If CI fails, fix only within owned scope; otherwise notify lead.
Agent instructions are coordination, not a security sandbox. CI scope checks + human review + protected main are required. Do not use lead prefix to evade scope.

## Context and layout
Root AGENTS.md is the short discovery entrypoint; this file is the detailed policy, not a second competing instruction set. Read once per session or after a relevant change; after compaction re-establish the current task and relevant rules. Follow docs/AGENT_TOOLING.md only when needed and consult role links in docs/REFERENCES.md on demand. Do not automatically download or install tools.
- Keep new production files/tests in the assigned module; reuse existing entrypoints and conventions. No duplicate README/agent prompts, reports, backup copies or new root folders for personal work. Document decisions in existing canonical docs via Lead; task status in issue/PR.
- Do not auto-delete, reorganize, or rewrite another owner's files. If a new shared top-level path or agent config is genuinely needed, request a Lead policy change first.
- Store temporary authorized public/synthetic experiments in ignored .local/ or outside repo. No nested clones/submodules or third-party source vendoring without separate approval. No school data or secrets in the repo, indexes, or external tool queries.
- Run `python scripts/check_scope.py --layout` before committing (Git index only; stage intended changes first). The committed scope check also validates head tree layout and rejects gitlinks, known generated/private paths and duplicate agent instructions. It is a path-based hygiene gate, not a content/secret scanner.

## Checkpoint execution
Use Lean by default (START_HERE section 7); Guided adds short human explanations without expanding scope. Follow the assigned role-card checklist and evidence gates, one checkpoint at a time. Read relevant files and use targeted tests while iterating, full required checks before PR. After two ineffective attempts using the same approach, inspect cause, change hypothesis or report blocker and use an independent approved fallback. No invented success, no skipping required tests. Next VF task requires explicit assignment; early completion is welcome, not permission to cross roles. Keep compact handoff in issue/PR, not new repository notes. Do not tune using held-out test results.
