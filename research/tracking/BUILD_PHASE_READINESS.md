# Sẵn sàng Build Phase — VF-046 Tracking

**Cập nhật:** 11/12/2026 — đối chiếu checkpoint hiện hành và hoàn thiện hồ sơ VF-046.
**Branch:** `tracking/VF-046-optical-flow` tại `d22eb6110a41ca4cac9853e124a94adfe7ce731b`; upstream tracking cùng commit. `origin/main` mới nhất đã fetch: `e9bcb56`; nhánh hiện phân kỳ (70 commit phía trước, 17 commit phía sau).
**Phạm vi:** tài liệu public trong repo, code/tests tracking trong branch được giao, kết quả benchmark đã có trong repo và trạng thái PR công khai. Không mở gold, ảnh/video, artifact private R02, Drive hoặc dữ liệu theo frame bị giới hạn.

## Kết luận hiện tại

### R02 — trạng thái theo checkpoint 11/12

Theo checkpoint trên `origin/main` ngày 11/12, evaluator đã chạy R02 trên 60 gold, exit 0 và final preflight PASS theo báo cáo Hạ/Claude. Đây là **execution complete** và **scoring reported**, chưa phải nghiệm thu độc lập: Hạ còn phải kiểm output, split, checksum và metric. Tổng 60 reviewed gold (S01/S02/S03 mỗi sequence 20) không đồng nghĩa 60 điểm/frame đã có score; S04/S05 không có gold.

Aggregate được checkpoint cho phép ghi: dev S01+S02, M0/M1/M2 coverage `1.000/0.978/0.978`, common NME `0.186/0.051/0.051`, PCK@5 `0.108/0.681/0.681`; locked_eval S03, coverage `1.000/0.967/0.931`, NME `N/A` do normalizer không hợp lệ, PCK@5 `0.524/0.729/0.729`. M1 và M2 bằng nhau trên dev; trên common support S03 782 điểm, sai số trung bình/median/P95 được báo cáo xấp xỉ `3.99/2.95/10.56 px`. M2 không được tuyên bố chính xác hơn M1. Nguồn là checkpoint/báo cáo thành viên, chưa kiểm artifact local trong lượt này.

Phân biệt riêng: execution đã báo cáo hoàn tất; scoring đã được báo cáo; Hạ nghiệm thu độc lập còn pending; quyền công bố ngoài aggregate được phép còn phụ thuộc Lead. Không đọc gold, không chạy lại R02, không sửa freeze. Báo cáo tổng hợp: [R02](VF046_R02_REAL_DATA_REPORT.md).

### ID 7, audit và prototype

Checkpoint báo cáo ID 7, giữa cung lông mày phải, ở bước 0→1 Visible; LK thuận level 0 trả `low-texture-or-singular-gradient`, min eigenvalue `4.600462e-6 < 1e-5`; coarse margin `0.002709198 > 1e-5`; backward chưa chạy, FB N/A. Mã hiện tại khớp cơ chế: kiểm tra structure-tensor eigenvalue trước cập nhật LK; forward fail thì bỏ qua backward. Số diagnostic cụ thể vẫn là **báo cáo trong checkpoint**, không phải artifact gốc mình tự kiểm; vì vậy root-cause xác minh độc lập còn `BLOCKED` cho đến khi có artifact được cấp quyền.

Fixture synthetic mới tái tạo được coarse search pass ở level 3 (margin ~0.00018935) rồi LK level 0 fail với eigenvalue ~4.6001e-6 trên cửa sổ 21×21; con số coarse margin này khác và không đại diện S01. Cửa sổ 31×31 đủ điều kiện số học trên weak-patch fixture riêng. Đây chỉ chứng minh hành vi thực thi/ngưỡng; không khẳng định cửa sổ lớn tốt hơn cho ID 7. Hạ ngưỡng làm phép giải đủ điều kiện nhưng không bổ sung thông tin ảnh và không được dùng để ép tọa độ. Geometry Recovery có thêm kiểm spatial conditioning/spread, affine regularized, loại outlier, leave-one-out, extrapolation, image-evidence gate; fixture tập trung, thẳng hàng, outlier, reflection, ambiguity và ngoài ảnh đều được kiểm. Prototype research-only; image evidence thiếu thì abstain; không Apply/auto-recover.

