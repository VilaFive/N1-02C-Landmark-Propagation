# Sẵn sàng Build Phase — VF-046 Tracking

**Cập nhật:** 11/12/2026
**Branch:** `tracking/VF-046-optical-flow` tại `44388f3`; `origin/main` tại `32c9552`.
**Phạm vi:** tài liệu public trong repo, code/tests tracking trong branch được giao, kết quả benchmark đã có trong repo và trạng thái PR công khai. Không mở gold, ảnh/video, artifact private R02, Drive hoặc dữ liệu theo frame bị giới hạn.

## Kết luận hiện tại

Build Phase chưa đủ điều kiện để gọi là nghiệm thu MVP trên DMD hoặc chứng minh giảm thời gian gán. P0 có kết quả dev được Lead nghiệm thu trên 8 gold. Hồ sơ mới hơn trên `origin/main` ghi thêm 52 gold được Hạ QC độc lập hai lượt và tổng 60 gold reviewed. Trạng thái reviewed không xác nhận quyền release/scoring; chỉ 8 gold P0 có accuracy được chấm và nghiệm thu.

R02 tracking có execution/freeze integrity được báo cáo hoàn tất, nhưng package chưa được evaluator nhận và **chưa có kết quả scoring độc lập được xác nhận**. Không chạy lại R02 và không đưa aggregate private vào Git. S04 không có gold target và repo không có diagnostic per-slot S04 được xác nhận quyền truy cập. Vì vậy hiện không thể tạo survival curve, loss-by-frame, phân bố nguyên nhân hoặc kết luận drift cho S04.

Code M0–M2 có focused suite hiện có phủ các guard chính; vừa chạy `node --test packages/qc-core/tests/tracking/tracker.test.mjs`, kết quả **43/43 PASS**. Không phát hiện căn cứ để thêm regression test hoặc đổi thuật toán trong lượt này. Đây là test fixture synthetic, không thay DMD accuracy, native workflow acceptance hoặc pilot.

Ma trận trạng thái chi tiết nằm trong [BUILD_PHASE_EVIDENCE_MATRIX.csv](BUILD_PHASE_EVIDENCE_MATRIX.csv).

## Evidence matrix — phân biệt các mốc gold và R02

| Mốc | Điều được hồ sơ hiện hành hỗ trợ | Trạng thái riêng |
|---|---|---|
| 8 gold P0 | Lead đã nghiệm thu; 399 điểm đủ điều kiện, common support 389; M0 common NME 21,3719%; M1/M2 4,2261%; M1/M2 coverage 389/399 (97,4937%); mean pixel error 4,0575 px | Accuracy được chấm giới hạn trên dev, 2 sequence cùng session |
| 52 gold mới | Checkpoint 09/12 trên `origin/main` nói Hạ QC độc lập hai lượt; `MENTOR_DUTY_CLAIMS` ghi 52 reviewed | Đã reviewed theo hồ sơ Lead; không phải accuracy score |
| Tổng 60 reviewed | Hồ sơ Lead ghi S01/S02/S03 mỗi sequence 20; gồm 8 P0 + 52 mới | Tổng reviewed; không gọi là 60 đã nghiệm thu scoring |
| Quyền release/chấm 60 | Không có quyết định riêng được xác nhận trong các nguồn đã rà | Chờ Lead xác minh quyền dùng/chia sẻ và evaluator intake |
| R02 | Public report nói execution/freeze integrity đã hoàn tất theo báo cáo; package chưa chuyển evaluator | Không có NME/PCK/gold coverage độc lập được xác nhận; không chạy lại |

Accuracy P0, review status, permission để dùng/phát hành, và R02 scoring là bốn khẳng định khác nhau. Checkpoint hiện hành supersedes snapshot lịch sử nơi 52 gold còn chờ QC. S04/S05 hiện không có gold target theo checkpoint; không chuyển thành có gold chỉ vì batch prediction có thể tồn tại private.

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

Đã đọc `packages/qc-core/src/tracking/{validation,pairwise,image,forward-backward}.ts` và suite `packages/qc-core/tests/tracking/tracker.test.mjs`. Không sửa source.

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

Focused test chạy đúng một lần trong lượt này: `node --test packages/qc-core/tests/tracking/tracker.test.mjs` — **43 tests, 43 pass, 0 fail, 13.3 s**. Provenance: `HEAD 44388f3ef6ed31fe709bcebd5e002272800b5663`, branch/worktree `tracking/VF-046-optical-flow` tại `D:\BUILDPLASE\N1-02C-Landmark-Propagation`, Node `v22.17.1`. Lệnh trực tiếp không truyền runtime/config override; test suite dùng nhiều config test/ablation rõ trong fixture, còn default tracker được tài liệu hóa là window 21×21, maxLevel 3, 30 iterations, epsilon 0.01, min eigenvalue 1e-5, FB threshold 2 px. Đây không phải một profile benchmark duy nhất. Fixture là synthetic. `origin/main` mà lượt này biết là `32c95521d22d0a91431648dde79435e6e977666c`, không phải worktree test và không được khẳng định đã chạy 43 test này. Khi test chạy, hai readiness file là untracked; không có tracked code/config changes. Đây là test run duy nhất lượt này. Không thêm regression test vì chưa có lỗi tái lập còn hở trong scope VF-046. Full suite không chạy vì không đổi code.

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

