# Kết quả phát triển tổng hợp P3

Phân loại bằng chứng: chỉ dữ liệu tổng hợp. Các kết quả này mô tả tập fixture đăng ký trước, không ước tính độ chính xác DMD hay công sức người gán nhãn.

Lượt chạy R3 cuối cùng đã hiệu chỉnh gồm 318 lần chạy method trên 17 thí nghiệm một yếu tố, các trường hợp phát triển đã khóa và ba seed. Kết quả R1 và R2 trước đó vẫn được giữ riêng và đã vô hiệu; ở đây chỉ dùng R3. Bộ chấm tính trọng số NME trên hỗ trợ chung theo số vị trí đủ điều kiện được chia sẻ, đồng thời tính các đề xuất bị mất vào mẫu số độ bao phủ và PCK không điều kiện.

Không ứng viên nào vượt qua toàn bộ tiêu chí chọn đã đăng ký trước. Vì vậy tập ứng viên để trống và cấu hình được chọn vẫn là phương pháp nền M1/M2 đã thiết lập. Phần chia tập giữ riêng dành cho một lần xác minh chỉ dùng baseline; không thể dùng để chọn ứng viên.

Các quan sát phát triển đáng chú ý:

- Cửa sổ 15 giảm thời gian xử lý trong các trường hợp đo được nhưng làm NME trên hỗ trợ chung xấu đi khoảng 18.7%, đồng thời giảm nhẹ độ bao phủ và PCK.
- Cửa sổ 31 cải thiện NME trên hỗ trợ chung khoảng 0.4% và tăng độ bao phủ 4 điểm phần trăm, nhưng không đạt mức cải thiện chất lượng 5% yêu cầu; P95 thời gian xử lý đo được tăng gần gấp đôi.
- Pyramid level 4 và các thay đổi tham số khác được kiểm tra đều không đạt tiêu chí chất lượng. Level 4 tăng thời gian xử lý mà không đem lại cải thiện chất lượng đo được trong các trường hợp này.
- Tắt pyramid fallback làm giảm độ bao phủ và PCK trong các trường hợp đã kiểm tra.
- Không yếu tố nào đồng thời đạt tất cả tiêu chí về chất lượng, độ bao phủ, PCK, sai số đuôi và thời gian xử lý.

Ma trận một yếu tố không kiểm tra mọi tổ hợp theo cặp và không xác lập thứ hạng phổ quát. Thời gian máy là phép đo nghiên cứu tổng hợp trên một môi trường, không phải độ trễ sản phẩm. Bài thử seed 46046 kéo dài 120 khung hình là lượt gỡ lỗi riêng và không được dùng để chọn. Báo cáo thô và dự đoán vẫn nằm trong thư mục đầu ra cục bộ riêng; chỉ các CSV tổng hợp và phần diễn giải này được theo dõi trong repository.

## Artifact

- `p3-dev-experiment-registry.csv`: giả thuyết, đối chứng, phạm vi seed/trường hợp và experiment ID.
- `p3-dev-one-factor-results.csv`: tóm tắt tổng hợp theo từng lượt chạy.
- `p3-dev-one-factor-comparison.csv`: so sánh các yếu tố theo cặp và kết quả tiêu chí; cũng là bảng bằng chứng Pareto.
- `p3-dev-negative-results.csv`: các kết quả âm tính được lưu lại.
- `P3_EXPERIMENT_PROTOCOL.md`: giao thức phân chia dữ liệu và chỉ số.
