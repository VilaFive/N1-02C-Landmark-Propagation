# Conditional photometric normalization V2 — development result

**Status:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; not a selected research or product candidate.

## Frozen experiment

Protocol: `QALT_PHOTOMETRIC_V2_PROTOCOL.json`, SHA-256 `81fb6596143c8928a77fe2cd6ef65b6279d88d8ddeadf716bac52f3d12ddd7f7`.

Executed source: `ac3212b94c8d46baab1efec340a9b160a3d7a754`; Node `v22.17.1`; dimensions `256×192`; two new synthetic dev seeds, `46801` and `46807`; 15 fixture families; M2 used for the baseline, always-on affine comparator, and conditional candidate. Each method received the same generated input and semantic IDs. The execution had three timed repeats after one warmup for each method/case. No DMD, gold, or test seed was read.

The development runner's raw per-point artifact is `qalt-photometric-v2-dev-results-20261209.json` (SHA-256 `96c694fc0356e604cf79702cef6d4edf44b9e5fb2bcf523f9cdbf1b5dbf1b646`). Config hashes were:

| Method | Config SHA-256 |
|---|---|
| Legacy M2 | `88d28584e3c9f4c543e2125b736f3fd50a7d154585449ce8696a7a3ec906b6d7` |
| Always-on affine control | `c3ba47a3752e1492f7b96410f925876760148da10b869170f05afba9e1a89adb` |
| Conditional affine V2 | `7f0f823d9a1e523c3eb9415c613e5a2c46c46ffd15cf7347e9bff39716c70a4e` |

## Results

The candidate strongly improved common-support error on brightness offset, exposure gain, contrast, gradual illumination and the single-step sudden illumination fixtures. Coverage remained below the always-on comparator on each of those families. Clean, noise, blur, motion-only, boundary, occlusion, low-texture, repetitive-texture, and saturated controls had zero activation across both seeds. Inactive results were identical to baseline for points inactive in both forward and backward tracking.

Mixed gain/bias was the blocking illumination family. On seed `46801`, baseline coverage was `2%` and candidate coverage `50%`, but their common support contained only one point and its error did not improve (`87.285 px` for both). On seed `46807`, baseline coverage was `0%`, leaving no common support. The candidate activated for only `29/50` and `23/50` active points on these seeds, so the frozen missed-activation limit also failed. A strong all-proposal error change cannot substitute for the preregistered common-support gate.

| Fixture | Seed 46801: M2 → conditional coverage | Seed 46807: M2 → conditional coverage | Common-support finding |
|---|---:|---:|---|
| Brightness offset | 28% → 92% | 26% → 88% | NME `51.896% → 0.260%`; `26.123% → 0.235%` |
| Exposure gain | 22% → 88% | 18% → 80% | NME `61.186% → 0.250%`; `158.804% → 141.698%` |
| Contrast | 100% → 100% | 100% → 100% | NME `2.631% → 0.619%`; `2.864% → 0.495%` |
| Mixed gain/bias | 2% → 50% | 0% → 38% | One common point on seed 46801, none on 46807; gate fails |
| Gradual illumination | 22% → 84% | 24% → 84% | NME `21.883% → 0.528%`; `48.012% → 30.688%` |
| Sudden illumination | 8% → 82% | 8% → 64% | NME `37.054% → 0.184%`; `8.755% → 0.280%` |

Noise and motion-only runtime exceeded the candidate's paired runtime gate on seed `46807` (`1.35×` noise p95; `1.36×` motion-only p50). The repeated screen did not measure memory or multi-frame drift. No gross-error increase was found in the negative controls. The always-on control remains only a comparator and itself exceeded runtime in a saturated case; that is not a candidate-selection gate.

## Audit notes and decision

The first runner summary applied two checks incorrectly: it used the forward activation bit alone when assessing inactive M2 output parity, and it applied the candidate runtime gate to the always-on comparator. The independent rescore in `qalt-photometric-v2-score-audit-20261209.json` fixes those scoring mistakes without rerunning or changing the raw outputs. SHA-256: `47ed3f605ccad27c82318dfbb974357633398ec96e8392bd87f8890b8fe9416c`.

The audit also found a preregistration mismatch: implementation used a `0.04` minimum absolute fitted-bias activation threshold that was not numerically listed in the frozen protocol. This remains disclosed; neither the protocol nor run output was rewritten. Corrected scoring still fails the frozen gate on mixed gain/bias activation/improvement, missed activation, and candidate runtime on one noise/motion control. The reserved test seeds `46813` and `46819` remain unopened. No tuning or repeat on the spent dev seeds is authorized by this result.

The candidate stays opt-in research code. M1/M2 defaults and historical hashes are unchanged. A new candidate needs a revised protocol, explicit activation constants, a fresh independent split, and independent review before any held-out run. This study does not establish face or DMD accuracy.

## Reproduction

```powershell
npm run build
node --test research/tracking/conditional-photometric-v2.test.mjs
node research/tracking/run-conditional-photometric-v2.mjs <private-output-directory> dev
node research/tracking/analyze-conditional-photometric-v2.mjs <private-output-directory>\qalt-photometric-v2-dev-results.json <score-audit.json>
```

The exact execution source and output hashes are stored with the per-point artifact. Test split execution is intentionally absent because the development gate failed.
