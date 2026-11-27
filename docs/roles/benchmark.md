# BENCHMARK — role card

Member/handle and active task: see the Lead-owned Assignment roster in docs/PLAN.md or Lead-approved assignment issue. Do not guess identity or self-assign; this card describes the role, not write authorization.
Tasks: VF-005 → VF-019 → VF-011. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: backend/**; frontend/**; benchmark/**; docs/BENCHMARK.md

Use permitted public data only. Gold mapping, review rounds, NME and controlled baseline/pilot. Separate profiles and report missing coverage. Offline Python engine is legacy; coordinate parity with lead, not independent Online rule changes. No real datasets in Git.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: benchmark/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-005 data/gold and evaluation harness, VF-019 synthetic corruption and report pipeline, VF-011 frozen-version pilot. Develop and dry-run with fixtures without waiting for core/UI.

Flexible asynchronous workload: prepare split, gold review and evaluation harness early; cross-check reference labels with another human; evaluate frozen Face/Pose candidates as available. Never use candidate outputs as gold or expose test gold for training. Small verified reference set is preferable to a large unreviewed one.

## Start here (first session)
You own the evidence that the QC tool helps: data identity, independent gold, NME/coverage, return rounds and reproducible reports. You can start before QC/UI works. Read BENCHMARK and applicable DESIGN/CONTRACTS; inspect backend/app/importers.py, qc.py, benchmark.py and existing tests. Offline Python QC is legacy; distinguish it from frozen TS core.
First task branch (after human assignment): `benchmark/VF-005-data`. Do not create it if it already exists; use assigned branch. See START_HERE for setup, lean/guided modes and resume. Checkpoints below are sub-items of existing VF tasks, not separate branches or automatic assignments. Dates are relative targets, not mandatory daily attendance.

## 21-day execution checklist
| Target days | Task / checkpoint | Work | Evidence / exit condition |
|---|---|---|---|
| 1–2 | VF-005 / A | Identify authorized WFLW/COCO sources, license, schema, machine/time budget and draft acquisition/split protocol. | Record source/version/license; no actual data in Git; no school data. |
| 3–4 | VF-005 / B | Build local manifest, split and matching/duplicate validation with small synthetic fixtures; verify identities and exclusions. | Original image/subject grouping where available; train/dev/test separation; gold held separately. |
| 5–7 | VF-005 / C | Prepare small verified independent reference set, arrange cross-review and pilot recruitment; inspect existing evaluator/importers. | Independent gold, same acceptance criteria, reproducible identity tests; report real size and unresolved cases. |
| 8–10 | VF-019 / A | Create reproducible seeded synthetic corruption and clean controls; design issue-level matching/precision/recall. | Known injected errors separated from natural errors; no gold leakage or silent exclusions. |
| 11–14 | VF-019 / B | Verify paired NME, coverage, return-round logging and dry-run protocol; agree frozen engine/version with Lead. | Known-coordinate unit tests, missing/invalid denominator handling, profile-separated reports, dry run labeled synthetic. |
| 15–17 | VF-011 / A | Run held-out audit and manual-vs-assisted pilot on frozen version if prerequisites satisfied; collect actual rounds and paired NME. | Balance annotator/order/difficulty where feasible; gold hidden; track unresolved and exclusions; no fabricated samples. |
| 18–21 | VF-011 / B | Aggregate real results, separate synthetic from natural; document uncertainty, limitations and reproducible commands. | Report actual sample counts, coverage, rounds, NME before/after, version/conditions and deviations. No claim for untested Online integration. |

## Acceptance cases (minimum review matrix, not implementation prescription)
Duplicate/missing identity, mismatched schema, missing predictions, zero/invalid normalizer, COCO v=0, WFLW interocular scale, paired exclusions and coverage; seeded corruption repeatability; no test identities in training/dev; separate natural and synthetic; round log acceptance/unresolved. Check existing Python/TS parity only where same rules claimed, with Lead.

## If blocked — continue within current approved task
Limited time: prioritize small verified gold, split/metric tests and pilot protocol; request team cross-review in small batches. If frozen core/UI unavailable, dry-run synthetic harness and report pilot blocked; do not substitute legacy Python results for new extension results. If dataset license/access unclear, use synthetic fixtures only until resolved.
Do not bypass permissions, change shared interfaces or start a different VF task without assignment. Report dependency, attempted approach, missing evidence and independent next item in issue/PR. If all assigned items blocked/done, ask Lead for next task rather than inventing work.

## Handoff / human demonstration
Run evaluator on a known tiny fixture, explain NME and coverage in plain language, then show actual pilot results if collected or clearly labeled blocker.
Before PR: actual commands/results, expected vs actual cases, limitations, scope/layout checks and next checkpoint. Root TS workflow: `npm run build` then `node --test <specific existing test file>` for a targeted test; `npm test` before PR. Benchmark backend: from backend, `python -m pytest -q` (target a test file while iterating); frontend `npm run build` from frontend if affected. Follow README for setup, do not run unrelated builds repeatedly. Tests are evidence, not a replacement for human review.
