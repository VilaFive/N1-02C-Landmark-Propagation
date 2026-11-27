# Bắt đầu làm việc — VilaFive

Dành cho cả 5 thành viên, bất kể dùng Codex, Claude Code, Gemini, Antigravity hay Copilot.

## 1. Nhận việc
Lead xác nhận GitHub username, role và task ID. Chưa có phân công chính thức thì chỉ đọc/tìm hiểu, không sửa code. Không dùng MSSV để xác thực. Mở thư mục gốc repo trên branch được giao, không mở riêng thư mục module. Mỗi người/agent một checkout hoặc worktree riêng.

## 2. Prompt khởi động (copy nguyên đoạn)
```text
Đọc AGENTS.md và docs/START_HERE.md. Kiểm tra branch, task được giao, docs/roles/<role>.md, docs/PLAN.md, docs/CONTRACTS.md và .github/scope.json. Xác nhận vai trò, task ID, phạm vi file, tiêu chí hoàn thành và công việc tiếp theo trước khi sửa code. Nếu chưa có phân công hoặc branch không khớp, chỉ đọc và báo lại. Tiếp tục đúng nhiệm vụ đã được giao; tự chọn phương pháp trong phạm vi module, viết test, ghi kết quả thực tế. Không sửa module khác hay file dùng chung nếu chưa có phê duyệt. Nếu bị phụ thuộc, dùng typed mock hoặc tiếp tục task độc lập. Không push main, không tự merge.
```

Chỉ cần dùng prompt này khi mở agent mới, đổi công cụ hoặc khi nghi ngờ agent quên ngữ cảnh. Có thể nói "Tiếp tục task đang được giao, đọc lại AGENTS.md và docs/START_HERE.md". Không cần kể lại lịch sử chat.

## 3. Agent startup check
Agent phải chạy git status --short --branch, git branch --show-current, git log -1 --oneline. Đọc phân công và báo ngắn: role/task, phạm vi, bước tiếp theo, test dự kiến. Không tự suy ra quyền chỉ từ tên branch. Phân công do lead xác nhận (issue hoặc team message). Khi chưa xác nhận, read-only. Sau khi đổi branch, resume hoặc context compaction, kiểm tra lại trước khi sửa.
- Codex: AGENTS.md.
- Claude Code: CLAUDE.md imports AGENTS.md.
- Gemini CLI: GEMINI.md imports AGENTS.md.
- Antigravity: workspace-root AGENTS.md/GEMINI.md; verify loaded rules in the installed version.
- Copilot: .github/copilot-instructions.md.
These are instruction entrypoints, not a permission sandbox. Automatic loading varies by client/settings; verify the startup check.

## 4. Bàn giao / đổi agent
Giữ commit và PR description cập nhật: task, phiên bản contract, file đã sửa, lệnh test/kết quả, vấn đề tồn đọng, bước tiếp theo. Nếu chưa mở PR, giữ working tree nguyên vẹn và ghi handoff trong issue được giao hoặc local note ngoài Git; không commit note rải rác vào shared docs. Agent mới đọc diff và test trước khi tiếp tục; không reset/stash/xóa thay đổi của agent cũ.

## 5. Phạm vi và review
Đọc docs/PLAN.md và role card tương ứng. Chỉ một writer cho mỗi worktree. Agent được đọc module khác nhưng không được tự sửa. Scope CI hiện kiểm tra branch và path, không xác thực username; sau khi có danh sách nhóm sẽ cấu hình ownership theo tài khoản và bảo vệ main. CODEOWNERS/CI không tự khóa file local. Nếu cần hỗ trợ chéo, xin task/phạm vi rõ ràng trước.
