# Plan and ownership — 21-day project

Five roles; real member names/GitHub handles to be assigned by team lead. Agent brand is not ownership. Multiple agents may review one task read-only; exactly one writer per task/branch/worktree. Avoid overlapping work even within same role. A task is READY only after all prerequisites merge and lead assigns it. No automatic implementation just because a task is listed.

## Role entrypoints
[Lead](roles/lead.md) · [Face](roles/face.md) · [Pose](roles/pose.md) · [Extension](roles/extension.md) · [Benchmark](roles/benchmark.md). These are role cards, not separate repositories or copies of the design. Member names remain unassigned. Branch role selects the card; explicit task assignment required.

## Responsibility map
| Role | Owns | Boundary |
|---|---|---|
| lead | shared contracts, browser adapter and integration, manifests/CI/docs, release | must review cross-role changes; no unilateral scope expansion |
| face | VF-50 & WFLW face rule/suggestion module and its tests | no pose, adapter, shared contract edits |
| pose | HumanPose-17 & COCO pose rule/suggestion module and its tests | no face, adapter, shared contract edits |
| extension | floating V, list, overlay, dismiss/feedback UI and tests | no QC math or CVAT adapter, no annotation mutation |
| benchmark | offline backend/frontend, datasets scripts and experiment protocol | no extension or shared contracts |

Canonical allowed paths: .github/scope.json. VF-001 creates extension/core scaffolds; start dependent work only once its PR merges and lead assigns task. Read docs/CONTRACTS.md and the corresponding docs/roles/<role>.md. Existing Python qc.py is an offline legacy implementation; any shared rule migration/parity change coordinated by lead, not duplicated independently. No real dataset commits.

## Tasks
| ID | Role | Deliverable | Depends on | Acceptance |
|---|---|---|---|---|
| VF-000 | lead | repo cleanup & coordination | none | scoped CI and docs reviewed |
| VF-001 | lead | TS core scaffold, shared types and adapter mock, extension build/test scaffold | VF-000 | agreed IDs/visibility/snapshot/finding/suggestion contracts; sample fixtures; runnable tests; no Online access |
| VF-002 | face | VF-50 structural/topology/visibility + WFLW profile | VF-001 | closed eye/mouth, partial/Outside, ID mapping and invalid contours tested |
| VF-003 | pose | HumanPose-17 and COCO profile rules | VF-001 | image-side vs anatomy, coincident Visible joints, Outside, ratios and valid unusual pose tested |
| VF-004 | extension | V icon, count/list, passive yellow rings | VF-001 | mock adapter, zoom/pan alignment, zero dead controls, no pointer interception |
| VF-005 | benchmark | public data selection, gold matching, baseline/pilot protocol and actual review-round log template | VF-000 | licensing checked, identities and split reproducible, separate NME/coverage |
| VF-006 | lead | approved CVAT adapter capability check + stable updates | VF-001 | verify policy/version; full/partial and saved/live distinct, no unsupported reads; mock fallback |
| VF-007 | extension | dismiss, optional feedback, selected suggestion visualization | VF-004 | relevant-state invalidation; no persistent Online data; stale state cleared |
| VF-008 | face | conservative face position proposals | VF-002 | plausible/no-evidence paths; independent detector; test exceptions |
| VF-009 | pose | conservative joint position proposals | VF-003 | multiple plausible alternatives/insufficient anchors; no forced snap |
| VF-010 | lead | integrate core + adapter + UI, parity & performance tests | VF-002,003,004,006,007 | end-to-end mock + authorized smoke if permitted; no fabricated live QC |
| VF-011 | benchmark | held-out natural/synthetic experiments; NME and return rounds | VF-005,010 | same version across team, actual logs and coverage; no fake metrics |
| VF-012 | lead | final release, demo, report/limitations | VF-011 | reproducible install, reviewed PR, documentation and presentation |

## Milestones
Week 1 (days 1–7): VF-000/001, then 002/003/004/005 in parallel; VF-006 policy check may begin early read-only. End: mock vertical slice, validated basic rules.
Week 2 (days 8–14): finish rules/adapter, 007/008/009 if time, 010, collect 5 × 10–20 manual labels with authorized public data. Freeze rule version and scope day 14. If suggestions are not validated, omit; if Online integration unauthorized/unavailable, demonstrate mock/local and disclose.
Week 3 (days 15–21): 011/012; real benchmark, report, demo, contingency. No major feature additions. Apply mutation and image-aware ML deferred unless separately approved; neither is a blocker for core.

## Parallel workflow
Lead assigns role/task and exact paths in GitHub issue or team message. Each agent opens repository root in separate worktree, e.g.
```powershell
git fetch origin
git worktree add -b face/VF-002-face-rules ../VilaFive-face origin/main
```
Only start after dependencies merge. One agent owns that directory until handoff. No simultaneous writers in one checkout. Each PR records task ID, role, owner, allowed paths, tests and outstanding dependencies. Lead reviews scope; other role reviews read-only. Merge small PRs, sync dependent worktrees only after clean status; no force push. If a contract change is needed, file a separate lead task and wait for merge before dependent implementation.

Prompt starter: "Read AGENTS.md and docs/PLAN.md. Work only on VF-NNN, role <role>, in this worktree. Confirm scope/dependencies, inspect current files, implement only assigned paths, test and report diff/results. Do not modify shared files or merge."

## Governance
Path guard checks branch prefix and changed files against base-branch policy; lead prefix is unrestricted for integration, not authenticated identity. Human approval remains necessary. CODEOWNERS requests lead review of shared files; configure main branch protection to require scope check, QC checks and code-owner approval. Settings not set by this PR. Do not assign teammates until names/roles are agreed. 
