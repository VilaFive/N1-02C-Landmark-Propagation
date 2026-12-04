# Build phase và mốc nghiệm thu

Mốc 03/12 đã báo cáo theo Lead; mục tiêu tiếp theo là MVP và số liệu thật, không thêm quy trình quản lý riêng.

## Đề bài
Xem [PRODUCT_SPEC](PRODUCT_SPEC.md) cho yêu cầu và MVP.

## Input / Output
Input: chuỗi video được phép, seed VF50-BP1 đã review. Output: proposal giữ ID/lineage, người dùng sửa/lưu native CVAT. Đánh giá tách riêng gold và prediction freeze.

## Dữ liệu cho mốc
S01/S02 dev cùng session, 120 frame/chuỗi, 2 seed và 8 gold. Chọn thêm clip độc lập khi cần và có quyền; 5–10 clip là mục tiêu tham khảo, không quota. [DATA_PROTOCOL](DATA_PROTOCOL.md), [DATA_HANDOFF](DATA_HANDOFF.md).

## Nghiệm thu báo cáo
Theo [MVP](PRODUCT_SPEC.md#nghiệm-thu-mvp) và [BENCHMARK](BENCHMARK.md): demo workflow được phép, đối chứng M0–M2, NME/coverage nếu đủ gold QC, correction/time pilot nếu đo được. Ghi blocker nếu chưa làm được.

## Trình bày tối 03/12
Đây là mốc lịch sử, trạng thái mới ở [CHAT_HANDOFF](CHAT_HANDOFF.md). Mốc Chủ nhật 06/12 theo [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp).
