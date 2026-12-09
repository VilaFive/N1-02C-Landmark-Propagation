# Quy tắc làm việc — VilaFive

Đọc [PLAN](docs/PLAN.md) (việc/branch), [CHAT_HANDOFF](docs/CHAT_HANDOFF.md) (trạng thái), [PRODUCT_SPEC](docs/PRODUCT_SPEC.md) (MVP). Chỉ đọc tài liệu kỹ thuật liên quan; không đọc lại cả repo mỗi lượt.

## Danh tính và quyền
- Xác minh GitHub login (`gh api user --jq .login` hoặc connector) với PLAN §1; không dùng MSSV/git config để xác thực. Chưa xác minh thì hỏi một lần, không ghi repo.
- Người đã được giao module và có quyền tiếp tục trên branch của mình. Chỉ bàn giao writer khi đổi người/agent giữ worktree. Kiểm status/log trước khi sửa; không reset/stash/xóa hoặc checkout worktree người khác.
- Scope theo `.github/scope.json` và `scripts/check_scope.py`; branch mới do Lead duyệt. Codex chỉ tích hợp; Claude review read-only trừ task riêng được duyệt. Không tự sửa module khác, contract chung, dependency, settings/CI/publisher.

## Thực thi và bàn giao
- Làm đúng việc hiện hành được dẫn ở đầu PLAN và CHAT_HANDOFF, ưu tiên MVP; không giao lại task từ snapshot lịch sử. Không push main, force push, auto-merge, ghi extension-build, tạo repo lồng hoặc cài tool không được phép.
- Kiểm diff, test thật, `python scripts/check_scope.py --layout`; sau commit kiểm `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. PR ngắn: thay đổi, test, kết quả, giới hạn/blocker. Lead review và squash merge sau kiểm tra; mã VF chỉ ở branch/scope, tiêu đề commit tự nhiên.
- Không bịa kết quả, giả capability, giả human approval hoặc tune trên gold ẩn. Giữ seed/ID/revision, tọa độ ảnh gốc, lost=null/unknown; native label luôn thắng. Chỉ apply có quyền và xác nhận, không tự save. Không private hook/bypass/network ngoài quyền.

## Dữ liệu
Theo [DATA_HANDOFF](docs/DATA_HANDOFF.md) và [VF50_GUIDELINE](docs/VF50_GUIDELINE.md). Chỉ mở folder được giao, xác minh ACL/license/hash/mapping. Tracker không đọc gold; không tự duyệt nhãn mình. Không đưa dữ liệu thật, token, link Drive riêng hoặc weights lên Git/dịch vụ ngoài. Python chỉ nghiên cứu/đánh giá; sản phẩm browser-local.

## Tài liệu khi cần
- Gán nhãn: [START_HERE](docs/START_HERE.md), [DATA_PROTOCOL](docs/DATA_PROTOCOL.md).
- Code: [CONTRACTS](docs/CONTRACTS.md), [INTEGRATION](docs/INTEGRATION.md), [UI_SPEC](docs/UI_SPEC.md).
- Nghiên cứu: [METHODOLOGY](docs/METHODOLOGY.md), [ALGORITHM_THEORY](docs/ALGORITHM_THEORY.md), [BENCHMARK](docs/BENCHMARK.md).
- Cài đặt: [INSTALL_EXTENSION](docs/INSTALL_EXTENSION.md). Một nguồn cho mỗi chủ đề.
