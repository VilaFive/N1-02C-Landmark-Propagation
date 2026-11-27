# FACE — role card

Member/handle and active task: see the Lead-owned Assignment roster in docs/PLAN.md or Lead-approved assignment issue. Do not guess identity or self-assign; this card describes the role, not write authorization.
Tasks: VF-002 → VF-008 → VF-016. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: research/face/** (optional offline experiments); packages/qc-core/src/face/**; packages/qc-core/tests/face/**

Implement evaluateFace(snapshot) and proposeFace(snapshot,finding) using the shared contract. VF-50 and WFLW-98 remain separate. Preserve semantic IDs; valid closed eyes/lips, Outside, missing flags and contour exceptions. Never modify pose, UI or shared contracts. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: face/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-002 rules/fixtures, VF-008 proposals and dev calibration, VF-016 held-out audit and failure analysis. Own tests run direct module; no adapter/UI prerequisite.

Optional model experiments: choose method independently, use authorized train/dev data only, keep weights/datasets local, retain rule-based fallback, and hand off frozen candidate for independent evaluation. No mandatory runtime model or GPU; request lead review for new shared interfaces/dependencies. Never use held-out gold for training/tuning.

## Start here (first session)
You own the logic that decides whether facial landmark annotations warrant review, not the camera, UI, adapter or dataset. Input: FrameSnapshot. Output: Evaluation / Suggestion. Read DESIGN profile contracts and CONTRACTS, then the Face module and shared profile definitions. No need to learn React or CVAT internals.
First task branch (after human assignment): `face/VF-002-face-rules`. Do not create it if it already exists; use assigned branch. See START_HERE for setup, lean/guided modes and resume. Checkpoints below are sub-items of existing VF tasks, not separate branches or automatic assignments. Dates are relative targets, not mandatory daily attendance.

## 21-day execution checklist
| Target days | Task / checkpoint | Work | Evidence / exit condition |
|---|---|---|---|
| 1–2 | VF-002 / A | Map VF-50 groups and WFLW-98 separately; make small synthetic valid/invalid fixtures and document expected results in tests. Review ambiguous guideline points with Lead. | Fixtures use semantic IDs, not array order; both profiles have explicit examples. |
| 3–4 | VF-002 / B | Implement structural checks: required points/groups, duplicate IDs, invalid/missing flags and usable coordinates. Handle incomplete or ambiguous subject association conservatively. | Positive/negative tests; all Outside, unknown flags, empty frame, reordered IDs, multiple objects and editing/partial snapshots. |
| 5–7 | VF-002 / C | Implement conservative contour/order, left-right and geometry warnings; handle closed eyes/lips and face roll/profile. Separate error/warning/review. | Test valid closed contours, touching versus crossing, inner/outer lips, unusual but valid faces and intentionally swapped points. Demo deterministic rule IDs and fingerprints. |
| 8–10 | VF-008 / A | Develop advisory position proposals from sufficient anchors; compare candidate methods using synthetic/authorized dev data. | No fabricated coordinate for Outside or weak anchors; ambiguous estimates remain alternatives/unavailable; stale finding rejected. |
| 11–14 | VF-008 / B | Tune on dev only, characterize false positives, warning burden and CPU time; prepare rule version/config and freeze candidate. | Reproducible dev results, limitations, command and SHA; no test gold access. |
| 15–17 | VF-016 / A | Review aggregate held-out audit supplied by Benchmark; categorize failures and prepare regression cases using separate synthetic/dev examples. | Document limits, no test-set tuning, no exposure of hidden gold. |
| 18–21 | VF-016 / B | Resolve approved critical defects with new independent validation; finish regression, demo and handoff. | Frozen SHA and test evidence; if unchanged, retain original audit and clearly report known gaps. |

## Acceptance cases (minimum review matrix, not implementation prescription)
Missing/duplicate semantic ID; wrong group; reordered points; all Outside; unknown flags; multiple faces without reliable association; legitimate closed eye/mouth pairs; proper contour crossing versus contact; inner lip outside outer; strong roll/profile; stale proposal; deterministic fingerprints. WFLW face-level occlusion is not point-level truth. Geometry alone cannot establish actual visibility or ±5/20 px accuracy.

## If blocked — continue within current approved task
If raw school guideline is unavailable, implement unambiguous structural tests from DESIGN and mark uncertain rules unavailable/review; ask Lead for authorized clarification. If dev images are delayed, use synthetic fixtures, rule invariance and CPU micro-tests. If held-out audit is delayed, finish regression and explanation of limits; do not manufacture evaluation.
Do not bypass permissions, change shared interfaces or start a different VF task without assignment. Report dependency, attempted approach, missing evidence and independent next item in issue/PR. If all assigned items blocked/done, ask Lead for next task rather than inventing work.

## Handoff / human demonstration
Show a correct synthetic face, a deliberately wrong face and a valid closed-eye/mouth example. Explain why each finding exists and why a warning is not ground truth.
Before PR: actual commands/results, expected vs actual cases, limitations, scope/layout checks and next checkpoint. Root TS workflow: `npm run build` then `node --test <specific existing test file>` for a targeted test; `npm test` before PR. Benchmark backend: from backend, `python -m pytest -q` (target a test file while iterating); frontend `npm run build` from frontend if affected. Follow README for setup, do not run unrelated builds repeatedly. Tests are evidence, not a replacement for human review.
