# Dataset card

Only original locally generated synthetic data: 50 sequences × 24 frames = 1200 rendered RGBA frames, 256×192, original pixel coordinates, 50 BP1 IDs. Split counts: `{"train": 20, "dev": 10, "calibration": 10, "locked": 10}`. Ten procedural families cover translation, rotation/scale, expression/nonrigid motion, reversal, low texture, illumination, Gaussian/motion blur, occlusion/reappearance, repeated texture and bounds. Real M1/M2 run on every video; M2 stays absorbing after loss.

An auxiliary train-only dataset demonstrates single/group/contiguous-time/structured masks, coordinate noise and neighbor corruption; source seed is preserved. Dev/calibration/locked bytes remain unchanged. Its full-model training is reported separately and was not substituted after locked evaluation.

Manifest records generator/features/geometry hashes, seed identities, pixel/array/event checksums and effective tracker config/hash. Loader verifies array integrity and prevents path escape/split leakage. Pixels and model artifacts remain ignored/local. No DMD, human biometrics, real annotation, evaluation gold, external assets or downloaded weights.

Domain gap is substantial: one canonical face construction with identity jitter and artificial landmark texture, short24-frame sequences, no real subject/session distribution, photorealistic skin/hair, real head-pose geometry, identity association or label QC. These are engineering fixtures; synthetic identities are not human-subject independence.
