# Nhận việc

**Prompt dùng chung:**

> Cập nhật main an toàn, đọc AGENTS.md, PLAN (phân công) và Checkpoint hiện hành. Làm việc được giao cho tôi, đúng branch và scope. Test, báo kết quả và vướng mắc. Không làm lại phần đã xong.

## 1. Xác minh (mọi agent)
Kiểm GitHub login, quyền, git status và branch theo [PLAN](PLAN.md#1-thành-viên). Nếu tài liệu còn ở PR, đọc để tham khảo, không merge branch tài liệu vào branch member.

## 2. Việc của bạn
Đọc [Checkpoint hiện hành](CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành), [CHAT_HANDOFF](CHAT_HANDOFF.md) và role card của bạn; làm ưu tiên trước. [PLAN §6](PLAN.md) là kế hoạch lịch sử 03/12, không giao lại việc từ đó (ví dụ port M3/M4, quy trình reviewer hai tài khoản). Người gán dùng extension: [ANNOTATOR_GUIDE](ANNOTATOR_GUIDE.md). Thuật ngữ: [GLOSSARY](GLOSSARY.md). Chỉ đọc hướng dẫn kỹ thuật của việc đang làm.

## 3. Dữ liệu trên Drive
Link riêng do Lead cấp. Tải đúng batch được phép qua Drive desktop/API/connector có bridge, hoặc một lần tải folder thủ công về máy nếu cần. Dữ liệu ở `data/handoff/` (ignored) hoặc ngoài repo; kiểm mapping/hash. Nếu agent không đọc được file local, báo đúng đường dẫn còn thiếu. Không xin token, không đọc gold từ tracking. [Quy cách](DATA_HANDOFF.md).

## 4. Gán nhãn trên CVAT local (chỉ khi còn batch chưa gán hoặc cần sửa)
Dùng cvat-day2 hiện có, kiểm Docker, localhost và API/version. Không reset/nâng cấp/xóa volume/mở port. Nếu cần tạo task mới, dùng helper (dry-run trước, --apply sau khi được phép):
```powershell
python scripts/prepare_member_cvat.py --batch "<batch local>" --role geometry
```
Đổi role theo PLAN; không tạo job trùng. Gán Shape, đúng 7 skeleton/50 ID [VF50-BP1](VF50_GUIDELINE.md), kiểm hai lượt, Save. Helper nhắm CVAT 2.83.0; phiên bản khác kiểm API/XML trước.

## 5. Export, preview, bàn giao nhãn
Export XML/ZIP, giữ revision và mapping/hash; PNG preview ở gốc, technical bên trong. Chỉ reviewer độc lập đổi pending_review. Xem [DATA_HANDOFF](DATA_HANDOFF.md).

## 6. Code và nghiên cứu
Node 22+, Python 3.11+ khi cần; `scripts/setup.ps1` theo role nếu cần. Test và mở PR theo AGENTS. Không cần cài thêm gì nếu chỉ QC.

## 7. Báo cáo
Gửi nhóm 3 dòng: đã làm / kết quả hoặc link PR / đang vướng và bước tiếp. Không cần báo cáo Word hay prompt dài cho từng lần nhận việc.
