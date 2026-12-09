# Coarse-search scratch reuse — development result

**Status:** `DEV_GATE_FAIL`; no candidate selected; scratch reuse remains disabled by default.

## Frozen experiment

Protocol: `QALT_COARSE_SCRATCH_PROTOCOL.json`, SHA-256 `723cd09f75e742c3ee3fae523bf3c7413817fe161f78a069b218b7e85846688e`.

Source: `b0dc7852ef4c63422d861395793a6c960e6c0ee1`; Node `v22.17.1`; M1 and M2; three registered synthetic cases; two warmups and nine paired measurements per mode. The candidate reuses source-patch and candidate-score typed arrays within one tracker run. Pyramid reuse stayed disabled. No DMD, gold, or real data was used.

Raw paired measurements: `qalt-coarse-scratch-dev-results-20261209.json`, SHA-256 `3a368f3b6e5ab62569d8db71aa94e20ea67195e9ebb89eb8a7315d3ac388c6d1`.

An initial runner launch produced zero invocation pairs because the runner expected numeric repetition fields that were only described in prose. That empty artifact was excluded. The protocol was clarified to the already preregistered two warmups and nine measured pairs before the completed run.

## Results

Prediction and diagnostic hashes matched exactly in all six method/case pairs. Median runtime did not reach the 5% improvement gate in any case: M1 gains were 3.8% medium, 3.6% low-texture, and 4.2% repeated-pattern; M2 gained 2.0% and 1.0% on the first two but regressed 2.4% on repeated-pattern. Medium-case p95 runtime regressed 10.5% for M1 and 22.8% for M2, exceeding the 5% bound. Both method gates failed. Array-buffer observations are included in the raw artifact and are process-level snapshots, not isolated allocation counts.

No tuning or rerun on these seeds was performed. The research option has a distinct algorithm/config identity and passes parity and cancellation tests, but its measured benefit did not meet the frozen selection gates. No default changed.

## Reproduction

```powershell
npm run build
node --test research/tracking/coarse-scratch.test.mjs
node research/tracking/run-coarse-scratch-benchmark.mjs <private-output-directory>
```
