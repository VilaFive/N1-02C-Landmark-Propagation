# VilaFive — five parallel workstreams (21 days)

One repository, five independent working directories, one writer per task branch. Members may choose algorithms, internal structure, libraries within approved dependency budget, and agents. Agree on external contracts, guideline behavior, privacy and test evidence, not identical thinking. Lead has confirmed starting VF-006; four other owners remain to be assigned. See Assignment roster below. The lead is a developer (adapter/runtime), not a full-time manager.

## Ownership and entrypoints
| Role | Card | Product deliverable |
|---|---|---|
| lead | [lead](roles/lead.md) | read-only CVAT adapter, snapshot/event lifecycle, viewport mapping, integration/runtime |
| face | [face](roles/face.md) | VF-50/WFLW checks, position suggestions, calibration |
| pose | [pose](roles/pose.md) | HumanPose-17/COCO checks, position suggestions, calibration |
| extension | [extension](roles/extension.md) | floating V, passive rings, popover, dismissal, feedback and interaction |
| benchmark | [benchmark](roles/benchmark.md) | public data pipeline, independent evaluator, workbench, reproducible experiments |

Machine-readable paths: .github/scope.json. Lead wildcard is reserved for approved integration/maintenance; no ownership of another member's module by default. Each owner may review other code read-only. No real school data in Git.

## Assignment roster (Lead-owned, canonical)
Only Lead may update confirmed handles, active VF task and assigned branch/issue here or through a Lead-approved assignment issue. A proposed first task is not an active assignment. Unassigned means no write authority. Agents use this roster for first-contact briefing (START_HERE sections 1–2); role preference is not a claim or reservation. Do not store student IDs, emails or credentials. GitHub authorization/CI identity enforcement is a separate control; this table alone is not a security boundary.

| Role | Confirmed GitHub handle | Active VF task | Assigned branch / issue | Proposed first task |
|---|---|---|---|---|
| lead | PHai237 | VF-006 | `lead/VF-006-cvat-adapter` (planned; create from updated main) | VF-006 |
| face | unassigned | — | — | VF-002 |
| pose | unassigned | — | — | VF-003 |
| extension | unassigned | — | — | VF-004 |
| benchmark | unassigned | — | — | VF-005 |

Match GitHub handle case-insensitively. If the role or active task is not confirmed, or roster and Lead-approved issue conflict, remain read-only and ask Lead. If no assignment source is available, do not infer from a branch. Confirm a new task before editing; previous assignment does not authorize a different VF ID.

## Continuous parallel backlog
Each member claims their own next task after assignment. A blocked external dependency blocks only the affected integration/measurement, not local implementation. Use typed fixtures, dependency injection and local test doubles, not invented production APIs. No requirement to wait for another role's PR to merge before developing/testing against contract v1. Foundation VF-001 must be shared as a single reviewed baseline before team branches; until then read/research/test design independently. Mock-only evidence is labeled. Own sequential tasks may share a worktree but use separate branches/PRs, or stack against own prior branch and retarget after merge; never include another role's unmerged code in a role PR.

| Role | Days 1–7 | Days 8–14 | Days 15–21 |
|---|---|---|---|
| lead | VF-006 adapter capability/policy investigation, pure mapping and event fixtures; VF-014 revision/viewport lifecycle | VF-015 approved adapter smoke or local simulator, runtime performance, integration candidates | VF-010 integrated regression/perf, VF-012 install/release/demo, fix adapter defects |
| face | VF-002 schema and structural/geometry checks with valid/invalid fixtures | VF-008 advisory position proposals, false-positive calibration on dev data, visibility limits | VF-016 held-out rule audit, edge cases and face failure analysis; no tuning on held-out test |
| pose | VF-003 schema and structural/geometry checks with valid/invalid fixtures | VF-009 advisory joint proposals, dev calibration, occlusion ambiguity | VF-017 held-out rule audit, pose failure analysis; no tuning on held-out test |
| extension | VF-004 independently runnable synthetic UI, V/count/rings/popover | VF-007 dismiss, feedback, suggestion display; keyboard/zoom/pan/cleanup | VF-018 browser usability/accessibility/performance tests and UI fixes |
| benchmark | VF-005 license/data split/gold identity checks and evaluation harness | VF-019 synthetic corruption, metric/report pipeline and pilot protocol dry run | VF-011 real baseline/pilot, NME/coverage/rounds, aggregate results |

VF-000 cleanup and VF-001 scaffold already prepared; VF-013 fixes CI authentication. Optional Apply/AI inference not MVP. Freeze contract/rules and experimental version at day 14, except documented critical fixes with fresh validation. All five contribute 10–20 authorized public-data manual labels/review as feasible, no fake results.

## How to work without waiting
- Face/pose import shared types and create own synthetic fixtures. Test direct module entrypoints; no adapter/UI required.
- Extension injects typed evaluate/propose functions in its own tests and synthetic harness; mock outputs must be marked synthetic, never presented as real QC. Real UI defaults to core functions.
- Lead develops adapter using synthetic raw records and lifecycle fixtures; may not bypass Online restrictions. If actual access unavailable, simulator/viewport/revision tests still deliver value.
- Benchmark develops loaders, matching, logging, NME and seeded corruption using fixed fixtures; actual pilot waits for frozen integrated version only. No need for extension to write evaluation code.
- On missing interface, write a small proposal with expected input/output and edge case; continue independent tasks. Only lead updates canonical types after affected owners agree; additive/backward-compatible first. No local divergent production contracts.

