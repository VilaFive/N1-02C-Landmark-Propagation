# Synthetic metric validation

The metric scorer is implemented in `p3-synthetic-metrics.mjs` and was tested with hand-checkable fixtures. The five tests pass.

- Eye-corner midpoint normalizer uses target ground truth IDs 14/18 and 22/26 and rejects invalid/zero scale.
- Pixel errors, micro/macro NME, coverage, unconditional PCK and conditional PCK are checked against explicit denominators.
- Lost proposals remain in eligible denominators; empty support is N/A; noneligible IDs do not enter scores.
- Common-support scoring intersects IDs proposed by every compared method.
- Duplicate/malformed identities, invalid coordinates, and invalid normalizers fail closed.

The scorer is synthetic research code and does not alter the official evaluator.
