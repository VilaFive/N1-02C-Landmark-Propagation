# Face model & inference — inference

Assignment: docs/PLAN.md roster or Lead-approved issue. Proposed tasks VF-027 → VF-032 → VF-037. Allowed scope: backend/app/inference/, backend/tests/inference/, research/inference/. Verify .github/scope.json before edits.

Produce real native facial landmark predictions from images. Own face detection/crop, model inference, raw scores and reproducible CPU baseline.

## 21-day checkpoints
| Days | Task | Work / deliverable |
|---|---|---|
| 1–2 | VF-027 | Select legal pretrained WFLW-98 candidate and record weights/license, input and output shape; use authorized sample. |
| 3–4 | VF-027 | Implement image preprocessing, face detection or explicit crop path and coordinate inverse transform. |
| 5–7 | VF-027 | Run real native 98-point inference; expose raw point score only if meaningful; no-face/multiple-face tests. |
| 8–10 | VF-032 | Compare candidate models or input resolutions on dev; optional fine-tuning only if justified and licensed. |
| 11–14 | VF-032 | Freeze model/checkpoint hash, detector and runtime; provide native prediction fixtures and CPU measurements. |
| 15–17 | VF-037 | Audit frozen model failures with aggregate independent test report; no test tuning. |
| 18–21 | VF-037 | Deliver reproducible command, dependency versions, limitations and demo of actual inference. |

## Acceptance
Real image input, correct 98 native IDs, original-pixel transforms, no-face/multi-face, score method/direction or null, model/checkpoint provenance, CPU runtime, license, held-out independence.

## Fallback
No detector yet: explicitly use supplied authorized crops and report landmark-only result. No licensed weights/data: synthetic interface tests while seeking approval, never fake inference. Continue within assigned task only; no cross-role edits.

## Handoff
Actual commands, tests, examples, limitations, version/SHA and next checkpoint in issue/PR. Explain input/output and demonstrate to a teammate. Use Lean/Guided in START_HERE. All roles can contribute independent authorized labels/review under Benchmark protocol; never tune on hidden gold.
