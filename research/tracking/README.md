# VF-046 — nghiên cứu tracking

## Phạm vi và khả năng tái lập

Đây là PoC browser-local bằng TypeScript thuần; benchmark ban đầu chạy bằng Node, không phải browser. Checkpoint 2026-12-02 bổ sung benchmark synthetic chạy trong browser tích hợp, không phải CVAT. Không cần model, weights hay dependency mới. Chỉ dùng synthetic pixels; không đọc video DMD, gold/hidden labels, dữ liệu trường học hoặc dữ liệu riêng tư. Kết quả không xác nhận chất lượng khuôn mặt thực.

Fixture khuôn mặt hiện hành dùng bố trí VF50-BP1 (`vf50-bp1-synthetic-v2`), tách khỏi dữ liệu đo lịch sử. `baseline-2026-12-02.json`, `generalization-results-2026-12-02.json`, `multiframe-results-2026-12-02.json` và `browser-results-2026-12-02.json` được giữ nguyên; không diễn giải lại chúng theo fixture BP1. Chạy lại generalization dùng `fixture_version` trong validation config; runner multi-frame dùng config BP1 có version/hash riêng.

Tái lập bằng:

```powershell
npm run build
npm test
python -m unittest discover -s scripts -p "test_*.py"
node research/tracking/run-synthetic.mjs
node research/tracking/run-generalization.mjs
node research/tracking/run-multiframe.mjs
node research/tracking/run-bp1-fixture-control.mjs
node research/tracking/run-steptracker-synthetic-120.mjs [output.json]
```

The StepTracker runner generates a 120-frame synthetic sequence and writes predictions with per-frame lineage to the supplied path, or to the operating system temporary directory if omitted. It requires a reviewed synthetic seed, rejects `pending_review`, and does not read DMD images or gold labels.

Browser benchmark: sau `npm run build`, chạy `node research/tracking/serve-browser-benchmark.mjs`, mở URL loopback được in ra và chờ JSON kết quả trên trang; dừng server bằng Ctrl+C. Server chỉ bind `127.0.0.1`, chỉ phục vụ research tracking và compiled qc-core source allowlist; không phải server sản phẩm.

Benchmark paired trước/sau dùng seed `42046`, ảnh `512×384`, 50 semantic ID, 2 warm-up và 30 phép đo cho từng method/tình huống; các method được chạy xen kẽ. Tám transform là `(0,0)`, `(4,-3)`, `(20,10)`, `(24,12)`, `(-24,-12)`, `(32,-16)`, `(-12,7)` và `(1.5,-2.25)`. Môi trường đo: Node v22.17.1, Windows x64, Intel Core i5-12500H. Error tính bằng pixel trên các prediction còn tọa độ; điểm mất không được tính là error 0. `false >5px` là prediction có error Euclid lớn hơn 5 px, chỉ là thống kê synthetic, không phải ngưỡng đã được duyệt. Không tính NME từ fixture này.

## Baseline (24,12) và chẩn đoán

Khi tắt coarse search để tái lập thuật toán LK cũ:

| Method | Coverage | Mean error | Median error | Max error | Prediction sai >5 px |
|---|---:|---:|---:|---:|---:|
| M1 trước | 21/50 (42%) | 22.07829 | 0.00008 | 58.61705 | 10 |
| M2 trước | 12/50 (24%) | 15.34327 | 0.00005 | 58.61705 | 4 |

Median gần 0 che khuất tail error lớn. M1 có 29 điểm lost; M2 có 38 lost. Chẩn đoán cho thấy các điểm lost thường dừng với `not-converged` tại pyramid level 0, 1 hoặc 3; một số trả `target-window-out-of-bounds`. Với các ID sai nhưng vẫn được đề xuất, forward/backward có thể hội tụ tuần hoàn ở cùng một feature sai: FB error thấp không chứng minh semantic correspondence. Những quan sát này phù hợp với LK cục bộ khởi tạo tại displacement 0 bị hút vào cực tiểu cục bộ/không hội tụ khi motion lớn; lỗi không được giải thích chỉ bằng FB threshold. Không có bằng chứng cho thấy chỉ riêng phép đổi tọa độ pyramid tạo ra lỗi: các match đúng sau coarse initialization trả về tọa độ pixel ảnh gốc chính xác.

Bảng dưới ghi tất cả ID bị mất hoặc có error lớn hơn 5 px ở ít nhất một method. Ground truth là tọa độ synthetic sau transform. `L0..L3` là số iteration từng pyramid level; ở M2, hai vector là forward/backward. `L—` cho FB rejection nghĩa là cả hai track đã chạy, rồi bị loại bởi FB threshold 2 px.

