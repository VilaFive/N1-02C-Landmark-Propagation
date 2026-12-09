# Bounded forward–backward refinement — development result

**Status:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; no candidate selected.

## Frozen experiment

Protocol: `QALT_FB_REFINEMENT_PROTOCOL.json`, SHA-256 `9169264f4d033c6b1eda7a94367b0f3673c664d6a531efe5e6a0f14b5304efd7`.

Source: `c4c874a3f94aeb081ab8cf9f40b4f321fc9c35ad`; Node `v22.17.1`; two new synthetic development seeds, `47201` and `47207`; eight single-step fixture families; identical M2 config and input bytes. The candidate allows at most one bounded correction retry after `forward-backward-inconsistent`; all existing LK, ambiguity, bounds, identity and FB checks remain enabled. No DMD, gold, or reserved test seed was used.

| Method | Config SHA-256 |
|---|---|
| Baseline M2 | `d43ddc96f373216d4b799b3970ff85ced1751c6900c919aeb9f5b471c62327f6` |
| Single bounded FB correction retry | `3e29362607c50a606f35bfeff10fac703dd8b79ab051b537d988f9dce440b17c` |

Raw per-point output: `qalt-fb-refinement-dev-results-20261209.json`, SHA-256 `80d949a27861e3034f910cc0566a28e373a14eca84a7318d9194be54ef13150a`.

## Results

The baseline produced **zero** `forward-backward-inconsistent` points across 800 active-point diagnostic slots. The candidate therefore made zero retry attempts, accepted zero retries, and rescued zero points. Coverage, PCK, common-support error and landmark states exactly matched baseline in every fixture. The no-retry path passed exact parity, no gross errors or false rescues were added, and measured p50/p95 runtime ratios stayed within the 1.25 limit.

The frozen gate required at least a 2 percentage-point PCK improvement in each targeted family (large displacement, direction reversal and rotation). Since none triggered the policy, all three gates failed on both seeds. Test seeds `47213` and `47219` remain unopened. No tuning or rerun on the consumed seeds was performed.

This result shows that the locked single-step cases did not exercise the failure reason this policy addresses. It does not establish effectiveness or ineffectiveness on multi-frame sequences, face video, or DMD data. The implementation remains opt-in research code; M1/M2 defaults are unchanged.

## Reproduction

```powershell
npm run build
node --test research/tracking/conditional-photometric-v2.test.mjs
node research/tracking/run-fb-refinement-v1.mjs <private-output-directory> dev
```

The runner writes per-point diagnostics and checksums to the private output directory. Test split execution is intentionally absent because the development gate failed.
