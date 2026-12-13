# VF50-STGR V2.1 — Persistent Geometry & Re-acquisition

Ngày 13/12/2026. **NO_GO cho thay thế baseline, integration hoặc production.** Đã sửa các lỗi temporal có reproducer, triển khai kernel chung browser-local/Python-controller, train thật sáu kiến trúc bằng CUDA, tiếp tục hai trial bằng on-policy data aggregation và chạy closed-loop calibration. **Chưa chứng minh chất lượng V2.1 tốt hơn Geometry 2.0.1 trên fixture mới.** Không gọi tests PASS là accuracy, không chọn abstain toàn bộ rồi gọi thành công.

Không sinh/mở holdout V2.1: dev/calibration chưa đạt recall hữu dụng 50% cùng risk gate. Không mở lại holdout V1/V2 cũ. V1/V2 source, checkpoint và evidence giữ nguyên; chỉ thêm `research/tracking/vf50_stgr_v21/`. Không sửa M0/M1/M2 production, shared contract, module khác, dependency hoặc publisher.

## 26 mục bàn giao

| # | Nội dung | Kết quả đã đo / giới hạn |
|---|---|---|
| 1 | Nguyên nhân recall V2 thấp | Candidate-generation ceiling trên dev mới thấp: oracle cũ 23.95%; đúng candidate còn bị search/geometry/image gate loại. Seed mắt gần đóng và non-rigid expression là khó khăn thiết kế xác nhận từ renderer; không suy nguyên nhân DMD. |
| 2 | Lỗi temporal | Reproducer xác minh age hết hạn dù recovery; dependency depth cộng ở candidate và commit; motion gap chỉ cộng một bước. Đã tách clock, tích phân dt, charge depth một lần và giữ source riêng. |
| 3 | Benchmark 2.0.1 | 2.0.0 và 2.0.1 đều TP=2793, WL=54, FA=0 trên 17010 lost eligible mới; fallback không làm đổi aggregate này. |
| 4 | Persistent recovery | Fresh root image evidence có thể duy trì machine hypothesis >100 frame; M2 last-observation clock không bị reset giả. Test sau 101 frame blank, re-acquisition rồi tiếp tục recovery PASS. Không là chứng minh 100% video. |
| 5 | Pose-aware re-acquisition | Pyramid coarse search, whole-image lattice, rotation/scale refinement, ambiguity/duplicate rejection, image-backed pose. Affine có M2 support; full-loss registration hiện similarity 2D, chưa 3D estimation/general perspective. |
| 6 | Local geometry | Separate anatomical arcs cho mắt/môi, quadratic displacement, nose linear residual, along-contour identity/upper-lower checks, group image coherence ≥3 support. Coincident lids/lips không bị mặc định là lỗi. |
| 7 | Reference bank | Immutable human tier + reliable M2/mixed/machine frame tiers; per-slot source/depth/quality/age, bounded six frames and max three references/slot. Machine slot trong mixed frame vẫn là machine. |
| 8 | Joint optimization | Discrete coordinate descent trên tập candidate an toàn; robust image/global/local/temporal/reference/neural energy, ba vòng hữu hạn, M2 fixed. Không phải full continuous bundle adjustment. Final image revalidation luôn chạy. |
| 9 | Deep Learning | V1 encoders/runtime tái sử dụng đúng code: MLP, GNN, GNN+GRU, GNN+TCN, GAT+GRU, two-layer STGR. Geometry-conditioned feature74; head5 là listwise four-candidate/reject-all, không giả năm head độc lập. |
| 10 | Số parameters | 2196 / 2996 / 4628 / 4564 / 4692 / 5428 tương ứng bảng. Model được chọn trong finalists là MLP (2196); GNN không được giữ mặc định vì tên kiến trúc. |
| 11 | Dataset | Train 12 seq/2160 frame, dev 6/780, calibration 4/540, performance-only 600; procedural markerless, real M1/M2, identity seeds disjoint. Locked planned 4 seq nhưng chưa sinh. |
| 12 | Ablation | Own fresh end-to-end rollout cho temporal, registration, local, bank, joint, MLS; bảng cùng fixture. Preliminary architecture screens trước correctness fix registration; hai finalist được chấm lại sau fix. |
| 13 | Calibration | Mỗi policy tạo session/process mới, inference model thật, cập nhật memory/bank theo acceptance của chính policy. Hai policy bắt đầu khác state tại F30; không conditional replay. Không policy đủ điều kiện. |
| 14 | Recovery đúng/sai | Dev geometry V2.1 TP=2880, WL=99, FA=0; learned finalist TP=1149, WL=21, FA=0. |
| 15 | Precision/Recall | Geometry 96.68%/16.93%; learned 98.21%/6.75%. Baseline 2.0.1 98.10%/16.42%; chưa có cải thiện chất lượng phù hợp để thay thế. |
| 16 | ID7 và nhóm | Geometry ID7 97/360, WL=0; learned 44/360; baseline 2.0.1 96/360. Bảng nhóm bên dưới. |
| 17 | Long-term | Geometry longest correct recovery run 90 frame trong dev; re-loss transitions 181. Episode được đo, chưa ổn định như mục tiêu. |
| 18 | NME/PCK | Learned NME sequence-macro 2.43%; PCK@2/5/10 41.56%/53.98%/55.63%. Common M2 support NME 2.50%, M2 giữ nguyên. |
| 19 | Runtime | Actual M2 full Node pipeline 120 frame p50/p95 332.32/410.61ms, 600 201.76/413.35ms. M2 dominates; no compressed decode. |
| 20 | Browser | BLOCKED_NOT_MEASURED: CUA apps/browsers rỗng; Chrome/Edge unavailable. HTTP/module smoke không là UI acceptance hoặc browser timing. |
| 21 | Pilot | NOT_MEASURED. Reuse PilotLog operation/time schema, matched-scope/QC gate; chưa nối native events hoặc có lượt annotator. Không có 99% reduction. |
| 22 | Tests | Fresh full verification 591 PASS, 0 FAIL/SKIP; source-head trong verification. Neural parity sáu model max error 2.71e-06; báo riêng không cộng lặp. |
| 23 | Git commit | Core numerical source `fe184cf`; provenance-only fix `f62bc8c`, exact proposal/feature invariance trên 780 dev frames đã đo. Docs/evidence commit theo sau; không rewrite history. |
| 24 | PR | #78 vẫn Draft/conflicting; không gọi merge-ready từ scope/QC PASS. Không main/force-push/rebase/reset/auto-merge. |
| 25 | Blockers | Browser unavailable; offline cần Lead protocol; real-data/pilot/native annotation QC chưa có grant; driver benchmark chưa đầy đủ; quality/risk chưa đạt. |
| 26 | GO/NO_GO | NO_GO. Bảo toàn baseline/evidence, chưa mở holdout mới, không production approval hoặc Top1 claim. |