| ID | Ground truth (x,y) | M1 baseline | M2 baseline |
|---:|---|---|---|
| 0 | 148.00,136.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 1 | 185.71,136.00 | lost: not-converged L1; n=62 [0,30,16,16] | lost: not-converged L1; n=62 [0,30,16,16]/[] |
| 2 | 223.43,136.00 | lost: not-converged L0; n=76 [30,9,11,26] | lost: not-converged L0; n=76 [30,9,11,26]/[] |
| 3 | 261.14,136.00 | lost: target-window-out-of-bounds L3; n=16 [0,0,0,16] | lost: target-window-out-of-bounds L3; n=16 [0,0,0,16]/[] |
| 5 | 336.57,136.00 | pred 281.53,156.17; e=58.62; n=57 [12,10,9,26] | pred 281.53,156.17; e=58.62; FB=0.718; n=96 [12,10,9,26]/[6,7,5,21] |
| 6 | 374.29,136.00 | lost: not-converged L0; n=76 [30,18,6,22] | lost: not-converged L0; n=76 [30,18,6,22]/[] |
| 7 | 412.00,136.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 8 | 148.00,158.67 | lost: not-converged L1; n=50 [0,30,12,8] | lost: not-converged L1; n=50 [0,30,12,8]/[] |
| 9 | 185.71,158.67 | lost: not-converged L1; n=48 [0,30,6,12] | lost: not-converged L1; n=48 [0,30,6,12]/[] |
| 10 | 223.43,158.67 | pred 194.67,134.64; e=37.48; n=59 [21,11,8,19] | lost: FB-inconsistent, FB=6.470; n=106 [21,11,8,19]/[16,9,8,14] |
| 11 | 261.14,158.67 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 12 | 298.86,158.67 | lost: not-converged L1; n=62 [0,30,3,29] | lost: not-converged L1; n=62 [0,30,3,29]/[] |
| 13 | 336.57,158.67 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 14 | 374.29,158.67 | lost: not-converged L1; n=68 [0,30,13,25] | lost: not-converged L1; n=68 [0,30,13,25]/[] |
| 16 | 148.00,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 17 | 185.71,181.33 | lost: not-converged L0; n=65 [30,13,7,15] | lost: not-converged L0; n=65 [30,13,7,15]/[] |
| 18 | 223.43,181.33 | pred 188.10,156.70; e=43.07; n=65 [19,20,11,15] | pred 188.10,156.70; e=43.07; FB=0.616; n=122 [19,20,11,15]/[18,14,14,11] |
| 19 | 261.14,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 20 | 298.86,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 24 | 148.00,204.00 | lost: not-converged L1; n=48 [0,30,7,11] | lost: not-converged L1; n=48 [0,30,7,11]/[] |
| 25 | 185.71,204.00 | lost: not-converged L0; n=59 [30,8,10,11] | lost: not-converged L0; n=59 [30,8,10,11]/[] |
| 26 | 223.43,204.00 | lost: not-converged L0; n=63 [30,17,7,9] | lost: not-converged L0; n=63 [30,17,7,9]/[] |
| 27 | 261.14,204.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 28 | 298.86,204.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 32 | 148.00,226.67 | lost: not-converged L1; n=49 [0,30,6,13] | lost: not-converged L1; n=49 [0,30,6,13]/[] |
| 33 | 185.71,226.67 | pred 153.66,210.62; e=35.84; n=54 [26,11,6,11] | pred 153.66,210.62; e=35.84; FB=0.070; n=89 [26,11,6,11]/[7,9,6,13] |
| 34 | 223.43,226.67 | lost: not-converged L0; n=67 [30,26,3,8] | lost: not-converged L0; n=67 [30,26,3,8]/[] |
| 35 | 261.14,226.67 | lost: not-converged L1; n=58 [0,30,10,18] | lost: not-converged L1; n=58 [0,30,10,18]/[] |
| 36 | 298.86,226.67 | pred 273.63,174.84; e=57.64; n=54 [15,13,6,20] | lost: not-converged L3; n=84 [15,13,6,20]/[0,0,0,30] |
| 37 | 336.57,226.67 | pred 336.57,226.67; e=0.00; n=17 [1,1,2,13] | lost: not-converged L1; n=79 [1,1,2,13]/[0,30,18,14] |
| 38 | 374.29,226.67 | pred 374.29,226.67; e=0.00; n=18 [1,1,2,14] | lost: not-converged L0; n=91 [1,1,2,14]/[30,15,9,19] |
| 39 | 412.00,226.67 | pred 412.00,226.67; e=0.00; n=14 [1,1,2,10] | lost: target-window-out-of-bounds L3; n=33 [1,1,2,10]/[0,0,0,19] |
| 40 | 148.00,249.33 | lost: not-converged L1; n=49 [0,30,8,11] | lost: not-converged L1; n=49 [0,30,8,11]/[] |
| 41 | 185.71,249.33 | pred 139.65,223.58; e=52.77; n=38 [16,7,4,11] | lost: not-converged L0; n=97 [16,7,4,11]/[30,7,9,13] |
| 42 | 223.43,249.33 | pred 186.00,218.33; e=48.60; n=41 [11,15,4,11] | lost: not-converged L1; n=89 [11,15,4,11]/[0,30,6,12] |
| 43 | 261.14,249.33 | lost: not-converged L1; n=56 [0,30,10,16] | lost: not-converged L1; n=56 [0,30,10,16]/[] |
| 44 | 298.86,249.33 | pred 258.48,232.74; e=43.65; n=61 [11,27,6,17] | lost: FB-inconsistent, FB=3.409; n=109 [11,27,6,17]/[10,15,8,15] |
| 45 | 336.57,249.33 | lost: not-converged L0; n=65 [30,4,10,21] | lost: not-converged L0; n=65 [30,4,10,21]/[] |
| 46 | 374.29,249.33 | lost: not-converged L1; n=58 [0,30,14,14] | lost: not-converged L1; n=58 [0,30,14,14]/[] |
| 47 | 412.00,249.33 | lost: not-converged L0; n=90 [30,25,18,17] | lost: not-converged L0; n=90 [30,25,18,17]/[] |
| 48 | 148.00,272.00 | pred 113.88,252.34; e=39.38; n=53 [27,7,7,12] | lost: target-window-out-of-bounds L3; n=69 [27,7,7,12]/[0,0,0,16] |
| 49 | 185.71,272.00 | pred 145.68,248.17; e=46.59; n=35 [16,4,6,9] | pred 145.68,248.17; e=46.59; FB=0.750; n=78 [16,4,6,9]/[13,8,8,14] |

