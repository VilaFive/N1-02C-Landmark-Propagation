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
| Adaptive reference | Consecutive LK remains baseline. Fixed/adaptive proposals are documented, but no non-adjacent comparison runner exists. | Not run. Requires isolated offline frame-reference semantics, provenance, and a fresh frozen split. |
| Numerical optimization | Existing one-factor tests vary window, pyramid, iterations, epsilon, and eigenvalue threshold. | No tested factor passed all gates. No solver replacement claimed. |
| Patch normalization | Existing coarse patch normalization switch and historical comparison. | No measurable NME gain; slight coverage decrease and higher runtime on tested split. |
| Forward–backward refinement | Existing M2 implementation and historical P2 factorial framework. | No new standalone threshold gain demonstrated on P3 split. Keep rejection safety and M2 defaults. |

Motion-prior implementation source: `96be1b2ee6d868967c09522f342be29acb46b1e2`. Its algorithm/config identity is distinct; defaults are unchanged. Protocol and raw synthetic aggregate: `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json` and `motion-prior-dev-results.json`.

## 9–12. Experiment protocol, results, and trade-off

The new motion-prior protocol was preregistered. It used seeds 46201 and 46207, 20 frames each, 256×192 images, 1.4/0.6 px gradual translation, identical baseline/config and no cache. Each method had 950 eligible slots per seed. Both variants had 100% coverage and PCK@5, no gross errors, and no first/carried losses. Common-support mean errors were 0.02842 px and 0.03176 px respectively, identical between M1 and the prior per seed. Median runtime was 213.38 vs 244.66 ms on seed 46201 and 231.61 vs 178.15 ms on seed 46207. With no quality or loss improvement and inconsistent runtime, the candidate gate failed. The untouched synthetic test seed 46213 was not opened.

The historical held-out pairwise synthetic baseline had M0/M1/M2 coverage 100.0/71.05/65.14%, micro NME 18.42/1.46/0.43%, and PCK@5 66.57/70.29/65.14%. M2's lower error among surviving proposals came with lower hard-case coverage; coverage and conditional error cannot be read separately.

## 13–15. Drift, failure analysis and runner

On the separate baseline-only 120-frame synthetic sequence, M1/M2 coverage was 82.02/82.00%, micro NME 0.8219% each, and final-frame NME 1.9796%. M0 ended with 23.831 px mean error. This indicates drift on one synthetic gradual-motion proxy, not DMD behavior. No fixed/adaptive reference comparison exists.

P3 failure analysis separates observed solver/search/rejection outcomes from visual causes. No blur or occlusion is inferred from a numerical reason code. Q7 profiling identifies coarse search as a major measured stage; for medium-textured M1 it was roughly 86–89 ms of 198–274 ms tracker time. Several internal stages remain unmeasured separately. Multi-sequence memory growth is still outstanding.

The legacy offline runner remains compatible with its validated S01/S02 layout. The separate manifest preflight accepts synthetic arbitrary consecutive mappings (including synthetic S03 test cases), but generalized execution and atomic publication are not implemented. R02 is still blocked on an authorized package with mapping, hashes, ACL/license, reviewed seed and locked config. No DMD runner execution occurred here.

The Q7 memory study ran one warmup plus four 12-frame synthetic sequences in one Node process. After GC and sequence release, RSS was 49.10–50.17 MB, heap used 5.85–5.92 MB, external memory 4.32–4.40 MB, and array buffers 1.34–1.75 MB. RSS did not grow monotonically across the four samples; this small run is not a memory-leak certification. Details and frame samples are in `q7-memory-growth-results.json` and `P3_Q7_MEMORY_PROTOCOL.json`.

## 16–18. Limitations, readiness and next actions

- Synthetic results are not DMD evaluation, annotator efficiency, or production latency.
- Before this update, the traceability matrix had 28 `DONE`, 9 `IN_PROGRESS`, 2 `BLOCKED_DATA_HANDOFF`, 1 `DEFERRED_CONTRACT`, and 1 `DONE_WITH_LIMITS` rows. After recording the motion-prior and bounded memory results, the statuses are 28 `DONE`, 8 `IN_PROGRESS`, 2 `BLOCKED_DATA_HANDOFF`, 1 `COMPLETE_NO_CANDIDATE`, and 2 `DONE_WITH_LIMITS`. Q1.8 awaits Lead decision; fixed/adaptive reference work and detailed internal-stage profiling remain incomplete.
- No candidate is selected. M1/M2 remain the comparison baseline. Do not open seed 46213 until a candidate is frozen under a new decision.
- Next independent work: implement and test generalized manifest-driven execution without changing S01/S02; expand memory sampling across longer/larger sequences and additional process runs; design a reference-strategy interface that preserves honest frame identities; add detailed internal-stage profiling if time permits.
- Required quality gates for the final revision include build, tracking tests, research-runner tests, Python tests, scope/layout, diff checks, and CI on the new PR head.

## Mentor summary

P3 did not yield a winner because modest coverage gains failed the accuracy/runtime gates and other one-factor changes were neutral or harmful. We kept the M1/M2 baseline and implemented one isolated motion-prior experiment; it matched baseline quality on two easy synthetic sequences and therefore was not selected. We have a concrete failure and runtime audit, and we will not claim a real-data improvement until the authorized reviewed-seed/evaluator handoff and controlled validation are available.
