# Tracking research update — 10/12/2026

## 1. Tracking problem

Given one reviewed VF50-BP1 seed and consecutive source frames, M0–M2 produce coordinate proposals. A proposal is not a reviewed annotation. A lost point remains null; tracking never infers visibility or creates a new human seed.

## 2. M0/M1/M2 baseline

- **M0 — Static Baseline:** copies seed coordinates. It preserves proposals but does not follow motion.
- **M1 — Optical Flow:** pyramidal Lucas–Kanade with coarse patch search and fallback.
- **M2 — Validated Optical Flow:** M1 plus forward–backward and ambiguity rejection.

Defaults, M1/M2 identities and legacy hashes are unchanged. Pyramid reuse stays opt-in.

## 3. P0/P1/P2 and real-data boundary

The tracking handoff records a Lead-accepted P0 r02 eight-frame gold result: 399 eligible points, 389 common support, M0 common-support NME 21.3719%, M1/M2 4.2261%, and M1/M2 coverage 97.4937%. It is a development result on two sequences from one session, not a generalization estimate or annotator-time result. P1 cache and P2 factorial evidence remain separately frozen; this sprint did not rerun DMD P0/P1/P2 or read gold. Current R02 tracking execution remains `BLOCKED_DATA_HANDOFF`.

## 4. Why P3 did not beat baseline

The corrected historical matrix has 17 one-factor experiments / 318 method runs and zero selected candidates. Window 31 raised coverage by 4.00 percentage points but common-support NME gain was only 0.42%, with median runtime 2.14× baseline and p95 about 2×. Window 15 worsened common-support NME by 18.67%. Radius 2 changed runtime but not quality; radius 6 cost more without a quality gain. Patch normalization was neutral on quality and more expensive. Disabling fallback reduced coverage/PCK. FB threshold changes did not distinguish the tested split. Lowering minimum eigenvalue added only 0.33 percentage points of coverage with unchanged NME.

Historical per-point coordinates are unavailable, so the corrected selector's proposal-correctness gate cannot be retrospectively applied. None of the 17 results is reclassified as passing. See `P3_ROOT_CAUSE_AND_NEXT_HYPOTHESES.md`.

## 5–8. Research directions, hypotheses and implementation

| Direction | Implementation/evidence | Result and status |
|---|---|---|
| Coarse search / motion prior | Existing coarse search is opt-in through tracking source and supplies initialization. Added opt-in robust motion prior: median/MAD-filtered history of up to five accepted per-point displacements shifts its search center. | Two new 20-frame synthetic dev seeds: identical M1 coverage, error and PCK; no lost-point recovery. Runtime varied. No candidate selected; held-out seed unopened. |
| Adaptive reference V1 (historical) | Added isolated reference-to-target research API with honest non-adjacent frame identities; ordinary pair/step contracts remain adjacent. Compared consecutive M2, fixed seed and adaptive keyframe. | On two 60-frame synthetic sequences, V1 adaptive final common-support error fell 19.5–36.9%, but coverage dropped 8.1–10.2 pp and losses increased. V1 failed its gate; seed 46413 was not opened. This is not the corrected V2 result. |
| Numerical optimization | Existing one-factor tests vary window, pyramid, iterations, epsilon, and eigenvalue threshold. | No tested factor passed all gates. No solver replacement claimed. |
| Patch normalization | Existing coarse patch normalization switch and historical comparison. | No measurable NME gain; slight coverage decrease and higher runtime on tested split. |
| Forward–backward refinement | Existing M2 implementation and historical P2 factorial framework. | No new standalone threshold gain demonstrated on P3 split. Keep rejection safety and M2 defaults. |

Motion-prior implementation source: `96be1b2ee6d868967c09522f342be29acb46b1e2`. Its algorithm/config identity is distinct; defaults are unchanged. Protocol and raw synthetic aggregate: `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json` and `motion-prior-dev-results.json`.

## 9–12. Experiment protocol, results, and trade-off

The new motion-prior protocol was preregistered. It used seeds 46201 and 46207, 20 frames each, 256×192 images, 1.4/0.6 px gradual translation, identical baseline/config and no cache. Each method had 950 eligible slots per seed. Both variants had 100% coverage and PCK@5, no gross errors, and no first/carried losses. Common-support mean errors were 0.02842 px and 0.03176 px respectively, identical between M1 and the prior per seed. Median runtime was 213.38 vs 244.66 ms on seed 46201 and 231.61 vs 178.15 ms on seed 46207. With no quality or loss improvement and inconsistent runtime, the candidate gate failed. The untouched synthetic test seed 46213 was not opened.

