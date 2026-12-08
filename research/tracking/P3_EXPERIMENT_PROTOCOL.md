# P3 synthetic accuracy and drift protocol

**Status:** protocol frozen before running the new P3 development matrix. This is a research protocol, not a mentor acceptance gate. Synthetic outcomes do not estimate DMD or annotator quality.

## Data splits

- Development uses seeds `50011`, `50023`, and `50047`, with the twelve cases in `p3-synthetic-protocol.json` and the one-factor matrix in `p3-one-factor-matrix.json`.
- Held-out test uses seeds `91003`, `91009`, and `91019`, distinct motion schedules and several distinct texture/non-rigid cases. The test manifest must be generated and its hash recorded before candidate selection. It remains unopened until candidate config(s), source revision, and selection decision are frozen.
- The earlier seed `46046` 120-frame diagnostic is labeled debug/dev and excluded from both new splits.
- Each fixture has 50 semantic IDs where its chosen point layout permits; severity is assigned from generator parameters before tracking, never from observed method success.

## Metrics and scoring

Use the scorer in `p3-synthetic-metrics.mjs`. Eligibility is fixed from the target generator before tracking. The tracker receives only seed points and image pixels. The scorer receives generated target coordinates after tracking.

The normalizer is `eye-corner-midpoints-v1`: Euclidean distance between the midpoint of ground-truth IDs 14/18 and the midpoint of IDs 22/26 in the target frame. If those points are unavailable or scale is non-positive, NME is N/A and the invalid-normalizer count is retained; there is no fallback. Lost points remain in coverage and unconditional PCK denominators. Empty support is N/A. Common support is defined within each frame across compared methods.

The implementation reports pixel mean/median/p95, micro and macro NME, common-support NME, coverage, PCK@5px, conditional PCK, lost/frame, first-loss offset, region aggregates, and runtime. Real DMD output is not passed through this scorer.

## Candidate work

The one-factor matrix changes one listed setting at a time from the baseline. Cache stays off. The matrix fixes a hypothesis, baseline, changed factor, dev cases and values before execution. Motion-prior initialization is deferred because there is no validated interface and using fixture ground-truth motion would leak target truth. Adaptive references are Q5 research and remain separate from adjacent-frame production semantics.

Selection criteria are proposed research thresholds in the JSON: correctness gates; at least 5% relative common-support micro-NME improvement; no more than one percentage point absolute coverage drop overall or in any difficulty group; no PCK decline; p95 error increase no greater than 0.5 px; and median/p95 runtime increase no greater than 20%. These thresholds are not mentor requirements. If no factor meets every gate, retain baseline and report Pareto results. No weighted score will be introduced after viewing results.

## Held-out gate

Run baseline M0/M1/M2 and at most two candidates after freezing their full effective config, config hash, source SHA, dev evidence and selection reason. Run test exactly once. Do not tune on test. A failed test remains a failed verification; a changed candidate needs a new untouched split.

## Reproducibility

The generator version, seed, fixture ID, motion/effect parameters, severity, eligibility policy, dimensions, frame count, split and dataset-manifest hash are recorded in the manifests and result files. Repeat order is rotated by fixture/seed. Cache is off in all accuracy runs. The 120-frame synthetic run is reported separately from pairwise runs.