## Cùng fixture mới — so sánh thực nghiệm

Counts/coverage/recall/precision là micro. NME/PCK/pixel summary là sequence-macro; đọc cùng coverage và eligible denominator, không suy NME thấp hơn thành accuracy tốt hơn. Tất cả eligible unresolved vẫn là miss. Test tolerance 5px Euclidean Visible synthetic, không thay nghiệm thu guideline toàn bộ annotation.

| Method | TP | WL | Negative FA | Recall | Precision | Coverage | NME macro |
|---|---:|---:|---:|---:|---:|---:|---:|
| M0 | 2707 | 14303 | 3150 | 15.91% | 13.43% | 100.00% | 17.76% |
| M1 | 473 | 319 | 0 | 2.78% | 59.72% | 54.38% | 3.42% |
| M2 | 0 | 0 | 0 | 0.00% | N/A | 52.15% | 2.50% |
| GeometryV2 | 1775 | 219 | 43 | 10.44% | 87.14% | 57.76% | 2.63% |
| STGR_V1 | 1667 | 170 | 6 | 9.80% | 90.45% | 57.32% | 2.61% |
| Geometry 2.0.0 | 2793 | 54 | 0 | 16.42% | 98.10% | 60.16% | 2.37% |
| Geometry 2.0.1 | 2793 | 54 | 0 | 16.42% | 98.10% | 60.16% | 2.37% |
| V2.1 geometry | 2880 | 99 | 0 | 16.93% | 96.68% | 60.53% | 2.42% |
| V2.1 learned ranking (MLP) | 1149 | 21 | 0 | 6.75% | 98.21% | 55.44% | 2.43% |
| final-no-temporal | 1686 | 68 | 0 | 9.91% | 96.12% | 57.09% | 2.48% |
| final-no-registration | 1858 | 39 | 0 | 10.92% | 97.94% | 57.49% | 2.46% |
| final-no-local | 1834 | 86 | 0 | 10.78% | 95.52% | 57.55% | 2.52% |
| final-fixed-bank | 3394 | 198 | 0 | 19.95% | 94.49% | 62.26% | 2.40% |
| final-no-joint | 2880 | 99 | 0 | 16.93% | 96.68% | 60.53% | 2.42% |
| final-mls | 2836 | 99 | 0 | 16.67% | 96.63% | 60.41% | 2.42% |