The historical held-out pairwise synthetic baseline had M0/M1/M2 coverage 100.0/71.05/65.14%, micro NME 18.42/1.46/0.43%, and PCK@5 66.57/70.29/65.14%. M2's lower error among surviving proposals came with lower hard-case coverage; coverage and conditional error cannot be read separately.

## 13–15. Drift, failure analysis and runner

On the separate baseline-only 120-frame synthetic sequence, M1/M2 coverage was 82.02/82.00%, micro NME 0.8219% each, and final-frame NME 1.9796%. M0 ended with 23.831 px mean error. This indicates drift on one synthetic gradual-motion proxy, not DMD behavior.

The historical V1 fixed/adaptive comparison used seeds 46401/46407 and 60-frame translation schedules. V1 reduced final common-support mean error by 19.5% and 36.9%, but coverage fell from 98.58/96.41% to 88.41/88.27%, so its gate failed. The corrected V2 development run and separate locked test are recorded in `REFERENCE_STRATEGY_REPORT.md` below; do not conflate the V1 failure with V2's test result.

A secondary normalizer-based calculation (not used for candidate selection) gives final common-support NME of `0.2664% → 0.2146%` and `0.4389% → 0.2767%` for consecutive versus adaptive, with temporal common-support NME `0.2546% → 0.1990%` and `0.3240% → 0.2211%`. The post-hoc calculation uses the synthetic seed eye-corner normalizer and is in `reference-strategy-nme-secondary.json`.

P3 failure analysis separates observed solver/search/rejection outcomes from visual causes. No blur or occlusion is inferred from a numerical reason code. Q7 profiling identifies coarse search as a major measured stage; for medium-textured M1 it was roughly 86–89 ms of 198–274 ms tracker time. Several internal stages remain unmeasured separately. Multi-sequence memory growth is still outstanding.

The legacy offline runner remains compatible with its validated S01/S02 layout. The separate manifest preflight accepts synthetic arbitrary consecutive mappings (including synthetic S03 test cases), but generalized execution and atomic publication are not implemented. R02 is still blocked on an authorized package with mapping, hashes, ACL/license, reviewed seed and locked config. No DMD runner execution occurred here.

The original bounded Q7 study ran one warmup plus four 12-frame synthetic sequences in one Node process. A preregistered follow-up then ran one 120-frame warmup plus four measured 120-frame sequences (476 tracking steps) in one Node v22.17.1 process. Per-sequence runtime was 21.67–21.96 s; after release and explicit GC, RSS was 74.36–78.50 MiB, heap used 5.77–5.94 MiB, external memory 4.00–8.40 MiB, and array buffers 1.26–5.50 MiB. RSS and heap did not rise monotonically across all four samples. This single-host/process synthetic result is not a memory-leak certification. The 12-frame history remains in `q7-memory-growth-results.json`; long-run protocol and frame samples are `P3_Q7_MEMORY_LONG_PROTOCOL.json` and `q7-memory-long-growth-results.json`.

## 16–18. Limitations, readiness and next actions

- Synthetic results are not DMD evaluation, annotator efficiency, or production latency.
- At the 08/12 checkpoint, the matrix recorded 30 `DONE`, 8 `DONE_WITH_LIMITS`, 1 `COMPLETE_NO_CANDIDATE`, and 2 `BLOCKED_DATA_HANDOFF` requirements. Q6 manifest execution is complete on synthetic fixtures; Q6.3 fault-injection coverage was subsequently expanded as recorded below. PR #67 is merged and its exact audit tip is preserved by an archive tag and verified private bundle. The long synthetic memory run closes the multi-sequence measurement gap with limits. Detailed internal-stage profiling and R02 execution remain incomplete.
- No candidate is selected. M1/M2 remain the comparison baseline. Do not open seed 46213 until a candidate is frozen under a new decision.
- Next independent work: implement and test generalized manifest-driven execution without changing S01/S02; replicate memory sampling in additional process runs/hosts; consider a new adaptive-reference policy only if it can preserve coverage; add detailed internal-stage profiling if time permits.
- Required quality gates for the final revision include build, tracking tests, research-runner tests, Python tests, scope/layout, diff checks, and CI on the new PR head.

## Checkpoint update — 08/12/2026: Q6 manifest execution

