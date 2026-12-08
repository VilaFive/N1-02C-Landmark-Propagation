# Q7 P3 profiling and stress results

## Protocol and output

Evidence class: **synthetic-dev-only**. The locked protocol ran 6 cases × 2 methods with 2 warmups and 6 measured repeats per pair, 50 landmarks, cache off. It covered 256×192 textured motion, odd 257×193 dimensions, 512×384 frames, low texture, a repeated checker pattern, and border motion. The source was `96fd1a63ce87334c96dea450cb0c13056a0cb110`; Node was v22.17.1 on Windows x64, Intel Core i5-12500H, 16 logical CPUs. Protocol SHA-256: `4c4591a935ae411083b50e52d41d63ffc2b47df4ac0e5dd43a35a723ccfd22b1`.

The measured artifacts are `stage_latency.csv`, `stress_test_results.csv`, `resource_usage.csv`, and `pareto_frontier.csv`. `P3_Q7_PROFILE_CHECKSUMS.sha256` seals these files. All 72 measured runs produced deterministic predictions and left both input buffers unchanged. Stage durations reconciled with tracker wall time in every row. The scheduler was not given an injected wait/yield policy for this single-step profile; measured wall time includes the ordinary tracker call. The two historical Node profile runs in private temp folders were not used as P3 evidence.

## Stress outcomes

| Case | Size | M1 coverage | M2 coverage | M1 median / p95 ms | M2 median / p95 ms | Observation |
|---|---:|---:|---:|---:|---:|---|
| Medium textured | 256×192 | 84% | 84% | 227.01 / 274.32 | 203.71 / 237.23 | Same error/coverage on this sample |
| Odd dimensions | 257×193 | 84% | 84% | 246.93 / 263.28 | 232.40 / 271.98 | No buffer or determinism failure |
| Large frame | 512×384 | 56% | 56% | 196.05 / 263.87 | 181.16 / 225.42 | Coverage fell with this transform |
| Low texture | 160×120 | 0% | 0% | 1367.28 / 1451.33 | 1279.21 / 1563.05 | All points rejected; NME is N/A |
| Repeated pattern | 256×192 | 48% | 0% | 4425.15 / 4587.16 | 4283.10 / 4394.99 | M2 rejected all points; both paths were expensive |
| Border motion | 256×192 | 84% | 84% | 193.35 / 243.97 | 208.53 / 240.86 | Same error/coverage on this sample |

P95 uses nearest rank, which is the maximum of six measured repeats. Timing varies between runs on this shared machine; these values are limited to the stated synthetic cases and must not be read as browser or DMD latency. The Pareto CSV includes separate NME/runtime and coverage/runtime flags. An unsupported null NME is excluded from the NME frontier rather than treated as zero.

## Stage and resource limits

The existing opt-in stage sink separates input validation, RGBA-to-gray conversion, Gaussian pyramid creation, coarse search, forward LK, and output validation. `stage_latency.csv` records those available counters plus the reconciled unattributed remainder. The current instrumentation does **not** time gradient calculation, bilinear interpolation, patch allocation, backward LK, forward-backward validation, output normalization, or reference selection as independent stages. It does not sample process CPU or memory high-water marks; `resource_usage.csv` records before/after CPU usage and RSS/heap/array-buffer measurements for each repeat. This is not a multi-sequence memory-growth test.

Q4's independent 120-frame baseline is in `P3_HELDOUT120_REPORT.md`; its per-step runtime and one-pass resource samples do not establish long-run memory stability. Existing tracking regressions cover cancellation, invalid values/identity, odd and border inputs, low texture, repeated patterns, determinism, and buffer integrity. The new Q7 stress grid is a small one-step development profile, not exhaustive stress certification.

## Pareto interpretation and next work

No new candidate was selected. In several cases M1 and M2 had identical score/coverage, so small timing differences do not establish an algorithmic win. Low-texture and repeated-pattern cases demonstrate failure/quality trade-offs; they do not justify disabling safety checks. Pyramid reuse stays opt-in.

Remaining Q7 limits are per-stage instrumentation for the unmeasured internals, repeated multi-sequence memory growth, and separate reference-strategy cost. No DMD data, predictions, or gold were accessed for these measurements.
