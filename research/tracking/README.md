# VF-046 — nghiên cứu tracking

## Phạm vi và khả năng tái lập

Đây là PoC browser-local bằng TypeScript thuần; nghiên cứu và benchmark trong báo cáo chạy bằng Node, không phải browser. Không cần Python/OpenCV, model, weights hay dependency mới. Chỉ dùng synthetic pixels được sinh trong `synthetic-fixtures.mjs`; không đọc video DMD, gold/hidden labels, dữ liệu trường học hoặc dữ liệu riêng tư. Không có benchmark CVAT/browser, và kết quả không phải xác nhận chất lượng khuôn mặt thực.

Tái lập bằng:

```powershell
npm run build
npm test
python -m unittest discover -s scripts -p "test_*.py"
node research/tracking/run-synthetic.mjs
```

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

Kết quả lần chạy cuối: `npm run build` pass; `npm test` **106/106 pass**; `python -m unittest discover -s scripts -p "test_*.py"` **13/13 pass**; `node research/tracking/run-synthetic.mjs` hoàn tất đủ tám case/30 phép đo; `git diff --check` pass. Kiểm tra scope `python scripts/check_scope.py --layout` pass.

Coarse patch margin hiện là heuristic thực nghiệm, không phải confidence đã calibration. Patch SSD có thể nhạy với biến dạng, thay đổi chiếu sáng, blur và occlusion; texture lặp bị M2 fail-closed nhưng M1 vẫn chỉ là forward proposal. Fixture translation không đại diện chuyển động phi cứng của mặt, thay đổi biểu cảm, visibility, hoặc chất lượng nhãn. Chưa có NME/coverage trên dữ liệu được review, points corrected/frame hay thời gian/sequence người dùng. Không tuning trên gold/held-out. Kết quả không đủ để gọi production-ready hoặc promote method.
