> Bản dịch tiếng Việt đầy đủ của tài liệu WIP `QALT_CONDITIONAL_PHOTOMETRIC_PROPOSAL.md`.

# Đề xuất: Chuẩn hóa quang trắc có điều kiện V2

Trạng thái: **chỉ để Lead quyết định**. Tài liệu này không cấp phép triển khai, chạy thí nghiệm, truy cập dữ liệu thực hoặc thay đổi giá trị mặc định.

## Quyết định cần xem xét

Cấp phép một nghiên cứu tổng hợp ngoại tuyến mới về chuẩn hóa quang trắc có điều kiện sau khi đề xuất này và protocol được xem xét. Giữ nguyên giá trị mặc định M1/M2 hiện tại, kết quả kiểm thử chuẩn hóa affine và toàn bộ artifact lịch sử. Không bắt đầu Adaptive Reference V3 cho đến khi nghiên cứu này hoàn tất và được xem xét.

## Bằng chứng và lý do cần nghiên cứu mới

- Nghiên cứu gain/bias affine LK hiện có cải thiện đáng kể hai nhóm chiếu sáng, nhưng kiểm thử đã khóa không đạt: sai số trung bình của đối chứng ảnh sạch tăng 0.01041 px trên seed 46619, vượt giới hạn 0.01 px đã khóa. Kết quả kiểm thử và tiêu chí vẫn bất biến (`LK_REFINEMENT_REPORT.md`, protocol `LK_REFINEMENT_PROTOCOL.json`).
- Kết quả hiện có là bằng chứng tổng hợp một bước. Nó không đo liệu tín hiệu mà tracker quan sát được có thể chỉ kích hoạt chuẩn hóa ở những khung hình bị ảnh hưởng trong một chuỗi hay không.
- Chuẩn hóa patch thô hiện có cho kết quả trung tính hoặc hơi bất lợi trên tập đã kiểm tra; đây là thao tác khác và không phải bằng chứng cho tinh chỉnh quang trắc LK có điều kiện.
- Ma trận P3 lịch sử không chọn ứng viên nào. Đề xuất này không dùng lại các kết quả đó như kết quả đạt.

## Giả thuyết

Quy tắc kích hoạt chỉ tính từ các patch ảnh nguồn và đích mà tracker được phép thấy có thể giữ nguyên dự đoán LK đường cơ sở khi không có dấu hiệu lệch quang trắc, đồng thời gọi tinh chỉnh gain/bias affine cục bộ có giới hạn khi có dấu hiệu đó. Nếu đúng, phương pháp có thể phục hồi vết theo dõi bị lệch sáng mà tránh hồi quy ở ảnh sạch do luôn bật chuẩn hóa.

Ground truth, tọa độ kỳ vọng, nhãn ngữ nghĩa và khung hình tương lai không được ảnh hưởng đến kích hoạt, ước lượng tham số hoặc phương án dự phòng. Quy tắc kích hoạt phải xác định và chỉ dùng đầu vào hiện tại của tracker. Patch có phương sai thấp phải tắt chuẩn hóa hoặc chuyển sang phương án dự phòng an toàn; gain, bias và mẫu số của chúng phải có giới hạn để tránh khuếch đại nhiễu. Nếu chuẩn hóa bị từ chối hoặc không hợp lệ về số học, dùng đường xử lý cũ không thay đổi cho điểm đó và ghi lại lý do. Phương pháp không bao giờ được biến kết quả mất theo đường xử lý cũ thành kết quả thành công nếu không có đề xuất hợp lệ đã được đo riêng.

## Thiết kế nghiên cứu cần duyệt trước khi triển khai