## Merge and meeting protocol
1. One role/task branch from shared main, e.g. face/VF-002-face-rules. Each member uses own clone; multiple agents on one PC use separate git worktrees. No force push or shared checkout. Commit small working increments. PR can be draft early.
2. PR includes task, changed paths, contract version, test commands/results, fixture/demo, known limitations, interface proposals. Scope CI plus module/full CI required. Another teammate reviews behavior, not personal coding style.
3. Merge ready small PRs into main after review, without waiting for all five. Main remains buildable because unfinished modules explicitly return unavailable. Sync own branches by merging origin/main into clean task branch; never reset or rebase a shared branch. Resolve owned-path conflicts with owner. Shared-file conflicts/semantic disagreements need affected owners; never blindly accept ours/theirs.
4. For milestones, lead creates a temporary lead/VF-010-integration-N branch from latest main, tests combined ready commits via merge (no squash/cherry-pick of unmerged role changes into main; merge role PRs first where feasible). If preview combines unmerged branches, do not merge preview itself to main; use it to identify interface issues, fix via owner PRs. Run full build/tests, smoke on mock, approved CVAT check, parity and performance; record exact commit SHA. Tag tested integrated main only after review.
5. Meetings: start to agree ownership/contract; short asynchronous PR/issue notes as needed; integration checkpoints around days 7 and 14; final results review. No daily gate requiring all five to attend. Disagreement resolved by guideline, reproducible tests, performance evidence and joint decision on external behavior, not by copying lead's preferred implementation.

## Governance
Scope checks use base policy and branch prefix, not authenticated identity. Configure protected main and required checks/review in GitHub settings where available. Lead prefix is unrestricted technically, not authorization to edit others' modules. Do not use it to evade ownership. No direct main push, no auto-merge by agent, no credential or data commits.

## Flexible workload, model experiments and user feedback
- Face/Pose owners independently choose rule-based, pretrained evaluation, lightweight ML or fine-tuning, with a working rule-based fallback. Optional offline experiments under research/face/ or research/pose/ (scripts/configs only; no datasets, weights or generated predictions in Git). Use permitted WFLW/COCO native labels and train/dev splits; school profiles require their own verified semantics. Do not assume a public pretrained model predicts VF-50 or school HumanPose-17 correctly. Image-aware runtime is not approved by this plan: propose input/adapter changes, license, CPU latency/RAM and held-out benefit before integration. No GPU requirement for end users.
- Benchmark owner (potentially limited weekday availability) works asynchronously: define fixed split and manifest, independently annotate or verify a small reference set in free time, prepare gold validation, metric/log scripts, and evaluate submitted versions as they arrive. Prioritize reliable small gold over large unreviewed samples. Gold/test never shared for training or tuning; predictions from Face/Pose are not gold. Have a second human cross-check ambiguous gold; distribute labeling across team when needed. Do not wait passively for model completion.
- Lead remains adapter/runtime owner. While an agent works, lead can act as user tester of UI preview builds in a separate worktree/browser profile, using synthetic or approved local/public data. Report reproducible issue, commit/version, expected vs actual, severity and safe screenshot only when permitted. UI owner decides implementation; lead does not edit UI directly. This usability feedback is separate from held-out benchmark and product adaptive learning.
- Minimum handoff per optional experiment: data split provenance/license, model/checkpoint version, reproducible commands, output schema mapping, development metrics and resource use, known failure cases; held-out evaluation by Benchmark owner after freeze. No training or model integration may delay required core QC and official NME/return-round evaluation.

## Execution gates (relative days, not official calendar)
Role cards now contain seven checkpoints each (35 across five roles) with concrete evidence and fallback. The VF IDs/owners and branch scope above are unchanged. These are work packets, not 35 separate tasks/branches. Start the next checkpoint inside the approved VF task as soon as the previous gate is met; no need to wait for a calendar day or other roles. Move to a new VF ID only after human assignment/approval; use a new task branch according to merge protocol. Reserve slack for class schedule, quota, review and defects; do not inflate scope to fill 21 days.
- Day 1–2: each person confirms assignment, builds/runs own fixture or harness, can explain input/output and records baseline SHA. Lead checks authorization/permissions separately.
- Around day 7: independent module demo, expected positive/negative/edge cases, actual tests and limitations. Review small PRs as ready; Lead integration preview is optional when modules ready.
- Around day 14: candidate rule/config/contract SHA freeze for evaluation. Benchmark confirms split, gold and pilot protocol. UI/adapter approved-mode readiness and performance evidence. If prerequisites fail, mark affected pilot or Online smoke blocked, continue synthetic/dev/regression work; do not call a dry run real results.
- Days 15–21: independent held-out audit and baseline/pilot only on frozen candidate when ready. Owners receive aggregate failure categories; no tuning on held-out data. Critical post-freeze fixes need new version and fresh independent validation; preserve original results. Release/demo notes distinguish implemented, tested, mock, live, unmeasured and blocked.
- Definition of done per checkpoint: scoped diff, actual relevant test output, expected/actual acceptance cases, known limitation and next item. Per VF task: scope/layout checks, full applicable CI, human review and reproducible handoff. No dead controls, fabricated evidence or unauthorized data.
- Use assigned GitHub issue/PR (when created) for compact status: task/checkpoint, commit SHA, completed work, actual test, blocker, next. One writer/worktree; no daily meetings required. If external dependency blocks, select a fallback within current assigned task. If all approved work complete/blocked, contact Lead for next task; do not start another role or add speculative features.