Phase 2 cho thấy G3 nhận toàn bộ negative cases vì bộ khớp hình học chỉ kiểm consensus của anchor và không có gate theo occlusion, ngoài ảnh hoặc identity ambiguity. Trên holdout, mẫu số 100 gồm 69 eligible + 31 negative: G3 `TP=54, FN=15, FP-negative=31, TN=0`, thêm 10 recovery sai vị trí trong eligible; tổng false recovery 41. P2-GLOBAL-R1: `TP=43, FN=26, FP-negative=18, TN=13`, thêm 6 sai vị trí; tổng false recovery 24. Xem [ma trận hậu kiểm](phase2-confusion-matrix-audit-20261211.json); G3 là comparator post-hoc, toàn bộ Phase 2 chỉ synthetic. Không tune lại holdout.

**Phase 3 không chạy:** Tasks 1–4 tạo thêm report, confusion audit, fixture và test cần review; ngân sách còn lại không đủ cho protocol + tối đa hai vòng dev có gate hoàn chỉnh. Không mở holdout mới; giữ M2 mặc định. Deep learning literature không đưa vào build, không tải/chạy model hoặc weights.

Build Phase chưa đủ điều kiện gọi là nghiệm thu MVP trên DMD hoặc chứng minh tiết kiệm thời gian gán. Pilot chưa đo; Demo Day theo checkpoint là 13/12/2026.

Code M0–M2 có focused suite hiện có phủ các guard chính; regression chạy `node --test packages/qc-core/tests/tracking/tracker.test.mjs`, kết quả **43/43 PASS**. Tests thêm trong `research/tracking/` chỉ kiểm prototype/failure fixture/metric audit, không sửa production tracker. Đây là test fixture synthetic, không thay DMD accuracy, native workflow acceptance hoặc pilot.

Ma trận trạng thái chi tiết nằm trong [BUILD_PHASE_EVIDENCE_MATRIX.csv](BUILD_PHASE_EVIDENCE_MATRIX.csv).

## Evidence matrix — phân biệt các mốc gold và R02

| Mốc | Điều được hồ sơ hiện hành hỗ trợ | Trạng thái riêng |
|---|---|---|
| 8 gold P0 | Lead đã nghiệm thu; 399 điểm đủ điều kiện, common support 389; M0 common NME 21,3719%; M1/M2 4,2261%; M1/M2 coverage 389/399 (97,4937%); mean pixel error 4,0575 px | Accuracy được chấm giới hạn trên dev, 2 sequence cùng session |
| 52 gold mới | Checkpoint 09/12 trên `origin/main` nói Hạ QC độc lập hai lượt; `MENTOR_DUTY_CLAIMS` ghi 52 reviewed | Đã reviewed theo hồ sơ Lead; không phải accuracy score |
| Tổng 60 reviewed | Hồ sơ Lead ghi S01/S02/S03 mỗi sequence 20; gồm 8 P0 + 52 mới | Tổng reviewed; không gọi là 60 đã nghiệm thu scoring |
| Quyền release/chấm 60 | Không có quyết định riêng được xác nhận trong các nguồn đã rà | Chờ Lead xác minh quyền dùng/chia sẻ và evaluator intake |
| R02 | Evaluator exit 0, final preflight PASS trên 60 gold theo báo cáo Hạ/Claude; aggregate được checkpoint 11/12 cho phép ghi | Scoring reported, Hạ nghiệm thu độc lập pending; quyền publication riêng pending Lead |

Accuracy P0, reviewed status, permission để dùng/phát hành, và R02 scoring là các khẳng định khác nhau. Checkpoint hiện hành supersedes snapshot cũ nơi 52 gold còn chờ QC và R02 còn chờ evaluator intake. S04/S05 không có gold target; không chuyển thành có gold chỉ vì prediction batch tồn tại.

## Tracking loss: S04, ID 7 và giả thuyết 1.547

### Tình trạng bằng chứng

Nguồn public xác nhận ID 7 bị lost trong 8/8 frame gold P0. Đây là chỉ dấu về một hard case trong tập P0, không xác định nguyên nhân thị giác và không chứng minh trạng thái trên S04. S04 chưa có gold target; chưa thấy artifact diagnostic được phép trong workspace có lineage per-frame/per-ID của S04. JSON diagnostic công khai tìm được được đánh dấu synthetic-only, nên không dùng làm bằng chứng S04.

Giả thuyết `1.547 = 13 landmark × 119 frame/chuyển tiếp` **đúng về số học**. Q6 synthetic có 120 frame trên một chuỗi nên có 119 transition; 13 × 119 = 1.547. Tuy nhiên, repo hiện không có báo cáo per-slot được cấp quyền chứng minh rằng đúng 13 semantic ID của M0 bị mất ở cả 119 transition. Tổng 1.547 không chứng minh mất liên tục, nguyên nhân, hay số ID duy nhất. Trạng thái: `HYPOTHESIS_ARITHMETIC_ONLY`.

