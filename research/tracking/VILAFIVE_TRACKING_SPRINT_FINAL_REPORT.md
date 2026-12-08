# Báo cáo sprint tracking VilaFive Q1–Q8

**Trạng thái:** `SPRINT_PARTIAL_WITH_VERIFIED_BLOCKERS`.

Phần nghiên cứu synthetic và audit được phép đã tạo evidence có thể kiểm tra. Q5 reference strategies đã được so sánh offline với giới hạn synthetic đã ghi; Q6 generalized execution và R02 handoff còn thiếu; Q7.3 long-sequence memory đã đo nhưng chỉ trên một host/process, còn một số timer nội bộ chưa đo. Q4 có pairwise held-out và checkpoint long-sequence riêng, đều baseline-only. Không tuyên bố sprint hoàn tất hoặc đạt Top 1.

## Tóm tắt điều hành

- Q1: hardening analyzer và audit read-only 24 historical P2 freezes; 9 mutation tests pass; PR #67 đã merge. Audit HEAD vẫn được giữ trong historical local branch/worktree.
- Q2: failure analysis và synthetic 120-frame reproduction đã chạy. DMD-derived diagnostic tables và figures ở private output; không đưa dữ liệu đó vào Git. Nguyên nhân hình ảnh không được suy ra khi không có image review.
- Q3: 17 one-factor experiments trên synthetic dev. Không candidate nào đạt toàn bộ gate đã đăng ký; giữ M1/M2 hiện hành. Motion-prior initialization vẫn deferred vì contract không nhận prior theo từng point và không dùng ground-truth motion làm initializer.
- Q4: metric tests pass; baseline M0/M1/M2 chạy một lần trên pairwise synthetic held-out và trong checkpoint 120-frame riêng (seed 92003). Không có candidate để xác minh.
- Q5: ba reference strategy và giới hạn contract được ghi lại; fixed/adaptive chưa benchmark.
- Q6: R02 không chạy vì chưa có R02 reviewed-seed/config handoff; folder hiện có batch S01/S02 lịch sử R01 nên không chạy lại P0/P1/P2. Preflight S03 synthetic kiểm tra full PNG payload; trusted-config comparison đã có test, nhưng generalized execution/freeze và atomic publish vẫn thiếu.
- Q7: P3 profiling ran six synthetic cases with two warmups and six measured repeats for M1/M2; stage, stress, resource and Pareto CSVs are present. A follow-up measured four 120-frame synthetic sequences in one process; internal stage timers remain unmeasured.
- Q8: guide tiếng Việt, bài trình bày và defense Q&A đã tạo.

## Branches, provenance và PR

