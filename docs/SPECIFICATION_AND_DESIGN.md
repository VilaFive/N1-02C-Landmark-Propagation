# Đặc tả và thiết kế — VilaFive 0.10.2

Tài liệu này là mục lục hiện hành; [PRODUCT_SPEC](PRODUCT_SPEC.md), [INTEGRATION](INTEGRATION.md) và [CONTRACTS](CONTRACTS.md) giữ chi tiết và lịch sử. Khi mục lịch sử mâu thuẫn, checkpoint 11/12 và phần này mô tả 0.10.2. Xem [kiến trúc](ARCHITECTURE.md), [cài đặt](QUICK_START.vi.md), [hướng dẫn annotator](ANNOTATOR_GUIDE.md) và [test](TESTING.md).

## Bài toán, mục tiêu và phạm vi

N1-02C hỗ trợ một annotator lan truyền landmark giữa các frame video trong CVAT local để giảm công lặp, với người gán kiểm soát nhãn cuối. Giảm thời gian và thao tác là giả thuyết cần đo bằng pilot; chưa có số liệu speedup. Sản phẩm là extension Chrome/Edge, không phải dịch vụ CVAT cloud hoặc mô hình học sâu.

## Yêu cầu chức năng

1. Nhận job, frame, driver, ảnh gốc và seed native từ CVAT trong phạm vi quyền. Cấu hình VF50-BP1 có 7 skeleton/50 ID; trái/phải theo giải phẫu người lái. [Guideline nội bộ](VF50_GUIDELINE.md) chưa được gọi là V1 chính thức có xác nhận mentor.
2. Cho phép annotator xác nhận seed, Start/Stop, xem proposal, trạng thái lost/cũ và lineage. M0 copy là baseline, M1 Lucas–Kanade, M2 thêm kiểm tra thuận–ngược; không tự bịa tọa độ cho lost.
3. Khi đủ quyền job/frame/mục đích và xác nhận, Apply theo nhóm/frame hoặc Batch Apply; bỏ qua nhóm native hoặc thiếu điểm, không ghi đè, không tự Save. Người gán review vị trí/visibility, chỉnh native và Save; xác nhận frame đủ seed để reseed.
4. Thiếu/thu hồi quyền, đổi job/anchor, sửa native, proposal cũ, dừng batch hoặc lỗi readback phải được xử lý an toàn; không ghi như thể đã xác minh thành công. Tệp quyền đọc và quyền Apply là hai quyền khác nhau.

## Input, output và yêu cầu phi chức năng

Input là ảnh/frame cùng seed native theo job được phép; output là proposal tạm và annotation native chỉ khi annotator Apply có quyền, rồi Save bằng CVAT. Visibility kế thừa seed cần kiểm lại; proposal coverage không phải accuracy. Dữ liệu thật và nhãn không được đưa vào Git hoặc public service khi chưa được phép.

Extension chạy browser-local với CVAT 2.83.0 tại địa chỉ được hỗ trợ, không yêu cầu backend inference. Cần giữ ID, tọa độ gốc, trạng thái lost và ranh giới quyền; không đọc/ghi job khác hoặc credential ngoài quyền. Evaluator benchmark độc lập, chạy offline và giữ split.

## Tiêu chí nghiệm thu và giới hạn

Build/load được; job hợp lệ đọc seed, tạo proposal; stale/thu hồi quyền không ghi, không duplicate/overwrite, Stop/retry và readback báo đúng, Save/reload giữ native. Bằng chứng H2 và runtime thực tế có tại [TESTING](TESTING.md); CI không tự chứng minh runtime. DMD local có thể Apply khi có grant hợp lệ, không còn mô tả overlay-only lịch sử.

Pilot chưa có phép đo được xác minh. Visibility chưa được tự xác nhận; lost có thể lan trong segment. R02 đã chấm nhưng chờ nghiệm thu độc lập; S04/S05 không có gold. Geometry/IoU chưa đạt production, VF50-STGR chỉ thiết kế. Không tích hợp model/weights hay thay freeze trước bàn giao.