### Phân loại nguyên nhân cần áp dụng khi có diagnostic được phép

| Nhãn | Ý nghĩa vận hành | Bằng chứng S04 hiện có |
|---|---|---|
| Seed unavailable | Không có seed người duyệt hợp lệ/đủ lineage cho run | Chưa xác nhận |
| Seed outside | Landmark seed gốc nằm Outside theo annotation; không đồng nghĩa tracker vừa mất | Chưa xác nhận |
| First loss | Slot hợp lệ ở frame trước, lần đầu đi vào trạng thái lost ở bước này | Chưa xác nhận |
| Carried loss | Slot đã lost từ trước và tiếp tục null; không được đếm như lần mất mới | Chưa xác nhận |
| Forward LK failure | LK thuận không cho nghiệm hợp lệ | Chưa xác nhận |
| Backward LK failure | LK nghịch không cho nghiệm hợp lệ trong kiểm tra M2 | Chưa xác nhận |
| Forward–Backward rejection | Cả hai hướng có kết quả nhưng chu kỳ không nhất quán theo ngưỡng | Chưa xác nhận |
| Ambiguity rejection | Kiểm tra ambiguity từ chối nghiệm mơ hồ | Chưa xác nhận |
| Low-texture failure | Patch không đủ cấu trúc/gradient hoặc hệ phương trình suy biến | Chưa xác nhận |
| Out-of-bounds | Patch/điểm nguồn hoặc đích vượt biên hợp lệ; tọa độ không bị clamp | Chưa xác nhận |
| Drift | Sai số tích lũy theo chuỗi được gold/ảnh độc lập xác nhận | Chưa xác nhận; không suy từ loss/coverage |

Các trạng thái seed, loss đầu tiên, loss kéo dài và stage failure cần giữ riêng. Nếu không có diagnostic record cùng revision/config/lineage và ảnh được phép, nguyên nhân là `unknown`; không gán blur, occlusion, low texture hay drift bằng suy đoán. Chưa tạo các biểu đồ S04 sau vì thiếu dữ liệu được phép: survival curve, first-vs-carried loss, loss theo semantic ID, loss theo VF50 group, frame coverage và cause distribution.

### Biểu đồ P0 có thể tái lập từ aggregate công khai

```mermaid
xychart-beta
    title "P0 dev — coverage trên gold eligible"
    x-axis [M0, M1, M2]
    y-axis "Coverage (%)" 0 --> 100
    bar [100, 97.49, 97.49]
```

Đây là coverage P0 trên 399 eligible gold; không phải survival theo frame và không nói về S04. P0 report cho biết 10 slot nằm ngoài common support của M1/M2. Không phân bổ 10 slot này theo nguyên nhân nếu không có bảng diagnostic per-slot được phép.

## Kiểm tra code/test VF-046

Đã đọc `packages/qc-core/src/tracking/{validation,pairwise,image,forward-backward}.ts` và suite `packages/qc-core/tests/tracking/tracker.test.mjs`. Production tracker không sửa; prototype và test research đặt trong `research/tracking/`.

| Yêu cầu | Phủ trong source/tests hiện có | Giới hạn còn lại |
|---|---|---|
| Giữ semantic ID | Test M0/M1/M2, ID thiếu/trùng tọa độ, ID xáo trộn và BP1 50 ID | Fixture synthetic; không thay mapping QA trên DMD |
| Tọa độ | Test translation, fractional movement, dimensions, finite bounds, không clamp; preservation/coordinate tests | Không có phép đo coordinate error R02 độc lập |
| Lost/null/unknown | Test mất điểm M0, low texture, boundary, first/carried lineage, output không fabricates tọa độ | Không có loss tally được phép cho S04 |
| Seed không hợp lệ | Test invalid seed state/reference/hash/dimensions/coordinate và seed ngoài biên | Không thay quyền/QC seed thật |
| Lineage | Test root human seed, generation, config, hop, no revival, mapping/revision | Evidence là test/runtime fixture |
| Stale prediction | Test frame/identity/revision đổi và proposal downstream stale sau native correction | Chưa xác nhận combined integration với exact build của main trong worktree này |
| Hủy | Test pre-cancel và in-flight AbortSignal; không trả successful frame muộn | Không mô phỏng mọi race của CVAT/browser thật |
| Reseed | Test reseed/generation tại StepTracker session và loại late result; giữ reviewed seed contract | Chưa là nghiệm thu người dùng DMD |
| Determinism | Lặp LK cho output ổn định, không mutate RGBA input | Chỉ xác định trong cùng runtime/build/config |
| Native annotation precedence | Tracker/session tests ở integration path thể hiện native correction invalidates draft; PR #76 mô tả flow native Apply | PR #76 merge trên `origin/main`; branch VF-046 phân kỳ nên chưa chạy lại exact combined build |
| PR #76 workflow | `origin/main` có PR #76 merged; PR ghi synthetic/runtime checks cho job-level Apply và annotator liên tục | Không suy thành DMD Apply acceptance hoặc pilot; không merge/rebase branch ở đây |