The earlier statement that generalized execution was unimplemented is superseded. `run-manifest-tracking.mjs` executed actual M0/M1/M2 tracking from synthetic manifests and atomically published 15 checksummed freezes for S01–S05 (120 frames each). Each method produced 29,750 nominal slots across five sequences. Lost outputs remained null/unknown. The machine-local acceptance report and freeze artifacts are in `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; report SHA-256 `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`.

This only establishes synthetic runner execution and output integrity. Exact M1/M2 output parity was also verified using identical synthetic S01 PNGs and seed through the legacy and manifest paths. No R02 package or real-data run was available; Q6.1/Q6.5 remain blocked on authorized handoff. Q7 internal-stage timing remains outstanding; no new accuracy research was started before closing the runner acceptance gate.

## Mentor summary

P3 did not yield a winner because modest coverage gains failed the accuracy/runtime gates and other one-factor changes were neutral or harmful. We kept the M1/M2 baseline and implemented one isolated motion-prior experiment; it matched baseline quality on two easy synthetic sequences and therefore was not selected. We have a concrete failure and runtime audit, and we will not claim a real-data improvement until the authorized reviewed-seed/evaluator handoff and controlled validation are available.

## Checkpoint continuation — 08/12/2026

The manifest runner's Q6.3 negative-path evidence now includes post-preflight mutation of source, runtime, input frame, seed, manifest and approved config; injected staging-write failure; cancellation immediately before publication; an output created after preflight; and concurrent invocations. The new tests reject the invalid run, remove runner-owned staging/lock state, and preserve another process's output. Targeted fault tests pass 10/10; the tracking research suite passes 73/73 and `npm test` passes 377/377. The remaining limitation is explicit: the filesystem lock coordinates cooperating invocations and cannot prevent every race from a process that ignores it.

The acceptance report SHA-256 `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B` and all 60 freeze checksum entries were verified; a private local copy now exists under ignored `.local/backups/`. Its source checkpoint is `0b4cd2052a75207377585d3afe89d39d62c4b59d`, distinct from the then-current report HEAD. No DMD, gold, or held-out seeds were opened, and no new algorithm candidate or accuracy claim is selected in this checkpoint.

Q7 detailed timing ran from source `c4b6d1ff9ae7035fe52ade86a28a45e094e7e6f8`: three synthetic cases × M1/M2, nine measured repeats per mode after warmup. All six pairs had exact prediction parity. Observed instrumentation overhead ranged −4.60% to +6.69%, with no consistent direction on the shared host. Stage attribution ranged 63–90%; remaining time stays unattributed. Bilinear interpolation is a capped sample estimate; the first uncapped attempt was discarded. Reference selection/output normalization are absent from this pairwise step path, so their timing remains outstanding for offline reference strategy.

## Adaptive Reference V2 locked synthetic test and generalization check

A preregistered 120-frame acceleration/reversal study on seeds 46501/46507 passed its development gate. The once-only locked test on reserved seeds 46513/46519 also passed: coverage/PCK stayed 100%, gross errors and first/carried loss stayed zero, common-support NME fell 41.21%/45.07%, and median runtime ratios were 1.019×/0.848×. Status is `DEV_GATE_PASS` and `SYNTHETIC_TEST_PASS`; this supports only an offline research candidate for the locked synthetic motion family. It is not product approval or DMD evidence, and M1/M2 defaults remain unchanged.

After that pass, a separate protocol tested rotation, localized deformation, persistent occlusion, and reference texture mismatch using new dev seeds 46701/46707. All eight dev pairs failed the required ≥10% common-support NME improvement; occlusion also exceeded the median runtime ratio budget once. The protocol therefore kept reserved seeds 46713/46719 unopened. Status: `GENERALIZATION_DEV_GATE_FAIL`; the original V2 test pass remains valid within its prespecified motion family, while broader robustness is unestablished. See `REFERENCE_STRATEGY_REPORT.md` and `reference-v2-generalization-dev-results-20261209.json`.

## LK refinement and photometric normalization update

Added opt-in local affine gain/bias compensation and bounded 0.75 LK update damping for offline research. The locked test on seeds 46613/46619 improved both illumination cases, but failed the unchanged gate because clean-control error rose by 0.01041 px on seed 46619 (budget 0.01 px). Status: `DEV_GATE_PASS`; `SYNTHETIC_TEST_FAIL`; no candidate or default change. This remains single-step LK evidence, not sequence-level M1/M2 evidence. See `LK_REFINEMENT_REPORT.md` and `Q5_FROZEN_VERIFICATION_CHECKSUMS.sha256`.
