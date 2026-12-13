# VF50-STGR V3.2 — identity association experiment

Isolated Python research continuation from `de7c3896391a3c66ddae5b90162b1b7331360d01`, on the existing tracking branch. V1/V2/V2.1/V3/V3.1 and production tracking stay byte-preserved. No browser integration, native writer, new dependency, external model, real-data loader, calibration loader or holdout API.

## Reproducible scope

`protocol.json` fixes one CNN trial (at most 600 optimizer steps / 240 seconds), one nine-method dev comparison (at most 7,200 seconds), one runtime measurement and one generation per split. Exclusive ledger slots consume attempted stages before execution; restarting cannot reset a registered cap. Sources, BP1, parent weights and train/dev manifests are hashed. A registration preflight initially referenced a nonexistent package lock; it failed before writing registration or consuming any trial. That empty directory/log is retained privately. The valid registration hashes the existing package manifest instead.

The new train/dev have two independently seeded procedural identities per family: crossing, two faces, similar faces, duplicates, near driver, disappearance/return, head pose, trusted-reference mismatch, eyes, mouth, full loss and long term. Train has 24 × 120 frames. Dev has 22 × 120 plus two × 600 frames. Mismatch remains a separately reported stress test and is excluded from training positives and the valid-input quality gate. The shared renderer domain does not establish independent domain generalization.

The inherited procedural face image is composited through an opaque elliptical skin mask with a narrow alpha boundary. Distractor draws in front; covered driver landmarks become ineligible/Occluded, absent driver landmarks become null/Outside. This corrects the previous `np.minimum` overlay but is still an approximate synthetic surface, with no external realism/QC validation. Eye and mouth families exercise the inherited blink/expression cycle with different identity seeds; they are not independently validated anatomical motion models. The dev bridge executes frozen production M0/M1/M2, never random loss masks. Training has no invented M2 labels.

## Implementation and limits

- `association.py`: candidate-derived, robust affine face hypotheses; group support and appearance consistency; an eight-state constant-velocity Kalman filter for center, scale, rotation and their velocities. A bounded beam retains alternative whole-face transforms. Reacquisition always has a fresh global CNN search. Appearance similarity alone cannot override a spatially incompatible track while continuity remains informative. This is one seed-selected object with alternative hypotheses, not a full multi-object tracker or a global assignment solver. Its affine pose estimate is not general 3D pose. Indistinguishable overlaps remain a benchmark ambiguity.
- `matching.py`: one target CNN encode per session/frame; global top-16 fallback plus three local candidates for each face hypothesis. Root descriptors remain immutable. Scores, global/conditional margins, reciprocal cycle and entropy bind to the returned float32 coordinate. A secondary peak needs a competitor excluded from the face/semantic context, sufficient conditional evidence and the unchanged image/cycle thresholds. Conditional entropy uses the size of its actual support. The gate does not hardcode peak rank.
- `contours.py`: local eye/lip axes, seed arc-length, discrete tangent/curvature, opening and upper/lower compatibility. Near-closed seed geometry cannot determine later eyelid side. Coincident closed eyelid/lip coordinates are allowed. Tangent/curvature are diagnostics; compatibility uses along-axis position and side. This is a bounded semantic prior, **not** B-spline/Hermite fitting, image-driven contour optimization or a temporal blink-state model. Eyebrow/nose remain face-conditioned slots. Slot choices share one face transform but are not a joint 50-slot optimization.
- `session.py`: select one whole-face hypothesis before recovering slots. M2-valid values remain exact, but they do not enter fitting or image-reference memory. All recovered slots have machine provenance, unknown visibility and no automatic Apply. V2.1 landmark state is reused, with each recovery revalidated on the next actual frame. No adaptive machine-reference promotion is enabled before the association/candidate prerequisite passes.
- `training.py`: continue V3.1 weights on all valid-input families using localization, explicit cross-face negatives (all semantic IDs), same-face wrong-semantic negatives, competing peaks and occlusion suppression. No GT enters the session or matcher. Temporal/learned-contour losses and new GNN/GRU trials are deferred if the prerequisites fail.
- `evaluation.py`: score any-semantic wrong-face matches and operational face-region assignments, accepted-proposal conditional rates, episodes, association switches/fragmentation, overlap ambiguity, per-eye/lip semantic swaps, actual consecutive recovery runs, reloss, drift and delay. Counts are synthetic operational metrics, not independently annotated human identity evidence.

