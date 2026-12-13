# Git handoff — 13/12/2026

Làm trực tiếp trên `tracking/VF-046-optical-flow` theo yêu cầu mới nhất của Quang. Worktree chuẩn bị trước đó không được dùng để triển khai STGR; không xóa hoặc sửa worktree khác. Lịch sử branch cũ được bảo toàn.

Source commits:

- `8a2cf0c`: neural models/losses/features/geometry, training/evaluation/export, runtime, opt-in TypeScript adapter và tests.
- `e0fa8eb`: bridge rendered synthetic tới M1/M2 StepTracker thật và legacy G3 comparator.
- Commit tài liệu/evidence theo sau; exact HEAD và CI xem PR #78 hoặc `git log`, không ghi SHA tự tham chiếu vào cùng commit.

Code baseline lúc bắt đầu: tracking `8eb6e3265d5b2410e1a6beb559f588b1703f2f54`, main `5de3dac811b9ca1f4599b624fa12d19147370ae1`. Branch đã lệch 73 ahead/24 behind trước STGR và PR #78 đã Draft/conflicting. Việc thêm commit đúng scope không giải quyết lịch sử phân kỳ này; không claim toàn bộ PR sạch hoặc mergeable. PR #79 đã merge chỉ bốn tài liệu bàn giao chọn lọc, không duyệt STGR.

Quyền triển khai theo xác nhận của Quang về trao đổi offline với Lead PHai237; không phải GitHub approval hoặc nghiệm thu model. Không tự merge, rebase/reset/force-push hoặc thay main/CI/scope/dependency. Lead cần review các commit STGR mới và quyết định cách tích hợp chọn lọc.

Tests mới sau thay đổi: Node **397/397**, Python **33/33**, research regression **26/26**; tổng **456 PASS**, 0 FAIL/SKIP. Runtime optimization parity chạy lại riêng, không cộng lặp vào tổng. Artifact thực, checkpoint/JSON weights, dataset, log và freeze chỉ ở local ignored; Git chỉ chứa source, report/aggregate và SVG. Browser CPU/UI và ONNX còn BLOCKED, production chưa được duyệt.
