# Member 1 — Tracking Pipeline & Annotation Tool

Assignment: Lead-owned roster in PLAN.md or approved issue. Proposed tasks VF-043 → VF-048 → VF-053. Initial branch `lead/VF-043-sequence-tool` only after confirmed assignment. Scope: frontend/, extension/, shared TS/Python contracts, baseline, backend main/API, integration, CI/build; other roles only with explicit approval. Check .github/scope.json.

## Research question
Làm sao giảm thao tác gán nhãn video mà không làm giảm chất lượng?

## Labeling contribution
Ordinary motion, speech, expressions; manually label a dev batch and use tool as annotator; cross-review by another member. No real labels/images in Git. Benchmark coordinates independent QC; report actual time and case coverage.

## 21-day checkpoints
| Days | Task | Work and deliverable |
|---|---|---|
| 1–2 | VF-043 | Verify authorized dataset/workflow, define sequence/frame/revision and seed; run setup and synthetic fixture. |
| 3–4 | VF-043 | Read ordered frames/video, integrate naive copy baseline and frame navigation; reject wrong identity/skips. |
| 5–7 | VF-043 | Implement local point selection/edit, undo, keyframe and review status; independent synthetic demo. |
| 8–10 | VF-048 | Integrate tracker via approved interface; propagate one step/segment, cancellation/stale guards and manual reseed. |
| 11–14 | VF-048 | Implement correction/review log and sequence timer; preserve immutable original; connect evaluator with owner; freeze candidate. |
| 15–17 | VF-053 | Run integrated regression and manual/assisted pilot only on approved frozen setup; gather user feedback. |
| 18–21 | VF-053 | Fix approved release defects, report performance/limits, reproducible build and demo. |

## Acceptance
Same clip/frame/face IDs, no stale result, correct coordinates, seed/propagate/review/reseed/undo, lost points not fabricated, timing and correction evidence, local privacy and CPU/RAM.

## Fallback
Tracker not ready: copy baseline + synthetic results. No video permission: synthetic ordered frames only. Benchmark busy: use dev fixtures and arrange independent review when needed; never claim unverified pilot. Stay within assigned scope; next VF task needs approval.

## Handoff
One issue/PR per assigned task; record checkpoint, actual evidence/test or approved artifact reference, unresolved cases and next. Data-only work may remain outside Git, use sanitized status. Explain input/output, research question and one real or clearly synthetic example. Lean/Guided per START_HERE. No claim that an unreviewed batch passed.