Regression/prototype tests chạy trong lượt VF-046: `node --test packages/qc-core/tests/tracking/tracker.test.mjs` (43 tests), `node --test research/tracking/geometry-recovery.test.mjs` (11 tests), `node --test research/tracking/id7-diagnostic-fixture.test.mjs` (2 tests), `node --test research/tracking/phase2-recovery.test.mjs` (7 tests). Chi tiết bản cuối và lệnh tái lập nằm trong [final handoff](FINAL_TRACKING_HANDOFF_20261211.vi.md). Tất cả fixture là synthetic; không chứng minh độ chính xác DMD. `origin/main` không được chạy trong worktree này.

## Performance — nguồn và giới hạn

Runtime là thời gian xử lý tracker/component theo benchmark; không bao gồm toàn bộ decode, render, CVAT interaction, review, sửa, reseed, Save hay thao tác annotator. Không quy đổi thành thời gian gán nhãn hoặc speedup người dùng.

### P1 DMD theo báo cáo thành viên

Tracking handoff trước đó báo cáo cache pyramid off/on có prediction parity và median sequence speedup:

| Method | Sequence 1 | Sequence 2 | Trạng thái |
|---|---:|---:|---|
| M1 | 1,790× | 1,796× | Báo cáo runtime Node trên DMD; artifact chưa được tính lại độc lập trong lượt này |
| M2 | 1,642× | 1,475× | Báo cáo runtime Node trên DMD; artifact chưa được tính lại độc lập trong lượt này |

Đây là tỷ lệ cache-off/cache-on trong handoff, không phải benchmark Chrome và không phải giảm thời gian gán. Public report không cung cấp median/p95 từng method/sequence hoặc phân bổ stage; giữ nhãn `REPORTED`.

### P1 Node synthetic — profiling trên một build

`node-profile-cache-p1-final-2026-12-06.json`: Node v22.17.1, Windows x64, i5-12500H, 2 warmup + 6 measured runs. Đây là component/runtime synthetic, không phải DMD, browser hay CVAT end-to-end.

