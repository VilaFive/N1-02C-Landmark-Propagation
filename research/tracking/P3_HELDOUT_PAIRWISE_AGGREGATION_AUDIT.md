# Kiểm toán tổng hợp tập giữ riêng theo cặp P3

Revision: 2026-12-08. Phân loại bằng chứng: chỉ dữ liệu tổng hợp; đây là hiệu chỉnh phần triển khai tổng hợp.

## Phát hiện

`run-p3-heldout-baseline.mjs` đã nhóm số lượng đủ điều kiện, được đề xuất, bị mất, độ bao phủ, NME và PCK theo độ khó. Bộ ghi `heldout_methods.csv` lại lặp các tóm tắt pixel và thời gian xử lý toàn cục trên từng hàng độ khó.

## Hiệu chỉnh

Bộ chạy hiện tính trung bình, trung vị, P95 pixel, trung vị và P95 thời gian xử lý của từng hàng độ khó chỉ từ kết quả khung hình đã lưu thuộc nhóm đó. Số lượng mẫu của nhóm được xuất cùng hàng nhóm. `heldout-aggregation.mjs` chứa hàm tổng hợp; kiểm thử đơn vị dùng các giá trị dễ/khó được cố ý tạo khác nhau để phát hiện việc tái sử dụng chỉ số toàn cục.

## Trạng thái kết quả lịch sử

Repository không có artifact thô theo từng khung hình của lượt chạy theo cặp để hiệu chỉnh CSV lịch sử; đầu ra thô cũng không có sẵn cho lần kiểm toán này. Vì vậy các giá trị pixel/thời gian xử lý theo độ khó trong lịch sử chưa được hiệu chỉnh và không được nhắc lại ở đây như chỉ số nhóm hợp lệ. Thí nghiệm tập giữ riêng không chạy lại và không dùng kết quả nào để chọn ứng viên.

Bộ chạy đã hiệu chỉnh áp dụng cho các lượt thực thi tương lai dưới một freeze hợp lệ mới và revision đầu ra mới. Các báo cáo và checksum đã đóng băng hiện có không thay đổi.
