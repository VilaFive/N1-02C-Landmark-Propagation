# P3 synthetic development results

Evidence class: synthetic only. These results describe the preregistered fixture set and do not estimate DMD accuracy or annotator effort.

The final corrected R3 execution contains 318 method runs across 17 one-factor experiments, the locked development cases, and three seeds. Earlier R1 and R2 outputs remain private and invalidated; only R3 is used here. The scorer weights common-support NME by the number of shared eligible slots and counts lost proposals in unconditional coverage and PCK denominators.

No candidate passed the complete preregistered selection gate. Therefore the candidate set is empty and the selected configuration remains the established M1/M2 baseline. The held-out split is reserved for one baseline-only verification; it cannot select a candidate.

Notable dev observations:

- Window 15 reduced runtime in the measured cases but worsened common-support NME by about 18.7% and slightly reduced coverage and PCK.
- Window 31 improved common-support NME by about 0.4% and raised coverage by 4 percentage points, but did not meet the required 5% quality gain and its measured p95 runtime roughly doubled.
- Pyramid level 4 and the other tested parameter changes did not meet the quality gate. Level 4 increased runtime without measurable quality gain in these cases.
- Disabling pyramid fallback reduced coverage and PCK in the tested cases.
- No factor met every quality, coverage, PCK, tail-error, and runtime gate.

The one-factor matrix did not test all pairwise combinations or establish a universal ranking. Machine timing is synthetic research timing on one environment. It is not production latency. The 120-frame seed 46046 exercise is a separate debug run and is excluded from selection. Raw reports and predictions remain in the private local output directory; only summarized synthetic CSVs and this interpretation are tracked.

## Artifacts

- `p3-dev-experiment-registry.csv`: hypotheses, controls, seed/case scope, and experiment IDs.
- `p3-dev-one-factor-results.csv`: per-run synthetic summaries.
- `p3-dev-one-factor-comparison.csv`: paired factor comparison and gate outcomes; also the Pareto evidence table.
- `p3-dev-negative-results.csv`: retained negative results.
- `P3_EXPERIMENT_PROTOCOL.md`: split and metric protocol.