## Thiết kế nghiên cứu Hybrid AI Recovery — proposal only

Không tải weights, cài dependency, chạy model, mở DMD/gold, hoặc viết production code. MediaPipe Face Landmarker có đường chạy web/WASM và sample browser-local; model asset phải được cấp riêng. Điều đó chỉ chứng minh tính khả thi kỹ thuật chung, không chứng minh license của đúng artifact, hiệu năng máy đích hay độ phù hợp VF50. YOLO từ Ultralytics cần rà license theo use case; tài liệu license hiện hành nêu AGPL-3.0 hoặc Enterprise tùy trường hợp. SAM 3 có SAM License riêng. Chưa đưa ra quyết định pháp lý: cần Lead kiểm license, model provenance, quyền phân phối và dữ liệu trước khi chọn.

Nguồn kỹ thuật: [MediaPipe Face Landmarker Web API](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/web/vision/face_landmarker/face_landmarker.ts), [sample MediaPipe chạy browser](https://github.com/google-ai-edge/mediapipe-samples-web), [Ultralytics License](https://www.ultralytics.com/license), [SAM 3 repository/license](https://github.com/facebookresearch/sam3/blob/main/LICENSE). Model/weights không nằm trong repo; chưa xác nhận chính xác license của từng file model.

### Kiến trúc chung đề xuất

```mermaid
flowchart LR
  A[Native seed đã review] --> B[M2 đề xuất liên tiếp]
  B --> C{Lost hoặc QC trigger?}
  C -- Không --> D[Giữ proposal M2]
  C -- Có --> E[Chụp frame gốc + vùng face]
  E --> F[AI detector/landmarker cục bộ]
  F --> G[Map candidate sang VF50 + confidence]
  G --> H{Quality gate + lineage hợp lệ?}
  H -- Không --> I[Giữ lost/null; báo cần người xử lý]
  H -- Có --> J[Recovery proposal tách biệt]
  J --> K[Người rà ảnh và explicit reseed]
  K --> L[M2 tiếp tục từ seed người xác nhận]
```

AI chỉ sinh recovery candidate; không tự sửa native annotation, không đổi visibility, không tự apply/save/reseed. Mỗi candidate giữ nguồn, phiên bản model/config, confidence, bbox/crop transform, mapping VF50, parent lineage, frame/revision và trạng thái review. Khi không chắc chắn, output là null/lost/unknown.

### H1–H4 so sánh

| Hướng | Thành phần | Ưu tiên/đánh đổi |
|---|---|---|
| H1 | M2 + MediaPipe Face Landmarker | Ưu tiên đầu tiên: một inference tạo dense face landmarks; cần ánh xạ ổn định từ landmark topology sang 50 ID và xác nhận tọa độ vùng crop → ảnh gốc |
| H2 | M2 + adaptive AI trigger | Ưu tiên thứ hai: chỉ gọi H1 khi mất dấu, confidence thấp hoặc quality trigger; mục tiêu tiết kiệm inference; trigger không được “học” trên locked gold |
| H3 | M2 + YOLO Face detector + MediaPipe | Dùng detector để chọn mặt/ROI rồi landmarker; thêm latency, model và bước association; cần gate license/provenance YOLO trước |
| H4 | M2 + YOLO Face + SAM 3 + MediaPipe | Có segmentation mask/ROI hỗ trợ ca khó; nhiều model, RAM, startup và đồng bộ; ưu tiên thấp nhất vì mục tiêu tốc độ và browser-local |

### Hợp đồng triển khai theo candidate — đủ để mở việc sau phê duyệt

Tên H1–H4 được giữ đúng như artifact readiness hiện tại. H2 kế thừa H1; H3 kế thừa H2/H1 và thêm YOLO Face; H4 kế thừa H3 và thêm SAM 3. Mỗi bước là candidate riêng, có config/hash và kết quả riêng. `M2` luôn là baseline bất biến: chạy M2 trước trên các frame liên tiếp; AI chỉ có thể tạo proposal recovery cho frame/slot bị mất hoặc trigger rõ ràng. Không chạy model trên mọi frame và không để output AI thay đổi M2 đã freeze.

**Hợp đồng chung cho H1–H4:** input là frame RGBA gốc, width/height, frame/revision/sequence identity, M2 proposal cùng trạng thái mỗi ID, seed người dùng đã review, generation/root lineage và diagnostics M2 nếu có. Adapter nhận `AbortSignal`, deadline và ngân sách RAM. Output là candidate tách biệt `AI_RECOVERY_PROPOSAL` với method/model/runtime/config/hash, bbox/ROI, transform crop→ảnh gốc, mapping version, per-ID `(x,y|null, confidence|unknown, reason)`, input lineage/revision và review status `pending`. Tọa độ luôn pixel ảnh gốc; không ghi ngược vào M2/native annotation. Candidate stale, thiếu lineage, frame đổi, cancel hoặc timeout thì loại bỏ toàn bộ.

**VF50-BP1 mapping chung:** khóa mapping thành bảng versioned đủ ID 0–49 trước benchmark. Dùng topology/contour MediaPipe làm nguồn hình học, không đánh đồng index mesh với VF50 semantic ID. Ánh xạ 0–9 theo bờ mày trái/phải người lái và quy ước đầu mút BP1; 10–13 theo sống mũi tới chóp (13); 14–29 theo hai khóe và bờ mí, ba điểm giữa được lấy theo tỷ lệ cung BP1; 30–41 theo cung môi ngoài và tỷ lệ BP1; 42–49 theo môi trong. Cặp 30/42 và 36/46 được phép trùng. Điểm nội suy theo contour phải giữ đúng phía giải phẫu người lái, thứ tự và topology khi quay/mirror. Mỗi ô mapping ghi source index/contour, phép nội suy, vùng hợp lệ và tình huống không quan sát được. Không đủ căn cứ thì để lost/null; không điền đủ 50 bằng ép hình học. Z, blendshape, face presence và confidence model không xác định `Visible/Occluded/Outside`; visibility vẫn do người review theo BP1 quyết định.

#### H1 — M2 + MediaPipe Face Landmarker

- **Model/runtime/license:** MediaPipe Face Landmarker, một mặt (`numFaces=1`), task model `.task` được Lead chọn và pin checksum; `@mediapipe/tasks-vision` Web/WASM, CPU delegate trước, worker để không chặn UI. Code MediaPipe Apache-2.0; license/provenance của đúng task weights, quyền redistribution và privacy/telemetry phải được xác minh riêng trước khi đưa vào extension. Tài liệu MediaPipe nói xử lý input trên thiết bị nhưng có gửi usage/performance metrics; cần xác minh telemetry và network egress policy trên đúng runtime trước khi dùng dữ liệu được phép. Không tải runtime/model động lúc chạy.
- **Dependency/vị trí:** sau khi duyệt mới thêm package lock/runtime asset đã pin. Module proposal dự kiến `packages/qc-core/src/tracking/hybrid/mediapipe-recovery.ts`, mapping trong `.../hybrid/vf50-bp1-map.ts`; fixture/test chỉ trong `packages/qc-core/tests/tracking/`. Đây là dự kiến trong scope tracking, không phải file đã tạo.
- **Input/output:** hợp đồng chung; crop lấy từ bbox seed/last trusted face ROI với context margin; output mesh và candidate 50 slot kèm mapping/provenance. Ghi rõ face detection/presence score không phải confidence đã hiệu chuẩn theo landmark.
- **Lost/sai mặt/fallback:** gọi chỉ khi một hay nhiều ID lost hoặc quality gate yêu cầu. Chỉ chấp nhận đúng một face trong ROI, hợp lý về scale/center/pose so với seed và temporal prior; 0 hoặc >1 face, face swap, crop ngoài ảnh, mapping bất định, hoặc các anchor trái với M2 lân cận → reject toàn candidate. Giữ M2 output, lost=null/unknown và chuyển human review; không dùng mesh để hồi sinh slot invisibility.
- **Review/reseed:** UI/consumer chỉ hiển thị overlay riêng; người dùng so ảnh, sửa bằng native CVAT, rồi explicit reseed từ native correction. Reseed tăng generation và khởi chạy M2 mới; không Apply/Save tự động.
- **Budget/gate/stop:** CPU browser-local, crop 256×256; budget đề xuất p95 ≤500 ms/trigger, peak process delta ≤1.0 GiB, cold-start đo riêng, M2 non-trigger overhead ≤5%. Mở acceptance chỉ sau khi mapping đủ 50 ID được review trên fixture/dev; recovery precision ≥98% trên eligible accepted slots với false-face accepted = 0 trong bộ preregistered; NME common-support không kém M2 quá 0.5 điểm phần trăm và coverage tăng có ý nghĩa. Dừng nếu bất kỳ điều kiện sai mặt, mapping, chất lượng, budget, license hoặc lineage nào vi phạm.

#### H2 — M2 + MediaPipe + Adaptive Trigger

- **Model/runtime/license/dependency/file:** giữ nguyên H1 và asset/runtime đã pin; không thêm model. Logic trigger dự kiến `packages/qc-core/src/tracking/hybrid/adaptive-trigger.ts`, config tách biệt và versioned. Trigger mặc định deterministic; không huấn luyện/tune trên held-out hoặc gold.
- **Input/output:** nhận M2 frame result/diagnostics (lost, FB residual, eigenvalue/texture status, ambiguity, boundary, stale/sequence identity), budget và cooldown; output `{shouldInvoke, reasonCodes, roi, triggerVersion}`. H1 chỉ được gọi khi `shouldInvoke=true`; không sinh tọa độ trigger tự thân.
- **Trigger/fallback:** bắt buộc trigger khi có lost eligible slot; trigger tùy chọn khi các chỉ báo M2 yếu vượt ngưỡng preregistered. Mỗi frame tối đa một lần gọi AI, chỉ một ROI driver; cooldown ít nhất hai frame sau lần gọi thành công hoặc thất bại, trừ lost mới sau explicit reseed. Khi diagnostics thiếu/không rõ, không suy luận nguy cơ: chỉ gọi theo lost rõ ràng hoặc giữ M2. Trigger budget cạn, abort, false face hoặc model lỗi → giữ M2/null.
- **Sai mặt/review/reseed/mapping:** áp dụng H1 gates, BP1 mapping và human reseed. H2 thêm audit log invocation, trigger reason, suppressed call và cooldown; không đổi số ID hay visibility.
- **Budget/acceptance/stop:** same H1 cap; trên cùng input/split phải giảm số invocation ít nhất 30% so với H1 every-eligible-loss policy, trong khi recovery precision không giảm quá 1 điểm phần trăm, false-face accepted vẫn 0, NME/coverage gates H1 vẫn đạt. Đo cả số trigger/frame và end-to-end p95. Dừng nếu trigger bỏ sót eligible loss so với preregistered trigger definition, trigger bùng lặp, invocation không giảm hoặc lợi ích chất lượng không qua H1.

#### H3 — Bổ sung YOLO Face

- **Model/runtime/license:** tên candidate giữ là `YOLO Face`; checkpoint detector nhẹ phải được chọn cụ thể trước study (khuyến nghị khảo sát YOLO face nano ONNX, không chốt tên weight chưa xác minh). Runtime browser-local dự kiến ONNX Runtime Web WASM CPU; face detector chạy duy nhất trên frame đã trigger để crop/association, sau đó H1 landmarker. Ultralytics code và trained weights mặc định AGPL-3.0; use trong project không open-source toàn bộ hoặc distribution phù hợp có thể cần Enterprise. License của checkpoint YOLO-Face bên thứ ba độc lập và hiện chưa xác minh. Chặn candidate cho tới khi Lead chốt model/weights/license và quyền phân phối.
- **Dependency/vị trí:** chỉ sau duyệt mới thêm `onnxruntime-web`/asset phù hợp; module dự kiến `packages/qc-core/src/tracking/hybrid/yolo-face-detector.ts`, adapter `.../yolo-face-recovery.ts`; test trong tracking tests. Không Python/Ultralytics runtime trong extension.
- **Input/output/mapping:** nhận cùng frame/crop identity; trả các bbox + detector score + transform; association phải khớp duy nhất với driver ROI trước khi đưa crop sang H1. Landmark output, semantic mapping BP1 và lineage như H1. YOLO bbox không tự sinh landmark.
- **Lost/sai mặt/fallback/review:** detector không có mặt, nhiều bbox tương đương, bbox không overlap gate seed/ROI, identity ambiguity, hoặc disagreement với MediaPipe → reject; không chọn mặt có confidence cao nhất một cách mù quáng. Giữ M2/null và yêu cầu review/reseed như H1.
- **Budget/acceptance/stop:** đo thêm cold load, ONNX init, detector latency, model bytes và peak RAM; tổng H3 vẫn phải đạt H1 p95 ≤500 ms/trigger, ≤1.0 GiB peak, ≤5% no-trigger overhead. H3 chỉ tiến nếu giảm false-face reject/accepted error so với H1 mà giữ H1 quality gates, với zero false-face accepted trên preregistered set. Dừng ngay nếu license chưa rõ, runtime cần network/cloud, detector không tăng precision hoặc tổng budget vượt.

#### H4 — Bổ sung SAM 3

- **Model/runtime/license:** giữ đúng tên `SAM 3`; vai trò dự kiến chỉ refine ROI/mask sau YOLO Face, không tạo VF50 landmarks. SAM 3 code và weights được phân phối cùng SAM License Meta (custom terms, không phải Apache/MIT); phải rà điều khoản sử dụng/phân phối đúng use case. Nguồn upstream là Python/PyTorch; chưa có runtime browser-local CPU đã xác minh. Không coi export ONNX/WebGPU là khả năng sẵn có.
- **Dependency/vị trí:** chưa cho phép thêm PyTorch/SAM3 dependency vào extension. Nếu Lead vẫn duyệt nghiên cứu, tạo adapter cô lập trong `packages/qc-core/src/tracking/hybrid/sam3-roi-proposal.ts` chỉ sau khi chứng minh được runtime browser-local và bundle/license. Nếu không đạt, H4 được ghi `STOPPED_RUNTIME_FIT`, không tạo mã sản phẩm.
- **Input/output/mapping:** chỉ nhận ROI/mask prompt từ YOLO/H1 candidate; trả mask/bbox refinement, confidence unavailable nếu model không cung cấp calibrated score, frame transform/lineage. Mask chỉ giúp loại nền/cắt ROI; MediaPipe/H1 vẫn là nguồn điểm; VF50 mapping vẫn H1.
- **Lost/sai mặt/fallback/review:** mask rỗng/rời ROI, nhiều component, che mất vùng BP1, hoặc đổi driver identity → reject toàn candidate; không suy visibility hoặc tọa độ từ mask. Fallback về H3 rồi H1/M2 đúng chain; human review và explicit reseed bắt buộc.
- **Budget/acceptance/stop:** thăm dò feasibility chỉ sau Lead approval, ghi model bytes, startup, p50/p95 CPU, peak RAM và browser compatibility trước accuracy test. Cần có browser-local CPU runtime, bundle phân phối hợp lệ, nằm trong cùng cap H1 và cải thiện accepted recovery precision hoặc false-face rate so với H3 để tiếp tục. SAM License chưa được Lead chấp thuận, không đạt runtime/budget, hoặc không có lợi ích định lượng → dừng H4; không để H4 trì hoãn H1/H2.

**Benchmark protocol và acceptance dùng chung:** đóng băng M2 commit/config/seed/revision, candidate/config/model/weights hash, mapping version, trigger policy, browser/OS/CPU, resolution và source permissions; evaluator độc lập giữ gold. Chia dev để chọn ngưỡng và held-out khóa để xác nhận, không tune sau khi xem held-out. Chạy paired same-frame comparison M2-only vs H1→H4; đánh giá recovery opportunities theo semantic ID/frame, accepted false recovery/wrong face, precision/recall, coverage, NME/common support, gross error, latency cold/warm p50/p95, startup, peak memory, invocation rate, fallback và human accept/reject/correction. Kết quả AI chỉ được evaluator trả aggregate đã được phép; không đưa ảnh, tọa độ hay per-frame gold vào repo. Candidate đạt gate kỹ thuật vẫn cần Lead nghiệm thu riêng trước product integration.

### Chuẩn bị bàn giao từ branch phân kỳ

Hai file readiness này đang là artifact duy nhất dự kiến chuyển tiếp. Branch hiện tại `tracking/VF-046-optical-flow` phân kỳ origin/main (ahead 69/behind 16); không merge, rebase, cherry-pick commit code hay mang 69 commit cũ sang. Sau khi Lead duyệt branch/task và đích tích hợp, tạo worktree/branch sạch từ `origin/main`, chép nguyên đúng `BUILD_PHASE_READINESS.md` và `BUILD_PHASE_EVIDENCE_MATRIX.csv`, xác minh hai SHA256 trước/sau, kiểm diff chỉ có đúng hai path, rồi mở PR tài liệu. Freeze lịch sử (R02, P0, P1/P2/P3, checkpoint cũ) giữ trong nội dung hiện hữu; không sửa lại nguồn/run seal.

### Intake cần gửi trước khi đóng phần evidence

- **S04 diagnostics, ID 7:** xin Quang/Lead cung cấp artifact diagnostics đã được phép dùng, chỉ cho S04 và semantic ID 7 (hoặc xác nhận không có); cần manifest/sequence/frame mapping, source revision/hash, seed root, tracker commit, effective config/hash, diagnostic schema/version, trạng thái per-frame/per-ID (first loss vs carried, stage/reason, FB/eigenvalue/coarse margin nếu ghi), và ACL/quyền lưu/chia sẻ aggregate. Chỉ cần bảng diagnostics không chứa ảnh/tọa độ nếu đủ trả lời; nếu cần ảnh, Lead xác nhận quyền riêng. Không yêu cầu/open gold. Không suy S04 từ P0 ID 7.
- **Evaluator Hạ:** xin receipt cho exact R02 frozen package/version/hash và trạng thái đủ điều kiện chấm; Lead xác nhận quyền chuyển artifact. Hạ trả lại aggregate được phép gồm method/config identity, eligible/valid/lost denominator, coverage/PCK/NME/common-support, false recovery/error bucket, per-sequence chỉ khi được quyền công bố và protocol/normalizer/revision; kèm evaluator run ID, code version và limitation. Không xin gold, label, tọa độ hoặc tune guidance. Nếu chưa nhận/không được phép thì giữ `SCORE_PENDING`, không rerun R02.

### Luồng, validation và fallback

1. Trigger chỉ trên slot lost/quality flag; không chạy model toàn frame mặc định.
2. Face detector trả candidate boxes. Chọn đúng face bằng continuity/ROI/geometry và confidence; nhiều mặt, mặt nhỏ, ngoài vùng, hoặc detector disagreement → từ chối.
3. MediaPipe trả landmarks dense trong hệ tọa độ crop; map qua inverse transform về ảnh gốc, giữ pixel gốc và mapping VF50 explicit theo ID. Không suy ra trạng thái Occluded/Outside từ landmark 3D.
4. Gate candidate bằng bbox/pose/scale, độ ổn định giữa lân cận, visibility support, confidence per-point, valid bounds và khoảng cách so với prior. Các ngưỡng là research-only và phải đăng ký trước.
5. Tạo candidate lineage mới, phân biệt `AI_RECOVERY_PROPOSAL` với M2 proposal và human seed. Người gán so ảnh, sửa native và explicit reseed; generation tăng và run tiếp theo bắt đầu từ human-confirmed seed.
6. Nếu model timeout, hết RAM, sai mặt, mapping thiếu ID hoặc confidence dưới gate: không thay proposal; giữ lost/null/unknown, dừng/reseed thủ công.

### Benchmark, budget đề xuất và stop criteria

So sánh M2 baseline, H1 và H2 trước; H3/H4 chỉ sau khi H1/H2 chứng minh giá trị. Freeze split/revision, source/model/license/hash, CPU/browser/version, warm-up, worker, resolution, batch size và trigger rate. Báo đủ: recovery precision theo ID/frame; false-face rate; recovered eligible slots; NME/common-support/coverage; false recovery; latency median/p95 theo triggered frame và toàn sequence; RAM peak/startup; AI invocation rate; human accept/reject/correction; failure/fallback rate. Dùng session độc lập được Lead duyệt; không tune locked evaluation.

Ngân sách ban đầu **đề xuất để Lead duyệt, chưa phải acceptance**: H1/H2 trên CPU/browser-local phải giữ peak model+working memory ≤1.0 GiB, latency p95 ≤500 ms cho một triggered frame 256×256, đồng thời không làm M2 baseline chậm hơn khi không trigger quá 5%. Đo trên máy mục tiêu và ghi cold-start riêng. H3/H4 chưa được cấp ngân sách triển khai; đo model footprint/peak RAM trước khi mở thử nghiệm.

Dừng candidate nếu sai mặt/false recovery vượt M2 no-recovery baseline; precision recovery không vượt gate đã đăng ký; mapping không giữ được đủ 50 ID/ảnh gốc; p95 hoặc RAM vượt budget; chỉ tốt trên fixture; cần cloud/network; license/model provenance không rõ; hoặc recovery làm mất lineage/native precedence. Mọi ngưỡng cần Lead/evaluator duyệt trước khi mở held-out.

**Trạng thái:** `PENDING_LEAD_APPROVAL`. Cần quyết định hướng H1/H2, split/dữ liệu, reviewer, quyền model, budget, tiêu chí và một nhiệm vụ/scope nghiên cứu riêng trước khi chạy candidate.

## Pilot A/B — mẫu đo và gate

Protocol/CSV đã có tại `benchmark/evaluation/PILOT_PROTOCOL.md` và các template liên quan. Không ghi số giả và không chạy pilot chính thức khi chưa có quyền, workflow/build/sequence/reviewer được Lead khóa. Các trường cần ghi cho từng frame/sequence:

| Nhóm | Trường |
|---|---|
| Định danh | trial ID, điều kiện Manual/Assisted, sequence mã hóa được duyệt, frame range, build/commit, annotator/reviewer role, thời điểm bắt đầu/kết thúc |
| Thời gian | manual time; tool time; seed; tracking; apply; review; correction; reseed; save; active/waiting/pause; tổng thời gian/sequence |
| Sửa chữa | số ID chỉnh/frame; landmark bổ sung; visibility correction; số lần reseed; Apply/Save retry; lost/stale proposal được sửa/bỏ |
| Chất lượng | QC cuối độc lập, pass/fail và lý do; correction completeness; denominator frame/ID eligible; protocol/revision |

A/B chỉ mở sau khi Lead khóa task/build, manual và assisted tương đương, thứ tự/clip, annotator, cách tính active vs waiting, quyền Apply, reviewer độc lập và nơi lưu log được phép. Không dùng runtime tracker làm tổng thời gian; không suy lợi ích từ 1 lượt n nhỏ; không đọc/ghi gold trái quyền. Kết quả hiện tại: `NOT_MEASURED`.

## Demo Day 17/12 — kịch bản tái lập

Tập dượt trên fixture synthetic được phép, cùng commit/build và seed, ghi hash/build/date trong slide. DMD chỉ đưa vào nếu quyền hiển thị được Lead xác nhận và không có ảnh/dữ liệu thật trong artifact công khai.

1. **Tracking thành công:** seed hợp lệ → Start → M2 đề xuất các frame liên tiếp; chỉ ra semantic ID và pixel gốc.
2. **Mất landmark:** dùng fixture textureless/boundary đã có; point hiển thị lost/null, không tạo tọa độ.
3. **Lost/stale:** sửa native hoặc đổi frame/revision; proposal downstream cũ bị vô hiệu hóa.
4. **Native correction:** sửa bằng công cụ CVAT native; xác nhận native thắng proposal tracker.
5. **Explicit reseed:** reseed riêng bằng thao tác người dùng, generation/lineage mới; không tự reseed.
6. **Save/duplicate:** Save qua native CVAT theo capability của build; kiểm không tạo duplicate và extension không tự Save.
7. **P0 evidence:** nêu 8 gold, NME/common support và giới hạn cùng-session; dùng biểu đồ coverage ở trên.
8. **R02/pilot:** chỉ thêm nếu evaluator score, quyền release và QC được Lead xác nhận trước cut-off. Hiện để `PENDING_LEAD_APPROVAL`; không hiển thị số private.

Nếu Hybrid chưa được duyệt/triển khai, giới thiệu H1–H4 là hướng nghiên cứu đề xuất; không mô tả như tính năng. Nếu exact PR #76 build chưa được xác nhận trên môi trường trình diễn, demo synthetic đã được test theo record nhưng ghi rõ build, không gọi là nghiệm thu CVAT DMD.

### Câu hỏi phản biện và câu trả lời chuẩn bị

- **60 gold đã chứng minh accuracy chưa?** Chưa. Hồ sơ Lead ghi 60 reviewed; 8 gold P0 có accuracy được nghiệm thu. 52 mới reviewed chưa tự thành score.
- **R02 có tốt hơn M0/M1/M2 không?** Chưa kết luận. Chưa có kết quả scoring độc lập được xác nhận; không chạy lại R02 và không chia sẻ aggregate chưa được phép.
- **M2 tốt hơn M1 nhờ FB?** P0 M1/M2 giống nhau trên 8 gold; các cấu hình historical còn có ambiguity rejection. Chưa chứng minh hiệu quả độc lập của FB.
- **1.547 slot mất có phải 13 ID mất liên tục?** Phép nhân 13×119 đúng; dữ liệu per-slot được phép để xác nhận cách phân bổ chưa có.
- **ID 7 mất do che khuất/low texture?** Chưa có visual attribution độc lập. P0 ghi mất 8/8 frame; không gán nguyên nhân.
- **Tracker chạy bao lâu thì tiết kiệm được bao nhiêu?** Các số runtime đo tracker, không tính thao tác người. Pilot manual-vs-assisted chưa đo.
- **Hybrid đã chạy chưa?** Chưa. Thiết kế đang ở trạng thái proposal, chờ Lead duyệt quyền, model/license, dữ liệu và tiêu chí.
- **Có thể dùng trong workflow PR #76 không?** PR #76 đã merge trên main và có runtime evidence synthetic theo mô tả PR; cần khóa đúng build và kiểm môi trường demo. Đây chưa phải DMD pilot acceptance.

## Việc chờ Lead / việc có thể tiếp tục

### `PENDING_LEAD_APPROVAL`

- Quyết định đường tích hợp cho branch Tracking đang ahead 69/behind 16; không tự rebase/merge.
- Xác nhận quyền dùng/chia sẻ gold mới và release aggregate R02; chỉ evaluator độc lập báo score sau intake.
- Cấp artifact diagnostic S04 per-slot/revision/config và ACL phù hợp nếu muốn hoàn tất biểu đồ loss/causes.
- Phê duyệt H1/H2 study, license/model provenance, dataset, benchmark split, budget và stop criteria trước khi tải/chạy candidate.
- Khóa quyền, build và protocol nếu mở A/B pilot hoặc demo DMD.
- Duyệt task/scope, thứ tự H1→H2→H3→H4, quyền/runtime/model/weights/license, benchmark split/evaluator và các budget/gate đề xuất ở trên; H3/H4 không tự mở khi H1/H2 chưa đạt.
- Duyệt branch/worktree sạch từ `origin/main` chỉ để chuyển đúng hai tài liệu readiness; không yêu cầu hợp nhất 69 commit cũ.

### Có thể tiếp tục ngay trong scope VF-046

- Chuẩn hóa cùng schema diagnostics trên một fixture synthetic mới nếu Lead giao regression cụ thể; không ghi nhãn S04.
- Hoàn thiện tài liệu performance/demo khi có artifact public/được phép mới, giữ provenance và build tách biệt.
- Tạo focused regression chỉ khi xuất hiện lỗi tái lập thuộc Tracking và branch/scope còn phù hợp.

### Checklist thực thi sau phê duyệt — theo phụ thuộc

1. **Lead khóa việc:** xác nhận branch/task/scope tracking, người triển khai và reviewer; giữ hai freeze artifact cùng SHA; xác nhận ACL và source/model distribution rights; không đưa gold vào worktree tracker.
2. **Lấy diagnostics/evidence:** nhận đúng S04-ID7 diagnostics qua ACL và R02 package receipt; nhận aggregate evaluator Hạ đã được phép. Nếu thiếu đầu vào, tiếp tục ghi unknown/score pending và không mở dữ liệu ngoài quyền.
3. **Đóng protocol trước model:** chốt VF50 mapping bảng 50 ID, semantics/lost policy, dataset split, trigger definition, false-face policy, runtime/browser/CPU, budgets, stop criteria và independent evaluator; đóng code/model/runtime versions/hash.
4. **H1 spike:** cài runtime chỉ sau duyệt dependency; kiểm local asset/no external frame traffic, CPU worker, crop inverse transform, BP1 mapping, lost/null, false-face reject, cancel/stale/lineage. Chạy fixture synthetic trước, rồi chỉ dev data có ACL.
5. **H1 đo và review:** evaluator/chủ thể độc lập review mapping và paired M2 vs H1 trên dev theo preregistration; chỉ qua gate mới khóa threshold/protocol. Không dùng held-out để tune.
6. **H2 trigger:** thêm deterministic trigger/cooldown/call budget, xác minh M2 không trigger vẫn bất biến; so H1/H2 invocation rate, quality, latency/memory. Chỉ khi đạt mới yêu cầu Lead mở H3.
7. **H3 rồi H4 theo cổng:** mỗi candidate cần quyết định riêng model/weights/license/runtime/budget; chạy detector/SAM feasibility trước integration, đánh giá paired trên cùng protocol, dừng độc lập khi fail. H4 không chặn H1/H2.
8. **Tích hợp sản phẩm:** sau technical acceptance mới xin Lead duyệt contract/UI/approval integration riêng; AI chỉ overlay proposal, native edit/review và explicit reseed; không bật Apply/Save tự động. Chạy acceptance trên đúng build/branch sau khi tích hợp.
9. **Bàn giao:** giữ logs/raw private; commit chỉ vào branch được duyệt; PR ghi candidate/config/hash, protocol, kết quả aggregate được phép, test, limitation và stop/next decision.

### Lệnh dự kiến sau Lead phê duyệt

Các lệnh dưới đây là kế hoạch; không chạy trong lượt này. Lead cần cung cấp tên branch/worktree đích và duyệt quyền trước.

```powershell
git fetch origin
git worktree add -b tracking/VF-046-hybrid-readiness <clean-worktree-path> origin/main
Copy-Item <current-worktree>\research\tracking\BUILD_PHASE_READINESS.md <clean-worktree-path>\research\tracking\BUILD_PHASE_READINESS.md
Copy-Item <current-worktree>\research\tracking\BUILD_PHASE_EVIDENCE_MATRIX.csv <clean-worktree-path>\research\tracking\BUILD_PHASE_EVIDENCE_MATRIX.csv
git -C <clean-worktree-path> diff --no-index <source-readiness> <target-readiness>
git -C <clean-worktree-path> diff --no-index <source-matrix> <target-matrix>
git -C <clean-worktree-path> status --short --branch
python <clean-worktree-path>\scripts\check_scope.py --layout
git -C <clean-worktree-path> add research/tracking/BUILD_PHASE_READINESS.md research/tracking/BUILD_PHASE_EVIDENCE_MATRIX.csv
python <clean-worktree-path>\scripts\check_scope.py --base origin/main --head HEAD --branch tracking/VF-046-hybrid-readiness
```

Trước PR, xác nhận diff có đúng hai file và checksum giống nguồn; không cherry-pick/merge/rebase branch cũ. Tên branch ví dụ cần Lead duyệt, chưa được tạo.

## Kiểm tra ở lượt cập nhật này

- `python scripts/check_scope.py --layout` — PASS (`Layout OK: Git index`).
- `node --test packages/qc-core/tests/tracking/tracker.test.mjs` — PASS, 43/43.
- `gh api user --jq .login` — `ThanhQuangPK03714`, khớp PLAN.
- Không sửa code, thuật toán mặc định, dependency, scope, workflow Apply, CI, data, prediction hoặc R02 artifact.
- Chỉ cập nhật hai tài liệu readiness untracked đã có. Không commit/push; không chạy lại R02.
