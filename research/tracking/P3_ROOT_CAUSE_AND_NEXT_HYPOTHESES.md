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

**Hypothesis:** A motion prior from recent accepted per-landmark displacements may place coarse search near the correct basin and reduce search work. It could also reinforce a wrong track or become stale after acceleration. The preregistered motion-prior V1 sequence comparison on seeds 46201/46207 matched M1 quality exactly and showed inconsistent runtime, so it was not selected. This does not establish a benefit on acceleration or direction reversal.

### B. LK numerical conditioning

**Evidence:** Low-texture and repeated-pattern synthetic stress cases have rejection/coverage failures. Lowering the minimum eigenvalue produced only `+0.33 pp` coverage with unchanged NME in one historical comparison. No numerical parameter in the 17-run matrix passed all gates.

**Hypothesis:** Better-conditioned solvers or per-point damped updates could improve selected patches. Existing results do not show that solver conditioning is the dominant cause, and failure reason codes do not identify blur or occlusion.

### C. Reference aging

**Evidence:** The 120-frame adjacent-reference synthetic sequence loses about 18% of eligible slots and reaches `1.98%` final-frame NME for M1/M2. The earlier V1 60-frame study and the later V2 120-frame acceleration/reversal study are both tracked in `REFERENCE_STRATEGY_REPORT.md`. V1 reduced surviving-point error but failed the coverage gate; V2 passed the preregistered synthetic development gates on two new dev seeds, with its reserved test seeds still unopened.

**Hypothesis:** Adaptive V2 indicates that an 8-frame bound and same-step consecutive fallback can reduce synthetic drift without coverage loss on two development fixtures. Generalization remains untested; the experiment is offline-only and does not change adjacent-frame product contracts.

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

## Motion-prior development result

The preregistered `Q3-MOTION-PRIOR-DEV-01` ran once for each of two new synthetic seeds (46201 and 46207), 20 frames per seed, 950 eligible frame/ID slots per method and identical M1 configuration apart from the enabled prior. Source commit: `96be1b2ee6d868967c09522f342be29acb46b1e2`.

| Seed | Method | Coverage | Common-support mean px | PCK@5 | Gross >5 px | First/carried loss | Median / p95 ms |
|---:|---|---:|---:|---:|---:|---:|---:|
| 46201 | M1 | 100% (950/950) | 0.02842 | 100% | 0 | 0 / 0 | 213.38 / 367.35 |
| 46201 | Motion prior | 100% (950/950) | 0.02842 | 100% | 0 | 0 / 0 | 244.66 / 306.43 |
| 46207 | M1 | 100% (950/950) | 0.03176 | 100% | 0 | 0 / 0 | 231.61 / 301.46 |
| 46207 | Motion prior | 100% (950/950) | 0.03176 | 100% | 0 | 0 / 0 | 178.15 / 201.58 |

The paired common support was 950/950 slots on each seed and the paired mean error was identical. Median runtime was 14.7% higher on seed 46201 and 23.1% lower on seed 46207; with one sequence per seed and no accuracy/loss gain, this does not establish a runtime benefit. The predeclared candidate rule was not met, so no candidate is selected. The untouched synthetic test seed 46213 was not run. The aggregate result artifact is SHA-256 `8b4194fa05191ab3a76e30d33ac234d736ea2b5eb3ab23494c28191e128e8e81`; it records config hashes and point-level synthetic errors. Protocol: `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json`.

The prototype's unit tests and this narrow development run establish search-center behavior and baseline parity only. They do not establish accuracy gain, drift reduction, generalization, or DMD performance. R02 real-data execution remains `BLOCKED_DATA_HANDOFF`.

## Q5 fixed/adaptive reference result

The offline reference experiment ran two new 60-frame synthetic translation sequences, seeds 46401 and 46407. The consecutive M2 baseline had coverage 98.58%/96.41%; the fixed-seed reference had 63.36%/64.17% coverage, 40/48 gross errors, and final-frame mean error 51.29/53.31 px. The adaptive keyframe policy switched five times per sequence and reduced final common-support error by 19.5%/36.9%, but coverage fell to 88.41%/88.27%, and first/carried losses increased from 6/36 and 7/99 to 21/321 and 21/325. It failed the predeclared coverage limit, so no candidate was selected. Seed 46413 remains unopened. Full per-frame report and config/source provenance are in `reference-strategy-dev-results.json`; protocol: `REFERENCE_STRATEGY_EXPERIMENT_PROTOCOL.json`; detailed interpretation: `REFERENCE_STRATEGY_REPORT.md`.

## Q7 multi-sequence memory sample

The preregistered `Q7-MEMORY-SYNTH-01` ran one warmup plus four 12-frame, 128×96 synthetic M1 sequences in a single Node `v22.17.1` process with cache off. There were 11 tracking steps per measured sequence. Explicit GC was available. Source commit: `2c17da48ec169cc5922286aa29204d79d982690a`.

After each sequence was released and GC requested, RSS ranged from 49.10 to 50.17 MB, heap used from 5.85 to 5.92 MB, external memory from 4.32 to 4.40 MB, and array-buffer memory from 1.34 to 1.75 MB. Per-sequence runtime ranged from 2.09 to 2.27 seconds. Sampled peak RSS was 50.43 MB. Post-GC heap was nearly flat across the four measured sequences; RSS and array-buffer retention varied without monotonic growth. This small sample does not establish absence of a leak; allocator/runtime retention and retained external buffers remain limitations. Full frame-level samples and source/config provenance are in `q7-memory-growth-results.json` (SHA-256 `0c3b4aaa6df7e4292b1f8e875c4a14da0b4c124685037c5ddde6788123a26339`); protocol: `P3_Q7_MEMORY_PROTOCOL.json`.

## Adaptive Reference V2 update

The preregistered `Q5-REFERENCE-DEV-02` study corrected the frame-generation fixture so image pixels follow the same acceleration/reversal schedule as scored ground truth. A regression test checks non-identical frame pixels. On seeds 46501/46507, bounded-age V2 with same-step fallback matched consecutive M2 at 100% coverage/PCK, produced zero >5 px gross errors, and improved common-support NME by 44.52%/35.88%; median runtime ratios were 0.971×/1.003×. This passes the development gate only. Test seeds 46513/46519 remain unopened, and no product choice or default change follows from this synthetic result. Full checksummed evidence is in `reference-strategy-v2-dev-results-20261208.json`.

## LK refinement follow-up

The controlled `Q5-LK-REFINEMENT-DEV-01` study adds an offline affine gain/bias patch-normalization option and bounded update damping. Across two development seeds, affine compensation met its locked illumination and clean/noise gates: illumination coverage reached 100% from a 4–28% baseline, mean error fell 96.8–99.6%, clean/noise error increases were below 0.01 px, and clean/noise runtime ratios were 1.04–1.23×. Damping showed small clean/noise error changes but did not recover coverage under illumination. This result is single-step synthetic development evidence; test seeds remain unopened and no default changes.
