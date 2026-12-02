# TV1 — Phạm Hải: tích hợp CVAT và extension

Đọc PLAN, PRODUCT_SPEC, VF50_GUIDELINE, METHODOLOGY §8, ALGORITHM_THEORY, INTEGRATION, UI_SPEC. VF-043 adapter, VF-060 UI và VF-063 phân phối đã merge; PR30 hoàn thành VF-048 bước 1. Codex độc quyền bước VF-048 tiếp theo khi Hải giao; branch lead/VF-048-integration. Claude review read-only, chỉ sửa task riêng sau bàn giao writer. Không làm thuật toán VF-046 thay Quang, không thay CI/phụ thuộc/hợp đồng ngoài phạm vi được phép.

**Câu hỏi:** Làm sao giảm công gán landmark ngay trong CVAT mà không chuyển job hoặc giảm chất lượng?

## Batch đầu (VF-048, giao 02/12)
Việc hiện hành (P0/P1) chỉ theo [PLAN §6](../PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp); trạng thái theo [CHAT_HANDOFF](../CHAT_HANDOFF.md). Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu.
- Gán tay hai seed S01/S02 frame 0 (gốc 3900/690), 7 skeleton/50 ID mỗi ảnh. Kiểm hai lượt, QC độc lập, bàn giao seed đã duyệt cho Quang. Không gán 119 frame sau. Ghi thời gian thật nếu đo được.
- Gửi Drive riêng và chốt quyền, theo dõi đầu ra từng người. Tiếp tục kiểm cơ chế lấy pixel/adjacent frame gốc được phép; test hợp đồng bằng mẫu tổng hợp, không chờ tracker. Demo/bằng chứng thật hoặc blocker.
## Ba tuần
- VF-048: nhận tracker của Quang, worker/hủy, loại kết quả cũ, draft lineage, seed/reseed/tính lại, apply có quyền hoặc sửa native; log review/correction và timer được phép; giữ đề xuất gốc, undo/save native. Không tự ghi/lưu.
- VF-053: hồi quy tích hợp, pilot gán tay vs hỗ trợ được phép, sửa lỗi đã xác minh, đóng gói, đo hiệu năng/giới hạn. VF-063 phân phối Git Pull đã xong, giữ publisher allowlist, không ghi extension-build.
Nghiệm thu: quyền, danh tính, viewport, không điểm giả/cũ, V tối giản, sửa/undo/save native, không server/job transfer. Nếu chỉ đọc thì đề xuất + sửa tay; nếu không đọc được thì local/tổng hợp, không tuyên bố Online. Không chờ Hạ nếu có người QC thay thế độc lập. Một writer/worktree, kiểm scope/layout/CI, bằng chứng thật, không tự merge.
