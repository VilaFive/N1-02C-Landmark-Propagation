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

The existing opt-in stage sink separates input validation, RGBA-to-gray conversion, Gaussian pyramid creation, coarse search, forward LK, backward LK, forward-backward consistency checking, and output validation. `stage_latency.csv` records those available counters plus the reconciled unattributed remainder. The current instrumentation does **not** time gradient calculation, bilinear interpolation, patch allocation, output normalization as a distinct operation, or reference selection as independent stages. It does not sample process CPU or memory high-water marks; `resource_usage.csv` records before/after CPU usage and RSS/heap/array-buffer measurements for each repeat. This is not a multi-sequence memory-growth test.

Q4's independent 120-frame baseline is in `P3_HELDOUT120_REPORT.md`; its per-step runtime and one-pass resource samples do not establish long-run memory stability. Existing tracking regressions cover cancellation, invalid values/identity, odd and border inputs, low texture, repeated patterns, determinism, and buffer integrity. The Q7 stress grid remains a small one-step development profile, not exhaustive stress certification.

## Long-sequence memory follow-up

The separate preregistered `Q7-MEMORY-SYNTH-LONG-02` run used one 120-frame warmup and four measured 120-frame sequences (476 measured tracking steps) in one Node v22.17.1 process on Windows x64. It used M1 with pyramid reuse disabled, 128×96 synthetic frames, one explicit GC before baseline, after warmup and after each measured sequence, and no per-frame forced GC. The four sequence runtimes were 21.67–21.96 s. Post-release/GC RSS was 74.36–78.50 MiB; heap used was 5.77–5.94 MiB; external memory was 4.00–8.40 MiB; array buffers were 1.26–5.50 MiB. RSS and heap did not rise monotonically across all four samples; external and array-buffer retention varied between sequences. This one-process synthetic observation does not certify leak absence or predict DMD/browser behavior.

Full frame-level samples are in `q7-memory-long-growth-results.json` (SHA-256 `26ac4fef1d02221eb96d29b1949e329796e7399ba1968aeab2a804dd5041a8ea`); the preregistered protocol is `P3_Q7_MEMORY_LONG_PROTOCOL.json` (SHA-256 `55ec06f18280543ee947e38adb0fb425f413b010290822e0fdde24552db59881`). `P3_Q7_MEMORY_LONG_CHECKSUMS.sha256` records both hashes. The run used source HEAD `ea5aa7c1a90cc72d993dee897d9bf43396b5ffb1` and runner SHA-256 `5db8377dfadad467d8bab9ace6cafd87c005989365022503de657a5b9f5f1aab`.

## Pareto interpretation and next work

No new candidate was selected. In several cases M1 and M2 had identical score/coverage, so small timing differences do not establish an algorithmic win. Low-texture and repeated-pattern cases demonstrate failure/quality trade-offs; they do not justify disabling safety checks. Pyramid reuse stays opt-in.

Remaining Q7 limits are per-stage instrumentation for the unmeasured internals, additional-process/host memory replication, and separate reference-strategy cost. No DMD data, predictions, or gold were accessed for these measurements.

## Checkpoint update — 08/12/2026

Q6 now has a manifest execution CLI and five-sequence synthetic freeze acceptance plus post-preflight fault-injection coverage; this does not add Q7 stage measurements. Backward-LK, forward-backward validation and output validation were already separately timed by the stage sink; gradient calculation, bilinear interpolation, patch allocation, output normalization as a distinct stage, and reference selection still lack separate timings. The long-memory artifact above remains unchanged and was not rerun. Do not infer missing stage costs from the unattributed remainder.

### Detailed timing implementation checkpoint

Opt-in stage collection now separates LK patch allocation, exclusive gradient work, sampled bilinear interpolation estimate, exclusive residual calculation, and the remaining forward/backward LK work. The bilinear timer samples every 32nd interpolation call; because timer quantization can overestimate a very short call, its estimate is capped to the enclosing gradient/residual region. The exclusive counters subtract the capped estimate so nested timings are not summed twice. Existing backward LK, FB validation and output validation counters remain. Prediction parity is asserted with the stage sink on and off in the tracking regression. The first profile run exposed estimate overflow and was discarded before reporting; the corrected protocol now records the cap and will be rerun from a committed checkpoint. Pairwise StepTracker has no reference-selection or output-normalization operation, so those are not assigned fabricated timing values; reference-strategy timing remains outstanding.