- Repository: `VilaFive/N1-02C-Landmark-Propagation`; GitHub login xác minh là `ThanhQuangPK03714`.
- Main baseline khi bắt đầu: `d1ae3fffe7f7f5592d0e15edcef247927ec91375`.
- Audit branch: `tracking/VF-046-p2-audit`, HEAD `697f80b06b86dfc1464b2470ef4cf7395bc7167c`, PR [#67](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/67). PR chưa merge; scope, backend, extension-core, Windows setup and extension package SUCCESS; publish SKIPPED per workflow.
- Research branch: `tracking/VF-046-p3-dev-accuracy`; PR [#68](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/68), head `ec61767cf2790f1c802bda41f21d064c803c02ac` at this report checkpoint. PR remains open; review decision pending.
- P2 historical source được giữ nguyên; P0/P1/P2 không chạy lại. P3 dev, held-out và Q5 debug evidence đều ghi rõ synthetic class.
- File `docs/METHODOLOGY.md` có thay đổi người dùng từ trước ở worktree gốc; được giữ nguyên và không thuộc nhánh P3.

## Q1 — P2 analyzer audit

Analyzer kiểm tra effective numerical config và flags, config/source provenance, identity/state consistency, uniqueness của diagnostics, lineage/frame hop và reconciliation của timing. Negative tests bao gồm config tamper tự-consistent, source-head tamper, diagnostic trùng, mismatch state, timing âm, lineage identity mismatch và prediction artifact bị sửa nhưng recompute checksum. 9 focused analyzer tests pass; 24 historical freezes/15 artifacts được audit read-only. Báo cáo raw và finding matrix chứa DMD-derived details nên chỉ lưu private. PR #67 cần Lead review.

## Q2 — Failure analysis

Full-sequence analysis tách first loss khỏi carried loss, diagnostic stage khỏi accuracy, và quan sát solver khỏi giả thuyết thị giác. Synthetic seed 46046 có 120 frame/119 step, được tách khỏi P3 dev/test. Q2 pack chứa bảng first loss, carry, vùng mặt, stage, eigen/convergence, drift offsets, survival, loss/runtime cùng SVG. Các artifact dựa trên DMD diagnostics vẫn ở private storage. Chúng không đo gold accuracy và không chứng minh blur/occlusion/lighting/head pose.

## Q3/Q4 — Synthetic accuracy research

Protocol khóa trước khi tuning; test seeds và schedules riêng dev. Normalizer là khoảng cách giữa midpoint góc mắt ground truth IDs 14/18 và 22/26. Lost giữ trong denominator coverage/PCK; empty support là N/A. Metric validation có 5 tests pass.

R3 dev có 318 method runs trên 17 one-factor experiments. Không factor nào đạt đồng thời ≥5% common-support NME gain, coverage loss ≤1 điểm phần trăm, PCK không giảm, p95 error budget và runtime budget. Ví dụ: window 31 tăng coverage 4 điểm nhưng NME gain chỉ khoảng 0.4% và p95 runtime vượt ngân sách; window 15 làm common-support NME xấu đi. Không có controlled combination được biện minh; candidate list rỗng.

Sau khi freeze source/config và ghi hash test manifest, baseline-only held-out chạy đúng một lần trên 7 fixture × 3 seeds, 1,050 eligible slots mỗi method:

| Method | Evidence | Coverage | Pixel mean | Pixel median | Pixel p95 | Micro NME | PCK@5 | Runtime median / p95 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| M0 | Synthetic test | 100.00% | 4.199 px | 0.405 px | 14.866 px | 18.42% | 66.57% | 0.072 / 0.255 ms |
| M1 | Synthetic test | 71.05% | 0.350 px | 0.055 px | 2.051 px | 1.46% | 70.29% | 236.4 / 5991.7 ms |
| M2 | Synthetic test | 65.14% | 0.117 px | 0.040 px | 0.335 px | 0.43% | 65.14% | 314.8 / 5854.4 ms |

M0 luôn đề xuất nên coverage cao nhưng có error lớn. M2 có error thấp trên proposals còn lại nhưng coverage hard-case thấp hơn M1. Runtime p95 dao động mạnh trên một Windows runtime; không phải production latency. Đây là pairwise synthetic evidence, không phải real-face/DMD generalization. Không có candidate held-out result vì không candidate được chọn.

### Held-out long-sequence checkpoint riêng

`P3_HELDOUT120_REPORT.md` ghi baseline-only run 120 frame/119 bước đã khóa riêng. M0/M1/M2 lần lượt đạt coverage 100%, 82.02%, 82.00% và micro NME 16.7549%, 0.8219%, 0.8219%; M1/M2 đều mất 10 slot ngay transition đầu, M2 mất thêm một slot. Đây là kiểm tra drift synthetic, không phải candidate verification. Prediction/lineage thô ở private temp output; báo cáo ghi SHA-256 của aggregate summary.

## Q5 — Reference strategy

Consecutive LK là baseline được hỗ trợ hiện tại. Fixed seed và adaptive keyframe cần reference non-adjacent. Shared step/pairwise validation yêu cầu frame adjacency; không được giả frame liền kề hoặc thay đổi shared contract trong task này. Vì vậy fixed/adaptive comparison và offline prototype chưa chạy. Report có strategy matrix, adaptive policy proposal dựa trên tracker-visible inputs, cùng blocker/interface proposal. Không tạo human seed, approval hoặc hồi sinh lost.

## Q6 — Manifest runner / R02

Preflight status `BLOCKED_DATA_HANDOFF`: không có reviewed-seed/config R02 package đầy đủ. Chỉ được kiểm tra role folder 04_tracking; folder này có R01 S01/S02 và reviewed seeds đã được Lead cho phép nội bộ. Không truy cập role folder khác hoặc gold/evaluation; không chạy lại historical P0/P1/P2. `run-dmd-offline.mjs` hiện chỉ thực thi S01/S02 và giữ mapping/checksum, seed review, config/runtime provenance, path, cancellation, lock và atomic no-overwrite. Preflight S03 synthetic kiểm tra manifest tùy dải frame, full PNG payload, taxonomy/seed linkage và đường dẫn. Trusted-config hash/algorithm/method/candidate checks đã được thêm, gồm kiểm tra manifest tự đổi config rồi tự tính lại hash. Phần preflight này chưa chạy tracking hoặc publish manifest freeze; generalized execution, S01–S05 end-to-end compatibility và generalized atomic publishing vẫn chưa triển khai.

## Q7 — Profiling và stress

`P3_PROFILING_REPORT.md` describes a new P3 profile on a locked synthetic dev matrix (six cases, two warmups and six repeats for M1/M2). `stage_latency.csv`, `stress_test_results.csv`, `resource_usage.csv`, `pareto_frontier.csv`, and `P3_Q7_PROFILE_CHECKSUMS.sha256` contain the measured rows. Low-texture coverage was 0% for both methods; repeated-pattern coverage was 48% for M1 and 0% for M2. Predictions were deterministic and inputs unchanged across all 72 measured runs. Repeated-pattern p95 exceeded 4.3 seconds on this shared Windows Node runtime, a case-specific observation rather than a general performance estimate.

Available timers split input validation, grayscale conversion, Gaussian pyramid, coarse search, forward LK, and output validation. Gradient calculation, interpolation, allocation, backward LK, FB validation, normalization, and reference strategy are not separately timed. Resource rows are per-repeat snapshots. A follow-up memory run used one 120-frame warmup and four 120-frame measured synthetic sequences in one process; Q7.3 is `DONE_WITH_LIMITS`, with additional host/process replication and internal timers still outstanding.

## Q8 — Handoff học thuật toán

Đã tạo `TRACKING_ALGORITHM_GUIDE.md`, `TRACKING_MENTOR_PRESENTATION.txt` và `TRACKING_DEFENSE_QA.md`. Các file giải thích brightness constancy, optical-flow constraint, LK least squares, eigenvalue, pyramid, coarse patch matching, interpolation, fallback, forward-backward, drift, reference, NME/PCK/coverage và annotator trade-offs. Không có correction/frame hoặc time/sequence thật được tuyên bố.

## Tests, scope, CI

- `npm test`: build và extension suite PASS, 324/324.
- Combined selected research suites: analyzer 2/2, manifest preflight 5/5, P3 metric 5/5, Q7 frontier 1/1, and offline runner 31/31; 44/44 total.
- Python scope unittest: 12/12 PASS.
- `git diff --check`, `python scripts/check_scope.py --layout`, and branch base/head scope check: PASS.
- PR #68 CI on `ec61767cf2790f1c802bda41f21d064c803c02ac`: scope, backend, extension-core, windows-setup and extension-package SUCCESS; extension-publish SKIPPED by workflow. PR #67 CI remains green at `697f80b06b86dfc1464b2470ef4cf7395bc7167c`.

## Artifact index

- `Q1_Q8_REQUIREMENT_TRACEABILITY_MATRIX.csv`: per-requirement status and remaining issue.
- `P3_EXPERIMENT_PROTOCOL.md`, `P3_HELDOUT120_PROTOCOL.json`, `P3_HELDOUT120_REPORT.md`, `P3_Q7_STRESS_PROTOCOL.json`, `P3_PROFILING_REPORT.md`, the four Q7 CSVs and their checksums, synthetic manifests, candidate freeze, dev/test summaries and six SVG charts.
- `P3_DEV_RESULTS.md`, `P3_ACCURACY_RESEARCH_REPORT.md`, `metric_validation_report.md`.
- `REFERENCE_STRATEGY_REPORT.md`, `MANIFEST_DRIVEN_RUNNER.md`, `manifest-preflight.mjs` and tests, `R02_PREFLIGHT_REPORT.md`, `P3_PROFILING_REPORT.md`.
- Q8 guide, presentation and Q&A documents.
- Private audit and Q2 raw reports are excluded from the repository; checksums and local execution ledgers remain in ignored/private storage.

## Next actions

1. Lead reviews PR #67 and PR #68 and their current CI results.
2. Lead supplies the authorized R02 reviewed-seed batch and evaluator confirms the allowed aggregate handoff.
3. Specify a non-adjacent offline reference API before fixed/adaptive tests.
4. Measure multi-sequence memory growth and any requested additional Q7 internal timers.
5. Run the still-pending held-out 120-frame and expanded Q7 stress matrix only after a new frozen protocol.

## Checkpoint update — 08/12/2026

This checkpoint supersedes the older PR/test counts and pending items above where they conflict. At the 08/12 update, the requirement matrix records 30 `DONE`, 0 `IN_PROGRESS`, 2 `BLOCKED_DATA_HANDOFF`, 1 `COMPLETE_NO_CANDIDATE`, and 8 `DONE_WITH_LIMITS` of 41 requirements (73.17% are `DONE`). Q1.8 is `DONE`: PR #67 merged as `ce6e7a9`; its original audit HEAD was later preserved by an archive tag and private bundle. Q6.2 and Q6.4 have synthetic execution and exact M1/M2 legacy parity evidence. Q6.3 now has post-preflight fault-injection coverage and remains `DONE_WITH_LIMITS` because its filesystem lock coordinates only cooperating processes. Q6.1/Q6.5 remain blocked on R02. No historical DMD P0/P1/P2 run was repeated.

Q7.3 now has a preregistered long-sequence synthetic measurement: one 120-frame warmup and four measured 120-frame sequences (476 measured steps) in a single Node v22.17.1 process. Sequence runtime was 21.67–21.96 s; post-GC RSS 74.36–78.50 MiB, heap 5.77–5.94 MiB, external memory 4.00–8.40 MiB, and array buffers 1.26–5.50 MiB. This one host/process run does not establish memory-leak presence or absence. Gradient, interpolation, patch-allocation, backward-LK, FB-validation, normalization and reference-selection timers remain unmeasured separately.

Git/PR checkpoint before cleanup: the authorized working branch is `tracking/VF-046-optical-flow`; push `756005893bda3b870cb01f9f7daca3acb2c1d185` matched origin and PR #69 was open. Historical cleanup was subsequently authorized in the user-provided Lead instruction and completed with source preservation. See the continuation below for the exact refs and backup evidence.

At the earlier checkpoint, TypeScript build and `npm test` passed (377/377); later verification is recorded in the continuation below. The Python test command in the local environment could not import because `pydantic` was absent; CI backend tests passed after workflow dependency setup. All new execution evidence is synthetic. No merge was performed.

## Q6 execution checkpoint — 08/12/2026

This update supersedes the earlier Q6 paragraphs above. `run-manifest-tracking.mjs` now performs tracking from a versioned manifest and a separate approved-config file. It uses the validated PNG pixel buffers and existing M0/M1/M2 tracking engine, then writes predictions, lineage, run summary, input/source/runtime provenance and checksums into a staged freeze. It checks cancellation, cooperative exclusive locking, no-overwrite, staging cleanup, input/manifest/source/runtime changes and the published checksum set. The legacy S01/S02 runner was not replaced and its M1/M2 defaults/config hashes were not edited.

Synthetic acceptance executed 5 independent sequences × 120 frames × M0/M1/M2 through the CLI: 15 freezes, 119 target steps and 5,950 nominal slots per sequence/method; 29,750 slots per method and 89,250 total. The summary and all freeze paths/checksum-file digests are in machine-local `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; `acceptance-report.json` SHA-256 is `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`. M1/M2 lost points remain null/unknown. These are synthetic nominal slots, not coverage, accuracy, or gold-eligible counts. The target regression suites passed; Python tests were blocked by the missing `pydantic` package.

Q6.1/Q6.5 remain `BLOCKED_DATA_HANDOFF`; this run did not open R02, gold, or evaluation data. Q6.4 is `DONE`: legacy S01/S02 regression, generalized S01–S05 acceptance and exact M1/M2 parity on an identical synthetic S01 input pass. Q6.3 is `DONE_WITH_LIMITS`: mid-run source/input mutation and forced staging-write failure were not injected; the filesystem lock coordinates cooperating invocations. The five-sequence acceptance establishes CLI execution and freeze creation, not DMD readiness or accuracy.

### Branch cleanup readiness

No explicit Lead authorization to delete historical tracking branches was found in the handoff, so no ref or worktree was removed.

| Branch/ref | Local SHA | Remote SHA | Reachability from tracking branch | Unique commits | Worktree/WIP | Backup | Approval |
|---|---|---|---|---:|---|---|---|
| `main` | `e0de099` | none | reachable | 0 | not checked out | not needed for unique history | keep; no deletion approval |
| `origin/main` | — | `cbb60e7` | ancestor | 0 | n/a | n/a | keep |
| `tracking/VF-046-optical-flow` | current HEAD | same current branch ref | self | — | primary worktree; clean after implementation/report commits | n/a | authorized active branch |
| Historical refs before cleanup | `d7ace8c`, `697f80b`, `19fdc6a` | P2 Ablation remote existed | P2 Audit had 2 unique commits, patch-equivalent to PR #67 squash merge; P3 reachable | 0 / 2 / 0 | clean worktrees, then detached | archived before deletion | user instruction confirmed Lead authorization |

## Continuation — branch archive, Q6.3 and verification (08/12/2026)

Historical local branches `tracking/VF-046-p2-ablation`, `tracking/VF-046-p2-audit`, and `tracking/VF-046-p3-dev-accuracy` were deleted after the worktrees were detached. Remote `tracking/VF-046-p2-ablation` was deleted; P2 Audit and P3 remotes were already absent. No other branch was changed. Local and remote `tracking/VF-046-optical-flow` remain at `9cafeb49ee2e245eb0103486cf158e4003da359e` at the time of this cleanup. The three annotated tags point to the exact historical tips: `archive/vf046-p2-ablation` → `d7ace8c52e8021161db779a9391b2b38e8f885bc`, `archive/vf046-p2-audit` → `697f80b06b86dfc1464b2470ef4cf7395bc7167c`, and `archive/vf046-p3-dev-accuracy` → `19fdc6a6df8a45bc23931095e04873b4ebdae68e`. The P2 Audit tree equals PR #67 merge `ce6e7a9`; its two commits remain readable by tag and bundle. Ten historical tracking source SHAs, including P2 benchmark source `893eab9455117daa367cb5a0036f796c159d21ca`, were verified as commit objects.

Private ignored bundle: `.local/backups/vf046-tracking-branch-cleanup-20261208.bundle`; `git bundle verify` passed, an independent bare clone restored all four tips and P2 benchmark source, and SHA-256 is `8B8E455CEA1D92DA1EA662D56350024E421B50893ECAEE739AED4A61292AB9AD`. The three archive tags were pushed; the only remote branch deletion was the approved P2 Ablation branch. All historical worktree directories and ignored artifacts remain intact in detached state.

The synthetic Q6 acceptance report SHA-256 remains `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`; all 60 per-freeze checksum entries passed and the full artifact directory was copied from TEMP to ignored `.local/backups/` without overwriting. Freeze source checkpoint is `0b4cd2052a75207377585d3afe89d39d62c4b59d`, distinct from report HEAD `9cafeb49ee2e245eb0103486cf158e4003da359e`.

Q6.3 now tests six post-preflight mutations (source, runtime, frame, seed, manifest, approved config), staging-write failure, cancellation before publish, output appearing after preflight, and concurrent invocation. Targeted fault tests passed 10/10; `npm test` passed 377/377; the full tracking research suite passed 73/73. Failed runs cleaned only owned staging/locks; a foreign output marker survived. The lock is cooperative and does not secure races from processes that ignore it. Q6.1/Q6.5 remain `BLOCKED_DATA_HANDOFF`; no gold, DMD or held-out seed was read and no accuracy candidate was added here. PR #69 remained open at the last checked GitHub state; no merge was performed.

Q7 detailed timing was run from `c4b6d1ff9ae7035fe52ade86a28a45e094e7e6f8`; three synthetic cases × M1/M2 × nine measured repeats per timing mode produced exact parity in all six pairs. Median overhead varied from −4.60% to +6.69% and is noisy; 63–90% of tracker time received stage attribution. The remaining time is left unattributed. Results are in `research/tracking/q7-detailed-stage-results-20261208.json`, SHA-256 `84D378FC806691AA21C2E84F2904BAE7A26DA796EDB8100B4ECF321FBA79F041`. Reference-selection and distinct output-normalization timings are still outstanding because those operations do not occur in the pairwise StepTracker path. No candidate was selected.

## Adaptive Reference V2 checkpoint update

The final locked V2 run used committed source `f4654e363dd175964f88b8cb6901f477b4ddfe66`. On synthetic dev seeds 46501/46507, bounded-age adaptive reference plus same-step fallback passed the preregistered development gate: 100% coverage/PCK, zero gross errors, common-support NME reductions of 44.52%/35.88%, and median runtime ratios of 0.971×/1.003× versus consecutive M2. Fixed seed remained a negative control. The reserved test seeds remain unopened; no product candidate or real-data conclusion is claimed. M1/M2 defaults are unchanged and R02 remains blocked.

## LK refinement checkpoint update

An isolated affine gain/bias LK refinement option passed the preregistered synthetic development gate on seeds 46601/46607: illumination coverage reached 100% from a 4–28% baseline, mean error fell 96.8–99.6%, and clean/noise control error increases were under 0.01 px. Test seeds 46613/46619 remain unopened; this is not a product selection. Bounded damping did not pass as an illumination remedy. No M1/M2 defaults changed.

## Final checkpoint — 2026-12-08, after advanced-research updates

- Code and CI passed on `tracking/VF-046-optical-flow` at `0e7d511effbbb0798d0db9d7f352e8dfbe19709f`; the final report-only commit follows. This is the only local and remote Tracking branch. Local `main` was not changed. PR #69 is OPEN; no merge was performed.
- Historical local branches deleted: `tracking/VF-046-p2-ablation`, `tracking/VF-046-p2-audit`, `tracking/VF-046-p3-dev-accuracy`. Remote P2 Ablation deleted; P2 Audit/P3 were already absent. Exact-tip archive tags and their SHAs are listed above. The private bundle is valid and independently restorable; SHA-256 `8B8E455CEA1D92DA1EA662D56350024E421B50893ECAEE739AED4A61292AB9AD`.
- Advanced research: motion-prior V1 matched baseline quality on two gradual-motion seeds and was not selected. Adaptive Reference V2 passed its two-seed synthetic dev gate (coverage/PCK 100%, common-support NME −44.52%/−35.88%). Affine LK gain/bias compensation passed its two-seed synthetic dev gate (illumination coverage 4–28% → 100%, error reduction 96.8–99.6%, clean/noise delta ≤0.0092 px). Bounded LK damping was not selected. The backward-initialization ablation remains case-dependent; no bounded backward retry was selected. All newly reserved test seeds remain unopened, and no M1/M2 defaults changed.
- Q7 detailed profile: six M1/M2 case pairs had exact prediction parity; measured overhead −4.60% to +6.69%; stage attribution 63–90%; sampled bilinear time is capped/approximate. The 1 warmup + 4 × 120-frame memory study and Q6 five-sequence acceptance remain the original checksum-verified artifacts, not rerun.
- Final local verification: `npm test` 377/377; tracking research suite 78/78; Python backend 7/7; targeted Q6.3 fault injection 10/10; scope/layout, base-to-head scope check, diff check and both new research artifact checksums passed. PR CI on the code head passed backend, extension-core, extension-package, scope and Windows setup; extension-publish was skipped by workflow.
- Q6.1/Q6.5 remain `BLOCKED_DATA_HANDOFF`. No R02 or gold/evaluation data was opened. Mentor materials were updated; this remains synthetic evidence, not a Top 1 or real-face claim.

## VF-046 frozen-candidate audit — 2026-12-09

The preregistered Adaptive Reference V2 synthetic test passed on seeds 46513/46519: 100% coverage/PCK, zero gross errors/loss, common-support NME reductions 41.21%/45.07%, and median runtime ratios 1.019×/0.848×. This is `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, and offline research-candidate evidence for the acceleration/reversal fixture only.

Affine LK gain/bias failed its locked test because clean error rose 0.01041 px on seed 46619, exceeding the unchanged 0.01 px budget. It remains single-step evidence. A new V2 generalization development study (rotation, localized deformation, persistent occlusion, reference mismatch) failed its 10% NME gate on all eight comparisons; one occlusion case also exceeded the runtime budget. Reserved generalization seeds 46713/46719 remain unopened. No default changed; product approval and real-data evaluation remain pending. R02 is still blocked on authorized reviewed-seed handoff. See the reference/LK reports and frozen checksum manifest for full results.

Short update for Lead Hải: VF-046 branch cleanup and provenance backup are complete; PR #69 remains open with CI passing. Adaptive Reference V2 and LK photometric refinement pass synthetic dev gates, while motion prior and damping remain unselected. R02 is still blocked; held-out seeds were left untouched; no defaults changed and no merge was performed.

## VF-046 frozen-candidate audit update — 2026-12-09

The preregistered Adaptive Reference V2 test passed once on synthetic seeds 46513/46519: 100% coverage/PCK, zero gross errors/loss, common-support NME reductions 41.21%/45.07%, and median runtime ratios 1.019x/0.848x. Status: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, and offline `RESEARCH_CANDIDATE` evidence for the acceleration/reversal fixture only.

Affine LK gain/bias failed its locked test because clean error rose 0.01041 px on seed 46619, above the unchanged 0.01 px budget. It remains single-step evidence. The separate V2 generalization dev study (rotation, localized deformation, persistent occlusion, reference mismatch) failed the 10% NME gate for all eight comparisons; one occlusion case exceeded the runtime budget. Reserved generalization seeds 46713/46719 stayed unopened. M1/M2 defaults remain unchanged; product approval and real-data evaluation remain pending. R02 remains blocked on the authorized reviewed-seed handoff. Detailed reports and checksums are in the linked research artifacts.
