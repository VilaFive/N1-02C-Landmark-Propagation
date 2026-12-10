# Báo cáo preflight R02

## Trạng thái hiện hành — 09/12/2026

Thực thi R02 đã hoàn tất theo phê duyệt Lead. Preflight, freeze và kiểm tra toàn vẹn được xác minh từ artifact private. Chi tiết số liệu, runtime, hash và prediction không công bố trong repository khi quyền công bố aggregate chưa được xác nhận. Chưa có NME/PCK/gold coverage R02; đang chờ Lead nghiệm thu và evaluator độc lập. Không chạy lại thực nghiệm.

## Ghi chú checkpoint trước handoff

Các đoạn phía dưới ghi nhận trạng thái và bằng chứng synthetic tại checkpoint trước khi nhận bàn giao R02; chúng không phải trạng thái thực thi hiện hành.

**Trạng thái:** `BLOCKED_DATA_HANDOFF`. Chưa chạy theo dõi R02.

Bộ chạy manifest tổng quát hiện có trong `run-manifest-tracking.mjs`; bộ chạy dùng tệp tin cậy riêng, không lấy phê duyệt từ manifest. Bộ ca thử và nghiệm thu tổng hợp nằm trong `make-synthetic-manifest-fixture.mjs` và `run-q6-synthetic-acceptance.mjs`. Phần triển khai này không cung cấp gói R02 và không đổi điều kiện tương thích S01/S02.

Bàn giao theo dõi chỉ được kiểm tra trong vùng `04_tracking` đã được cấp quyền. Tại thời điểm kiểm tra, vị trí seed đã được rà soát còn trống nên chưa có gói R02 đầy đủ. Không thể mặc định áp dụng cho R02 ánh xạ S01/S02 lịch sử mà bộ chạy nhận diện. Không tự tạo ánh xạ, seed đã rà soát, ACL/giấy phép hay checksum. Không truy cập gold hoặc đường dẫn đánh giá.

Trước khi chạy R02, Lead cần bàn giao gói nguồn được phép, gồm chỉ mục và ánh xạ đầy đủ, kích thước và checksum ảnh, danh tính/phiên bản seed đã rà soát cùng phân loại VF50-BP1, điều khoản ACL/giấy phép, thuật toán/cấu hình đã khóa độc lập và phiên bản đầu ra mới không ghi đè. Cho tới khi nhận đủ, không chạy dữ liệu thật.

## Nghiệm thu chạy tổng hợp — 08/12/2026

CLI manifest đã chạy M0, M1 và M2 trên năm chuỗi tổng hợp độc lập, mỗi chuỗi 120 khung hình. Công cụ xuất 15 bản đóng băng thực (không phải lời gọi bộ theo dõi giả lập), mỗi bản có 119 khung hình đích và 5,950 vị trí ngữ nghĩa danh nghĩa. Tổng cộng: 29,750 vị trí danh nghĩa cho mỗi phương pháp và 89,250 vị trí cho cả ba phương pháp. Báo cáo xác minh định danh chuỗi/khung hình, ánh xạ khung hình gốc, đủ 50 ID ngữ nghĩa duy nhất trên mỗi khung đích, quy tắc trạng thái đề xuất/mất, dòng dõi, nguồn gốc cấu hình/mã nguồn/thời gian chạy và checksum của mọi đầu ra. Trạng thái mất vẫn là null/unknown; kết quả phê duyệt tổng hợp không bao giờ được ghi là đã con người rà soát. Đây là số vị trí danh nghĩa, không phải mẫu số độ bao phủ hay gold. Tính tương đương chính xác của dự đoán M1/M2 cũng đạt trên cùng ảnh PNG S01 tổng hợp và seed qua đường chạy cũ và đường manifest.

Tái lập bằng `node research/tracking/run-q6-synthetic-acceptance.mjs "$env:TEMP\vf046-q6-acceptance-rerun"`. Thư mục đóng băng cuối cùng và bản tóm tắt nằm trong thư mục Temp cục bộ của máy `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; SHA-256 của báo cáo là `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`. Bằng chứng chỉ tổng hợp không gỡ chặn R02, không xác lập độ chính xác và không thay thế đánh giá độc lập.
