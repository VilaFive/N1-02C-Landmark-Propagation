# VF50-STGR local research

**IMPLEMENTED / TRAINED / MEASURED / RESEARCH_ONLY.** Selected `R2-window32`, 5,428 parameters; internal locked synthetic decision `RESEARCH_GATE_PASS`. Production is not approved. No DMD or external model weights were used.

Start with [results](EXPERIMENT_RESULTS.vi.md), [reproduction](REPRODUCIBILITY.md), [model card](MODEL_CARD.md) and [integration guide](INTEGRATION_GUIDE.vi.md). [Training/accuracy plots](reports/accuracy-training.svg), [ablation/runtime](reports/ablation-runtime.svg), [recovery analysis](reports/recovery-analysis.svg), [calibration](reports/calibration.svg) are generated from real output.

Source is offline Python/PyTorch plus the existing TypeScript M2 through `track_fixture.mjs`. Browser demo uses actual exported neural inference on precomputed causal features. It is not live CVAT recovery.

Approval source: the user, Quang, reports an offline discussion and agreement with Lead PHai237. This is not a GitHub approval, independent review or model acceptance. The user explicitly requested work on the existing tracking branch, preserving its divergence. No worktree is used for this implementation.