**V2.1 không thắng baseline 2.0.1 dưới utility đã đăng ký** (TP−25×errors) trên bộ này. Sửa temporal và methodology là có thật; kết quả accuracy vẫn negative. Các removal sweeps là end-to-end cùng final numerical kernel, không phải conditional trace replay. `no-temporal` bỏ temporal candidate, vẫn giữ state/clocks cho nguồn thông tin khác; không gọi đó là loại bỏ mọi thông tin temporal. MLS thêm cost nhưng không cải thiện nên mặc định off. V2 G4/TPS giữ ở comparator, không tự mang tất cả vào default mới.

## Neural training và rollout data aggregation

| Architecture | Parameters | Device | Train seconds | Preliminary dev TP | WL | Utility |
|---|---:|---|---:|---:|---:|---:|
| MLP | 2196 | cuda | 20.39 | 1528 | 16 | 1128 |
| GNN | 2996 | cuda | 29.80 | 1714 | 48 | 514 |
| GNN_GRU | 4628 | cuda | 51.76 | 1667 | 30 | 917 |
| GNN_TCN | 4564 | cuda | 20.52 | 1794 | 49 | 569 |
| GAT_GRU | 4692 | cuda | 23.56 | 1671 | 43 | 596 |
| STGR_2layer | 5428 | cuda | 17.58 | 1962 | 51 | 687 |

Training dùng synthetic GT chỉ trong target/loss. Inference signature chỉ có pixels, M2, seed, identity và policy. Features `[T,50,74]` gồm 37 values + availability masks: candidate evidence/displacement, motion/uncertainty clocks, source masks và neighbor support. V1 graph indices 10/35 được giữ tương thích sender/neighbor reliability, nhưng feature names/version riêng V2.1. Graph 47 BP1 edges + self loops; không thêm cross-group edges mà không ablate.

Six architecture trials; MLP và GNN+GRU được tiếp tục bằng một vòng on-policy data aggregation (features từ chính acceptance/reference feedback của model), hard examples candidate đúng nhưng policy bỏ lỡ. Đây là supervised aggregation, không differentiable image rollout/BPTT 600 frame. GRU/TCN context 8 frame cộng state causal dài hạn. Tổng training thực 182.70s; mỗi architecture continuation vẫn trong ≤24 epochs/≤90s training cap. GPU allocation thực đã được kiểm; peak GPU RAM chưa đo. Các continuation tăng TP nhưng thêm lỗi, không thắng utility nên không được chọn.

