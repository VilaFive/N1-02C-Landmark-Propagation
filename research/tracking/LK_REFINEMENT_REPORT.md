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

This is an isolated single-step patch study on two synthetic seeds. It does not establish sequence-level or real-face behavior. The affine normalization remains an offline research option; do not enable it in M1/M2 defaults until a locked test-seed run and further low-variance/noise validation support it. The held-out seeds remain unopened. Result and protocol checksums are in `LK_REFINEMENT_CHECKSUMS.sha256`.
