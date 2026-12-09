# Kiểm toán hiệu chỉnh bộ chọn ứng viên P3

Bản sửa đổi: 2026-12-08; chỉ có bằng chứng phát triển tổng hợp.

## Phát hiện

Bộ chạy từng yếu tố trước đây đánh giá mức tăng NME trên tập hỗ trợ chung tổng thể, độ bao phủ tổng thể, PCK tổng thể, p95 sai số pixel và thời gian chạy. Bộ chạy không thực thi giới hạn độ bao phủ đã khóa theo từng mức độ khó, PCK ca khó, số lỗi lớn hoặc tiêu chí tính đúng của đề xuất. Không phải tất cả chỉ số đều được dùng khi chọn ứng viên.

## Hiệu chỉnh

Bây giờ `candidate-selection.mjs` áp dụng mọi tiêu chí đã khóa và từ chối khi thiếu bằng chứng, có giá trị không hữu hạn, tập hỗ trợ chung rỗng, thời gian chạy không hợp lệ hoặc đề xuất sai/nằm ngoài biên. Bộ chạy từng yếu tố hiện cung cấp tính đúng, độ bao phủ và PCK theo từng mức độ khó, PCK ca khó, cùng số lỗi lớn trên 5 px. Mức tăng NME tối thiểu, giới hạn độ bao phủ/PCK/đuôi phân bố và giới hạn thời gian chạy vẫn theo `p3-synthetic-protocol.json`.

Bộ chấm tổng hợp hiện xem hệ số chuẩn hóa không hợp lệ là NME N/A, đồng thời giữ nguyên các chỉ số pixel, độ bao phủ và PCK. Bộ chấm từ chối ID ngữ nghĩa không xác định/bị trùng và trạng thái mất/đề xuất sai định dạng.

## Kiểm tra kết quả lịch sử

Bảng so sánh phát triển được theo dõi trong kho mã gồm 17 quyết định thí nghiệm; bộ chọn lịch sử không chọn ứng viên nào. CSV theo từng lượt giữ lại bộ ca thử, mức độ khó, số lượng đủ điều kiện/được đề xuất, PCK, p95 sai số pixel và thời gian chạy, nhưng không có tọa độ dự đoán thô. Vì vậy không thể hồi cứu xác nhận điều kiện mới yêu cầu rằng không có đề xuất sai/nằm ngoài biên. Không nâng cấp hay phân loại lại ứng viên nào thành đạt. Không chạy lại ma trận lịch sử và không dùng hiện vật tập giữ riêng để chọn.

## Bằng chứng và giới hạn

Kiểm thử đơn vị bao gồm hồi quy PCK ca khó, giảm độ bao phủ theo mức độ khó, tăng lỗi lớn, đề xuất không hợp lệ, tập hỗ trợ rỗng, chỉ số null, thời gian chạy không hợp lệ và trường hợp ứng viên đạt mọi tiêu chí. Kiểm thử bộ chấm bao gồm cách xử lý hệ số chuẩn hóa không hợp lệ và xác thực định danh ngữ nghĩa. Các kiểm thử này xác minh hành vi triển khai; chúng không phải kết quả đánh giá hiệu năng mới. Tính đủ điều kiện của ứng viên trong các lượt lịch sử vẫn chưa được xác minh vì hiện vật đã lưu không có tọa độ đề xuất.
