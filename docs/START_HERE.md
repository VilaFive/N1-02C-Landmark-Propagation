# Bắt đầu làm việc — VilaFive

Dành cho cả 5 thành viên, bất kể dùng Codex, Claude Code, Gemini, Antigravity hay Copilot.

## 1. Nhận diện thành viên (read-only)
Mỗi thành viên mở thư mục gốc repo. Khi người dùng mới hỏi "repo này có gì", "tóm tắt project", "tôi phải làm gì" hoặc dùng prompt giới thiệu ở mục 2, agent phải thực hiện onboarding này trước, không quét toàn bộ source hay bắt đầu sửa code.

1. Đọc README.md, bảng **Assignment roster** trong PLAN.md và kiểm tra git status --short --branch, git branch --show-current, git log -1 --oneline. Ưu tiên roster từ origin/main đã cập nhật và issue do Lead phân công nếu truy cập được; nếu chỉ có bản local cũ, nói rõ giới hạn và không suy diễn assignment. Không tự checkout/reset.
2. Nếu chưa biết GitHub username, hỏi đúng một câu: "GitHub username của bạn là gì?" Nếu đã được cung cấp hoặc đã xác nhận trong phiên thì không hỏi lại. Có thể đọc tài khoản CLI hiện tại nếu gh đã cài và đăng nhập (gh api user --jq .login), nhưng xác nhận nếu không chắc tài khoản đó thuộc người đang nói chuyện. Không yêu cầu MSSV, email, mật khẩu hoặc token. Git config user.name/email, tên branch và username tự khai không phải bằng chứng xác thực quyền GitHub.
3. Đối chiếu username (không phân biệt hoa/thường) với roster/issue đã được Lead xác nhận. Nếu đã có role, đọc kỹ **toàn bộ role card của người đó**: trách nhiệm, 21 ngày, nghiệm thu, fallback, demo. Chỉ đọc phần DESIGN/CONTRACTS liên quan và source/test cần thiết để phân biệt code có sẵn, mock và công việc còn lại. Không đọc role card khác hay CHAT_HANDOFF.md để tóm tắt.
4. Nếu chưa có assignment: giải thích đề tài chung trong 2–3 câu, đưa các role chưa có người nhận trong roster với mô tả ngắn, hỏi họ muốn chọn phần nào. Nếu roster không truy cập được hoặc đã đầy, nhờ Lead xác nhận; không đoán role còn trống. Lựa chọn chỉ là nguyện vọng, không phải phân công. Có thể giải thích chi tiết role họ quan tâm ở chế độ đọc; không tạo branch, sửa file, tự ghi tên hay nhận task thay Lead. Nếu username/role/issue/branch mâu thuẫn, chỉ đọc và báo Lead. Không coi branch main hoặc chưa có branch là quyền sửa.
5. Khi biết role được phân công, đưa brief theo mục 2. Chỉ bắt đầu triển khai khi người dùng yêu cầu và assignment/task/branch/scope đều hợp lệ. Không tự đổi role hoặc khởi động task mới. Khi chuyển agent, không bắt thành viên kể lại lịch sử.

## 2. Prompt giới thiệu cho thành viên (copy nguyên đoạn)
```text
Đọc AGENTS.md và docs/START_HERE.md. Tôi là thành viên VilaFive, hãy xác định phần việc của tôi theo GitHub username và phân công của Lead trong repo. Nếu chưa biết username thì hỏi tôi; nếu chưa được phân công, giải thích các phần còn trống và hỏi tôi muốn nhận phần nào. Khi đã xác định role, đọc thật kỹ toàn bộ role card của tôi và chỉ đọc tài liệu/source liên quan. Giải thích bằng tiếng Việt dễ hiểu: đề tài nhóm là gì, phần tôi chịu trách nhiệm, công việc 3 tuần, kết quả cần bàn giao, tiêu chí kiểm tra, việc đầu tiên và cách tiếp tục nếu bị chặn. Phân biệt những gì đã có với những gì tôi phải làm. Không tóm tắt toàn bộ repo, không liệt kê công cụ hỗ trợ, repo tham khảo hoặc lịch sử chuẩn bị của Lead. Chỉ giới thiệu, chưa sửa code.
```

### Nội dung agent trả về (member brief)
- **Đề tài chung:** 2–3 câu dễ hiểu về N2-04B, extension cảnh báo lỗi landmark/pose, gợi ý để annotator tự sửa; Online còn phụ thuộc quyền tích hợp.
- **Phần của bạn:** role/task đã xác nhận (hoặc nguyện vọng chưa xác nhận); mục tiêu, input/output bằng ví dụ thực tế, những phần bạn sở hữu và phần không cần lo.
- **3 tuần:** tuần 1–3 theo đúng role card, mỗi tuần nêu sản phẩm bàn giao và cách biết làm đúng. Không ép lịch theo từng ngày; mốc tương đối.
- **Bắt đầu:** nêu checkpoint đầu tiên chưa xong, branch/task đã giao, 1–3 bước cụ thể và test/điều kiện nghiệm thu. Nếu chưa giao, chỉ nêu bước tìm hiểu, không hướng dẫn sửa code.
- **Nếu bị chặn:** fallback trong task, khi nào hỏi Lead, cách demo hoặc giải thích phần mình làm.

