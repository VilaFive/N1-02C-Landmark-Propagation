# P3 accuracy research report

## Evidence and method

All new measurements here are synthetic. The fixture renderer produces transformed VF50-proxy images and an independent scorer reads the generated target coordinates only after tracking. The normalizer is the preregistered distance between eye-corner midpoints (IDs 14/18 and 22/26). Coverage, unconditional PCK, conditional PCK and common support use the denominators documented in `P3_EXPERIMENT_PROTOCOL.md`. These measurements do not estimate DMD performance or annotator effort.

## Development selection

The corrected R3 dev run contains 318 method runs over 17 one-factor experiments. No factor met all frozen gates. In particular, window 31 raised coverage but did not achieve the 5% NME gain and exceeded the runtime budget; window 15 worsened common-support NME; level 4 cost more runtime without a quality gain; disabling fallback lost coverage/PCK. The candidate list is therefore empty. M1/M2 remain the selected baseline, with defaults unchanged. No unsubstantiated combined candidate was created.

## Held-out baseline verification

The baseline configuration and source were frozen before opening test seeds 91003, 91009 and 91019. The pairwise run covered seven held-out cases (three easy, two medium, two hard) and 1,050 eligible slots per method. Results were run once and cannot be used for tuning.

| Method | Coverage | Pixel mean (px) | Median (px) | P95 (px) | Micro NME | PCK@5 | Runtime median (ms) | Runtime p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M0 | 100.0% | 4.199 | 0.405 | 14.866 | 18.42% | 66.57% | 0.072 | 0.255 |
| M1 | 71.05% | 0.350 | 0.055 | 2.051 | 1.46% | 70.29% | 236.4 | 5991.7 |
| M2 | 65.14% | 0.117 | 0.040 | 0.335 | 0.43% | 65.14% | 314.8 | 5854.4 |

Easy/medium coverage stayed 100% for M1 and at least 99.67% for M2. Hard-case coverage was 32.44% for M1 and 18.89% for M2, compared with M0's 100% proposal coverage. M0's full coverage includes substantial errors, so coverage alone is not accuracy. M2 has lower error on its proposed points but rejects more eligible hard points. This is a synthetic Pareto trade-off, not a universal method ranking.

The measured runtime p95 is highly variable and far above the median on this shared runtime. Treat these as one-machine wall-clock observations, not production latency. Common-support comparisons are retained per fixture and seed in the JSON summary; method-level NME values above are not common-support values.

## Limits and remaining work

The separate baseline-only held-out 120-frame schedule is recorded in `P3_HELDOUT120_REPORT.md`; it measures temporal drift for M0/M1/M2 and does not verify a candidate because none was selected. Pairwise and long-sequence checkpoints remain distinct. There is no region-specific held-out score. Q5 reference-strategy experiments and manifest-driven R02 execution are separate tasks; R02 remains blocked until the authorized reviewed-seed handoff arrives. Synthetic fixtures are approximations, not a complete 3D face or head-turn model.

## Reproduction and artifacts

Run `npm run build`, then:

```powershell
node research/tracking/run-p3-heldout-baseline.mjs <private-output-directory>
```

The runner refuses to proceed if the frozen source/protocol/manifest has changed, if a candidate was selected, or if the output already exists. The dev result tables, held-out summary, per-fixture results, protocol, split manifests and pre-test freeze are in this directory. Raw private DMD results are excluded.