## Thay đổi và kiểm thử có kiểm soát

- Thêm coarse patch initialization chung cho mọi điểm, không biết trước vector transform. Margin không đủ hoặc lặp texture sẽ làm M2 từ chối điểm mơ hồ; không dùng FB threshold làm confidence thay thế.
- Nếu cửa sổ gradient không vừa ở level thô nhất, coarse matching thử level mịn hơn, mở rộng bán kính theo tỉ lệ level để giữ phạm vi tìm kiếm ở pixel gốc. LK khởi đầu ở level được chọn, scale displacement đúng khi chuyển level; M2 backward cũng dùng scale tương ứng. Chế độ coarse-search tắt giữ đường đi baseline, gồm zero backward initialization.
- Tối ưu sau khi profiling: downsample Gaussian chỉ tính các cột dùng khi decimate; tái sử dụng buffer patch LK qua pyramid levels; dùng bilinear unchecked trong inner loop sau khi đã kiểm tra biên; bỏ copy RGBA không cần thiết. Coarse radius mặc định 4 được chọn từ sweep 4/6 trên các fixture kiểm tra; không hardcode vector đáp án.
- Regression tests hiện có cho false match với FB thấp, checker texture lặp, chuyển động lớn và biên, subpixel, partial loss/occlusion, nhiều kích thước ảnh, cancellation, semantic ID, immutability, low texture/aperture và tọa độ pyramid odd-size. Trường hợp không đủ texture/không duy nhất phải lost; không clamp hoặc bịa tọa độ.

### Sweep một yếu tố tại (24,12)

Mỗi hàng chạy M1/M2 với các tùy chọn khác giữ nguyên; error là trên ID được method chấp nhận.

| Tham số | Giá trị | M1 coverage; mean/median/max px | M2 coverage; mean/median/max px |
|---|---:|---|---|
| Window | 15 | 50/50; 0.00004576 / 0.00003889 / 0.00013011 | 50/50; 0.00004576 / 0.00003889 / 0.00013011 |
| Window | 21 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Window | 31 | 50/50; 0.00002660 / 0.00002292 / 0.00009789 | 50/50; 0.00002660 / 0.00002292 / 0.00009789 |
| maxLevel | 1 | 19/50; 24.35467 / 35.84288 / 52.77139 | 12/50; 14.12519 / 0.00006 / 46.59073 |
| maxLevel | 2 | 49/50; 0.95085 / 0.00002 / 46.59073 | 49/50; 0.95085 / 0.00002 / 46.59073 |
| maxLevel | 3 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| FB threshold | 1 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| FB threshold | 2 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| FB threshold | 3 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| FB threshold | 5 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |

Trên đúng fixture này, level 3 là cần thiết; level 2 còn một false match lớn dù coverage 49/50. Window 31 giảm error nhưng chưa được benchmark latency riêng nên không thay default 21. Ngưỡng FB 1–5 không đổi kết quả, phù hợp với chẩn đoán rằng nguyên nhân không chỉ là FB cutoff. Đây là quan sát benchmark, không phải ngưỡng chính thức.

### So sánh trên tám synthetic transform

| Method | Trước coverage | Sau coverage | Trước mean / median / max px | Sau mean / median / max px | False >5 px trước → sau |
|---|---:|---:|---|---|---:|
| M1 | 346/400 (86.5%) | 400/400 (100%) | 2.87812 / 0.000134 / 61.48520 | 0.00409 / 0.000054 / 0.05674 | 22 → 0 |
| M2 | 316/400 (79.0%) | 400/400 (100%) | 1.00580 / 0.000134 / 58.61705 | 0.00409 / 0.000054 / 0.05674 | 7 → 0 |

So sánh trên ID hợp lệ chung (M1: 346, M2: 316):

| Common set | Trước mean / median / max px | Sau mean / median / max px |
|---|---|---|
| M1 | 2.87812 / 0.000134 / 61.48520 | 0.00472 / 0.000066 / 0.05674 |
| M2 | 1.00580 / 0.000134 / 58.61705 | 0.00517 / 0.000115 / 0.05674 |

Tại `(24,12)`, sau sửa M1 và M2 đều giữ 50/50; mean/median/max error là `0.00003486 / 0.00003693 / 0.00010406 px`, không còn false match >5 px. Trên `(32,-16)`, sáu ID sát biên trước đây bị M2 từ chối do source gradient window vượt biên ở level 3; FB threshold 1/2/3/5 không đổi sáu loss đó. Fallback level 2 với displacement/radius được scale đúng giữ lại cả 50 ID trong fixture hiện tại. Đây không chứng minh các chuyển động khác hoặc dữ liệu thật đều thành công.

## Latency và profiling

