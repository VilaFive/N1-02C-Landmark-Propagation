# VF50-STGR V2 research

Independent successor to checkpoint `ed0954d`, not a production tracker or CVAT writer. The current calibrated policy abstains because no useful calibration threshold met the registered risk gate. Geometry proposals remain exploratory. See [results](RESULTS.vi.md) and [selective handoff](HANDOFF.vi.md).

Accuracy/runtime evidence is frozen **2.0.0 / `209efa6`**. Current **2.0.1** additionally fixes per-slot human-reference fallback, with Python/JS regression tests. It has not been reevaluated on the locked set. The old freeze intentionally rejects changed source; reproduce the current source only in a new registered run. No old result or model threshold was replaced.

Entry points:

- `geometry.candidates`: G1 similarity, G2 robust affine, G3 seed-relative quadratic deformation, G4 containing barycentric triangles, G5 regularized TPS. Missing or unsafe support yields no candidate.
- `session.RecoveryV2`: immutable M2 input; retry lost slots every frame, bounded temporal hypotheses/keyframes, translation registration when anchors disappear, final-coordinate image validation and shadow M2 audit. Identity tuple is `(sequence, driver, generation, seed_hash, revision)`; correction/cancel/reseed invalidates the session.
- `matching.exact_evidence`: binds exact coordinate, reference, frame and identity. Search peak scores cannot validate a different residual-corrected location.
- `dataset`: markerless procedural anatomy/texture and 3D projections, with actual existing M1/M2. No V1 locked data, real data, external assets or package installation.
- `model`: small candidate MLP, separate validation/localization/uncertainty/visibility supervision. The residual is disabled after failing same-support development localization.
- `experiments`, `evaluate`: bounded generation/collection, conditional candidate ablation, pre-registered selection/calibration/freeze and one internal V2 holdout opening.
- `runtime/`: browser-local G1/G2/temporal/keyframe subset and checksum-verified neural asset. **Not full Python feature/pipeline parity.**
- `pilot.PilotLog`: caller-supplied measured events only. Empty log is NOT_MEASURED; savings require matching scope and independent QC.

All coordinates are original pixels, bounds use the actual grayscale dimensions. Python missing coordinates use paired NaNs internally; demo serialization emits null. Every frame retains 50 semantic slots. Proposal visibility is unknown; native IDs take precedence. No automatic Apply/Save, human approval factory, production registration, dependency/config/CI change or M3/M4 edits.

Use the existing NumPy/PyTorch/Node/TypeScript environment. Run from repository root:

```powershell
npm run build
python -m unittest discover -s research/tracking/vf50_stgr_v2/tests -v
python -m research.tracking.vf50_stgr_v2 register .local/vf50-stgr-v2-new
python -m research.tracking.vf50_stgr_v2 generate .local/vf50-stgr-v2-new --split train
```

Follow the full order in [RESULTS.vi.md](RESULTS.vi.md#tái-lập). Do not reuse an output directory or reopen a locked run. Artifacts are ignored/local; weights are deliberately absent from Git. The frozen V1 comparator additionally needs its exact authorized local checkpoint; its missing FB/coarse diagnostics and legacy bounds/evidence limitations are disclosed. A new integration checkout needs the selective source dependencies in the handoff, not the entire historical tracking branch.

Browser demo generation copies the existing compiled core and runtime into the ignored run. Serve only on localhost. The local environment used here has no CUA Chrome/Edge provider; HTTP/module checks and Node timings do not establish browser UI or browser runtime acceptance.