| Kích thước/fixture | Method | Median step (ms) | p95 (ms) | Pyramid median (ms) | Coarse median (ms) | LK thuận median (ms) | LK nghịch / FB median (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| 512×384 translation | M1 | 158,47 | 187,22 | 32,62 | 29,13 | 25,97 | — |
| 512×384 translation | M2 | 185,65 | 205,91 | 36,00 | 28,67 | 25,46 | 22,49 / 0,017 |
| 1280×720 geometry | M1 | 682,98 | 958,30 | 293,96 | 33,05 | 42,94 | — |
| 1280×720 geometry | M2 | 778,71 | 978,90 | 331,46 | 33,54 | 39,65 | 33,24 / 0,029 |

M?t ph?p ?o ri?ng trong c?ng JSON so Pyramid Reuse tr?n synthetic 1280?720, 3 frame/2 b??c, 2 warmup v? 6 sequence runs; v? tr?/state/visibility parity ch?nh x?c:

| Method | Cache | Sequence median / p95 (ms) | Step median / p95 (ms) |
|---|---|---:|---:|
| M1 | off | 1.485,63 / 1.788,22 | 719,97 / 892,80 |
| M1 | on | 1.087,80 / 1.191,90 | 536,83 / 738,56 |
| M2 | off | 1.442,74 / 1.883,78 | 711,04 / 966,39 |
| M2 | on | 1.186,58 / 1.282,37 | 528,56 / 749,36 |

??y l? ph?p ?o synthetic ng?n, kh?ng thay k?t qu? P1 DMD ???c b?o c?o. Pyramid reuse l? h??ng t?i ?u ti?m n?ng nh?ng v?n gi? opt-in; kh?ng s?a default n?u ch?a ???c duy?t.

### Q7 Node synthetic — stage và memory

`q7-detailed-stage-results-20261208.json` đo 9 lần/mode trên ba fixture Node v22.17.1. Coarse search là bottleneck đã đo rõ:

| Fixture | Method | Tổng wall median / p95 (ms) | Coarse search median / p95 (ms) | Nhận xét |
|---|---|---:|---:|---|
| Medium texture 256×192 | M1 | 208,69 / 286,92 | 80,48 / 102,56 | Coarse search chiếm phần lớn phần stage được gán |
| Medium texture 256×192 | M2 | 264,87 / 295,69 | 101,25 / 108,77 | Có thêm lượt LK ngược; FB compare nhỏ hơn stage search |
| Low texture 160×120 | M1 | 1.487,53 / 1.587,53 | 945,00 / 1.010,09 | Case khó có chi phí search rất cao |
| Low texture 160×120 | M2 | 1.490,91 / 1.558,91 | 953,47 / 1.001,25 | Không gộp với runtime face/DMD |
| Repeated pattern 256×192 | M1 | 4.550,85 / 4.635,13 | 4.066,91 / 4.176,02 | Synthetic worst case |
| Repeated pattern 256×192 | M2 | 4.639,43 / 4.829,46 | 4.028,31 / 4.302,85 | Không đại diện thời gian thực sản phẩm |

```mermaid
xychart-beta
    title "Q7 Node synthetic ? wall median theo fixture"
    x-axis ["M1 medium", "M2 medium", "M1 low", "M2 low", "M1 repeated", "M2 repeated"]
    y-axis "ms" 0 --> 5000
    bar [208.69, 264.87, 1487.53, 1490.91, 4550.85, 4639.43]
```

Q7 chỉ đo một phần nội bộ; không có attribution đáng tin cho mọi thành phần toàn pipeline. Không gán chi phí forward/backward hoàn chỉnh từ các trường `exclusive` vì interpolation/patch sampling không cùng trường đo. `q7-memory-long-growth-results.json` chạy 4 chuỗi synthetic × 120 frame (476 bước), Node, GC tường minh sau từng chuỗi: RSS sau GC 74,36–78,50 MiB; heap 5,77–5,94 MiB. RSS/heap không tăng đơn điệu trong bốn mẫu. Kết quả thu hẹp câu hỏi memory nhưng không chứng minh không có leak.

### Chrome, Node, DMD và dữ liệu synthetic

- **Node synthetic:** baseline 02/12 có 30 mẫu; P1 profile có 6 mẫu; Q7 stage có 9 mẫu. Các run khác build/config/fixture, không gộp số liệu.
- **Chrome synthetic:** browser profile 02/12 và 03/12 có 8 mẫu; 512×384 translation M0/M1/M2 median/p95 lần lượt 0,00/0,10; 237,05/251,50; 290,65/301,50 ms (02/12). Run 03/12 cùng fixture ghi 0,00/0,30; 239,45/261,70; 296,50/321,00 ms. Đây là browser-local synthetic tracker timing; khác ngày/build nên chỉ xem riêng từng run.
- **Node trên DMD:** chỉ dùng P1 speedup median được báo cáo ở trên; p95/stage/raw artifact chưa được xác minh độc lập ở lượt này.
- **Chrome/CVAT trên DMD:** chưa có timing end-to-end được nghiệm thu; PR #76 runtime test được mô tả là synthetic. Không có số liệu annotator/pilot.

Tối ưu tương lai có thể khảo sát coarse search trong texture lặp/thấp, cache grayscale/pyramid và lịch đo stage trên Chrome. Bất kỳ tối ưu nào phải kiểm parity, loss/recovery behavior, config identity và regression; không đổi production defaults trước Lead approval.

## Nghiên cứu mở rộng — ngoài build hiện tại

H1–H4 MediaPipe/YOLO/SAM và GNN không được triển khai trong đợt này. Không tải/chạy weights, thêm dependency, nối vào M2/extension hoặc mô tả thành capability sản phẩm. Phase 3 không chạy vì Tasks 1–4 đã dùng ngân sách cho audit, prototype và regression; không mở holdout mới. Candidate recovery hiện `NO_GO` cho tích hợp; giữ M2 mặc định. `DEEP_LEARNING_RESEARCH.vi.md` gồm literature review và kiến trúc nghiên cứu; tất cả vẫn `RESEARCH_ONLY`, chưa có model/source/training/inference hay phép đo VF50.

## Pilot — checklist theo checkpoint 11/12

Pilot chưa đo. Theo checkpoint hiện hành: cùng annotator, cùng seed đã QC độc lập, cùng 31 frame 0–30; Manual task 3/job 3 trước Assisted task 4/job 4; cùng extension 0.10.2; cùng guideline. Hạ QC seed và kết quả cuối. Lead cấp quyền Apply đúng account, Assisted job 4, purpose assisted-pilot, frame 1–30; Manual không Apply. Xác nhận cùng seed hash/canonical content sau import và Assisted target 1–30 trống. Log active work, tool wait, corrections/additions, reseeds, Save và independent QC. Không suy thời gian gán từ runtime tracker hoặc dựng số giả.

Protocol hiện trong `benchmark/evaluation/PILOT_PROTOCOL.md` là draft 5–10 frame và chưa phản ánh 31-frame workflow trong checkpoint. Lead/Hạ cần chốt revision tài liệu trước pilot; không tạo protocol cạnh tranh. Dùng [summary template](PILOT_DEMO_SUMMARY_TEMPLATE.vi.md) và [chart CSV](PILOT_DEMO_CHART_TEMPLATE.csv), hiện để trống.

## Demo Day — 13/12/2026

1. So M0/M1/M2, giải thích NME/common NME, coverage, PCK và pixel error bằng đúng split.
2. Nói rõ R02 đã execution/scoring theo báo cáo, Hạ nghiệm thu độc lập pending; chỉ nêu aggregate checkpoint cho phép.
3. ID7: reported diagnostics khớp cơ chế LK hiện tại; số gốc chưa kiểm độc lập, không quy thành occlusion/drift.
4. Geometry Recovery chưa tích hợp; Phase 2 synthetic có false accept negative; false recovery có thể truyền sai lineage.
5. Native Apply chỉ có quyền theo gate đúng account/job/purpose/range; native label thắng; người dùng xác nhận và tự Save.
6. Hiệu quả giảm thao tác chưa đo; chỉ kết luận sau pilot cùng seed/frame/build và QC độc lập.
7. Trình bày giới hạn: mẫu ít/cùng session, chưa mentor-confirmed, không có CI, pilot chưa đo, không có accuracy claim cho S04/S05.
8. Future work: diagnostic ID7 được cấp phép, thêm pixel-rendered geometry fixture, protocol/evaluator độc lập. Không hứa triển khai H1–H4/GNN.

## Bàn giao nhánh và việc còn lại

Trước handoff, `tracking/VF-046-optical-flow` phân kỳ so với `origin/main`: 70 commit ahead / 17 behind. Lượt handoff hiện tại stage đúng 21 file research; nhánh không được rebase/reset/merge/cherry-pick. Pull Request ở trạng thái Draft để Lead kiểm tra toàn bộ diff nhánh trước khi quyết định bước tiếp theo.

| Người | Việc còn lại |
|---|---|
| Hạ | Nghiệm thu độc lập R02 (output/split/checksum/metric); QC seed và pilot cuối |
| Lead | Chốt permission publication, pilot grant/protocol revision, claim/slides/demo và cách handoff branch |
| Dương | Tạo/cài hai job pilot đúng cùng 31 frame/seed/build theo checkpoint |
| Tracking | Chỉ xác minh root cause ảnh ID7 khi có diagnostic artifact đúng ACL/lineage; không đổi M2/freeze |

## Kiểm tra ở lượt cập nhật này

- Regression M0–M2: `node --test packages/qc-core/tests/tracking/tracker.test.mjs` — 43/43 PASS.
- Geometry recovery: `node --test research/tracking/geometry-recovery.test.mjs` — 11/11 PASS.
- ID7 fixture: `node --test research/tracking/id7-diagnostic-fixture.test.mjs` — 2/2 PASS.
- Phase 2 recovery/confusion metrics: `node --test research/tracking/phase2-recovery.test.mjs` — 7/7 PASS. Frozen case rows được hậu kiểm bằng audit script; không chạy candidate lại.
- Synthetic metric validation: `node --test research/tracking/p3-synthetic-metrics.test.mjs` — 6/6 PASS.
- `node --check` source/test/runner modules, `git diff --check`, whitespace scan và `python scripts/check_scope.py --layout` đều pass.
- Không truy cập gold/ảnh/artifact private, không chạy lại R02, không sửa production tracker/extension/M3/M4/freeze, không commit/push.