Latency là Node end-to-end một cặp frame synthetic 512×384/50 điểm, xen kẽ method, 2 warm-up và 30 phép đo mỗi case. Bảng dưới là median/p95 của riêng case `(24,12)`:

| Method | Trước median / p95 ms | Sau median / p95 ms |
|---|---:|---:|
| M1 | 314.49 / 350.99 | 320.86 / 364.54 |
| M2 | 307.32 / 349.14 | 312.29 / 357.44 |

Trên tám case, thống kê latency là median của tám case medians và median của tám case p95 (mỗi case có 30 mẫu), không phải percentile gộp tất cả mẫu:

| Method | Trước median / median-case-p95 ms | Sau median / median-case-p95 ms |
|---|---:|---:|
| M1 | 288.16 / 345.65 | 293.80 / 350.66 |
| M2 | 287.24 / 347.46 | 298.40 / 351.98 |

Vì vậy chưa có bằng chứng cải thiện latency: median-case M1 tăng khoảng 2.0%, M2 khoảng 3.9%; median-case-p95 M1 tăng khoảng 1.4%, M2 khoảng 1.3%. Profile Node trước tối ưu cho thấy `estimateCoarseDisplacement` là hot path mới; sau tối ưu profile cuối trên toàn runner ghi nhận 8.89 s CPU samples ở coarse matching, 4.44 s ở LK (M2 forward/backward cùng hàm), 3.74 s ở Gaussian pyramid, 2.15 s ở bilinear sampling và 0.63 s GC. RGBA conversion khoảng 0.57 s; gradient được tính inline trong LK; FB không được profile riêng khỏi LK. Khoảng 59.64 s profiler idle bao gồm cooperative yielding/timers, không phải CPU work. Profile cũ và profile toàn runner cuối không có cùng số lần gọi, nên sample totals này không được dùng làm apples-to-apples speedup; latency comparison bên trên mới là paired cùng dữ liệu/cấu hình/phần cứng. Allocations không được đếm riêng; GC time chỉ là chỉ dấu, không phải allocation volume.

Không tuyên bố Node là browser benchmark. Không gồm decode/capture/render, không đo CVAT và không chứng minh realtime.

## Kiểm thử, giới hạn và kết luận

Kết quả baseline trước generalization: `npm run build` pass; `npm test` **106/106 pass**; `python -m unittest discover -s scripts -p "test_*.py"` **13/13 pass**; `node research/tracking/run-synthetic.mjs` hoàn tất đủ tám case/30 phép đo; `git diff --check` pass. Kiểm tra scope `python scripts/check_scope.py --layout` pass.

Coarse patch margin hiện là heuristic thực nghiệm, không phải confidence đã calibration. Patch SSD có thể nhạy với biến dạng, thay đổi chiếu sáng, blur và occlusion; texture lặp bị M2 fail-closed nhưng M1 vẫn chỉ là forward proposal. Fixture translation không đại diện chuyển động phi cứng của mặt, thay đổi biểu cảm, visibility, hoặc chất lượng nhãn. Chưa có NME/coverage trên dữ liệu được review, points corrected/frame hay thời gian/sequence người dùng. Không tuning trên gold/held-out. Kết quả không đủ để gọi production-ready hoặc promote method.

## Checkpoint 2026-12-02 — kiểm định tổng quát hóa, ablation và multi-frame

### Baseline đã khóa và giao thức

- HEAD dùng cho baseline và các run khóa: `af88c51116d26b7b8ea26bbe59631c4328484632`; branch `tracking/VF-046-optical-flow`. Worktree đã dirty trước checkpoint; không reset/stash và không chạm `VilaFive-Extension/`. Không stage/commit/push.
- Windows x64, Node `v22.17.1`, TypeScript `5.7.3`, Python `3.11.9`, Intel Core i5-12500H. Default LK: cửa sổ `21×21`, max level `3`, 30 iterations, epsilon `0.01`, min eigenvalue `1e-5`, FB threshold `2 px`; coarse radius `4`, minimum margin `1e-5`; cooperative scheduler budget `8 ms`.
- Existing paired baseline: seed `42046`, 8 synthetic transforms, 2 warm-up + 30 đo/case, 50 ID, ảnh `512×384`. File `baseline-2026-12-02.json`; `(24,12)` hiện tại giữ `50/50`, mean/median/max `0.00003486 / 0.00003693 / 0.00010406 px`, không có prediction sai `>5 px`.
- Generalization configuration được đóng băng trước khi chạy: 35 điều kiện × 3 texture seeds (`73149`, `146117`, `230209`) × 8 variants = **840 method-runs**. SHA-256 config `fec86cdd26d382ca7c5e7399e553b93a001ba7d8e1bc083a278747faffa5abaa`; mỗi điều kiện/seed dùng cùng synthetic input cho các method. Không tune trên kết quả này.
- Bao gồm translation nhiều hướng/độ lớn và subpixel; rotation, scale, affine, local non-rigid; blur/noise/ánh sáng/contrast/exposure/occlusion; low/repeated texture, aperture; edge/out-of-frame, odd/even/small và 512×384, 640×480, 1280×720; partial/complete landmark loss, duplicate coordinates, semantic ID bị đảo thứ tự; synthetic proxy brow/eye/mouth. Proxy không phải khuôn mặt thật hay đánh giá biểu cảm.
- Error chỉ tính trên prediction có tọa độ; lost không được đổi thành error 0. Coverage = predicted/eligible; unobservable points không thuộc mẫu eligible. `>5 px` là chỉ số gross-localization proxy của thí nghiệm, không phải semantic classifier hay ngưỡng sản phẩm. p95 dùng nearest-rank; mọi tọa độ và error tính bằng pixel ảnh gốc.

