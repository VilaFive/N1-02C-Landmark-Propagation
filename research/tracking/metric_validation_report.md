# Xác thực chỉ số trên dữ liệu tổng hợp

Bộ chấm chỉ số được triển khai trong `p3-synthetic-metrics.mjs` và được kiểm thử bằng fixture có thể đối chiếu thủ công. Cả năm kiểm thử đều đạt.

- Normalizer trung điểm khóe mắt dùng các ID ground truth đích 14/18 và 22/26, đồng thời từ chối tỷ lệ không hợp lệ/bằng không.
- Sai số pixel, NME vi mô/vĩ mô, độ bao phủ, PCK không điều kiện và PCK có điều kiện được kiểm tra theo các mẫu số tường minh.
- Đề xuất bị mất vẫn nằm trong mẫu số đủ điều kiện; tập hỗ trợ rỗng được ghi là N/A; ID không đủ điều kiện không được tính điểm.
- Chấm trên hỗ trợ chung lấy giao các ID được mọi phương pháp so sánh đề xuất.
- Danh tính trùng/lỗi định dạng, tọa độ không hợp lệ và normalizer không hợp lệ đều bị từ chối an toàn.

Bộ chấm là mã nghiên cứu cho dữ liệu tổng hợp và không thay đổi evaluator chính thức.