Ưu tiên ngôn ngữ cho người mới: giải thích thuật ngữ khi dùng lần đầu, không liệt kê file/hàm nếu không cần, không kể các repo hỗ trợ, plugin, tool tối ưu token hoặc chi tiết module của người khác. Agent dùng chúng nội bộ khi thực sự cần và theo chính sách; chỉ trình bày nếu thành viên hỏi riêng. Không giấu blocker hay giới hạn thực tế. Mục tiêu là thành viên hiểu công việc của mình, không phải biết hết kiến trúc.

### Khi đã hiểu việc và muốn bắt đầu code
```text
Tiếp tục đúng task đã được Lead giao. Đọc AGENTS.md, START_HERE.md, AGENT_POLICY.md và role card của tôi, xác minh assignment/branch/scope, kiểm tra diff và checkpoint chưa xong. Làm một checkpoint có test theo Lean mode; dùng fallback trong task nếu bị chặn. Dùng Guided mode nếu tôi cần giải thích. Không tự cài công cụ, không sửa phần người khác, không push main hay tự merge. Báo kết quả thật và bước tiếp theo.
```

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

## 6. Tiết kiệm token và giữ repo gọn
Root giữ AGENTS.md ngắn cùng CLAUDE.md/GEMINI.md dẫn đường để agent tự nhận diện; quy tắc dài nằm trong AGENT_POLICY.md. Không tạo bản sao prompt riêng cho mỗi agent. Đọc [AGENT_TOOLING.md](AGENT_TOOLING.md) khi cần công cụ và [REFERENCES.md](REFERENCES.md) khi cần tài liệu. CHAT_HANDOFF.md chỉ dành cho Lead/trợ lý hội thoại. Không quét repo mỗi lần chat; đọc đúng module. Tool không có sẵn thì dùng Git, không dừng công việc để cài.

## 7. Chế độ làm việc — Lean mặc định, Guided tùy chọn
**Lean (mặc định cho tất cả):** một agent chính, một checkpoint nhỏ có test/evidence mỗi lượt. Đọc diff/symbol/đoạn liên quan trước; không quét repo lại khi chưa đổi. Tái sử dụng context đã xác minh. Chạy test cụ thể trong lúc sửa, chạy bộ test bắt buộc trước PR. Không tạo subagent, tải repo, thêm dependency hay bật MCP mặc định. Không lặp lại lệnh lỗi khi chưa đọc nguyên nhân. Sau hai lần sửa cùng cách không hiệu quả, đổi giả thuyết hoặc báo blocker, chuyển sang fallback đã được giao; không che lỗi hoặc bỏ test. Báo ngắn: đã làm / test thật / blocker / tiếp theo. Không có giới hạn token cứng; chủ động checkpoint trước khi hết quota.

**Guided (nếu thành viên chưa quen code):** vẫn Lean, nhưng trước checkpoint giải thích 2–4 câu tiếng Việt: mục đích, input/output, cách nhìn thấy kết quả. Tự xử lý quyết định kỹ thuật thông thường trong phạm vi; hỏi khi thiếu quyền, guideline, contract hoặc quyết định có ảnh hưởng lớn. Sau khi làm, chỉ rõ lệnh chạy và dấu hiệu đúng/sai; giúp thành viên tự giải thích module, không chỉ copy-paste. Có thể bật bằng câu "Dùng Guided mode, tôi mới học lập trình; vẫn giữ Lean".

## 8. Lần đầu clone / làm tiếp
Sau khi Lead xác nhận assignment và quyền truy cập, clone đúng repo, checkout branch đã giao; mở thư mục gốc. Dùng Git, Node 22 và Python 3.11+ theo README. Windows: từ root chạy `./scripts/setup.ps1 -Role <role>` (lead/face/pose/extension/benchmark; `all` nếu thực sự cần cả offline workbench). Script chỉ cài dependency dự án và chạy test/build tương ứng; không cấp quyền hay tự đổi branch. Nếu script bị chặn, làm theo lệnh thủ công trong README. Không cần Docker/CVAT/GPU khi dùng fixture. Dùng `npm run build` và `node --test <file test hiện có>` khi lặp nhỏ; trước PR `npm test`. Không tự cài công cụ tiết kiệm token. Khi hết quota, ghi issue/PR: checkpoint, SHA/diff, test đã chạy, blocker, next. Agent mới đọc đúng note và diff, không reset/stash/xóa công sức cũ.
