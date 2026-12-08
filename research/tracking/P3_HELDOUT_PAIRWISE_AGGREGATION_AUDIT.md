# P3 pairwise held-out aggregation audit

Revision: 2026-12-08. Evidence class: synthetic-only; this is an aggregation implementation correction.

## Finding

`run-p3-heldout-baseline.mjs` already grouped eligible, proposed, lost, coverage, NME, and PCK by difficulty. Its `heldout_methods.csv` writer incorrectly repeated overall pixel and runtime summaries in each difficulty row.

## Correction

The runner now derives each difficulty row's pixel mean, median, p95, runtime median, and runtime p95 from only that group's saved frame results. Group sample counts are emitted with the group row. `heldout-aggregation.mjs` contains the aggregation function and its unit test uses deliberately different easy and hard values to catch reuse of overall metrics.

## Historical result status

The repository contains no raw per-frame pairwise artifact from which to correct the historical CSV, and the raw output was not available for this audit. The historical difficulty-level pixel/runtime values therefore remain uncorrected and are not repeated as valid group metrics here. The held-out experiment was not rerun, and no held-out result was used for candidate selection.

The corrected runner applies to future executions under a new valid freeze and output revision. Existing frozen reports and checksums are unchanged.