Giới hạn protocol: `development_rounds=2` được khai báo nhưng không được hard-enforce trong runner. Thực tế có thêm các prototype/correctness revisions (`r1`, `r2`, `final`, `clock`, `stable`), gồm sửa registration grid/scale và clock trước final measurement. Giữ toàn bộ outputs/history, không gọi đây là đúng hai lần chạy hoặc một dev chưa từng được xem. Sáu architecture trials, hai continuation trong cap từng architecture và tám calibration policy evaluations được báo đầy đủ; không có locked access. Kết quả dev là exploratory, không dùng để tuyên bố generalization.

Residual cùng support dev (các cửa sổ chồng lấn, n=13054): geometry 0.773px → residual 0.870px. **Residual off**; chưa chứng minh localization tăng. Visibility logits chỉ research; output proposal unknown, không tự gán Outside/Occluded. Raw sigma/ranking score chưa là xác suất đúng đã calibration. Ranking/rejection share one listwise head (4 candidates + none).

## Closed-loop calibration — không mở holdout khi chưa đủ điều kiện

| Policy | TP | WL | FA | Recall | Precision | Qualified |
|---|---:|---:|---:|---:|---:|---|
| geometry | 2887 | 41 | 0 | 30.87% | 98.60% | False |
| neural-0.5 | 1397 | 23 | 0 | 14.94% | 98.38% | False |
| neural-0.8 | 331 | 6 | 0 | 3.54% | 98.22% | False |
| neural-0.95 | 49 | 0 | 0 | 0.52% | 100.00% | False |

Mỗi hàng là rollout hoàn chỉnh từ session rỗng với model/uncertainty threshold/bank feedback riêng. Preliminary và final calibration records đều giữ nguyên; tổng tám policy evaluations, không chọn kết quả đẹp rồi bỏ lượt trước. Đăng ký usefulness recall ≥50%, precision≥99%, negative FA=0. Driver association benchmark chưa đầy đủ là gate độc lập; metadata identity không chứng minh đúng người. `qualifies` fail closed nếu thiếu identity evidence, dù coordinate metrics đạt. Calibration bốn sequence không cover đủ distractor/re-entry; không claim zero wrong-driver risk.

Ngưỡng 0.95 có 49 correct/0 wrong quan sát, **không phải thành công** vì recall 0.52%. Không freeze abstain-all và không mở locked để lấy số đẹp. Holdout V2.1 chưa được sinh/mở; không có kết quả held-out/generalization mới. Sequence bootstrap dev n=6 trong JSON; calibration n=4 không đủ theo helper, CI N/A. Zero observed errors không chứng minh zero population risk.

## Frame/semantic-slot failure atlas

Đơn vị là một M2-lost frame/semantic slot, exclusive primary reason. Per-slot CSV đầy đủ nằm ignored; GT/oracle chỉ scorer dùng sau inference. Oracle raw/refined/rankable tách riêng để không đổ lỗi ranking khi đúng candidate đã bị gate loại trước.

| Geometry diagnostic | Slots |
|---|---:|
| correct_recovery | 2880 |
| negative_reject | 3150 |
| correct_candidate_rejected_image_gate | 1786 |
| correct_candidate_rejected_semantic_geometry_gate | 695 |
| correct_candidate_rejected_lineage_gate | 154 |
| correct_raw_lost_in_search_or_pruning | 1340 |
| no_correct_candidate_generated | 10152 |
| ranking_selected_wrong_despite_safe_correct_candidate | 3 |

Oracle geometry raw 33.85%, image-refined 32.44%, **safe rankable 16.95%**. Không thể kỳ vọng neural ranking đạt recall 50–100% nếu đúng candidate chưa vào tập an toàn. Wrong-method/source tags không chứng minh nguyên nhân vật lý; không bịa rằng mọi case là sai pose/local deformation/reference. Semantic alias proxy=17; duplicate-driver same-ID proxy=0 (lower bound theo renderer +65px, không complete biometric identity benchmark). M2 shadow audit có 590 wrong trên 18540 eligible-valid slots; không coi tất cả M2-valid là đúng chỉ vì được giữ nguyên.

