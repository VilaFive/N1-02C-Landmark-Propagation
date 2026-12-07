# Tóm tắt báo cáo mentor — NME dev P0 r2

Ngày 06/12/2026, Lead nghiệm thu và đóng băng `dev-r02-run01` trên 8 frame gold đã được kiểm hai lượt. Evaluator tại checkpoint `1f19f00` của [PR #56](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/56) đã được review độc lập theo xác nhận của Lead. Bản này chỉ chia sẻ aggregate; dữ liệu và provenance chi tiết giữ riêng.

## Thiết lập và kết quả

Prediction freeze P0 r2 được ghép với gold VF50-BP1 theo sequence, frame gốc, face và ID ngữ nghĩa. Normalizer `eye-corner-midpoints-v1` là khoảng cách giữa hai trung điểm cặp khóe mắt, dùng tọa độ gold và điều kiện hợp lệ trong [BENCHMARK](../../docs/BENCHMARK.md). Đây là protocol nội bộ cho dev, chưa phải xác nhận của mentor. NME micro là trung bình sai số Euclidean chia normalizer của từng frame; bảng biểu diễn NME × 100%.

Trong 400 slot gold có 399 Visible eligible và 1 Outside bị loại; không có Occluded hoặc frame có normalizer không hợp lệ. Common support là cùng 389 slot có prediction hợp lệ ở cả ba phương pháp.

| Phương pháp | Coverage | NME micro | NME common support | Pixel mean | Pixel median | Pixel max |
|---|---:|---:|---:|---:|---:|---:|
| M0 | 399/399 = 100,0000% | 21,5711% | 21,3719% | 20,4116 | 12,4059 | 73,7857 |
| M1 | 389/399 = 97,4937% | 4,2261% | 4,2261% | 4,0575 | 3,0856 | 19,0741 |
| M2 | 389/399 = 97,4937% | 4,2261% | 4,2261% | 4,0575 | 3,0856 | 19,0741 |

Trên common support, M1/M2 giảm NME tương đối 80,2260% so với M0, tương ứng 17,1458 điểm phần trăm NME. Tuy nhiên coverage giảm 2,5063 điểm phần trăm. Điểm lost không được gán sai số bằng 0; vì vậy luôn đọc NME cùng coverage. Pixel error tính trên các prediction hợp lệ, nên bảng common support là đối chiếu công bằng hơn khi support khác nhau. M1/M2 không có frame đủ toàn bộ điểm eligible; complete-frame NME là N/A.

## Lông mày và giới hạn M1/M2

Cả M1 và M2 mất 10 slot frame–ID, thuộc hai ID lông mày. Theo bên giải phẫu người lái:

| Vùng | Hợp lệ / eligible | Coverage | NME micro | Pixel mean trên điểm hợp lệ |
|---|---:|---:|---:|---:|
| Lông mày phải | 32/40 | 80% | 6,3216% | 6,0554 |
| Lông mày trái | 38/40 | 95% | 5,1416% | 4,9159 |

ID 7 mất ở cả 8 frame, nên NME của ID này không xác định. ID 6 còn đủ 8/8 nhưng sai số trung bình 8,1686 px, cho thấy cần xem cả sai số điểm còn lại và phần mất dấu. Chưa có nguyên nhân thị giác được gán độc lập. Chẩn đoán số học `low-texture-or-singular-gradient` trong báo cáo P1 không tự chứng minh nguyên nhân ảnh hoặc occlusion.

M1/M2 trùng tọa độ và mask trên gold nên có cùng điểm số. Đối chiếu 11.900 slot prediction dày phát hiện hai slot khác nhau ngoài tập gold; không có gold để kết luận phương pháp nào đúng tại đó. Config còn khác ambiguity rejection ngoài kiểm tra forward–backward, nên đây chưa phải ablation chỉ riêng FB. Chưa có accuracy visibility vì visibility tracker chưa được xác nhận.

Tám frame thưa thuộc hai sequence cùng session chỉ cho kết luận dev ban đầu. Chưa có kiểm định trên session/người độc lập hoặc khoảng tin cậy cho tổng quát hóa. NME không chứng minh số lần sửa, thời gian gán nhãn hoặc khả năng Apply production. Trước lượt chấm đã có 72/72 regression, 5/5 kiểm tra bổ sung và đối chiếu arithmetic độc lập; cập nhật báo cáo này không chạy thêm thực nghiệm.

## Tối ưu runtime P1

[PR #57](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/57), HEAD `df4d952`, bổ sung diagnostics/profiling và tái sử dụng pyramid theo chế độ opt-in. Theo báo cáo Quang: 12 lượt sequence tuần tự (hai sequence × cache-off/on × ba lần lặp), mỗi lượt đo M0/M1/M2; prediction giữ nguyên tọa độ, state và visibility so với P0 trong 36 tổ hợp.

| Speedup median sequence cache-off/on do Quang báo cáo | M1 | M2 |
|---|---:|---:|
| Sequence thứ nhất | 1,790× | 1,642× |
| Sequence thứ hai | 1,796× | 1,475× |

Các số DMD này lấy từ mô tả PR, chưa được evaluator kiểm độc lập từ artifact P1. File timing trong Git ghi rõ synthetic-only; không dùng để thay thế runtime DMD. P1 còn mở, artifact riêng chưa bàn giao/nghiệm thu độc lập. Ba lần lặp chịu biến động scheduler; coverage proposal không phải coverage theo gold. Cần nhận manifest/hash, runtime/config, median/p95 và bằng chứng parity trước kết luận tối ưu đã nghiệm thu. Chưa suy ra độ trễ browser/CVAT hoặc speedup gán nhãn, chưa tự bật cache hay thay freeze P0.

## Kế hoạch pilot

Theo [PILOT_PROTOCOL](PILOT_PROTOCOL.md), chuẩn bị hai đoạn tương đương khoảng 5–10 frame liên tiếp, có practice riêng, tránh đoạn annotator đã thấy gold và cân bằng thứ tự manual/assisted. Lead chốt tiêu chí sửa, reviewer, đoạn, thiết bị và quyền workflow assisted trước khi chạy. Chưa chạy pilot.

Đo bằng đồng hồ đơn điệu, ghi riêng seed, processing, waiting, review, correction, reseed, save và pause; các khoảng không chồng lấn. So tổng thời gian active chỉ khi hai nhánh đạt chất lượng review tương đương. Speedup là T_manual/T_assisted, không lấy runtime runner thay thời gian người dùng.

Correction được đếm theo ID duy nhất cần sửa trên frame target không seed/reseed đã review đầy đủ; sửa nhiều lần cùng ID không tăng số ID. Giữ proposal gốc, snapshot/hash và event thực tế; báo riêng missing/added/visibility/revert. Hai CSV hiện chỉ có header, chưa có số corrections/frame hay tiết kiệm thời gian. Mọi thực nghiệm tiếp theo cần nhiệm vụ mới được duyệt; run đã nghiệm thu giữ nguyên.
