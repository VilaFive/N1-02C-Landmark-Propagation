# TV2 — Phạm Văn Dương: Dữ liệu và hình học landmark

Branch làm việc `geometry/VF-044-guideline-gold`. Phạm vi: research/geometry/, packages/qc-core/src/geometry/, packages/qc-core/tests/geometry/. Danh tính/quyền ghi theo PLAN.

**Câu hỏi nghiên cứu:** Làm sao nhận biết điểm bị lệch hoặc đảo ID mà không đánh nhầm biểu cảm tự nhiên?

## Batch đầu (giao 02/12)
Việc hiện hành: [Checkpoint 09/12, mục "Cập nhật tối"](../CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành) và [CHAT_HANDOFF](../CHAT_HANDOFF.md). Của vai này: Practice/pilot chỉ khi Lead giao và đã khóa workflow; phản hồi QC gold nếu được yêu cầu. Port/tích hợp M3 TypeScript đã hoãn. [PLAN §6](../PLAN.md) là kế hoạch lịch sử 03/12, không giao lại. Không giao lại quy trình reviewer hai tài khoản cho annotator. Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu (lịch sử).
- Nhận folder 02_gold_m2 riêng từ Hải. Kiểm README/mapping/taxonomy/status. Gán tay 4 ảnh: S01 gốc 3930/3960, S02 720/750; đối chiếu index CVAT. Shape, 7 skeleton/50 ID, đúng VF50, không dùng model làm gold. Export CVAT XML vào output; ghi điểm khó, kiểm chéo Hùng nếu được phép.
- Lập bảng quy tắc hình học theo vùng (mắt/môi/mũi/mày/contour), phân biệt biến dạng hợp lệ và lỗi. Thử mẫu 50 điểm tổng hợp: tịnh tiến/xoay/scale, nhắm mắt/mở miệng, đảo ID, outlier, drift, thiếu điểm neo.
- Đọc lý thuyết khoảng cách chuẩn hóa, Procrustes/similarity transform, affine/RANSAC; thử ví dụ có kết quả hoặc blocker. Không mặc định mặt cứng, không tự sửa tọa độ/visibility. Bàn giao 4 nhãn, trạng thái review, bảng quy tắc và ít nhất một ví dụ hợp lệ/một lỗi.
## Ba tuần
- ngày 1–7: mở rộng gold theo batch Hùng phân phối, đo thời gian, kiểm tra guideline/side/visibility; lập bảng ánh xạ MediaPipe 478→VF50 theo từng ID (khớp trực tiếp/suy ra/không khớp), bằng chứng được phép, không ép mapping.
- ngày 8–14, sau duyệt: bộ kiểm tra hình học độc lập nhận tọa độ/ID/status, trả cảnh báo/lý do/unknown, thử false warning và lỗi bỏ sót; Dương sở hữu checker M3 TypeScript và test parity; Lead/Codex kết nối M2→M3 sau nghiệm thu. Dương không sửa tracker/UI. So sánh cùng dữ liệu dev qua evaluator, không đưa gold cho Quang.
- ngày 15–21: kiểm tra bản đã khóa, tổng hợp theo vùng, hạn chế, ví dụ bảo vệ. Không chỉnh trên gold ẩn.
Đọc VF50_GUIDELINE, METHODOLOGY §§2,4,6,7, ALGORITHM_THEORY §§6,9–10 (R5/R7/R10), DATA_HANDOFF. Có thể nhờ agent làm script trong scope; nghiên cứu có bằng chứng là bắt buộc, module TypeScript và test là đầu ra tiếp theo theo PLAN §6, không ép hoàn thành hôm nay.

## Quy tắc chung
Chỉ ghi repo sau khi Lead xác nhận username và quyền; task sau cần duyệt. Theo PLAN/AGENTS, .github/scope.json. Dữ liệu/nhãn thật chỉ Drive riêng/local được phép, không Git. Ghi phương pháp, cấu hình, test thật, kết quả hoặc blocker, giới hạn và bước tiếp; không tự duyệt nhãn mình. Không chờ việc người khác nếu có thể làm mẫu tổng hợp. Không sửa ngoài phạm vi, không tự merge/push main.

Nhận việc: START_HERE, agent dùng cvat-day2 và config VF50-BP1. Sau gán Shape/kiểm 2 lượt/Save, trả XML + mapping/version vào output riêng, báo Zalo ngắn; không cần báo cáo Word riêng cho batch.