### Generalization tổng hợp và phân tích lỗi

| Variant | Có prediction / eligible | Coverage | Mean / p95 / max error (px) | Gross error >5 px |
|---|---:|---:|---:|---:|
| M0 copy | 4284/4284 | 100% | 8.618 / 23.324 / 180.000 | 1005 |
| M1 nguyên bản | 3345/4284 | 78.1% | 1.932 / 2.653 / 204.601 | 106 |
| M1 coarse | 3337/4284 | 77.9% | 2.428 / 2.925 / 226.862 | 126 |
| M1 coarse + pyramid fallback | 3637/4284 | 84.9% | 2.236 / 2.846 / 226.862 | 129 |
| M1 + FB | 3363/4284 | 78.5% | 0.176 / 0.394 / 184.640 | 8 |
| M2 hiện tại | 3400/4284 | 79.4% | 0.364 / 0.382 / 226.862 | 16 |

Mọi method đều có chung valid set 3043 observation; M2 trên set này: mean/median/p95/max `0.185 / 0.0023 / 0.398 / 184.640 px`. Max lớn là có thật và không bị loại khỏi thống kê. Có 3 điều kiện invalid seed bị từ chối, không tính là điểm eligible.

| Nhóm | M2 pred / eligible (lost) | Coverage | Mean / median / p95 / max (px) | Gross >5 px | Unsupported pred |
|---|---:|---:|---:|---:|---:|
| Motion | 1350/1350 (0) | 100% | 0.075 / 0.019 / 0.294 / 0.807 | 0 | 0 |
| Image quality | 622/1182 (560) | 52.6% | 0.842 / 0.120 / 2.358 / 53.343 | 13 | 0 |
| Geometry/data | 1191/1302 (111) | 91.5% | 0.494 / 0.0008 / 0.0028 / 226.862 | 3 | 3 |
| Synthetic face proxy | 237/450 (213) | 52.7% | 0.102 / 0.0012 / 0.665 / 0.967 | 0 | 0 |

Per-condition × seed × method and every group's eligible/predicted/lost, coverage, mean/median/p95/max, gross-error and unsupported counts are retained in `generalization-results-2026-12-02.json`; the table above is not a substitute for those strata.

#### Phân tích 16 false match M2

Biểu mẫu dưới tái lập lại từng prediction M2 có lỗi Euclid >5 px. Đây là thống kê synthetic, không phải ngưỡng confidence hoặc guideline. `FB` và `margin` là giá trị chẩn đoán; trạng thái hai chiều đều pass vì prediction này chưa bị FB từ chối.

| Scenario | Seed | Semantic ID | GT (x,y) | Prediction (x,y) | Error px | FB px | Coarse margin | Forward/Backward iterations |
|---|---:|---:|---|---|---:|---:|---:|---|
| quality-brightness | 73149 | 2 | 199.429,124.000 | 203.799,131.083 | 8.323 | 1.490 | 0.004635 | [14,8,2,1] / [16,5,3,5] |
| quality-brightness | 146117 | 4 | 274.857,124.000 | 269.080,122.958 | 5.871 | 1.455 | 0.002799 | [18,4,3,5] / [12,3,3,4] |
| quality-brightness | 146117 | 36 | 274.857,214.667 | 275.134,209.446 | 5.228 | 1.871 | 0.003241 | [15,3,3,4] / [13,3,3,5] |
| quality-brightness | 230209 | 30 | 350.286,192.000 | 357.356,192.347 | 7.079 | 1.728 | 0.004683 | [15,3,3,2] / [9,3,3,5] |
| quality-contrast | 146117 | 48 | 124.000,260.000 | 118.875,260.196 | 5.128 | 1.717 | 0.002759 | [30,3,3,2] / [11,4,4,10] |
| quality-contrast | 230209 | 15 | 388.000,146.667 | 385.602,142.068 | 5.186 | 0.130 | 0.002904 | [30,5,3,2] / [17,6,7,10] |
| quality-exposure | 73149 | 25 | 161.714,192.000 | 164.065,200.712 | 9.023 | 0.482 | 0.004296 | [20,5,6,5] / [26,5,4,4] |
| quality-partial-occlusion | 73149 | 45 | 312.571,237.333 | 351.571,260.424 | 45.323 | 0.376 | 0.006227 | [6,11,5,8] / [8,7,7,12] |
| quality-partial-occlusion | 73149 | 46 | 350.286,237.333 | 389.011,253.983 | 42.153 | 0.533 | 0.001438 | [24,8,5,11] / [23,8,5,5] |
| quality-partial-occlusion | 146117 | 46 | 350.286,237.333 | 392.824,254.342 | 45.813 | 0.989 | 0.001062 | [14,25,12,7] / [10,9,13,8] |
| quality-partial-occlusion | 230209 | 9 | 161.714,146.667 | 124.654,125.507 | 42.675 | 1.540 | 0.001175 | [11,9,7,13] / [21,10,7,5] |
| quality-partial-occlusion | 230209 | 17 | 161.714,169.333 | 121.481,157.344 | 41.982 | 0.664 | 0.001328 | [14,17,9,13] / [12,24,7,13] |
| quality-partial-occlusion | 230209 | 46 | 350.286,237.333 | 370.118,286.853 | 53.343 | 0.229 | 0.001949 | [11,4,5,11] / [15,12,7,15] |
| geometry-leaves-frame | 73149 | 20 | 454.857,169.333 | 272.016,143.620 | 184.640 | 1.596 | 0.000118 | [15,11,16,12] / [16,21,21,15] |
| geometry-leaves-frame | 146117 | 45 | 492.571,237.333 | 273.086,294.714 | 226.862 | 1.650 | 0.000651 | [13,7,5,12] / [11,6,7,0] |
| geometry-leaves-frame | 230209 | 21 | 492.571,169.333 | 324.287,219.335 | 175.556 | 0.892 | 0.000815 | [24,10,5,6] / [22,14,11,11] |

