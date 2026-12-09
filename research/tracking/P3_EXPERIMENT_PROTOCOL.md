# Giao thức độ chính xác và sai lệch P3 trên dữ liệu tổng hợp

**Trạng thái:** giao thức được đóng băng trước khi chạy ma trận phát triển P3 mới. Đây là giao thức nghiên cứu, không phải tiêu chí nghiệm thu của mentor. Kết quả tổng hợp không ước tính chất lượng DMD hoặc chất lượng gán nhãn của con người.

## Phân chia dữ liệu

- Phát triển dùng các seed `50011`, `50023` và `50047`, cùng 12 trường hợp trong `p3-synthetic-protocol.json` và ma trận một yếu tố trong `p3-one-factor-matrix.json`.
- Tập kiểm thử giữ riêng dùng các seed `91003`, `91009` và `91019`, lịch chuyển động riêng biệt cùng một số trường hợp kết cấu/phi cứng khác nhau. Phải tạo manifest kiểm thử và ghi hash trước khi chọn ứng viên. Manifest giữ nguyên chưa mở cho đến khi cấu hình ứng viên, revision mã nguồn và quyết định chọn được đóng băng.
- Chẩn đoán 120 khung hình trước đây với seed `46046` được gắn nhãn debug/dev và loại khỏi cả hai tập mới.
- Mỗi fixture có 50 ID ngữ nghĩa nếu bố cục điểm đã chọn cho phép; mức độ khó được gán từ tham số bộ sinh trước khi chạy theo dõi, không dựa vào kết quả thành công/thất bại của method.

## Chỉ số và cách chấm

Dùng bộ chấm trong `p3-synthetic-metrics.mjs`. Tập đủ điều kiện được cố định từ bộ sinh mục tiêu trước khi chạy theo dõi. Bộ theo dõi chỉ nhận điểm seed và pixel ảnh. Bộ chấm nhận tọa độ đích được tạo ra sau khi chạy theo dõi.

Normalizer là `eye-corner-midpoints-v1`: khoảng cách Euclid giữa trung điểm các ID ground-truth 14/18 và trung điểm 22/26 trong khung hình đích. Nếu các điểm đó không có sẵn hoặc tỷ lệ không dương, NME là N/A và vẫn giữ số lượng normalizer không hợp lệ; không có phương án thay thế. Điểm mất vẫn nằm trong mẫu số độ bao phủ và PCK không điều kiện. Tập hỗ trợ rỗng là N/A. Tập hỗ trợ chung được xác định trong từng khung hình giữa các method được so sánh.

Bản triển khai báo cáo trung bình/trung vị/P95 pixel, NME vi mô và vĩ mô, NME trên hỗ trợ chung, độ bao phủ, PCK@5px, PCK có điều kiện, điểm mất trên khung hình, độ lệch tại lần mất đầu, tổng hợp theo vùng và thời gian xử lý. Đầu ra DMD thực không được đưa qua bộ chấm này.

## Công việc ứng viên

Ma trận một yếu tố thay đổi từng thiết lập được liệt kê so với baseline. Cache luôn tắt. Trước khi thực thi, ma trận cố định giả thuyết, baseline, yếu tố thay đổi, các trường hợp phát triển và giá trị. Việc khởi tạo bằng tiên nghiệm chuyển động được hoãn vì chưa có giao diện được xác thực; dùng chuyển động ground-truth của fixture sẽ làm rò rỉ thông tin đích. Tham chiếu thích ứng thuộc nghiên cứu Q5 và tách biệt với ngữ nghĩa sản phẩm theo khung hình liền kề.

Tiêu chí chọn là các ngưỡng nghiên cứu đề xuất trong JSON: tiêu chí độ đúng; cải thiện NME vi mô trên hỗ trợ chung tương đối ít nhất 5%; mức giảm độ bao phủ tuyệt đối không quá một điểm phần trăm trên toàn bộ tập hoặc trong từng nhóm độ khó; PCK không giảm; mức tăng P95 sai số không quá 0.5 px; mức tăng trung vị/P95 thời gian xử lý không quá 20%. Đây không phải yêu cầu của mentor. Nếu không yếu tố nào đạt tất cả tiêu chí, giữ baseline và báo cáo kết quả Pareto. Không đưa vào điểm tổng hợp có trọng số sau khi đã xem kết quả.

## Tiêu chí tập giữ riêng

Chạy baseline M0/M1/M2 và tối đa hai ứng viên sau khi đóng băng toàn bộ cấu hình hiệu lực, hash cấu hình, SHA mã nguồn, bằng chứng phát triển và lý do chọn. Chạy tập kiểm thử đúng một lần. Không tinh chỉnh theo tập kiểm thử. Kiểm thử thất bại vẫn là xác minh thất bại; ứng viên đã thay đổi cần một tập chưa mở mới.

## Tái lập

Phiên bản bộ sinh, seed, fixture ID, tham số chuyển động/hiệu ứng, mức độ khó, chính sách đủ điều kiện, kích thước, số khung hình, phân chia và hash manifest dữ liệu được ghi trong manifest và tệp kết quả. Thứ tự lặp được xoay vòng theo fixture/seed. Cache tắt trong mọi lượt chạy độ chính xác. Lượt chạy tổng hợp 120 khung hình được báo cáo tách biệt với lượt chạy theo cặp.