## Từng nhóm và ID7

| Nhóm | Geometry TP/lost eligible | Geometry WL | Learned TP | Learned WL |
|---|---:|---:|---:|---:|
| left_brow | 638/1770 | 0 | 355 | 0 |
| right_brow | 582/1800 | 19 | 194 | 3 |
| nose | 578/1560 | 2 | 190 | 2 |
| left_eye | 270/2760 | 13 | 26 | 0 |
| right_eye | 435/3120 | 45 | 81 | 6 |
| outer_lip | 190/3600 | 20 | 116 | 10 |
| inner_lip | 187/2400 | 0 | 187 | 0 |

Trái/phải theo BP1 driver, không đảo ID theo x. Candidate đồng vị trí khi mắt/miệng đóng không bị blanket rejection. Group contour-side/ordering là research QC, chưa đủ kiểm 100% guideline visibility, ID33/39/Outside hoặc Occluded ±20px. Không tự sửa M2 valid; shadow flags chỉ cảnh báo.

## Episode geometry trên dev

| Sequence synthetic | First losses | Recovered đúng | TTR mean frame | Episode re-loss | Longest unresolved eligible |
|---|---:|---:|---:|---:|---:|
| v21-dev-00 | 0 | 0 | N/A | 0 | 0 |
| v21-dev-01 | 25 | 25 | 14.880 | 13 | 38 |
| v21-dev-02 | 50 | 37 | 40.351 | 30 | 60 |
| v21-dev-03 | 50 | 26 | 18.923 | 24 | 60 |
| v21-dev-04 | 49 | 0 | N/A | 0 | 90 |
| v21-dev-05 | 50 | 16 | 40.188 | 16 | 90 |

TTR tính từ first M2 loss; có thể bao gồm đoạn thực sự occluded, không nội suy tọa độ qua đó. Không suy số lần cần reseed thực tế từ lost count. Human reseed need/pilot NOT_MEASURED. Current session independent-image revalidation có thể reset evidence clock/depth theo quan hệ thực, nhưng không biến machine hypothesis thành human seed. M2 last-observation clock vẫn tăng khi baseline lost.

## Runtime và parity

Serial Node measurements, không chạy đồng thời generation/training/regression của agent. 120 frame 38.73s; 600 frame 117.97s. Peak RSS 208.40/227.16MiB; reference payload estimate peak 2942496 bytes, tối đa sáu frames. Heap after GC là snapshot, không chứng minh không leak. Inputs raw RGBA và asset-load riêng, không compressed-image decode. Prefix120 chủ yếu M2-valid/fast path; không dùng nó như neural stress benchmark. 600-frame performance fixture có 1272 proposals, **không được gọi là correct recoveries** vì performance-only không chấm GT.

| Stage, 600 frame | p50 ms | p95 ms |
|---|---:|---:|
| grayscale | 0.249 | 0.486 |
| m2 | 200.559 | 411.866 |
| geometry | 0.635 | 27.540 |
| matching | 0.044 | 51.670 |
| neural | 1.181 | 3.231 |
| qc_state | 0.125 | 3.126 |

M2 dominates; chưa chứng minh assisted total time thấp hơn manual. Không so trực tiếp speedup với V2 cũ trên input khác hoặc CPU contention. Cached descriptors/ROI, bounded candidates, pyramid and valid-frame neural skip được triển khai. Fast-path invariance test giữ future features/proposals; provenance-only patch giữ exact coordinates/features/ranking trên 780 dev frames (JSON proof).

