# Q5 reference strategy research

## Interface and contract boundary

The offline-only `trackReferencePairForResearch` accepts an explicitly identified reference image/frame and a later target. It checks matching reference/image identity, sequence identity, increasing frame index, dimensions, VF50 IDs and point states. It preserves the true anchor and target indices. The existing `PairwiseTracker` and `StepTracker` adjacent-frame APIs remain unchanged; ordinary pair tracking still rejects a non-adjacent pair. Lost points are kept null and cannot be reacquired by an automatic reference switch. This API is not integrated into the product.

## Preregistered development experiment

Protocol: `REFERENCE_STRATEGY_EXPERIMENT_PROTOCOL.json`. Source: `b06fbd7d77f376cbefb1a0c70b712ba1c7ff1aba`. Synthetic-only: two new 60-frame 256×192 sequences, seeds 46401 and 46407, gradual translation `(1.0, 0.35)` px/frame, identical M2 numerical config, cache off. The adaptive policy switched after anchor age ≥8 frames only when current proposal coverage was ≥80% and median finite FB error was ≤0.75 px. It switched five times per sequence; maximum observed anchor age was 19 frames.

| Seed | Strategy | Coverage | Mean pixel error on proposals | PCK@5 | Gross >5 px | First / carried loss events | Final frame coverage | Final frame error px | Median / p95 runtime ms |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 46401 | Consecutive | 98.58% | 0.02888 | 98.58% | 0 | 6 / 36 | 88% | 0.03114 | 306.53 / 543.56 |
| 46401 | Fixed seed | 63.36% | 1.53613 | 61.73% | 48 | 49 / 1,032 | 2% | 51.2943 | 236.78 / 284.79 |
| 46401 | Adaptive keyframe | 88.41% | 0.02122 | 88.41% | 0 | 21 / 321 | 58% | 0.02289 | 261.30 / 288.05 |
| 46407 | Consecutive | 96.41% | 0.03470 | 96.41% | 0 | 7 / 99 | 86% | 0.04721 | 295.96 / 548.55 |
| 46407 | Fixed seed | 64.17% | 1.15786 | 62.81% | 40 | 48 / 1,009 | 4% | 53.3125 | 229.06 / 274.96 |
| 46407 | Adaptive keyframe | 88.27% | 0.02358 | 88.27% | 0 | 21 / 325 | 58% | 0.02951 | 278.82 / 311.66 |

Final-frame common support between consecutive and adaptive was 29 IDs per seed. On that support, final mean error changed `0.02842 → 0.02289 px` (−19.5%) and `0.04681 → 0.02951 px` (−36.9%). Across all common-supported eligible slots through the sequence, mean error changed `0.02716 → 0.02122 px` and `0.03455 → 0.02358 px` respectively.

A secondary NME summary was computed after the frozen pixel-error selection, using the synthetic seed eye-corner-midpoint distance (10.667 px) as normalizer. On final common support, NME changed `0.2664% → 0.2146%` and `0.4389% → 0.2767%`; across temporal common support it changed `0.2546% → 0.1990%` and `0.3240% → 0.2211%`. These descriptive NME calculations did not affect candidate selection. The supplement is `reference-strategy-nme-secondary.json`.

## Decision and limitations

The adaptive policy is **not selected**: overall coverage fell by 10.17 and 8.14 percentage points against consecutive M2, outside the predeclared 1 pp budget. It reduced error among common proposals and had no >5 px gross proposals in these fixtures, but first/carried losses were higher. The fixed seed strategy performed poorly as anchor age increased and produced gross errors. These results do not support replacing consecutive M2.

The untouched seed 46413 was not run because no candidate passed the dev gates. There was one sequence per policy per seed, only gradual 2D translation, and no DMD or real-face evidence. The artifact `reference-strategy-dev-results.json` contains per-frame scores, loss counts, anchor switches, point errors, effective-config hash `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6`, and source provenance (SHA-256 `6b6e4c88564405992c4301d03192e578d2a972c6dfa688ce58f94804207ca411`). The post-hoc NME supplement has SHA-256 `a7c93d970895f48903eec4e01dee78122725aaa2024626f45c0b52c786b30fbb`. Both are synthetic and neither is a frozen production candidate.
