# Quyết định dự án M26 — VilaFive

## D001 — Hướng sản phẩm (27/11/2026)

- Trạng thái: người điều phối đã chọn hướng C trong cuộc trao đổi; chờ cả nhóm review.
- Hướng C: AI Segmentation Workbench độc lập, hỗ trợ trao đổi dữ liệu với CVAT.
- Mục tiêu: hỗ trợ annotator tạo và chỉnh mask từ point/box, đồng thời ghi nhận số thao tác, thời gian và chất lượng mask để so sánh với quy trình thủ công.
- Không xây lại toàn bộ CVAT, không phụ thuộc bắt buộc vào CVAT server trong MVP.
- Lý do: kiểm soát được trải nghiệm annotator và benchmark; giảm phụ thuộc phiên bản CVAT; vẫn hỗ trợ workflow gán nhãn thực tế.

## Phạm vi MVP đề xuất (chưa chốt)

1. Mở ảnh, chọn đối tượng và class, zoom/pan.
2. Tạo mask bằng SAM/SAM2 từ điểm dương/âm hoặc box; xem trước và xác nhận kết quả.
3. Chỉnh mask thủ công, undo/redo; có chế độ gán thủ công để làm baseline.
4. Lưu nhãn; nhập/xuất một định dạng tương thích CVAT đã được kiểm thử round-trip. Không làm tích hợp API trực tiếp nếu chưa cần.
5. Ghi log theo object: thời gian, clicks/thao tác, model và phiên bản; tính mIoU với gold độc lập, xuất kết quả benchmark.

## Ngoài phạm vi MVP

- SAM3 là mở rộng tùy kết quả thử nghiệm, tài nguyên và sự đồng ý của mentor.
- Chưa cam kết train/fine-tune model, xử lý hàng loạt, multi-user server hay tracking video.

## Quyết định còn mở

- Xác minh lại đề bài chính thức, loại nhãn BDD100K và điều kiện sử dụng dữ liệu/model.
- Kiến trúc local web app hay desktop, framework, inference device và model checkpoint.
- Quy trình benchmark công bằng: cùng độ khó, gold độc lập, phân bổ thứ tự để giảm hiệu ứng học, định nghĩa click và thời gian; không đặt kết quả giả định thành số liệu thực tế.
- Phân công 5 thành viên, deadline, quy định tái sử dụng code cũ và quyền truy cập dữ liệu.

## Nguyên tắc

Chỉ đưa chức năng vào phạm vi đã chốt khi nhóm đồng thuận. Không commit dữ liệu riêng tư, token, mật khẩu hoặc model weights. Không bắt đầu code sản phẩm trước khi chốt kiến trúc MVP.
