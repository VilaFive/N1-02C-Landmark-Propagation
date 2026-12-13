# VF50-STGR V3.1 — isolated image/geometry research

Python/PyTorch synthetic-only; production M2, V1/V2/V2.1/V3 and their evidence are preserved. No native writer, Apply, Save or holdout API. Independent annotation acceptance and human pilot are separate requirements. The 100%/99% goals are research targets, never test results.

`diagnosis.py` reads only the previously permitted V3 calibration evidence, replays the exact frozen CNN and compares raw/final coordinates and the top-16 alternatives. Its per-case records remain private. Neither calibration cases nor their targets enter V3.1 training, threshold selection or the fresh development split.

`ExactMatcher` keeps the existing CNN and full-image top-16 search. Geometry never restricts that search. `ResearchSession` reuses robust similarity/affine, bounded local anatomical offsets and V2.1 persistent per-ID memory. Each proposed adjustment is scored again directly at its final image coordinate, including similarity, reciprocal correspondence and a competing-peak margin. A failed image check causes abstention. An alternative displacement supported by multiple semantic queries triggers an image ambiguity warning; metadata identity alone never passes that test. This is a duplicate detector, **not complete driver identity verification**.

The geometry variant can use image-verified anchors after full M2 loss. Machine recovery stays a machine hypothesis: no adaptive machine-reference promotion, no human seed creation. Every subsequent frame requires the immutable root image again. Native IDs and seed Outside block proposals; production M2-valid coordinates retain exact array equality. Shadow QC only warns. The seven anatomical groups may contain coincident legitimate eye/lip points; there is no blanket duplicate-coordinate rejection.

`CandidateFusion` reuses the existing `GraphEncoder` and causal `TemporalEncoder`/GRU, with new CNN candidate features and learned semantic embeddings. Inputs include top-four coordinates, correlation scores/margins, entropy, reciprocal error, geometry discrepancy, neighbor reliability and recovery/motion history. It ranks four candidates plus rejection; it does not apply a learned residual. It is trained on a single train-policy trace distribution, which can differ from its own rollout. Local contour alignment, general 3D shape fitting, adaptive multi-reference embeddings and learned residual correction are not implemented.

The fresh protocol permits one development slot, one CNN hard-negative continuation (≤200 steps/90 seconds) and three fusion trials (≤180 steps/30 seconds each). Exclusive ledger slots consume failed attempts too. Source/protocol/import closure hashes must match registration before each stage. No numerical source edits after registration. Development compares the frozen V3 session, CNN-only, hard-negative CNN, CNN+geometry, +GNN, +GRU and full GNN/GRU. Selection requires no loss of precision, recall or localization on the same support; ties keep V3. A higher oracle alone does not promote a model.

Twelve new dev sequences include expression, occlusion, full loss, 600-frame pose and all eight registered identity stress families. Two faces are composed from the existing procedural renderer. The reference-mismatch case intentionally violates the trusted-reference assumption; it measures an input-validation risk, not a model's ability to infer the true driver from unverifiable metadata. Overlapping targets within 10 pixels are counted separately as identity ambiguous. The wrong-driver counter uses same-semantic-ID target coordinates on the distractor within 5 pixels and is not a detector/biometric accuracy metric. Every eligible slot remains in the recovery denominator.

Calibration generation requires the selected dev policy to pass quality and all eight identity families; its registration/report/policy hashes are checked again. A failed gate creates a blocked receipt and generates no new calibration. There is no train/dev/locked loader for DMD, gold or R02. These synthetic identities share the renderer and motion families, so seed separation is not domain independence.

Use installed dependencies and a **new ignored run directory** from repo root:

```powershell
$env:CUBLAS_WORKSPACE_CONFIG = ':4096:8'
npm run build
python -m research.tracking.vf50_stgr_v31 register .local/v31-new
python -m research.tracking.vf50_stgr_v31 generate .local/v31-new --split train
python -m research.tracking.vf50_stgr_v31 generate .local/v31-new --split dev
python -m research.tracking.vf50_stgr_v31 cnn-train .local/v31-new
python -m research.tracking.vf50_stgr_v31 fusion-train .local/v31-new
python -m research.tracking.vf50_stgr_v31 benchmark .local/v31-new
python -m research.tracking.vf50_stgr_v31 calibrate .local/v31-new
python -m research.tracking.vf50_stgr_v31 runtime .local/v31-new
python -m unittest discover -s research/tracking/vf50_stgr_v31/tests -v
```

The default `--base` requires the authorized local frozen V3 model/report with its original SHA256. Missing assets fail closed. Source closure depends on the earlier tracking research packages and the production StepTracker bridge; copying this folder alone to main is insufficient. Lead should selectively review the new package plus its declared dependencies, not merge the divergent PR history wholesale.

Registration hashes 108 files: research Python/JavaScript/config, production tracking TypeScript and BP1 topology. This list is not a hash of every compiled import: shared core/index/build inputs come from the pinned repository foundation `65085a9`, verified unchanged by the preservation check and rebuilt with the existing TypeScript toolchain. Reproduction needs that foundation as well as the manifest; arbitrary pre-existing `dist` is insufficient.

CPU/CUDA runtime is serial raw-pixel sequence timing through the actual M2 bridge and research Full variant. The bridge also computes M0/M1; report that overhead. Research p50/p95 excludes M2 and is labeled separately. No browser-model port exists in this package; Python/Node results are never browser or human annotation timing. [PILOT.vi.md](PILOT.vi.md) prepares event logging; CSVs have headers only.
