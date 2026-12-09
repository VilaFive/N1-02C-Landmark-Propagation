# TV3 — Lê Trần Phi Hùng: Dữ liệu và ca khó

Branch làm việc `hardcases/VF-045-case-taxonomy`. Phạm vi: research/hardcases/, benchmark/hardcases/, packages/qc-core/src/hardcases/, packages/qc-core/tests/hardcases/. Danh tính/quyền ghi theo PLAN.

**Câu hỏi nghiên cứu:** Điều kiện nào làm tracking mất tin cậy, nhận ra và xử lý thế nào?

## Batch đầu (giao 02/12)
Việc hiện hành: [Checkpoint 09/12, mục "Cập nhật tối"](../CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành) và [CHAT_HANDOFF](../CHAT_HANDOFF.md). Của vai này: Phản hồi QC gold S02 và giữ bằng chứng M4. Port/tích hợp M4 và hướng nghiên cứu mới đã hoãn, trừ khi Lead giao. [PLAN §6](../PLAN.md) là kế hoạch lịch sử 03/12, không giao lại. Không giao lại quy trình reviewer hai tài khoản cho annotator. Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu (lịch sử).
- Nhận folder 03_gold_m3 riêng từ Hải. Kiểm README/mapping/taxonomy/status. Gán tay 4 ảnh: S01 gốc 3990/4019, S02 780/809; đối chiếu index CVAT. Shape, 7 skeleton/50 ID, đúng VF50; export XML vào output, ghi điểm khó, kiểm chéo Dương nếu được phép.
- Tiếp quản danh mục 10 clip ứng viên từ Hải qua kênh được phép; xác minh nguồn/session/stride, phân loại nhiều nhãn, trường hợp chưa biết ghi unknown. S01/S02 cùng session chỉ dev. Archive thứ tư chưa kiểm tra; không tải thêm tự động. Chọn thêm clip/dispatch gold cho nhóm theo quyền, không chuyển toàn archive.
- Tìm hiểu phương sai Laplacian, độ sáng/tương phản, vùng tối/sáng, ROI; tạo mẫu blur/noise/exposure/resize tổng hợp, đo và ghi giới hạn. Không suy IR từ grayscale, không suy che khuất từ blur. Bàn giao 4 nhãn, review status, bảng ca khó/danh mục nếu có quyền, ví dụ chất lượng ảnh hoặc blocker.
## Ba tuần
- ngày 1–7: quản lý dữ liệu, phân tách dev/held-out theo nguồn/người/session nếu biết; mở rộng gold được phép, tiêu chí điều kiện khó (quay đầu, kính/tay, ánh sáng, mất texture, blur). Không khẳng định có đủ mọi ca.
- ngày 8–14, sau duyệt: ghi frame mất dấu đầu, ID, thời lượng, hồi phục/hồi phục sai, nguyên nhân giả thuyết vs bằng chứng; thử Gamma/CLAHE/preprocess có kiểm soát cùng input, bảo toàn tọa độ, đề xuất dừng/reseed/recovery; Hùng sở hữu module M4 quality/policy TypeScript và test parity; Lead/Codex kết nối. Hùng không sửa runtime tracker core/UI; đề xuất interface nếu cần thay đổi LK/FB. Không chờ tracker mới làm taxonomy/probe.
- ngày 15–21: kiểm tra ca khó trên tập đã khóa qua evaluator, báo cáo trước/sau, số lượng/giới hạn, ít nhất một lỗi tái lập. Không tune held-out hoặc tiết lộ gold.
Đọc VF50_GUIDELINE, DATA_PROTOCOL, DATA_HANDOFF, TRACKING_RESEARCH, METHODOLOGY §§2,5–7, ALGORITHM_THEORY §§7–10 (R8/R9). Script nghiên cứu được phép trong scope; module TypeScript/test là đầu ra tiếp theo theo PLAN §6, không ép hoàn thành hôm nay.

## Quy tắc chung
Chỉ ghi repo sau khi Lead xác nhận username và quyền; task sau cần duyệt. Theo PLAN/AGENTS, .github/scope.json. Dữ liệu/nhãn thật chỉ Drive riêng/local được phép, không Git. Ghi phương pháp, cấu hình, test thật, kết quả hoặc blocker, giới hạn và bước tiếp; không tự duyệt nhãn mình. Không chờ việc người khác nếu có thể làm mẫu tổng hợp. Không sửa ngoài phạm vi, không tự merge/push main.

Nhận việc: START_HERE, agent dùng cvat-day2 và config VF50-BP1. Sau gán Shape/kiểm 2 lượt/Save, trả XML + mapping/version vào output riêng, báo Zalo ngắn; không cần báo cáo Word riêng cho batch.