Face selection precedes **accepting** recovered landmarks, but its proposal bootstrap still uses global sparse CNN correspondences. There is no independently validated face-instance detector or segmentation. Group-coherent fitting and separate candidate lists do not prove that all bootstrap correspondences came from one physical face during overlap. The beam stores alternative transforms around a shared motion filter, rather than separate trajectory posteriors. These are unresolved Phase A limitations; a positive unit test for widely separated faces is not evidence that crossing identity is solved.

Nine fresh-session ablations use the same dev fixture: M2; frozen V3 CNN; frozen V3.1 CNN; V3.1 geometry+GRU; V3.2 association; frozen face-conditioned CNN; trained face-conditioned CNN; frozen semantic geometry; full trained V3.2. The CNN-only controls use the V3.1 exact-coordinate gate with their respective frozen weights, so their numbers must not be relabeled as replay of the original V3 policy. V3.1 geometry+GRU uses its original V3 image model and GRU asset, as in that frozen experiment. Per-ID/per-group localization and common-support error accompany raw/global, correct-face, semantic and safe candidate oracles. Oracles describe existence, not achievable recovery; no scoring target is fed back to inference.

These are broad pipeline comparisons, not all single-switch causal ablations. The new batched matcher uses a radial subpixel neighborhood (`distance² <= 8` original pixels), whereas the old matcher uses a 3×3 feature-cell neighborhood. Association-only also searches its face-compatible global candidates rather than only the old top-ranked proposal. Conditioned versus IdentityCNN and Semantic versus Full use the same new matcher with different frozen/trained weights. Report each difference; do not attribute every delta to the motion filter alone.

Research eligibility here is conservative visibility-based eligibility with a 5px localization threshold. A partially covered alpha-boundary point is ineligible too. This does **not** replace the official BP1 annotation evaluator, where known Occluded coordinates can be eligible and have their separately approved tolerance. Synthetic negative false accepts and the independent any-face proximity audit are reported separately; no DMD accuracy or annotation acceptance is inferred.

## Commands

Use the already installed Python/PyTorch and Node toolchain. The two frozen parent assets must remain local with their original `report.json` checksums. Set `CUBLAS_WORKSPACE_CONFIG=:4096:8` before deterministic CUDA work.

```powershell
python -m research.tracking.vf50_stgr_v32 register .local/vf50-stgr-v32-r1-registered
python -m research.tracking.vf50_stgr_v32 generate .local/vf50-stgr-v32-r1-registered --split train
python -m research.tracking.vf50_stgr_v32 generate .local/vf50-stgr-v32-r1-registered --split dev
python -m research.tracking.vf50_stgr_v32 train .local/vf50-stgr-v32-r1-registered
python -m research.tracking.vf50_stgr_v32 benchmark .local/vf50-stgr-v32-r1-registered
python -m unittest discover -s research/tracking/vf50_stgr_v32/tests -v
```

Fresh output directories are required. Do not run these against a consumed ledger. Private pixels, coordinates, proposals, weights and logs live under ignored `.local/`; only aggregate evidence/source checksums belong in Git. Runtime measures serial raw pixels → Node bridge (also M0/M1/serialization) → Python research on CPU/CUDA. Its research percentiles exclude the bridge and are not browser or human annotation latency. Chrome/Edge port, DMD evaluation and pilot require their quality/protocol/permission prerequisites.

The complete local regression matrix is reproducible without the private controller:

```powershell
npm test
$vf32ResearchTests = (Get-ChildItem -LiteralPath research/tracking -Filter '*.test.mjs').FullName
node --test --test-concurrency=2 @vf32ResearchTests
node --test research/tracking/vf50_stgr_v2/runtime/reference.test.mjs research/tracking/vf50_stgr_v21/runtime/kernel.test.mjs
foreach ($vf32Suite in @('vf50_stgr','vf50_stgr_v2','vf50_stgr_v21','vf50_stgr_v3','vf50_stgr_v31','vf50_stgr_v32')) {
  python -m unittest discover -s "research/tracking/$vf32Suite/tests" -v
}
python scripts/check_scope.py --layout
git diff --check
git diff --cached --check
python scripts/check_scope.py --base origin/main --head HEAD --branch tracking/VF-046-optical-flow
```
