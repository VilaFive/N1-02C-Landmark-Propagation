# VF50-STGR V3.3 — target-locked recovery

One bounded association repair from `101a7d0`, in tracking research only. V3.2 and all earlier source/weights, production M2, shared contracts and dependencies remain unchanged. No optimizer, external weights/detector, calibration, holdout, browser port, Apply/Save or pilot.

`protocol.json` fixes two seeds in each of nine new procedural development families (16 × 120 + 2 × 600 frames), one generation and one six-method comparison capped at 7,200 seconds. An exclusive ledger consumes an attempt before execution; failed attempts cannot restart. Register sources and frozen V3.2 model SHA256 before generation. Do not retune after inspecting results. Unsupported families remain in the report and fail the gate.

The new fixtures use the inherited opaque synthetic surface and actual crossing/disappearance. Physical pixel occluders at frames 18–31 (and 280–309 on long sequences), or horizontal image blur, stress M2 before visible return. Partial occlusion covers half the region. Eye/mouth motion uses the inherited cyclic procedural anatomy; this is not independently validated anatomy or real footage. Run the frozen Node StepTracker, then audit actual lost eligible slots, episodes and re-entry support **before** benchmark. No fake M2 loss masks, no change to frozen older data. Procedural targets only enter renderer/training-label-compatible output and post-inference evaluator, never session inputs.

The six fresh-session methods use identical fixtures and frozen V3.2 weights:

| Method | Change |
|---|---|
| Frozen_V32 | Frozen V3.2 **conditioned** policy, without its rejected standalone semantic filter. This is the old IdentityCNN arm, not a replay of Full_V32's headline metrics. |
| LongGap_V32 | Same policy, replacing only the gap >24 bypass with unique seed-region verification and three consecutive confirmations; rejected measurements run on a transaction copy. |
| IndependentTrajectory | Separate constant-velocity trajectory posteriors; motion/competition gates. No independent evidence required for driver selection, long gaps abstain. |
| IndependentEvidence | Require raw pixel seed-region registration each frame, including long gaps. |
| PresenceGate | Also require three-frame re-entry confirmation and agreement with the last confirmed region. |
| FullTargetLocked | Also require independently verified presence/association before conditional margin can explain global ambiguity. |

Only Frozen versus LongGap is a single-rule causal intervention. The trajectory arm also changes candidate assignment/competition; the remaining arms add requirements to that implementation. There is no CNN training, standalone semantic filter or new threshold sweep. Global/conditional margin, reciprocal and entropy thresholds remain V3.2's.

Each driver/distractor trajectory has its own center/scale/rotation/velocity, covariance, region, raw appearance, last confirmed observation, lineage and missed count. Uncommitted crossing branches have independent copied posteriors, bounded to four, and never enter the live driver posterior. Driver lineage is immutable human seed; the driver is never evicted for absence. Distractors cannot update the driver or human image reference. Pending branches are conservative alternatives, not a globally optimal multi-object assignment solver. The model remains sequence-local.

Independent evidence samples a 32×32 affine region from raw pixels and compares immutable root/last confirmed images: NCC, absolute photometric residual, quadrant agreement, gradients and ±2px registration diagnostics. Only a verified observation updates the last confirmed region; the human reference stays immutable. This is an independent image verifier of **CNN-proposed regions**, not an independent face-instance detector or segmentation. Occlusion and instance separation remain conservative image/spatial proxies; indistinguishable twins/overlaps may require abstention. Presence is `verified` or `unknown`; it is not GT presence or known Outside.

States distinguish reliable/degraded tracking, unobserved driver, lost driver, reacquisition candidate, identity ambiguity and reacquired driver. Six acceptance gates are separately recorded: association, presence, semantic slot, local image, coordinate and temporal consistency. Every recovery is revalidated on current pixels; its image evidence binds exact float32 coordinate/frame/reference 0. Recovery remains machine provenance/unknown visibility, never human approval or an adaptive reference.

```powershell
$env:CUBLAS_WORKSPACE_CONFIG=':4096:8'
python -m research.tracking.vf50_stgr_v33.experiment register .local/vf50-stgr-v33-r1
python -m research.tracking.vf50_stgr_v33.experiment generate .local/vf50-stgr-v33-r1
python -m research.tracking.vf50_stgr_v33.experiment benchmark .local/vf50-stgr-v33-r1
python -m unittest discover -s research/tracking/vf50_stgr_v33/tests -v
```

Private artifacts retain pixels, coordinates, proposals, tracker/config/hash lineage and model locally. Publish only non-identifying aggregate evidence. Wrong-face and negative false accepts may overlap; do not add them as disjoint errors. Synthetic support/accuracy and Python CUDA runtime cannot establish DMD accuracy, browser behavior, independent annotation QC or manual-work savings. A research gate pass still requires independent authorized review before product integration. Failure remains **NO_GO**, with no extra experiments or training to search for a pass.

The completed comparison and selective review limits are in [RESULTS.vi.md](RESULTS.vi.md) and [HANDOFF.vi.md](HANDOFF.vi.md). One post-run correctness fix resets the LongGap-only confirmation counter between loss episodes, with a regression that failed before the fix. Its corrected arm has not been re-benchmarked; the one-trial ledger stays consumed. FullTargetLocked's trajectory classes and other inference modules remain identical to the measured source (class AST and module hashes are recorded). Do not treat the final checkout as a measured replay of the corrected LongGap arm. Use the private exact registered source archive for audit/replay of the published measurements, without resetting the ledger or opening another trial.
