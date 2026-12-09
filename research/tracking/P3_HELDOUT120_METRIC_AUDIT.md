# Kiểm toán chỉ số tập giữ riêng P3 120 khung hình

Revision: 2026-12-08. Phân loại bằng chứng: chỉ dữ liệu tổng hợp; phân tích lại đầu ra đã đóng băng hiện có, không phải lượt chạy mới hay đầu vào cho việc chọn ứng viên.

## Tính toàn vẹn artifact

Đầu ra riêng được lưu giữ đã được đọc ở chế độ chỉ đọc. Manifest checksum xác minh JSON tổng hợp, CSV chỉ số từng khung hình và CSV mức sử dụng tài nguyên (3/3 PASS). Đầu ra chỉ có phép đo tổng hợp theo từng khung hình; không có tọa độ dự đoán theo từng ID hoặc trạng thái mất điểm.

## Kết quả theo độ lệch khung hình

Độ lệch là `frame_index` của bộ chạy (bước liền kề tính từ seed). Các giá trị dưới đây là NME tổng hợp và sai số pixel trung bình theo từng khung hình; độ bao phủ tính đủ 50 vị trí đủ điều kiện.

| Phương pháp | Độ lệch | Độ bao phủ | NME | Sai số pixel trung bình (px) | Vị trí mất |
|---|---:|---:|---:|---:|---:|
| M0 | 1 | 100% | 0.2790% | 0.2000 | 0 |
| M0 | 10 | 100% | 2.7902% | 2.0000 | 0 |
| M0 | 30 | 100% | 8.3726% | 6.0015 | 0 |
| M0 | 60 | 100% | 16.7510% | 12.0071 | 0 |
| M0 | 90 | 100% | 25.1353% | 18.0170 | 0 |
| M0 | 119 | 100% | 33.2459% | 23.8306 | 0 |
| M1 | 1 | 84% | 0.0688% | 0.0493 | 8 |
| M1 | 10 | 82% | 0.1019% | 0.0730 | 9 |
| M1 | 30 | 82% | 0.3105% | 0.2226 | 9 |
| M1 | 60 | 82% | 0.7357% | 0.5274 | 9 |
| M1 | 90 | 82% | 1.2895% | 0.9243 | 9 |
| M1 | 119 | 82% | 1.9796% | 1.4190 | 9 |
| M2 | 1 | 82% | 0.0537% | 0.0385 | 9 |
| M2 | 10 | 82% | 0.1019% | 0.0730 | 9 |
| M2 | 30 | 82% | 0.3105% | 0.2226 | 9 |
| M2 | 60 | 82% | 0.7357% | 0.5274 | 9 |
| M2 | 90 | 82% | 1.2895% | 0.9243 | 9 |
| M2 | 119 | 82% | 1.9796% | 1.4190 | 9 |

Khung hình đích đầu tiên đã có điểm mất: 8 vị trí với M1 và 9 với M2. M0 không mất vị trí nào. M1 mất thêm một vị trí vào độ lệch 10; số lượng tổng hợp ổn định sau đó. Đây chỉ là số lượng vị trí; đầu ra đã lưu không cho biết ID ngữ nghĩa nào bị mất.

## Giới hạn chỉ số còn lại

Các số liệu tổng hợp theo khung hình hỗ trợ tính NME/độ bao phủ/sai số pixel tổng thể và theo từng khung hình, PCK và số vị trí mất. Chúng không hỗ trợ NME trên tập hỗ trợ chung, chỉ số theo vùng khuôn mặt, ID mất đầu tiên hay độ lệch theo từng ID, tỷ lệ tồn tại theo landmark hoặc quỹ đạo sai lệch theo từng ID. Các chỉ số đó vẫn là N/A đối với lượt chạy đã đóng băng này. Bộ chạy hiện ghi CSV chỉ số cấp điểm cho mọi lượt chạy tương lai; freeze lịch sử không được chạy lại hoặc ghi đè.