**Maximum error `226.862 px` — seed 146117, semantic ID 45.** Ground truth nằm gần cạnh phải `(492.571,237.333)`; prediction drift sang `(273.086,294.714)`, tức chưa là điều kiện target-out-of-frame nhưng là điểm gần biên. Forward/BACKWARD đều pass FB (`1.650 px`), coarse margin rất nhỏ (`0.000651`) và LK dùng 61 forward/backward iterations. Nguyên nhân được hỗ trợ bằng fixture là sai correspondence ở coarse/pyramid trong texture random và edge region, không phải lỗi ground-truth hoặc metric. Cycle consistency thấp vẫn có thể pass trong hai-bước LK vì cả hai trajectory hội tụ về cùng một feature sai. Không thay đổi tọa độ/visibility để che lỗi; với config hiện chưa đủ bằng chứng để đặt lại ngưỡng FB hoặc chấp nhận coarse margin này làm confidence.

Nhóm 7 false match ở brightness/contrast/exposure là tail nhỏ 5.128–9.023 px. Chúng pass FB 0.130–1.871 px; giả thuyết chính là brightness constancy và giảm tương phản làm LK lấy local minimum, với backward cycle vẫn trùng nhau. Nhóm 6 partial-occlusion có tail 41.982–53.343 px; patch che khuất làm target tương ứng không còn quan sát, trong khi FB 0.229–1.540 px vẫn pass. Ba trường leaves-frame có tail 175.556–226.862 px và margin coarse rất thấp; đây là sai correspondence near-boundary mà cycle consistency không phát hiện.

Đọc kết quả: coarse initialization xóa 19 gross errors của M1 trong nhóm motion và đạt 1350/1350, nhưng không thắng toàn cục; nhóm image quality còn 92 gross errors với M1 coarse. Pyramid fallback tăng tổng coverage từ 77.9% lên 84.9% (300 điểm bổ sung), nhưng không giảm số gross errors tổng thể và trong geometry/data có một số dự đoán xa. Forward–backward làm gross errors giảm mạnh từ 106 xuống 8, đổi lại coverage chỉ 78.5%; đó là reject/coverage trade-off, không phải cải thiện mọi trường hợp. Trên repeated texture, M2 từ chối 50/50 với `ambiguous-coarse-match`; ablation tắt ambiguity rejection cũng mất 50/50 do `low-texture-or-singular-gradient`. Vì vậy không thấy chênh lệch accuracy tổng trên matrix này, nhưng lý do fail-closed thay đổi rõ.

Backward initialization là độc lập trong research controls; trong partial occlusion, biến thể bật nó giữ 15/44 thay vì 13/44 của `M1+FB`, nhưng có 2 gross errors (max `45.32 px`) so với 0; aggregate M2 giữ 3400/4284 nhưng max `226.86 px`. Không có căn cứ promote lựa chọn này. Geometry `leaves-frame` có 1 gross false localization trong mỗi texture seed ở M2 (max `184.64–226.86 px`) dù nhiều điểm đúng bị lost; điều này bắt buộc phải được xem như lỗi, không được che bởi mean thấp hoặc coverage. Low-texture/aperture và repeated texture có trường hợp không quan sát được; reject hợp lệ hơn ép coverage. Synthetic proxy chỉ đạt 237/450; 23 điểm bị lost, chủ yếu do gradient/texture không đủ.

### Ablation — kết luận theo từng thành phần

- **M0 copy:** giữ 100% prediction nhưng 1005 gross errors trên held-out synthetic set; minh họa vì sao coverage đơn lẻ không đủ.
- **M1 → coarse initialization:** tốt rõ trong motion lớn (0 gross errors ở nhóm motion so với 19 của M1), nhưng toàn cục coverage 77.9% và 126 gross errors; không phải cải thiện phổ quát.
- **Coarse → pyramid fallback:** coverage toàn cục +7.0 điểm phần trăm; giữ nguyên 129 gross errors. Fallback hữu ích để khôi phục proposal ở mức pyramid phù hợp, không chứng minh match đúng.
- **Forward–backward:** biến thể `M1+FB` có 8 gross errors và 78.5% coverage. Tổ hợp hiện tại M2 có 16 gross errors và 79.4% coverage. Không kết luận một cấu hình thắng tuyệt đối; false-match tail vẫn tồn tại.
- **Ambiguity rejection:** bật/tắt không đổi aggregate trên bộ này; repeated-texture case cho thấy nó đổi failure reason từ singular-gradient thành explicit ambiguity rejection, không làm mất điểm biến thành prediction.
- **Backward initialization:** có tác động theo case, nhưng trade-off xấu ở occlusion trên fixture này; không có bằng chứng đủ để đổi default.

