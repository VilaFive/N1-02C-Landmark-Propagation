# VF-046 Phase 2 synthetic recovery protocol

Protocol frozen 2026-12-11 before the new benchmark run. Experiment ID: `VF046-P2-SYNTH-20261211-01`.

## Split, generation, and candidate freeze

- Dev: 200 cases, generator seed `461211`; holdout: 100 independently seeded cases, seed `8461211`. Separate PRNG streams and per-case IDs; no fixture is shared between splits.
- Stress: deterministic 120-frame sequences generated from a third seed `120461211`, reported separately and excluded from case metrics.
- Generator families combine similarity and affine motion with local non-rigid deformation, pose-like rotation, eye/mouth local changes, anchor noise/outliers/dropout, partial/full occlusion and reappearance, low texture, repeated patterns, blur/illumination, acceleration/reversal, bounds violations, identity ambiguity, and accumulated drift. Each case carries an explicit target label and recovery-eligibility label. Negative cases require abstention.
- Candidate source and all thresholds are frozen before execution. No holdout tuning. Candidate IDs: `P2-GLOBAL-R1`, `P2-LOCAL-R1`, `P2-GLOBAL-LOCAL-R1`, `P2-GRAPH-R1`. Geometry fits use only trusted visible anchors; candidate disagreement and evidence fields are recorded as heuristic features, not calibrated probabilities.
- Error is Euclidean pixels; PCK@2 and @5 use all eligible targets as denominator and rejected cases count as misses. Recovery precision uses accepted proposals as denominator; false recovery is any proposal on an ineligible target or over 5 px error. Abstention is reported on eligible and ineligible cases. No valid face-size normalizer exists in these generated fixtures, so NME is N/A.
- Runtime reports wall-clock p50/p95 per case after warmup, same Node process; peak memory is reported only if available from process-level measurement, otherwise N/A. Metrics are synthetic and not DMD claims.

## Selection rule

No candidate is selected using holdout. Dev selection is Pareto over eligible PCK@2, recovery precision, coverage, negative-case false-recovery rate, and runtime. A candidate that always abstains cannot qualify. Holdout is opened once after source/protocol freeze; any failure is recorded without retuning on the same holdout.

## Reproduction

`node --test research/tracking/phase2-recovery.test.mjs`

`node research/tracking/run-phase2-synthetic.mjs`

## Amendment log

- After the first locked result was viewed, the existing G3 implementation was added as an **exploratory post-hoc comparator** on the same generated cases. G3 was not in the original frozen candidate list; those rows are descriptive and are not a confirmatory comparison. No P2 candidate code or threshold was changed.
- The result writer was rerun with the unchanged P2 candidates to add the exploratory G3 rows, a separate 120-frame stress trajectory, and metric correctness/curve fields. This reuses the same locked synthetic seeds and is not a second independent holdout evaluation.
