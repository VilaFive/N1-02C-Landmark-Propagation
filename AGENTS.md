# VilaFive — quy tắc bắt buộc cho agent

Thứ tự đọc: [START_HERE](docs/START_HERE.md) (nhận việc, một prompt) → [PLAN](docs/PLAN.md) (§1 người/branch, §6 việc hiện hành) → role card trong `docs/roles/` → đúng tài liệu chuyên biệt bên dưới. Trạng thái hiện tại chỉ ở [CHAT_HANDOFF](docs/CHAT_HANDOFF.md); không suy trạng thái từ tài liệu khác. Mỗi chủ đề có một nguồn; không tạo file hướng dẫn trùng.

| Chủ đề | Nguồn duy nhất |
|---|---|
| Ai làm gì, branch, việc hiện hành | [PLAN](docs/PLAN.md) |
| Nhận việc, prompt chung, CVAT local | [START_HERE](docs/START_HERE.md) |
| Trạng thái, checkpoint cho chat mới | [CHAT_HANDOFF](docs/CHAT_HANDOFF.md) |
| Ngữ nghĩa nhãn VF50-BP1, visibility, dung sai | [VF50_GUIDELINE](docs/VF50_GUIDELINE.md) |
| Yêu cầu sản phẩm / giao diện | [PRODUCT_SPEC](docs/PRODUCT_SPEC.md), [UI_SPEC](docs/UI_SPEC.md) |
| Hợp đồng dữ liệu / tích hợp extension | [CONTRACTS](docs/CONTRACTS.md), [INTEGRATION](docs/INTEGRATION.md) |
| Phương pháp, thí nghiệm M0–M4 | [METHODOLOGY](docs/METHODOLOGY.md), [TRACKING_RESEARCH](docs/TRACKING_RESEARCH.md) |
| Tài liệu học: công thức, nguồn, câu hỏi | [ALGORITHM_THEORY](docs/ALGORITHM_THEORY.md) |
| Đánh giá NME/coverage/pilot | [BENCHMARK](docs/BENCHMARK.md) |
| Nguồn DMD, chọn clip, gán seed/gold | [DATA_PROTOCOL](docs/DATA_PROTOCOL.md) |
| Drive, batch, preview, ACL, provenance | [DATA_HANDOFF](docs/DATA_HANDOFF.md) |
| Mốc 03/12 và tiêu chí báo cáo | [BUILD_PHASE](docs/BUILD_PHASE.md) |
| Cài / cập nhật extension | [INSTALL_EXTENSION](docs/INSTALL_EXTENSION.md) |
| Prototype C1–C4, test nghiệm thu xuyên module | [research/lead-handoff](research/lead-handoff/README.md) |
| Công cụ agent tùy chọn, tham khảo ngoài | [AGENT_TOOLING](docs/AGENT_TOOLING.md), [REFERENCES](docs/REFERENCES.md) |

## Danh tính và quyền
PLAN là danh sách chính thức theo tên: Hải Lead, Dương TV2, Hùng TV3, Quang TV4, Hạ TV5. Không yêu cầu chọn lại role. Xác định tài khoản qua `gh api user --jq .login` hoặc tài khoản xác thực của GitHub connector; so khớp username không phân biệt hoa/thường. Không suy diễn từ `git config user.name`, remote, commit hay tên branch. Nếu không đọc được, hỏi username một lần, không hỏi MSSV/token. MSSV chỉ là thông tin nội bộ trong PLAN, không dùng xác thực hay lặp lại.
Khi tài khoản/quyền không xác minh được hoặc xung đột: chỉ hướng dẫn, nghiên cứu và data được phép, không ghi/push repo. Khi khớp và có quyền: dùng branch đã giao trong PLAN, làm việc ở PLAN §6. Công việc và branch tiếp theo cần Lead duyệt, không tự chuyển. CI chỉ kiểm branch/đường dẫn, không thay cho phân quyền danh tính.

