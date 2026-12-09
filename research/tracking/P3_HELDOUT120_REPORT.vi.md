# Nền P3 trên tập giữ riêng 120 khung hình

## Giao thức và nguồn gốc

Phân loại bằng chứng: **chỉ dữ liệu tổng hợp**. Đây là lượt xác minh baseline, không chọn ứng viên hay tinh chỉnh. Lượt chạy dùng 120 khung hình, 119 bước liền kề, ảnh gần giống khuôn mặt VF50 kích thước 256×192, seed `92003`, lịch đăng ký trước `dx=0.11`, `dy=-0.17` pixel/khung hình và `0.0008` radian/khung hình. Ground truth chỉ được chuyển cho bộ chấm. Tái sử dụng pyramid đã tắt.

Giao thức riêng đã khóa là `P3_HELDOUT120_PROTOCOL.json` (SHA-256 `97afd135ad2dc08a4260e7caa1bffa01d88ead46c0ded921def9fd7d2e6c9112`). Commit bộ chạy đã đóng băng là `cc013b6d2f848b88810d8e7528a255af153e87b9`; cấu hình hiệu lực là M1 `c144aeeb534fdfd24a0831c94bf7368aa175a52a50300c87884adb65ef50f723` và M2 `e20b234a98379e10684b7ac2c67f57aeacd306deffd87c3db32f52f96ff776ef`.

Đầu ra riêng gồm bản tóm tắt tổng hợp, chỉ số từng khung hình, số đo tài nguyên và manifest checksum nằm ngoài repository. CSV từng khung hình hiện có được tổng hợp theo khung; không chứa tọa độ điểm, lineage mất theo ID hoặc hàng sai số theo vùng. SHA-256 của bản tóm tắt tổng hợp là `50e23f0d58d642d6eb1bb5993d27beeaadaceef0214c3d1e499a6501e59a7fcd`.

## Kết quả

| Phương pháp | Đủ điều kiện | Đã đề xuất | Mất | Độ bao phủ | NME vi mô | PCK@5 px | Sai số pixel trung bình / p95 | Trung vị / p95 thời gian xử lý mỗi bước |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M0 | 5,950 | 5,950 | 0 | 100.00% | 16.7549% | 20.86% | 12.010 / 23.547 px | 0.048 / 0.215 ms |
| M1 | 5,950 | 4,880 | 1,070 | 82.02% | 0.8219% | 81.48% | 0.589 / 1.720 px | 143.25 / 178.46 ms |
| M2 | 5,950 | 4,879 | 1,071 | 82.00% | 0.8219% | 81.46% | 0.589 / 1.735 px | 193.19 / 235.80 ms |

M1 và M2 mất điểm ở khung hình theo dõi đầu tiên (mỗi method 10 vị trí) và có vị trí mất trùng nhau về sau, ngoại trừ M2 mất thêm một điểm. NME vi mô ở khung hình cuối là 1.9796%, với độ bao phủ 82%. M0 giữ đủ mọi đề xuất nhưng tích lũy sai số trung bình 23.831 px ở khung hình cuối. Các kết quả cho thấy hành vi sai lệch và mất điểm theo kiểu mở trên chuyển động tổng hợp cụ thể này; chúng không ước tính hiệu năng khuôn mặt thật hoặc DMD. M2 tăng thời gian xử lý mà không cải thiện sai số tổng hợp hay độ bao phủ của chuỗi này.

Lượt chạy tập giữ riêng theo cặp và lượt chạy chuỗi dài này là hai mốc Q4 riêng biệt. Không có ứng viên để xác minh trên chuỗi dài.
