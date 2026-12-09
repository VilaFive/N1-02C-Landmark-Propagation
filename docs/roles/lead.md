# TV1 — Phạm Hải: tích hợp CVAT và extension

Đọc PLAN, PRODUCT_SPEC, VF50_GUIDELINE, METHODOLOGY §8, ALGORITHM_THEORY, INTEGRATION, UI_SPEC. Adapter, UI và phân phối đã merge; PR30 hoàn thành tích hợp bước 1. Codex độc quyền bước tích hợp tiếp theo khi Hải giao; branch lead/VF-048-integration. Claude review read-only, chỉ sửa task riêng sau bàn giao writer. Không làm thuật toán tracking thay Quang, không thay CI/phụ thuộc/hợp đồng ngoài phạm vi được phép.

**Câu hỏi:** Làm sao giảm công gán landmark ngay trong CVAT mà không chuyển job hoặc giảm chất lượng?

## Batch đầu (giao 02/12)
Việc hiện hành: [Checkpoint 09/12, mục "Cập nhật tối"](../CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành) và [CHAT_HANDOFF](../CHAT_HANDOFF.md). Của vai này: Điều phối pilot/demo, duyệt PR docs và quy tắc B; không tự review seed/gold của mình; không mở writer/Apply DMD. Single-annotator (PR #72) đã merge. [PLAN §6](../PLAN.md) là kế hoạch lịch sử 03/12, không giao lại. Không giao lại quy trình reviewer hai tài khoản cho annotator. Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu (lịch sử).
- Gán tay hai seed S01/S02 frame 0 (gốc 3900/690), 7 skeleton/50 ID mỗi ảnh. Kiểm hai lượt, QC độc lập, bàn giao seed đã duyệt cho Quang. Không gán 119 frame sau. Ghi thời gian thật nếu đo được.
- Gửi Drive riêng và chốt quyền, theo dõi đầu ra từng người. Tiếp tục kiểm cơ chế lấy pixel/adjacent frame gốc được phép; test hợp đồng bằng mẫu tổng hợp, không chờ tracker. Demo/bằng chứng thật hoặc blocker.
## Ba tuần
- Tích hợp tracker: nhận tracker của Quang, worker/hủy, loại kết quả cũ, draft lineage, seed/reseed/tính lại, apply có quyền hoặc sửa native; log review/correction và timer được phép; giữ đề xuất gốc, undo/save native. Không tự ghi/lưu.
- Kiểm thử và phát hành: hồi quy tích hợp, pilot gán tay vs hỗ trợ được phép, sửa lỗi đã xác minh, đóng gói, đo hiệu năng/giới hạn. Phân phối Git Pull đã xong, giữ publisher allowlist, không ghi extension-build.
Nghiệm thu: quyền, danh tính, viewport, không điểm giả/cũ, V tối giản, sửa/undo/save native, không server/job transfer. Nếu chỉ đọc thì đề xuất + sửa tay; nếu không đọc được thì local/tổng hợp, không tuyên bố Online. Không chờ Hạ nếu có người QC thay thế độc lập. Một writer/worktree, kiểm scope/layout/CI, bằng chứng thật, không tự merge.
