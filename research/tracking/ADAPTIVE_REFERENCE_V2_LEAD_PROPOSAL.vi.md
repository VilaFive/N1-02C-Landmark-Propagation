> Bản dịch tiếng Việt đầy đủ của tài liệu gốc `ADAPTIVE_REFERENCE_V2_LEAD_PROPOSAL.md`.

# Adaptive Reference V2 — đề xuất để Lead xem xét

## Quyết định cần xem xét

Xem xét có cấp phép đánh giá nghiên cứu ngoại tuyến riêng cho Adaptive Reference V2 trên bộ dữ liệu mới được cấp phép và duyệt độc lập hay không. Đề xuất này không cho phép chạy, tích hợp vào sản phẩm, thay đổi runner dữ liệu thực hoặc thay đổi giá trị mặc định. V2 không thuộc gói M0/M1/M2 S01–S05 đã đóng băng.

## Bằng chứng

- Giao thức: `REFERENCE_STRATEGY_V2_PROTOCOL.json`, SHA-256 `450ecd416ef862f124bd5530f0b4be9c7b6ae87e28fbc9a82c44787b7d1f6afb`.
- Kiểm thử tổng hợp đã khóa: seed 46513 và 46519; độ bao phủ/PCK 100%, không có sai số lớn hoặc điểm mất, mức giảm NME trên hỗ trợ chung lần lượt là 41.21% và 45.07%, tỷ lệ thời gian xử lý trung vị là 1.019× và 0.848×. Trạng thái: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`.
- Phạm vi bằng chứng: chỉ các fixture tổng hợp tăng tốc/đảo chiều. Tiêu chí phát triển tổng quát hóa đã đóng băng riêng không đạt ở cả tám so sánh về xoay/biến dạng/che khuất/sai khác tham chiếu; tỷ lệ thời gian xử lý của một ca che khuất vượt 1.25×. Các seed kiểm thử tổng quát hóa dành riêng 46713/46719 vẫn chưa mở.
- Trạng thái sản phẩm: `RESEARCH_CANDIDATE` ngoại tuyến chỉ cho nhóm chuyển động tổng hợp ban đầu. Phê duyệt sản phẩm và đánh giá dữ liệu thực đang chờ. Giá trị mặc định M1/M2 và hợp đồng khung hình liền kề không đổi.

## Hành vi V2 cần xem xét

Triển khai nghiên cứu ngoại tuyến giới hạn tuổi khung neo tối đa tám khung hình, dùng khung neo hiện tại khi đủ điều kiện và thử phương án dự phòng M2 liền kề trong cùng bước với các ID đang hoạt động nhưng bị khung neo loại, trước khi xác nhận mất điểm hiện tại. Phương pháp không khôi phục ID đã mất ở khung hình trước. Hành vi này dựa trên tham chiếu không liền kề và tách biệt khỏi đường xử lý khung liền kề PairwiseTracker/StepTracker của sản phẩm.

## Điều kiện đề xuất cho việc xem xét

Nếu Lead chấp thuận nghiên cứu mới, cần xác định protocol mới trước khi truy cập dữ liệu. Protocol cần nêu nguồn dữ liệu được cấp phép, các chuỗi phát triển riêng và chuỗi kiểm thử chưa đụng tới, reviewer/evaluator độc lập, hash mã nguồn và cấu hình, đầu ra được phép, các chỉ số cùng tiêu chí đạt/không đạt. Không cho tác giả triển khai truy cập gold; đánh giá đồng thời độ bao phủ/PCK, NME, sai số lớn/điểm mất, thời gian xử lý và các ca lỗi. Không tinh chỉnh trên S03/S04/S05 hoặc các seed kiểm thử tổng quát hóa dành riêng. Mọi thay đổi chính sách hoặc tiêu chí đều cần protocol mới và dữ liệu kiểm thử độc lập mới.

Cho đến khi Lead ghi nhận quyết định và người quản lý dữ liệu cung cấp gói đã duyệt, không chạy V2 trên dữ liệu thực, không thêm V2 vào runner dữ liệu thực và không thay đổi giá trị mặc định nào.
