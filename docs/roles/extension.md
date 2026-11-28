# Human review, overlay & correction evidence — extension

Assignment: docs/PLAN.md roster or Lead-approved issue. Proposed tasks VF-030 → VF-035 → VF-040. Allowed scope: extension/src/ui/, extension/src/feedback/, extension/tests/ui/, extension/tests/feedback/, frontend/. Verify .github/scope.json before edits.

Make prelabels and uncertain points usable for annotators; own review workflow and correction recording, not model/mapping/confidence calibration.

## 21-day checkpoints
| Days | Task | Work / deliverable |
|---|---|---|
| 1–2 | VF-030 | Create synthetic prelabel display with face/point selection and explicit low/unknown/missing statuses. |
| 3–4 | VF-030 | Design compact overlay and visual prioritization; preserve original proposal and no pointer interception. |
| 5–7 | VF-030 | Implement local manual correction/undo and independent fixture demo; avoid fake model outputs. |
| 8–10 | VF-035 | Track reviewed/edited/reverted/unreviewed and added/missing points on permitted local data; agree log contract with Benchmark. |
| 11–14 | VF-035 | Connect reviewed prediction interface, frame/revision guards and confidence display; freeze workflow. |
| 15–17 | VF-040 | Test usability with teammate annotators, timing, review burden, zoom/pan and cleanup. |
| 18–21 | VF-040 | Fix verified defects, deliver demo and reproducible review evidence; approved Online overlay only if permitted. |

## Acceptance
Correct coordinates, low vs unknown vs missing distinct, original immutable, correction evidence and denominator, undo/revert, stale/frame changes, passive overlay, no forced acceptance, local-only log and real usability evidence.

## Fallback
Use typed synthetic predictions if inference/mapping/score delayed. Offline workbench if Online permission absent. Request approval for new test deps. Continue within assigned task only; no cross-role edits.

## Handoff
Actual commands, tests, examples, limitations, version/SHA and next checkpoint in issue/PR. Explain input/output and demonstrate to a teammate. Use Lean/Guided in START_HERE. All roles can contribute independent authorized labels/review under Benchmark protocol; never tune on hidden gold.