Research controls chỉ thêm các cờ ablation cho fallback, ambiguity rejection và backward initialization; default tracker vẫn giữ hành vi mặc định. Các fixture có kiểm tra rằng toggles thật sự tác động đường thực thi, không chỉ đổi tên method.

### Multi-frame và drift

Kết quả multi-frame trong file `multiframe-results-2026-12-02.json` là snapshot lịch sử của runner/config cũ, giữ nguyên không sửa. Snapshot đó dùng fixture và cách biểu diễn lineage cũ; không dùng làm bằng chứng cho runner BP1 hiện tại.

Runner multi-frame hiện tại nạp `multiframe-config-bp1-v2.json`, tái sử dụng các image/LK primitives nhưng không đổi trạng thái draft thành `seed`. Reviewed seed gốc được giữ riêng; mỗi frame draft giữ frame key, ID ngữ nghĩa, trạng thái `proposed`/`lost`, tọa độ hoặc `null`, key của draft nguồn, source frame index và image ID. Reader phải cung cấp frame liên tiếp, kích thước gốc, RGBA, source index và image ID duy nhất. Runner không nhận target ground truth; evaluator chỉ đọc fixture đích sau khi tracking xong. PairwiseTracker và validator nghiêm ngặt không thay đổi.

Lần chạy BP1 đã kiểm tra output: 2 seed ngẫu nhiên × 4 sequence × 20 frame đích × 50 ID = 160 transition/method, 8.000 slots/method và 24.000 slots tổng. Config SHA-256 `9a0f6d8a95e62031b14fd08205520162bdfeb0062f726c14b5c6295711d10e74`; implementation SHA-256 `a3b8699e5ddf8aa164ff200664fa0198086c1a472d7e6ce9692be8f2535e56da`.

| Method | Prediction | Lost | Coverage synthetic | Error trên prediction | >5 px | Runtime trung bình/frame |
|---|---:|---:|---:|---|---:|---:|
| M0-copy | 8.000/8.000 | 0 | 100% | mean 5,847; p95 21,836; max 27,295 px | 3.016 | 0,030 ms |
| M1-open-loop | 4.480/8.000 | 3.520 | 56% | mean 0,157; p95 0,781; max 1,708 px | 0 | 68,248 ms |
| M2-open-loop | 4.480/8.000 | 3.520 | 56% | mean 0,157; p95 0,781; max 1,708 px | 0 | 86,616 ms |

M1/M2 giống nhau về prediction/loss/error trên fixture này; FB làm tăng latency nhưng không đổi kết quả đo. Thời gian là lần chạy đầy đủ mới nhất; runtime có biến động theo tải máy. Ngưỡng `>5 px` chỉ là thống kê synthetic, không phải guideline acceptance. Runtime tính từ Node trên máy hiện tại, gồm xử lý pixel/pyramid frame đích và tracking, không gồm tạo fixture/evaluator/browser/CVAT. Đây không phải NME, benchmark DMD, official gold coverage hay căn cứ promote method. Coverage thấp và false-match limit vẫn được báo, không giấu điểm mất.

#### Phân rã fixture BP1 và lineage

Thí nghiệm đối chứng `run-bp1-fixture-control.mjs` giữ seed ngẫu nhiên, bốn quỹ đạo, LK config và runner không đổi; chỉ hoán đổi độc lập layout điểm (VF50 face proxy hoặc grid cũ) và texture (face proxy hoặc random). Mỗi ô gồm 8 cặp frame đầu (4 sequence × 2 seed), 400 point slots/method. Ở cặp BP1, 22 ID sau mất ngay tại frame 1 với `low-texture-or-singular-gradient`: `0,1,3,6,8,9,11,12,14,15,21,25,26,27,30,31,32,34,35,36,37,41`. M1 và M2 trùng nhau vì các điểm này bị loại trước bước FB; chúng tiếp tục `source-point-lost` trong các frame sau. Trong multi-frame đầy đủ, đây là 22/50 điểm đầu tiên mỗi sequence/seed, cho 3.520 lost / 8.000 slots (44%) và 4.480 predictions (56%). Không có điểm mới mất ở quỹ đạo đã chạy; đây là độ phủ của synthetic proxy, không phải dữ liệu DMD.

| Landmark layout | Texture | M1/M2 prediction trên cặp đầu | Coverage |
|---|---|---:|---:|
| VF50 face proxy | face proxy | 224/400 | 56% |
| VF50 face proxy | random | 400/400 | 100% |
| Grid cũ | face proxy | 48/400 | 12% |
| Grid cũ | random | 400/400 | 100% |

Random texture là đối chứng dễ và không đại diện ảnh mặt; kết quả không phải lý do để thay fixture hay tune ngưỡng. Phân rã cho thấy texture/gradient tổng hợp là yếu tố chính; layout điểm cũng ảnh hưởng khi đặt trên các vùng phẳng. Tất cả các cặp đầu (8 sequence/seed × M1/M2) được so sánh trực tiếp với PairwiseTracker runtime: positions, semantic IDs, state, visibility và diagnostics trùng chính xác. Vì mất dấu đã xảy ra ở cặp đầu từ reviewed seed, lineage intermediate draft không thể là nguyên nhân của 56%; không chạy ablation nào biến draft thành reviewed seed. Tương đương này chỉ được xác nhận cho pairwise transition; không tuyên bố API runtime hiện hỗ trợ nối draft nhiều frame.