Python controller và browser dùng **một canonical JS numerical kernel** cho geometry/features/state/QC. Đây là shared-engine equivalence, không hai independent Python/JS geometry implementations. Python temporal reference được so JS state/forecast; replay và future-frame perturbation test xác minh causal prefix. Independent neural parity PyTorch CPU vs custom JS cho sáu kiến trúc max abs 2.71e-06. Missing/malformed/checksum/config/topology-incompatible model fail closed khi neural required.

## Demo, browser và pilot

Local demo `http://127.0.0.1:8767/`: M2 live, V1 replay, 2.0.1 replay, 2.1 live, synthetic GT. Cùng pixels/seed; không hardcode tọa độ. Bank counts, correct/wrong metrics và stage runtime từ engine thật. V1/2.0.1 pane là replay inference, không browser timing cho các baseline đó. Demo uses research threshold .5, không policy production đã đạt gate. Browser hiện unavailable trong CUA; chưa verify layout/interaction/UI hoặc browser timing; HTTP/module smoke chỉ kiểm file/package.

Reuse PilotLog schema cho point placement/drag/visibility/reseed/review/Apply/Save/active/wait. Native wiring và matched-scope human pilot/QC độc lập chưa thực hiện. Manual-operation reduction, human-active-time reduction, end-to-end-time reduction đều **NOT_MEASURED**; không có 99% claim.

## Trạng thái và giới hạn

| Status | Phạm vi |
|---|---|
| IMPLEMENTED | Temporal clocks/depth/dt, bounded tiered per-slot references, 2D pose search, local arcs/image-supported deformation, discrete joint selection, shared runtime, candidate features/ranking/QC, instrumentation/artifact tools |
| TRAINED | Six architectures, two on-policy continuations, actual CUDA; weights ignored/local |
| MEASURED | New phase1, dev/finalists, own-session ablations/calibration, slot atlas/oracles/shadow, serial Node120/600 |
| VERIFIED | Fresh regression, causal/replay/state/neural checks; no independent evaluator/annotator acceptance |
| BLOCKED | Browser provider, Lead-approved offline protocol, real-data permissions/native pilot, complete identity/annotation QC |
| NO_GO | No useful risk-qualified policy, no new locked evaluation, no integration/production approval |

Chưa triển khai general 3D/affine full-loss image registration, ORB/AKAZE, B-spline/Hermite choice study, full CNN descriptors/Census/gradient ablation, continuous joint optimizer, cross-group topology ablation, fully differentiable long rollout, bidirectional refinement. Không trình bày các mục này như capability đã có. Synthetic domain gap còn lớn (procedural face families/texture, 3D projection surrogate, seed gần nhắm mắt); chưa có bằng chứng dữ liệu thật.

## Tái lập và handoff

Từ repo root, môi trường NumPy/PyTorch/Node/TypeScript hiện có; không install tool/dependency mới. Chọn root output mới, không ghi đè run:

```powershell
npm run build
python -m research.tracking.vf50_stgr_v21 register .local/v21-new
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split train
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split dev
python -m research.tracking.vf50_stgr_v21 generate .local/v21-new --split calibration
python -m research.tracking.vf50_stgr_v21 phase1 .local/v21-new
python -m research.tracking.vf50_stgr_v21 rollout .local/v21-new --split train --name geometry-clock
python -m research.tracking.vf50_stgr_v21 rollout .local/v21-new --split dev --name persistent-clock
python -m research.tracking.vf50_stgr_v21 train .local/v21-new
```

Source checkpoints/training histories và intermediate outputs có revision riêng; fresh rerun current source không được relabel như đúng historical trial bytes. Các continuation/finalist/calibration/artifact functions ở module tương ứng; source dependencies và exact commit/file/checksum trong [HANDOFF](HANDOFF.vi.md). Raw images/targets/predictions, detailed per-slot CSV, weights/checkpoints và logs chỉ ở ignored `.local/vf50-stgr-v21-r1/`. Không DMD/gold/private links lên Git.
