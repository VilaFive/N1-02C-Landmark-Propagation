# LK refinement research report — 2026-12-08

## Preregistered study

Protocol: `LK_REFINEMENT_PROTOCOL.json` (SHA-256 `7cef71d0bb313eb26d18908c09c3c2da30f8b9f73059eb57ef5b4ec34c0b42f4`). Source: `534cabfc4db418662145b193f053635238b01f22`; Node v22.17.1; two synthetic development seeds (46601, 46607); 50 VF50 points per seed; 256×192; one 1.0/0.35 px translation pair per case. Test seeds 46613/46619 stayed untouched. The direct LK runner does not use ground truth for initialization and does not change M1/M2 configurations.

The study compared default LK, a bounded 0.75 update damping factor, local affine gain/bias normalization, and their combination across clean, brightness-offset, gain/contrast/offset, and noise (σ=5) cases. Selection required at least 10% lower mean pixel error in both illumination cases, no more than 0.01 absolute coverage loss in controls, clean/noise mean-error increase no more than 0.01 px, no gross-error increase, and runtime ratio no more than 1.25 in every case.

| Seed | Case | Baseline coverage / mean error px | Affine normalized coverage / mean error px | NME-relative pixel-error change | Runtime ratio | Gross errors baseline → normalized |
|---:|---|---:|---:|---:|---:|---:|
| 46601 | Clean | 100% / 0.0240 | 100% / 0.0321 | +33.8% | 1.23× | 0 → 0 |
| 46601 | Brightness | 24% / 8.5249 | 100% / 0.0322 | −99.6% | 0.20× | 5 → 0 |
| 46601 | Gain/contrast | 10% / 3.1723 | 100% / 0.1011 | −96.8% | 0.43× | 1 → 0 |
| 46601 | Noise | 100% / 0.0743 | 100% / 0.0835 | +12.3% | 1.08× | 0 → 0 |
| 46607 | Clean | 100% / 0.0246 | 100% / 0.0322 | +31.2% | 1.08× | 0 → 0 |
| 46607 | Brightness | 28% / 7.9422 | 100% / 0.0322 | −99.6% | 0.32× | 6 → 0 |
| 46607 | Gain/contrast | 4% / 11.2617 | 100% / 0.0893 | −99.2% | 0.35× | 1 → 0 |
| 46607 | Noise | 100% / 0.0787 | 100% / 0.0798 | +1.5% | 1.04× | 0 → 0 |

Affine gain/bias normalization passed the preregistered development gate. It raised coverage to 100% under the two illumination transforms and reduced mean error by 96.8–99.6%. Clean/noise absolute mean-error increases were at most 0.0092 px, below the locked 0.01 px budget; observed clean/noise runtime ratios were 1.04–1.23×. The 0.75 damping control slightly improved clean/noise pixel error but did not recover illumination-case coverage and is not a candidate.

This is an isolated single-step patch study on two synthetic seeds. It does not establish sequence-level or real-face behavior. The affine normalization remains an offline research option; do not enable it in M1/M2 defaults. At this development checkpoint, reserved test seeds 46613/46619 were still unopened. Result and protocol checksums are in `LK_REFINEMENT_CHECKSUMS.sha256`.

## Locked synthetic test verification — 2026-12-08

After both development seeds passed the frozen gate, seeds 46613 and 46619 were run once using unchanged `LK_REFINEMENT_PROTOCOL.json` (SHA-256 `7cef71d0bb313eb26d18908c09c3c2da30f8b9f73059eb57ef5b4ec34c0b42f4`), source checkpoint `534cabfc4db418662145b193f053635238b01f22`, and frozen LK configuration. The test retained all four methods and clean, brightness, gain/contrast, and noise controls. No gate or threshold changed.

| Seed | Case | Baseline → affine coverage | Baseline → affine mean error (px) | Error change | Runtime ratio | Gross errors baseline → affine |
|---:|---|---:|---:|---:|---:|---:|
| 46613 | Clean | 100% → 100% | 0.02404 → 0.03373 | +0.00969 px | 1.182× | 0 → 0 |
| 46613 | Brightness | 40% → 100% | 5.54341 → 0.03486 | −99.37% | 0.211× | 9 → 0 |
| 46613 | Gain/contrast | 10% → 100% | 34.02601 → 0.16251 | −99.52% | 0.289× | 3 → 0 |
| 46613 | Noise | 100% → 100% | 0.08325 → 0.09252 | +0.00927 px | 1.091× | 0 → 0 |
| 46619 | Clean | 100% → 100% | 0.02355 → 0.03396 | +0.01041 px | 0.973× | 0 → 0 |
| 46619 | Brightness | 22% → 100% | 5.45777 → 0.03401 | −99.38% | 0.340× | 5 → 0 |
| 46619 | Gain/contrast | 12% → 100% | 26.29471 → 0.11745 | −99.55% | 0.374× | 4 → 0 |
| 46619 | Noise | 100% → 100% | 0.08815 → 0.08860 | +0.00045 px | 1.132× | 0 → 0 |

Illumination cases improved on both test seeds, coverage did not fall, gross errors did not increase, and runtime stayed within budget. The candidate failed the locked gate because clean-control error increased by 0.01041 px on seed 46619, exceeding the 0.01 px limit. Status: `DEV_GATE_PASS`; `SYNTHETIC_TEST_FAIL`; no research candidate selected and no default changed. This is a single-step LK result, not full-sequence M1/M2 evidence. The immutable test result is `lk-refinement-test-results-20261208.json`; checksums are in `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256`.
