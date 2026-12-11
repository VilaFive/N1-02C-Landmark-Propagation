# Build phase và mốc nghiệm thu

> **Phần "Mốc 03/12" và "Trình bày tối 03/12" là lịch sử.** Hiện hành: [Checkpoint 11/12](CHECKPOINT_2026-12-11.md). Ghi chú Mentor Duty 06/12 bên dưới là bản ghi theo lời Lead, giữ nguyên.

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

## Mentor Duty — 06/12/2026

Lead đã báo cáo tiến độ M0–M2 và công cụ CVAT. Ghi lại theo lời Lead sau buổi trao đổi; đây không phải biên bản nguyên văn hoặc xác nhận nghiệm thu.

### Góp ý của mentor
- Tám frame gold hiện tại còn ít. Với một video 120 frame, mentor gợi ý khoảng 20 frame tham chiếu để so sánh đầy đủ hơn; kết quả sai số hiện thấp nhưng cần thêm mẫu.
- NME nên xem xét quy tắc chuẩn hóa riêng theo hướng quay mặt (nhìn thẳng, trái, phải, quay ra sau và các góc liên quan), vì các điểm neo khả dụng thay đổi theo góc. Mentor chưa chốt cách phân nhóm, điểm neo, công thức hay ngưỡng cụ thể.
- Khi cân nhắc chính xác và tốc độ, quan trọng là annotator phải sửa bao nhiêu. Phương pháp nhanh với sai số trong dung sai có thể phù hợp; phương pháp xử lý lâu hơn cũng đáng cân nhắc nếu chính xác hơn và giảm đáng kể công chỉnh sửa.

### Hướng triển khai đề xuất (chờ Lead chốt)
1. Mở rộng tập dev S01/S02 từ 4 lên khoảng 20 gold/chuỗi (40 tổng, thêm 32 frame, 1.600 slot VF50). Giữ nguyên tám gold và kết quả freeze hiện tại; tạo phiên bản đánh giá mở rộng riêng. Chốt danh sách lấy mẫu trước khi chấm, bao phủ thời gian và tình huống khó; nếu chọn ca từ lỗi đã quan sát thì báo cáo diagnostic riêng, không coi là held-out. Không đổi quyền, không đưa gold cho tracker, QC độc lập và giữ mapping/revision/hash. Hai chuỗi cùng session vẫn chỉ là dev.
2. Nghiên cứu normalizer theo pose dựa trên gold và quy tắc cố định trước khi chấm: xác định nhóm góc, điểm neo đủ điều kiện, trường hợp không tính được. Giữ eye-corner-midpoints-v1 để đối chứng. Không lấy prediction làm mẫu số, không tự gán tọa độ điểm khuất; nếu không đủ điểm neo, NME không xác định, vẫn báo coverage và pixel error khi có điểm hợp lệ. Báo riêng từng nhóm pose và số mẫu hợp lệ; không gộp các mẫu số khác nhau thành kết quả tương đương khi chưa kiểm chứng. Chưa thay công thức chính thức.
3. Ưu tiên nghiệm thu workflow CVAT được phép, rồi pilot gán tay so với dùng tool trên đoạn tương đương độ khó. Đo runtime riêng, tỷ lệ đạt dung sai guideline, số ID phải chỉnh/sửa visibility/bổ sung (tách Lost), thời gian review/chỉnh sửa và tổng thời gian từ seed đến Save; kiểm chất lượng cuối bằng reviewer độc lập. Giữ cùng tiêu chuẩn chất lượng, không coi NME thấp hay runtime giảm là bằng chứng tiết kiệm thời gian annotator. Chỉ lựa chọn phương pháp sau khi có bằng chứng phù hợp; không suy ra ngưỡng trade-off cố định từ lời mentor.

Không phát sinh phân công mới, không mở quyền ghi DMD và không thay đổi code, protocol, gold hoặc prediction trong ghi chú này. Giữ scope đang giao; Lead chốt kế hoạch bổ sung trước khi giao việc. M3/M4 không chặn nghiệm thu MVP. Mốc Demo Day 17/12.

## Mentor Duty — 10/12/2026

Theo lời Lead: báo cáo thuần, mentor dành demo sản phẩm cho Chủ nhật 13/12. Mentor hỏi lý do không ghi nhóm thiếu điểm và gợi ý hình học, IoU kết hợp ngưỡng để hỗ trợ annotator/reseed. Chi tiết vùng IoU/ngưỡng chưa chốt. Xem checkpoint 11/12; không suy thành yêu cầu mở rộng AI model.
