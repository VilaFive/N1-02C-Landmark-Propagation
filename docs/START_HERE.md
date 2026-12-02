# NHẬN VIỆC — VilaFive

**Prompt chung cho mọi thành viên và agent** (copy nguyên văn; Lead chỉ cần gửi kèm link Drive riêng):

> **Cập nhật main an toàn, đọc AGENTS.md và docs/START_HERE.md, thực hiện NHẬN VIỆC đúng vai trò của tôi: tiếp tục từ docs/PLAN.md §6, không làm lại phần đã xong. Drive: [link Hải cấp riêng].**

Nếu Lead báo tài liệu mới còn ở PR chưa merge, đọc AGENTS/START_HERE/PLAN trên branch PR đó, nhưng code vẫn làm trên branch của mình và không merge branch tài liệu vào.

## 1. Xác minh (mọi agent)
Xác minh username GitHub (`gh api user --jq .login` hoặc connector) và khớp tên trong [PLAN §1](PLAN.md#1-thành-viên). Chưa xác minh được thì hỏi username một lần và không ghi repo. Kiểm `git status`, branch, log. Không reset/stash, không đổi worktree người khác, không tự chuyển task.

## 2. Việc của bạn
1. Tìm dòng tên mình trong [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp): làm P0 trước, rồi P1. Branch và scope lấy từ PLAN §1, role card và `.github/scope.json`.
2. Đọc role card trong [docs/roles](roles/) (Lead: [lead](roles/lead.md), Dương: [geometry](roles/geometry.md), Hùng: [hardcases](roles/hardcases.md), Quang: [tracking](roles/tracking.md), Hạ: [benchmark](roles/benchmark.md)) để biết câu hỏi nghiên cứu, phạm vi và lộ trình 3 tuần.
3. Trạng thái hiện tại (PR nào mở, dữ liệu nào đã có, cái gì chưa đo) chỉ đọc ở [CHAT_HANDOFF](CHAT_HANDOFF.md).
4. Nếu P0/P1 có phần C1–C4, đọc [research/lead-handoff](../research/lead-handoff/README.md): prototype synthetic, test nghiệm thu và người port. Đưa vào scope của mình bằng PR riêng, không copy nguyên xi thành code sản phẩm.
5. Trước khi gán, mapping hay đánh giá: đọc [VF50_GUIDELINE](VF50_GUIDELINE.md) (BP1).

## 3. Dữ liệu trên Drive
Mở 00_protocol và **đúng folder vai trò**: 01 Lead, 02 Dương, 03 Hùng, 04 Quang, 05 Hạ. Không dựa vào quyền kế thừa để mở folder khác. Quang không đọc 02/03/05; 04 đã có 240 ảnh liên tiếp, và seed chỉ được chuyển vào đó sau khi đã review. ACL chưa cách ly thì báo Lead trước khi upload nhãn. Chi tiết cấu trúc, revision, preview và quyền: [DATA_HANDOFF](DATA_HANDOFF.md).

Agent lấy đúng `mapping.csv` và `input/S01`, `input/S02` về máy local qua Drive connector có khả năng materialize file, Drive for desktop đã đăng nhập, hoặc API Google Drive mà người dùng đã cấp quyền. Không tải ZIP/giải nén thủ công; nếu không có bridge/API thì hỏi người dùng kết nối Drive một lần. Không thu cookie/token Drive, không tải sang cloud agent ngoài phạm vi, không tải cả DMD. Lưu ngoài Git hoặc trong `data/handoff/` (đã gitignore). Kiểm số ảnh và SHA256 thực tế với `mapping.csv` trước khi dùng; không mặc định là đã upload xong hay nhãn đã được duyệt. Không sửa ảnh/hash. Config BP1 chuẩn là `scripts/vf50_bp1_labels.json` (raw labels array); không dùng SVG V1.

## 4. Gán nhãn trên CVAT local (chỉ khi còn batch chưa gán hoặc cần sửa)
Phân công batch đầu: Dương/Hùng mỗi người 2 task S01/S02, 2 ảnh/task. Hải dùng task/job BP1 hiện hành trong metadata local đã xác minh, chỉ frame 0; giữ task cũ, không tạo lại, không dùng ID lịch sử. Quang nghiên cứu tracking không cần CVAT nếu chưa cần demo. Hạ QC/metric độc lập. Chỉ gán driver, dạng Shape, theo BP1: trái/phải theo người lái; 13 chóp mũi; môi ngoài cần 33/39 + ≥6/12; kính râm → Outside hai mắt.

**CVAT local cvat-day2.** Chạy trên máy thành viên qua terminal/CMD/PowerShell/WSL.
1. Kiểm Docker đang chạy, `docker compose ls` và `docker ps`. Tìm đúng thư mục dự án cvat-day2: không đoán ổ đĩa, không clone/cài lại.
2. Trong thư mục chứa compose của cvat-day2: `docker compose ps`. Nếu chưa chạy và người dùng cho phép thì `docker compose up -d`. Không down -v/reset/mở port/cài lại.
3. Kiểm localhost:8080, API `/api/server/about` và tài khoản local. Sai port/version thì báo và kiểm API tương thích trước khi thao tác. Dùng token local nhập kín hoặc `CVAT_LOCAL_TOKEN`, không ghi vào chat/Git.
4. Chuyển ảnh đúng mapping vào máy local, rồi chạy helper từ repo nguồn:
   ```
   python scripts/prepare_member_cvat.py --batch "<đường dẫn local batch>" --role geometry
   python scripts/prepare_member_cvat.py --batch "<đường dẫn local batch>" --role geometry --apply
   ```
   Hùng đổi `geometry` thành `hardcases`; Hạ dùng `benchmark` chỉ khi cần. Lệnh đầu là dry-run kiểm SHA256, kích thước, thứ tự. Chỉ chạy `--apply` khi người dùng yêu cầu tạo task và dry-run đạt. Helper nhắm CVAT 2.83.0: không thay task cũ, tạo label theo JSON BP1, kiểm metadata và label, in job URL thật.
5. Task trùng, tạo dở, khác phiên bản hoặc API lỗi: kiểm trên UI/API, không xóa hay retry tạo trùng. CVAT khác 2.83.0 (ví dụ 2.74.1) thì kiểm API/XML trước, không ép nâng cấp hay reset.
6. Kiểm đủ 7 skeleton, 50 ID và SVG đúng hướng (0/14/30/42 nằm phía phải ảnh chính diện không mirror). Không tự gán bằng model.

Thành viên mở job, gán Shape thủ công, kiểm hai lượt, rồi Save.

## 5. Export, preview, bàn giao nhãn
1. Agent export CVAT for images 1.1 (XML hoặc ZIP chứa XML), kiểm frame/ID/state theo BP1.
2. Lưu vào revision mới dưới `output/S01`, `output/S02` của đúng folder riêng; tên gồm task, BP1, ngày hoặc revision; không ghi đè.
3. Tạo preview PNG để reviewer **xem trực tiếp trên Drive, không phải tải ZIP**, theo [DATA_HANDOFF — Preview](DATA_HANDOFF.md#preview-để-review-seed-và-gold-bp1). File máy đọc (XML/ZIP/JSON/CSV/manifest/checksum) để trong `technical/`.
4. Kiểm hash, link và quyền.
5. Trạng thái giữ `pending_review` cho tới khi reviewer độc lập quyết định. Chỉ upload nhãn khi quyền đã xác minh và gold tách khỏi tracker. Không đưa data/nhãn thật lên Git.

## 6. Code và nghiên cứu
Môi trường (chỉ khi cần code): Git, Node.js 22+, Python 3.11+; trong clone main riêng chạy `./scripts/setup.ps1 -Role <lead|geometry|hardcases|tracking|benchmark>`. Script không cài hệ thống; benchmark/tracking có thêm venv backend (pydantic, pytest). Agent hỏi người dùng trước khi cài bất cứ gì. Làm trên branch PLAN §1, trong scope của mình; test thật; chạy `python scripts/check_scope.py --layout`. Sau commit, chạy check scope với `--base origin/main`. Mở PR để Lead review; không push main, không tự merge. Ghi phương pháp, cấu hình, lệnh tái lập, kết quả hoặc blocker, giới hạn.

## 7. Báo cáo
Báo Zalo ngắn: task, số ảnh đã gán/đã kiểm/preview, BP1, đường dẫn output, PR, blocker (nếu có). Không cần báo cáo Word cho từng batch. Agent không tự gửi tin nhắn thay người dùng.

Nếu agent không có quyền terminal/local hoặc Drive: nêu đúng một thao tác người dùng cần làm, không tuyên bố đã tạo job hay đã upload. Không dùng script VF043 lịch sử để nhận batch.
