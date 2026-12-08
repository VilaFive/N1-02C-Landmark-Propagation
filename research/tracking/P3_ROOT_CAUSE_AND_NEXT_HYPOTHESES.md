# P3 root-cause audit and next hypotheses

Revision: 2026-12-08. Evidence is limited to tracked synthetic artifacts and the P0 dev report; no DMD gold or private predictions were read.

## Finding

P3 did not produce a candidate that passed the preregistered selection gates. The 17 historical one-factor decisions contain 318 method runs, and the corrected selector yields zero eligible candidates. The saved historical tables lack per-point prediction coordinates, so the new correctness/out-of-bounds gate cannot be reconstructed retrospectively. This audit does not relabel any old result as a pass.

The available evidence points most directly to a **search/initialization and rejection trade-off**, with substantial coarse-search runtime. It does not isolate a single root cause. The other explanations below remain hypotheses unless explicitly marked as measured.

## Historical evidence

| Observation | Evidence | Interpretation |
|---|---|---|
| Window 15 | Common-support NME relative gain `-18.67%`; coverage `-0.67 pp`; PCK fell; runtime median improved | Faster, but worse accuracy and coverage. Not eligible. |
| Window 31 | Coverage `+4.00 pp`; common-support NME gain `0.42%`; median runtime `259.84 → 557.29 ms`; p95 `6.35 → 12.95 s` | Coverage gain did not meet accuracy gate and exceeded runtime budget. |
| Pyramid level 2 | Common-support NME gain `0.013%`; no coverage change; runtime median `267.35 → 218.68 ms` | Runtime improved, accuracy did not materially change; candidate gate failed. |
| Coarse radius 2 | No NME, coverage or PCK change; median runtime `254.31 → 214.47 ms` | Search radius reduction alone did not improve quality. |
| Coarse radius 6 | No quality change; median runtime `241.70 → 356.98 ms` | Broader search raised cost without quality gain. |
| Coarse patch normalization | Common-support NME change was negligible (`-0.000013%` gain); coverage `-0.22 pp`; runtime increased | No demonstrated benefit on the tested split. |
| Fallback disabled | Coverage and PCK each fell by `1 pp` | Fallback contributes to coverage on that dev split. |
| FB threshold 1.5/2.5 | No reported quality change | This split did not distinguish these thresholds. It does not prove threshold is generally irrelevant. |
| Min eigenvalue `5e-6` | Coverage improved `0.33 pp`, NME unchanged | Small coverage change without accuracy evidence. |

The P3 synthetic pairwise baseline also shows a search-range limitation on large motion: its recorded `(24,12)` diagnostic without coarse initialization had only `42%` M1 and `24%` M2 coverage, while the corrected coarse-initialized path recovered that fixture; some wrong correspondences still passed forward/backward consistency. This is evidence on a specific synthetic fixture, not a general optical-flow accuracy result.

The held-out synthetic pairwise report has M1/M2 coverage `71.05%/65.14%`, versus `100%` proposal coverage for M0; M2's proposed points have lower pixel error but its hard-case coverage is lower. On the separate 120-frame synthetic schedule, M1/M2 coverage was about `82%`, and final-frame M1/M2 NME reached `1.9796%`; M0's final mean error reached `23.831 px`. These distinct protocols support a real coverage/drift trade-off but cannot be pooled as one metric.

## Cause-by-cause assessment

### A. Search initialization

**Evidence:** The large-motion synthetic diagnostic demonstrates that LK initialized near zero can lose or converge to a wrong local match. Coarse matching fixes the tested large translation, while historical radius changes alone did not improve candidate metrics. Wrong coarse matches can still be accepted when forward and backward tracks close on the same wrong feature.

**Hypothesis:** A motion prior from recent accepted per-landmark displacements may place coarse search near the correct basin and reduce search work. It could also reinforce a wrong track or become stale after acceleration. The new implementation is opt-in and has not yet passed a sequence-level comparative experiment; no quality gain is claimed.

### B. LK numerical conditioning

**Evidence:** Low-texture and repeated-pattern synthetic stress cases have rejection/coverage failures. Lowering the minimum eigenvalue produced only `+0.33 pp` coverage with unchanged NME in one historical comparison. No numerical parameter in the 17-run matrix passed all gates.

**Hypothesis:** Better-conditioned solvers or per-point damped updates could improve selected patches. Existing results do not show that solver conditioning is the dominant cause, and failure reason codes do not identify blur or occlusion.

### C. Reference aging

**Evidence:** The 120-frame adjacent-reference synthetic sequence loses about 18% of eligible slots and reaches `1.98%` final-frame NME for M1/M2. The tracked reference-strategy table has no fixed-seed or adaptive-reference run.

**Hypothesis:** A fixed or adaptive image reference might reduce accumulated coordinate drift, but may worsen appearance mismatch or violate current adjacent-frame input identity. No comparative reference result exists; an isolated offline interface and new frozen split are needed.

### D. Illumination mismatch

**Evidence:** Patch-normalized coarse matching was measured and showed negligible NME change, slightly lower coverage, and higher runtime on its tested split. No illumination-specific stratified result is present in the 17-decision table.

**Hypothesis:** Photometric changes may harm raw SSD matching on some sequences. The existing normalization result is insufficient to conclude either that illumination is a major cause or that normalization never helps.

### E. Rejection policy

**Evidence:** Disabling pyramid fallback reduced coverage/PCK. M2 is more conservative than M1 on the synthetic hard cases and loses more points on the 120-frame schedule; ambiguity/FB rejection can prevent some large false proposals but cannot ensure semantic correctness.

**Hypothesis:** A calibrated, per-case rejection policy could recover safe points. Lowering thresholds risks gross errors; no historical artifact has the point-level coordinates required for retrospective recalibration.

### F. Runtime overhead

**Evidence:** In the six-case Q7 profile, coarse search is a major measured stage. For the six medium-textured M1 samples it took roughly `86–89 ms` per call, while total tracker time ranged about `198–274 ms`. Repeated-pattern cases took seconds and remain expensive. Instrumentation does not separately time gradient, interpolation, allocation, output normalization or all FB internals.

**Hypothesis:** Better search centering, fewer allocations, or reuse may reduce runtime. Pyramid reuse remains opt-in; prior timing variation and incomplete stage accounting do not justify changing defaults.

## Follow-up protocol and limits

`motion-prior-v1` is a separate opt-in StepTracker identity. It estimates a robust component-wise median from up to five recent accepted displacements for that semantic point, discards large radial outliers using a median/MAD cutoff, and shifts only the coarse-search center. It does not revive lost points, change visibility, or alter the PairwiseTracker contract. Default M1/M2 effective configurations and hashes remain unchanged.

Before selection, compare motion-prior-v1 to the identical M1/M2 baseline on new synthetic development seeds, with identical frames, schedule, warmups and scoring. Report proposal correctness, eligible coverage, common-support NME, unconditional PCK, gross errors, first/carried loss, per-frame drift, and median/p95 runtime. Freeze the implementation and candidate before any untouched synthetic test split is opened. Do not choose on held-out seeds `91003`, `91009`, `91019` or schedule `92003`.

The prototype's unit tests establish robust estimation and search centering only. They do not establish end-to-end accuracy, drift reduction, runtime benefit, or DMD performance. R02 real-data execution remains `BLOCKED_DATA_HANDOFF`.
