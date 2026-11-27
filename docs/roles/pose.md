# POSE — role card

Member/handle and active task: see the Lead-owned Assignment roster in docs/PLAN.md or Lead-approved assignment issue. Do not guess identity or self-assign; this card describes the role, not write authorization.
Tasks: VF-003 → VF-009 → VF-017. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: research/pose/** (optional offline experiments); packages/qc-core/src/pose/**; packages/qc-core/tests/pose/**

Implement evaluatePose(snapshot) and proposePose(snapshot,finding). HumanPose-17 uses image sides; COCO-17 anatomical semantics. No forced correction; handle crossed/occluded/Outside/duplicate Visible points and ambiguous geometry. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: pose/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-003 rules/fixtures, VF-009 proposals and dev calibration, VF-017 held-out audit and failure analysis. Own tests run direct module; no adapter/UI prerequisite.

Optional model experiments: choose method independently, use authorized train/dev data only, keep weights/datasets local, retain rule-based fallback, and hand off frozen candidate for independent evaluation. No mandatory runtime model or GPU; request lead review for new shared interfaces/dependencies. Never use held-out gold for training/tuning.

## Start here (first session)
You own the logic for human joint QC and advisory suggestions. Input: FrameSnapshot. Output: Evaluation / Suggestion. Read DESIGN profile contracts, CONTRACTS and shared profiles; do not implement adapter/UI or assume COCO equals school pose.
First task branch (after human assignment): `pose/VF-003-pose-rules`. Do not create it if it already exists; use assigned branch. See START_HERE for setup, lean/guided modes and resume. Checkpoints below are sub-items of existing VF tasks, not separate branches or automatic assignments. Dates are relative targets, not mandatory daily attendance.

## 21-day execution checklist
| Target days | Task / checkpoint | Work | Evidence / exit condition |
|---|---|---|---|
| 1–2 | VF-003 / A | Map HumanPose-17 and COCO-17 separately; prepare valid seated, standing and invalid synthetic skeleton fixtures. | Explicit schema and side conventions; tests independent of adapter/UI. |
| 3–4 | VF-003 / B | Implement structural checks for missing/duplicate IDs, coincident Visible joints and flag/coordinate validity. | Tests for empty frame, Outside, unknown, reordered IDs, duplicate joints and multiple people. |
| 5–7 | VF-003 / C | Develop conservative limb ordering, left/right and proportion warnings; cover seated driver, foreshortening, crossed limbs and asymmetric poses. | Positive and negative controls; do not call every crossing an error. Stable finding IDs/fingerprints; first demo. |
| 8–10 | VF-009 / A | Develop advisory joint proposals from reliable anchors; consider multiple feasible solutions and insufficient evidence. | No coordinate if target Outside or anchors insufficient; valid alternatives and stale checks. |
| 11–14 | VF-009 / B | Calibrate on authorized dev set, quantify false warnings and cost; freeze rule version and candidate. | Repeatable dev results, limits, config and SHA; no held-out access. |
| 15–17 | VF-017 / A | Review aggregate held-out failure categories from Benchmark and design separate dev/synthetic regression cases. | No tuning on hidden test; identify which poses remain ambiguous. |
| 18–21 | VF-017 / B | Approved critical fixes with fresh independent validation, regression, demo and handoff. | Actual test evidence and frozen revision; disclose residual limits. |

## Acceptance cases (minimum review matrix, not implementation prescription)
HumanPose IDs 1–17 vs COCO 0–16; image-side vs anatomical convention; swapped/duplicate/missing joints; coincident Visible points; Outside coords ignored; unknown flags; seated/crossed/foreshortened valid poses; partial/editing snapshot; stale proposal; deterministic fingerprints. Do not infer actual occlusion from geometry.

## If blocked — continue within current approved task
No approved dev data: use synthetic seated and crossed-limb fixtures, compare invariants, run CPU timing. No verified school rule: keep conservative review/unavailable and request clarification. No held-out report: finish independent regression and known-limitations handoff.
Do not bypass permissions, change shared interfaces or start a different VF task without assignment. Report dependency, attempted approach, missing evidence and independent next item in issue/PR. If all assigned items blocked/done, ask Lead for next task rather than inventing work.

## Handoff / human demonstration
Show a normal seated skeleton, deliberate structural error and ambiguous/crossed pose that is not falsely marked as certain error.
Before PR: actual commands/results, expected vs actual cases, limitations, scope/layout checks and next checkpoint. Root TS workflow: `npm run build` then `node --test <specific existing test file>` for a targeted test; `npm test` before PR. Benchmark backend: from backend, `python -m pytest -q` (target a test file while iterating); frontend `npm run build` from frontend if affected. Follow README for setup, do not run unrelated builds repeatedly. Tests are evidence, not a replacement for human review.
