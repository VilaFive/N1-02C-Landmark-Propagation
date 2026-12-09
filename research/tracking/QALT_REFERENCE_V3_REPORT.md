# Per-landmark quality reference V3 — development result

**Status:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; no candidate selected.

## Frozen experiment

Protocol: `QALT_REFERENCE_V3_PROTOCOL.json`, SHA-256 `5c59337a606c80ad533088709ccd12e5db999b65797376b8ffd204159513b747`.

Source: `bf403f2275aaa1c81103495fc95efa38e43880b5`; Node `v22.17.1`; development seeds `47301` and `47307`; five 120-frame synthetic challenge families; 50 VF50 semantic IDs; the same M2 numeric configuration and generated frames for all three strategies. V3 selects at most three prior frames per step, caps reference age at eight, and allows one same-step consecutive fallback. No DMD, gold, or reserved test seed was used.

Raw per-frame and per-landmark output: `qalt-reference-v3-dev-results-20261209.json`, SHA-256 `4cb5554495d7b7c11f6d6d1d05bf9984ef763542dc7c8cec3dd43a24af4aa565`.

The first completed execution was excluded after audit found a hard-coded face ID that prevented reference selection. A subsequent run stopped on the step-input contract for sparse points. The final result above comes from the corrected source commit and completed both seeds and all challenge families; neither earlier run was used for scoring.

## Results

The candidate improved common-support NME by **28.9%** and **29.7%** on acceleration/reversal, with full coverage and no added losses. It failed the frozen 5% improvement gate on rotation, localized deformation, persistent occlusion, and texture mismatch for both seeds. Runtime also exceeded the 1.25 p50/p95 ratio limit on seed `47307` acceleration/reversal (ratios `1.259` and `1.448`) and on seed `47307` texture mismatch p50 (`1.259`). In persistent occlusion on seed `47307`, coverage dropped by 0.87 percentage points and first loss increased by one.

No held-out tests were opened. No tuning or repeat was made on the consumed seeds after this completed run. The earlier executions only fixed harness defects and were excluded as described above. The candidate remains opt-in research code; M1/M2 defaults are unchanged. The synthetic result does not establish face-video or DMD behavior.

## Reproduction

```powershell
npm run build
node --test research/tracking/reference-v3-policy.test.mjs
node research/tracking/run-reference-v3.mjs <private-output-directory> dev
```

The runner writes per-frame metrics, selections, drift, and a checksum outside the repository. The reserved test split is not authorized by the frozen gate because development failed.
