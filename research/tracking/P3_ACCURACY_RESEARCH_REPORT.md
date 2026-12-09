# Báo cáo nghiên cứu độ chính xác P3

## Bằng chứng và phương pháp

Tất cả phép đo mới ở đây đều là dữ liệu tổng hợp. Bộ dựng fixture tạo ảnh gần giống VF50 đã biến đổi; bộ chấm độc lập chỉ đọc tọa độ đích được tạo sau khi chạy theo dõi. Normalizer là khoảng cách đăng ký trước giữa trung điểm hai khóe mắt (ID 14/18 và 22/26). Độ bao phủ, PCK không điều kiện, PCK có điều kiện và tập hỗ trợ chung dùng các mẫu số được ghi trong `P3_EXPERIMENT_PROTOCOL.md`. Các phép đo này không ước tính hiệu năng DMD hoặc công sức người gán nhãn.

## Chọn cấu hình phát triển

Lượt chạy phát triển R3 đã hiệu chỉnh gồm 318 lần chạy method trong 17 thí nghiệm một yếu tố. Không yếu tố nào đạt toàn bộ tiêu chí đã khóa. Cụ thể, cửa sổ 31 tăng độ bao phủ nhưng không đạt mức cải thiện NME 5% và vượt ngân sách thời gian xử lý; cửa sổ 15 làm NME trên hỗ trợ chung xấu đi; level 4 tốn thêm thời gian mà không cải thiện chất lượng; tắt fallback làm giảm độ bao phủ/PCK. Vì vậy danh sách ứng viên để trống. M1/M2 vẫn là phương pháp nền được chọn, với mặc định không đổi. Không tạo ứng viên kết hợp thiếu bằng chứng.

## Xác minh nền trên tập giữ riêng

Cấu hình nền và mã nguồn được đóng băng trước khi mở các seed kiểm thử 91003, 91009 và 91019. Lượt chạy theo cặp bao gồm bảy trường hợp giữ riêng (ba dễ, hai trung bình, hai khó) và 1,050 vị trí đủ điều kiện mỗi method. Kết quả chỉ chạy một lần và không được dùng để tinh chỉnh.

| Phương pháp | Độ bao phủ | Sai số pixel trung bình (px) | Trung vị (px) | P95 (px) | NME vi mô | PCK@5 | Trung vị thời gian xử lý (ms) | P95 thời gian xử lý (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| M0 | 100.0% | 4.199 | 0.405 | 14.866 | 18.42% | 66.57% | 0.072 | 0.255 |
| M1 | 71.05% | 0.350 | 0.055 | 2.051 | 1.46% | 70.29% | 236.4 | 5991.7 |
| M2 | 65.14% | 0.117 | 0.040 | 0.335 | 0.43% | 65.14% | 314.8 | 5854.4 |

Độ bao phủ ở ca dễ/trung bình giữ 100% với M1 và ít nhất 99.67% với M2. Độ bao phủ ca khó là 32.44% với M1 và 18.89% với M2, so với độ bao phủ đề xuất 100% của M0. Độ bao phủ đầy đủ của M0 vẫn gồm nhiều sai số đáng kể, vì vậy chỉ riêng độ bao phủ không phản ánh độ chính xác. M2 có sai số thấp hơn trên các điểm được đề xuất nhưng loại nhiều điểm khó đủ điều kiện hơn. Đây là sự đánh đổi Pareto trên dữ liệu tổng hợp, không phải thứ hạng phương pháp áp dụng phổ quát.

P95 thời gian xử lý đo được biến động mạnh và cao hơn nhiều so với trung vị trên môi trường runtime dùng chung này. Hãy xem đây là quan sát thời gian thực trên một máy, không phải độ trễ sản phẩm. So sánh trên hỗ trợ chung được lưu riêng theo fixture và seed trong phần tóm tắt JSON; các giá trị NME theo method ở trên không phải NME trên hỗ trợ chung.

## Giới hạn và công việc còn lại

Lịch chạy 120 khung hình riêng, chỉ kiểm tra phương pháp nền, được ghi trong `P3_HELDOUT120_REPORT.md`; lịch này đo sai lệch theo thời gian của M0/M1/M2 và không xác minh ứng viên vì không có ứng viên nào được chọn. Các mốc kiểm tra theo cặp và chuỗi dài là riêng biệt. Chưa có điểm số tập giữ riêng theo vùng. Thí nghiệm chiến lược tham chiếu Q5 và thực thi R02 theo manifest là các nhiệm vụ riêng; R02 vẫn bị chặn cho đến khi nhận được bàn giao seed đã review và được ủy quyền. Fixture tổng hợp chỉ là xấp xỉ, không mô phỏng đầy đủ khuôn mặt 3D hay chuyển động xoay đầu.

## Tái lập và artifact

Chạy `npm run build`, sau đó:

```powershell
node research/tracking/run-p3-heldout-baseline.mjs <private-output-directory>
```

Bộ chạy từ chối tiếp tục nếu source/protocol/manifest đã đóng băng bị thay đổi, nếu đã chọn ứng viên hoặc nếu đầu ra đã tồn tại. Các bảng kết quả phát triển, tóm tắt tập giữ riêng, kết quả từng fixture, giao thức, manifest phân chia và bản đóng băng trước kiểm thử nằm trong thư mục này. Kết quả DMD riêng tư thô không được đưa vào repository.