## Bối cảnh và nghiên cứu
Đề tài hỗ trợ gán nhãn VF50 trong CVAT. Không làm dashboard QC, web/server riêng hay chuyển job. M0–M4 là mã phương pháp, không phải mã thành viên; không bắt buộc train. M0/M1/M2 so trên cùng input; mỗi cải tiến phải có bằng chứng, không mặc định là tốt hơn. TV2/TV3: bốn gold chỉ là batch đầu, làm nghiên cứu độc lập song song. TV4 sở hữu M0–M2; TV2 sở hữu M3 geometry TypeScript, TV3 sở hữu M4 quality/policy TypeScript; Lead/Codex kết nối module, TV5 QC/metric độc lập. PLAN §6 là nguồn phân công hiện hành; không giao TV4 port module của TV2/TV3. Công thức, giả định, test, kết quả thật và giới hạn phải rõ. Không bịa tọa độ/metric, không tinh chỉnh trên gold ẩn. Phân biệt synthetic / offline / local CVAT / Online; pilot cần nhãn độc lập đã duyệt thật.

## Thực thi và bàn giao
Đọc role card, PLAN, `.github/scope.json`. Kiểm `git status`, branch, log; nêu task, phạm vi, checkpoint, test. Chỉ làm khi người dùng yêu cầu và quyền đã xác nhận.
- **Một writer mỗi worktree.** Thành viên có quyền đã xác minh và được Lead giao việc trong PLAN được tiếp tục sửa module của mình; không cần xin bàn giao lại sau mỗi PR. Chỉ cần bàn giao khi đổi người/agent đang giữ worktree. Không reset/stash/xóa thay đổi người khác, không tự checkout worktree người khác.
- **Codex** độc quyền tích hợp extension khi Hải giao: phạm vi INTEGRATION, giữ PairwiseTracker, không sửa tracker core/CI/publisher. **Claude** chỉ review, trừ khi được giao task riêng với worktree riêng và bàn giao writer.
- Không thêm dependency hay shared contract khi chưa được duyệt. Không push main, force push, auto-merge, sửa settings hoặc ghi `extension-build`. Không cài tool mặc định. Không tạo repo lồng.
- Đọc đúng phần cần, test nhỏ trước test đầy đủ. Sau hai lần thử không hiệu quả thì đổi giả thuyết hoặc báo blocker. Bị chặn thì làm phần synthetic/độc lập hoặc hỏi Lead.

Trước PR: kiểm diff, chạy test thật, stage đúng file, `python scripts/check_scope.py --layout`; sau commit chạy `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. Ghi bằng chứng, giới hạn, bước tiếp theo. Mã VF chỉ dùng trong tên branch và kiểm scope; tên commit/PR mô tả thay đổi bằng ngôn ngữ tự nhiên (ví dụ `Improve tracking cancellation`), không gắn mã task lặp lại. Lead review, ưu tiên squash merge một PR thành một commit có tên rõ nghĩa sau khi CI đúng head pass; không rewrite lịch sử đã merge.

## Dữ liệu và quyền
Đọc [DATA_HANDOFF](docs/DATA_HANDOFF.md). Link Drive chung do Lead gửi riêng: chỉ mở 00_protocol, folder vai trò của mình và 06_report. Limited access phải được xác minh; không mở batch người khác dù có quyền kế thừa, trừ reviewer được giao. Tracker không đọc gold.
Ưu tiên lấy file hợp lệ về local qua Drive API/desktop/connector có bridge; nếu không có, báo đúng blocker hoặc làm synthetic. Chỉ upload output được phép. Không đưa ảnh/nhãn thật, guideline gốc, weights, credentials, link Drive riêng hay kết quả nhạy cảm lên Git hoặc dịch vụ AI chưa được phép. Không truy cập/export/import/ghi CVAT thật khi chưa cấp quyền; không dùng private hook.
Giữ ID ngữ nghĩa, face/sequence/frame, tọa độ gốc, seed và đề xuất gốc. Visibility của người gán khác trạng thái tracker; điểm mất dấu để null. Nhãn người duyệt là chuẩn; đề xuất không phải nhãn đã duyệt; không tự duyệt nhãn của mình. Sản phẩm chạy browser-local; Python chỉ dùng cho nghiên cứu/benchmark.

**VF50-BP1:** bên giải phẫu người lái; 10 giữa hai khóe trong; 13 chóp mũi; môi ngoài cần 33/39 và ≥6/12; kính râm → Outside hai mắt. Không trộn V1. Chi tiết: [VF50_GUIDELINE](docs/VF50_GUIDELINE.md).