### Browser benchmark

Chạy trang `browser-benchmark.html` trong browser tích hợp (Electron 43.8.10/Chrome 150), chỉ với synthetic RGBA; 2 warm-up + 8 lần đo/method/case, 50 điểm/cặp (44 ở occlusion), median số học chuẩn và p95 nearest-rank. Với 8 mẫu, p95 bằng maximum. Không gồm decode, render, CVAT hay DMD.

| Case | M1 median / p95 (ms) | M2 median / p95 (ms) |
|---|---:|---:|
| 512×384 translation | 237.05 / 251.5 | 290.65 / 301.5 |
| 512×384 partial occlusion | 339.95 / 364.3 | 393.90 / 404.7 |
| 1280×720 | 814.80 / 844.3 | 873.15 / 1607.8 |

M0 median dưới độ phân giải timer (`0 ms`, p95 tối đa `0.1 ms`). Thiết bị báo 16 logical cores/16 GB, viewport `1084×593`; đây là thông tin môi trường trình duyệt báo cáo, không phải benchmark phần cứng độc lập. Một lần đo chạy khi tab bị background ghi M2 `598399.2 ms` và bị loại khỏi thống kê; lần chạy foreground hoàn tất được báo cáo ở bảng. Điều này thể hiện scheduler/browser có thể làm nhiễu latency; với 8 mẫu, p95 nhạy với một outlier. Raw successful run và quan sát bị loại được giữ trong `browser-results-2026-12-02.json`. Server chỉ bind loopback và allowlist file nghiên cứu + compiled qc-core.

### Repro, artifacts và giới hạn

Raw output lịch sử: `baseline-2026-12-02.json`, `generalization-results-2026-12-02.json`, `multiframe-results-2026-12-02.json`, và `browser-results-2026-12-02.json`. Các file này không bị ghi lại; config hash và seeds của snapshot vẫn gắn với giao thức lúc đo. Các lần chạy mới ghi version/hash trong stdout. Chỉ dữ liệu synthetic được lưu.

Batch local `04_tracking` không hiện diện tại đường dẫn được cung cấp trong lần chạy này; vì vậy không kiểm được README/mapping/checksum, count/thứ tự ảnh, guideline/version, reviewed seed hay output folder. Không đọc ảnh thật, không chạy prediction DMD, không tạo snapshot/checksum DMD và không tuyên bố NME, corrections/frame, thời gian/sequence hoặc chất lượng trên nhãn người. Kết quả synthetic cũng chưa đủ để promote method hay gọi tracker production-ready.

### Kiểm chứng lịch sử (snapshot trước BP1)

- `npm test` — PASS, build TypeScript và 108/108 tests tại checkpoint trước đó.
- `python -m unittest discover -s scripts -p "test_*.py"` — PASS, 13/13.
- `python scripts/check_scope.py --layout` — PASS (`Layout OK: Git index`); không stage file để ép checker nhận untracked artifacts.
- `git diff --check` — PASS trên diff được Git theo dõi; JSON artifacts đã parse lại thành công sau khi chuẩn hóa UTF-8.
- `run-generalization.mjs` — hoàn tất 840 method-runs; `run-multiframe.mjs` — hoàn tất 480 pairwise method-runs; browser page — foreground run hoàn tất 3 case. Tất cả bằng chứng synthetic.

### Kiểm chứng lần cập nhật BP1/lineage

- `npm run build` — PASS.
- `npm test` — PASS, build TypeScript và 113/113 tests.
- `python -m unittest discover -s scripts -p "test_*.py"` — PASS, 13/13.
- `node --test packages/qc-core/tests/tracking/tracker.test.mjs` — PASS, 29/29; gồm BP1 semantic layout, draft lineage, runtime parity, lost/null, frame order và validator nghiêm ngặt.
- `node research/tracking/run-synthetic.mjs` — PASS; 8 synthetic scenarios, output JSON parse được.
- `node research/tracking/run-generalization.mjs` — PASS; 35 cases × 3 seeds × 8 methods = 840 method-runs, fixture `vf50-bp1-synthetic-v2`.
- `node research/tracking/run-multiframe.mjs` — PASS; 24 sequence/method rows, 24.000 slots đã kiểm ID/state/tọa độ/frame lineage; M1/M2: 4.480 prediction, 3.520 lost mỗi method.
- `node research/tracking/run-bp1-fixture-control.mjs` — PASS; 4 ô factorial, 8 cặp/method/ô và runtime-research parity chính xác ở cặp đầu.
- `git diff --check` — PASS.
- Kiểm tra allowlist `.github/scope.json` — PASS cho 9 đường dẫn dự kiến thuộc VF-046.
- `python scripts/check_scope.py --layout` — PASS cho Git index hiện tại; chưa staging nên checker chưa bao phủ các sửa đổi chưa commit.
- Không tạo PR/commit/push/merge; `VilaFive-Extension/` giữ nguyên và không được đưa vào danh sách stage.
