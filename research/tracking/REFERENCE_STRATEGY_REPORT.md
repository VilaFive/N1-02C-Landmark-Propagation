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

## Corrected Adaptive Reference V2 development study — 2026-12-08

The preregistered protocol is `REFERENCE_STRATEGY_V2_PROTOCOL.json` (SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`). The final locked run used source `f4654e363dd175964f88b8cb6901f477b4ddfe66`, Node v22.17.1, two new 120-frame synthetic development sequences (seeds 46501 and 46507), 256×192 images, and the same M2 config (`d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6`). The image fixture applies the preregistered acceleration and reversal schedule; a regression test verifies frame 1 pixels differ from the seed. Strategies are consecutive M2, fixed-seed reference, and adaptive V2 with maximum anchor age 8 and same-step consecutive fallback for active point slots rejected by the anchor.

| Seed | Strategy | Coverage | Common-support NME | PCK@5 | Gross >5 px | First / carried losses | Anchor switches / max age | Fallback slots | Median runtime ms |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 46501 | Consecutive M2 | 100.00% | 0.3225% | 100.00% | 0 | 0 / 0 | 0 / 1 | 0 | 221.11 |
| 46501 | Fixed seed | 72.12% | 0.1695% | 72.12% | 0 | 24 / 1,635 | 0 / 119 | 0 | 136.80 |
| 46501 | Adaptive V2 | 100.00% | 0.1789% | 100.00% | 0 | 0 / 0 | 14 / 8 | 6 | 214.64 |
| 46507 | Consecutive M2 | 100.00% | 0.2903% | 100.00% | 0 | 0 / 0 | 0 / 1 | 0 | 218.20 |
| 46507 | Fixed seed | 63.71% | 3.9039% | 63.08% | 38 | 33 / 2,126 | 0 / 119 | 0 | 120.23 |
| 46507 | Adaptive V2 | 100.00% | 0.1861% | 100.00% | 0 | 0 / 0 | 14 / 8 | 7 | 218.95 |

The 5,950 common eligible slots per seed gave an adaptive common-support NME reduction of 44.52% and 35.88% versus consecutive M2. Coverage and PCK did not fall; gross errors did not increase; median runtime ratios were 0.971× and 1.003×. The adaptive strategy met the preregistered development gates on both seeds. Fixed-seed reference demonstrates the stale-reference capture/coverage risk, especially on seed 46507.

The 2026-12-08 result above is a synthetic development gate only; at that checkpoint test seeds 46513 and 46519 were still unopened. It did not promote an algorithm for product use, change M1/M2 defaults, validate real faces, or establish DMD accuracy. The checksummed result is `reference-strategy-v2-dev-results-20261208.json`.

## Locked synthetic test verification — 2026-12-08

After both V2 development seeds passed the locked gate, test seeds 46513 and 46519 were run once using the unchanged `REFERENCE_STRATEGY_V2_PROTOCOL.json` (SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`), V2 policy checkpoint `f4654e363dd175964f88b8cb6901f477b4ddfe66`, and M2 config hash `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6`. Execution used Node v22.17.1 at report HEAD `e17972ee4b5c0be169b5f2ac2f9f19a8eeac03ff`, which includes a later opt-in LK research API change in `image.ts`. The run used the unchanged M2 default path (`photometricMode=none`, `dampingFactor=1`); the result records this execution HEAD and the unchanged effective M2 config hash. No thresholds or algorithm settings were adjusted.

| Test seed | Coverage / PCK@5 | Common-support NME, consecutive → V2 | Relative NME change | Pixel error mean / median / p95 | Gross >5 px | First / carried loss | Max anchor age / fallback points | Median / p95 runtime ms |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 46513 | 100% / 100% | 0.2840% → 0.1670% | −41.21% | 0.01781 / 0.01515 / 0.04208 px | 0 | 0 / 0 | 8 / 6 | 339.55 / 493.68 |
| 46519 | 100% / 100% | 0.3310% → 0.1818% | −45.07% | 0.01940 / 0.01691 / 0.04405 px | 0 | 0 / 0 | 8 / 6 | 267.80 / 349.51 |

The frozen gate passed on both test seeds: coverage did not fall, common-support NME improved by at least 10%, gross errors did not increase, and median runtime stayed within 1.25×. At offsets 1/10/30/60/90/119, V2 common-support mean pixel drift was 0.0230/0.0175/0.0173/0.0199/0.0201/0.0223 px for seed 46513 and 0.0248/0.0159/0.0197/0.0225/0.0221/0.0227 px for seed 46519. These values are synthetic and specific to the preregistered acceleration/reversal motion family. Status: `DEV_GATE_PASS`; `SYNTHETIC_TEST_PASS`; research evidence only. Product approval and real-data evaluation remain pending.

The immutable result is `reference-strategy-v2-test-results-20261208.json`; `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256` records its checksum. It does not change M1/M2 defaults or establish DMD or real-face accuracy.

## Independent V2 generalization development check — 2026-12-09

Because the locked synthetic test passed, a separate protocol was frozen before its run: `REFERENCE_V2_GENERALIZATION_PROTOCOL.json` (SHA-256 `ecc3f604bf70251323a0bc3316562989770256fbd8f670057b9914e56afbff21`). It uses new dev seeds 46701/46707 and separately reserved test seeds 46713/46719, four challenges (in-plane rotation, localized deformation, persistent partial occlusion, and independent-texture anchor mismatch), 60 frames, and the same M2 config and candidate policy. The dev-only gate failed, so the reserved test seeds remain unopened.

| Challenge | Seed 46701: coverage delta / NME change / runtime ratio | Seed 46707: coverage delta / NME change / runtime ratio | Finding |
|---|---:|---:|---|
| Rotation | 0.00 pp / −0.91% / 1.040× | 0.00 pp / −2.54% / 0.976× | NME gain below 10% gate |
| Localized deformation | 0.00 pp / −0.13% / 0.977× | 0.00 pp / −0.09% / 1.061× | NME gain below 10% gate |
| Persistent occlusion | +0.60 pp / −0.74% / 1.311× | 0.00 pp / −0.12% / 1.226× | NME gate failed; seed 46701 also exceeded runtime budget |
| Anchor texture mismatch | 0.00 pp / −0.02% / 1.072× | 0.00 pp / +0.01% / 0.989× | No meaningful NME gain |

Status: `GENERALIZATION_DEV_GATE_FAIL`; no generalization test run, no tuning on these results, and seeds 46713/46719 remain untouched. The exploratory dev artifact is `reference-v2-generalization-dev-results-20261209.json`. This negative result limits V2 evidence to the preregistered acceleration/reversal family and does not invalidate or broaden the original locked test result. No product candidate is approved; defaults remain unchanged.
