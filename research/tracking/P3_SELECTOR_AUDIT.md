# P3 candidate selector correction audit

Revision: 2026-12-08, synthetic development evidence only.

## Finding

The prior one-factor runner evaluated overall common-support NME gain, overall coverage, overall PCK, pixel p95, and runtime. It did not enforce the locked per-difficulty coverage budget, hard-case PCK, gross-error count, or proposal correctness gate. The metrics were not all consumed by candidate selection.

## Correction

`candidate-selection.mjs` now applies every locked gate and fails closed for missing or non-finite evidence, empty common support, invalid runtimes, or incorrect/out-of-bounds proposals. The one-factor runner now supplies correctness, per-difficulty coverage and PCK, hard-case PCK, and gross errors above 5 px. The NME minimum gain, coverage/PCK/tail budgets, and runtime limits remain those in `p3-synthetic-protocol.json`.

The synthetic scorer now treats an invalid normalizer as NME N/A while preserving pixel, coverage, and PCK metrics. It rejects unknown/duplicate semantic IDs and malformed lost/proposed states.

## Historical result check

The tracked development comparison contains 17 experiment decisions; the historical selector selected zero candidates. The per-run CSV retains fixture, difficulty, eligible/proposed counts, PCK, pixel p95, and runtime, but not raw prediction coordinates. It therefore cannot establish the newly required no-invalid/out-of-bounds-proposal condition retrospectively. No candidate is promoted or reclassified as passing. The historical matrix was not rerun, and held-out artifacts were not used for selection.

## Evidence and limits

Unit tests cover hard-case PCK regression, per-difficulty coverage loss, gross-error increase, invalid proposals, empty support, null metrics, invalid runtime, and a candidate that passes all gates. Scorer tests cover invalid-normalizer behavior and semantic identity validation. These tests verify implementation behavior; they are not a new benchmark result. Candidate eligibility for the historical runs remains unverified because the saved artifacts omit proposal coordinates.