1. **Mã nguồn và định danh.** Chỉ bắt đầu sau khi Lead chấp thuận trên branch tracking được cấp phép. Ghi SHA mã nguồn chính xác, trạng thái cây làm việc, định danh Node/runtime, hash mã nguồn/cấu hình/protocol và checksum đầu ra. Không sửa mã nguồn hoặc protocol lịch sử đã đóng băng.
2. **Các tập dữ liệu mới.** Tạo manifest phát triển và kiểm thử tổng hợp mới, không trùng lặp, với seed độc lập. Bao gồm chuỗi 120 khung hình cho đối chứng ảnh sạch, tăng độ sáng cộng thêm, gain/độ tương phản, kết hợp gain/bias, nhiễu, phương sai thấp và chuyển tiếp phơi sáng có giới hạn. Đóng băng manifest trước khi chạy. Không mở lại hoặc tinh chỉnh theo seed đã dùng 46601/46607/46613/46619, seed chiến lược tham chiếu, seed P3 held-out hoặc bất kỳ dữ liệu DMD/gold nào.
3. **Các phương pháp.** A: M2 cũ không thay đổi. B: tinh chỉnh affine luôn bật, làm đối chứng chẩn đoán. C: tinh chỉnh có điều kiện theo quy tắc kích hoạt mới và phương án dự phòng cũ có giới hạn. Dùng cùng đầu vào, seed, thiết lập số học LK, lượt làm nóng và thứ tự thực thi; không đưa ground truth đích vào tiến trình tracker.
4. **Kiểm tra tương đương.** Với mọi patch/khung hình mà C quyết định không kích hoạt, xác nhận dự đoán/trạng thái khớp chính xác với A, bao gồm đầu ra lost/null/unknown và ID ngữ nghĩa. Ghi lý do và tần suất kích hoạt mà không để tracker thấy nhãn.
5. **Chỉ số.** Báo cáo độ bao phủ eligible/proposed, sai số pixel/NME trên hỗ trợ chung và toàn bộ điểm đủ điều kiện (kèm mẫu số tường minh), PCK@5, sai số lớn (>5 px), mất điểm ban đầu so với kéo dài, tỷ lệ kích hoạt/phương án dự phòng và sai lệch theo chuỗi/khung hình. Báo cáo trung vị và p95 thời gian xử lý theo phương pháp/ca, cùng bộ nhớ nếu có. Giữ đầu ra tổng hợp theo từng điểm và tính hash cho protocol, đầu vào, định danh mã nguồn/cấu hình, tệp kết quả và báo cáo.
6. **Tiêu chí dev tạm thời để Lead xem xét.** Thống nhất mọi ngưỡng trước khi chạy. Đề xuất tiêu chí: C cải thiện sai số trung bình ít nhất 10% ở mỗi nhóm chiếu sáng; giảm độ bao phủ hoặc PCK không quá 1 điểm phần trăm ở đối chứng sạch/nhiễu; không thêm sai số lớn; thời gian xử lý trung vị và p95 trong từng nhóm không vượt 1.25× A; và đạt kiểm tra tương đương đường xử lý không kích hoạt. Mẫu số và cách tổng hợp phải được cố định trong protocol. Nếu dev không đạt thì dừng, không mở seed kiểm thử.
7. **Tiêu chí kiểm thử.** Chỉ khi và nếu tiêu chí dev đã đóng băng đạt, mới đóng băng ứng viên/mã nguồn/cấu hình và chạy tập kiểm thử chưa đụng tới đúng một lần theo cùng tiêu chí không đổi. Lưu kết quả âm tính. Không tinh chỉnh lại, thay ngưỡng hoặc chọn ứng viên dựa trên kết quả kiểm thử.

Tiêu chí tạm thời là đề xuất, chưa phải tiêu chí đã đóng băng. Lead và evaluator độc lập nên chấp thuận hoặc thay thế trước khi hash protocol được tạo và trước khi chạy. Không được nới lỏng hồi cứu hoặc đổi nhãn cho tiêu chí lịch sử đã thất bại.

## Phạm vi và điều kiện dừng

- Chỉ nghiên cứu tổng hợp ngoại tuyến. Không truy cập DMD, S03/S04/S05, gold hoặc seed đã duyệt trên dữ liệu thực; không sửa extension/evaluator/hợp đồng dùng chung/CI/dependency.
- Không thay đổi giá trị mặc định M1/M2 hoặc định danh sản phẩm. Mọi tùy chọn runtime vẫn chỉ bật riêng cho nghiên cứu.
- Dừng nếu patch không hợp lệ/phương sai thấp, kiểm tra tương đương đường xử lý không kích hoạt thất bại, ID/ngữ nghĩa không khớp, sai số lớn tăng, vượt ngân sách, provenance chưa đầy đủ hoặc tiêu chí dev không đạt.
- Không kết hợp công việc này với chọn tham chiếu, tiên nghiệm chuyển động hoặc thử lại FB. Chỉ cân nhắc hướng khác sau khi có đủ bằng chứng của nghiên cứu này và Lead xem xét.

## Công việc được cấp phép hiện tại và trở ngại

PR #69 đang mở tại checkpoint `4f7c04f24ac1ce05de4d443c3f0a3a709b8dde6e`; các kiểm tra của PR đã đạt. PR đã ghi nhận các nghiên cứu gain/bias affine và Adaptive Reference V2 đã hoàn tất cùng kết quả âm tính/tổng quát hóa. Không tìm thấy phê duyệt của Lead cho nghiên cứu có điều kiện mới này trong trạng thái review/comment của PR. Bàn giao dữ liệu thực đã đóng băng vẫn ở `BLOCKED_DATA_HANDOFF`; đề xuất này không cấp quyền tạo hoặc chạy 15 manifest dữ liệu thực.

Cho đến khi Lead ghi nhận quyết định, giữ nguyên checkpoint branch và không triển khai hoặc chạy nghiên cứu này. Nếu có gói R02 được cấp phép, chỉ xử lý quy trình M0/M1/M2 đã đóng băng được duyệt; tiền kiểm đủ 15 cặp trước khi chạy và để gold cho evaluator độc lập giữ.
