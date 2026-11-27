# CHAT_HANDOFF — tiếp tục dự án VilaFive ở chat mới

Last reviewed: 2026-11-28 (Asia/Bangkok). Đây là bản bàn giao cho trợ lý hội thoại của Lead, không phải nhiệm vụ tự động dành cho coding agent. Trạng thái dưới đây là snapshot, không thay thế việc đọc repo hiện tại. Cập nhật file này khi chốt quyết định lớn hoặc chuẩn bị chuyển chat; không tạo thêm nhiều bản tóm tắt rải rác.

## 0. Prompt mở chat mới
```text
Tiếp tục dự án VilaFive N2-04B của tôi: https://github.com/VilaFive/N2-04B-Landmark-Pose-QC
Hãy dùng kết nối GitHub để đọc docs/CHAT_HANDOFF.md trên main trước, rồi đối chiếu README, DESIGN, PLAN, CONTRACTS, AGENTS và các PR/CI mới nhất liên quan. Báo ngắn tình trạng thật, việc đang làm và bước tiếp theo. Đừng bắt tôi kể lại lịch sử, đừng tự đổi hướng dự án hoặc làm thay phần thành viên khác.
```
Repo private. Nếu chat mới không có kết nối GitHub hoặc quyền đọc, báo rõ; yêu cầu người dùng cung cấp file cần thiết, không giả vờ đã đọc. Chỉ đọc tài liệu/module liên quan câu hỏi sau lần khởi động. Đừng đọc lại toàn bộ repo mỗi câu chat.

## 1. Người dùng muốn trợ lý làm gì
- Trao đổi bằng tiếng Việt, trực tiếp, ngắn gọn, kỹ thuật rõ ràng. Giải thích đủ để Lead hiểu và tự quyết, tránh giao diện nhiều chữ, câu hỏi lặp hoặc hướng dẫn chung chung.
- Vai trò dự kiến của người dùng: Lead kỹ thuật và user tester. Dùng ChatGPT để bàn thiết kế, kiểm tra repo/PR/CI, viết đặc tả/prompt và hỗ trợ sửa code qua GitHub khi được giao; dùng Codex, Claude Code, Gemini/Antigravity trong IDE để triển khai. Không tự nhận là agent chạy nền hoặc tự hứa làm sau.
- Máy cá nhân Windows/PowerShell, WSL Ubuntu, GPU MX450 2GB; ưu tiên CPU/browser nhẹ, không bắt mở Docker/CVAT local nếu không cần.
- Đọc code thật, kiểm tra diff và test thật; phân biệt dự kiến, prototype, chức năng đã code, đã test, đã merge. Không bịa số liệu. Khi lỗi CI, đọc log đúng job và sửa nguyên nhân, không tắt check để che lỗi.
- Thay đổi qua branch + PR có scope, không push thẳng main/force push/auto merge. Giữ lịch sử và công sức nhóm. Nếu người dùng chỉ đang hỏi ý kiến, không tự mở rộng sang triển khai lớn.

## 2. Đề tài và sản phẩm đã thống nhất
N2-04B: QC landmark khuôn mặt và khớp người. Đề tài yêu cầu kiểm tra đủ điểm, đảo trái/phải, hình học bất thường (tỉ lệ khoảng cách), điểm bị che thiếu visibility. Dữ liệu đề tài WFLW và COCO Keypoints. Hai chỉ số chính baseline → pilot: số vòng bị trả lại và NME trước/sau khi dùng tool.
- Sản phẩm chính là extension hỗ trợ annotator ngay trong CVAT Online; workbench React/FastAPI hiện có chỉ dùng cho benchmark ngoại tuyến với dữ liệu công khai/được phép.
- CVAT Online không được export/import dữ liệu theo ràng buộc người dùng nêu. Không lách quyền, thu token, truyền ảnh/annotation ra ngoài hoặc lưu phản hồi nhạy cảm. Phải xác minh chính sách và API/version trước tích hợp thực tế. Chỉ có mock/local hợp lệ nếu chưa được phép. Không chạy backend/GPU/Docker bắt buộc cho extension.
- Giao diện: một icon V nổi kéo được, số cảnh báo; vòng tròn vàng rỗng quanh điểm nghi ngờ, theo pan/zoom, không chặn chuột. Popover chỉ mở khi cần. Tự nhận profile, đọc đủ object/frame, tự QC sau thao tác ổn định, không reload, không đòi bấm Read/Run liên tục. Không hiện 0 nếu chưa đọc đủ hoặc không hỗ trợ. Tối giản chữ và nút; không có nút chết.
- Dismiss một cảnh báo theo fingerprint của dữ liệu liên quan; sửa điểm liên quan thì recheck, sửa điểm không liên quan không làm cảnh báo đã bỏ qua bật lại. Optional lý do phản hồi; reviewer xác minh trước khi cải tiến rule/model. Không tự học trực tiếp trên dữ liệu Online; phiên bản benchmark phải đóng băng.
- Gợi ý vị trí/vùng hợp lý khi chọn cảnh báo, tách detector khỏi proposer. Người dùng tự kéo điểm bằng CVAT; không ép kéo đúng vị trí tool gợi ý để tắt lỗi. Khi thiếu bằng chứng, không bịa tọa độ. Apply một click là mở rộng chỉ khi được phép và hỗ trợ Undo native; không auto-save, không đổi visibility tự động.
- Mục tiêu hiệu năng chưa đo: p95 core QC <20 ms/frame trên máy yếu, không thêm request mỗi lần sửa điểm, debounce 250–400 ms sau thao tác, loại stale result, cache giới hạn, cleanup listener. Không gọi các mục tiêu này là benchmark thực tế.

## 3. Guideline và schema
Hai guideline người dùng đã upload trong chat cũ: Face_Landmark50_Annotation_Guideline_V1(4).docx và HumanPose17_Annotation_Guideline_V1(4).docx. Bản gốc không đưa lên GitHub; nếu cần chi tiết ngoài DESIGN.md thì phải xin lại file, không tự đoán.
- VF-50: 7 skeleton, ID 0–49: longmaytrai 0–4, longmayphai 5–9, songmui 10–13, mattrai 14–21, matphai 22–29, moingoai 30–41, moitrong 42–49. Trái/phải theo mặt trên ảnh. Mắt nhắm và miệng đóng có cặp điểm trùng hợp lệ. Môi trong nằm trong môi ngoài. Contour kín chạy theo chiều kim đồng hồ bắt đầu từ trái nhất.
- HumanPose-17: person, ID 1–17, R số chẵn, L số lẻ theo phía ảnh (không giải phẫu). Hai khớp Visible không trùng. Người lái ngồi trong cabin; đừng áp tỷ lệ đứng thẳng máy móc.
- Visible nhìn trực tiếp; Occluded che nhưng nội suy được; Outside ngoài ảnh hoặc không còn căn cứ. Hidden chỉ là hiển thị. Outside không dùng tọa độ. ±5px visible, ±20px occluded chỉ đo khi có tham chiếu đáng tin, không ép theo dự đoán. Không suy luận actual occlusion chỉ từ tọa độ.
- Ngưỡng VF-50: lông mày 3/5, mắt 4/8, mũi 2/4, môi ngoài 6/12, môi trong 4/8. Dưới ngưỡng vẫn có thể gán đủ nếu đủ bằng chứng, nếu không Outside cả skeleton.
- WFLW-98 và COCO-17 là profile riêng; COCO theo giải phẫu, WFLW không có visibility từng điểm. Không nhầm semantic ID với runtime shape ID. Frame trống có thể đúng nếu không có người lái/mặt.
Chi tiết chuẩn tại DESIGN.md và CONTRACTS.md; không lặp hoặc sửa guideline theo suy đoán.

## 4. Nhóm 5 người và cách làm
5 người, 5 agent, làm việc song song 21 ngày (kế hoạch tương đối, không phải lịch chính thức). Không ép cùng thuật toán. Một repo, mỗi người clone riêng; nhiều agent trên một máy dùng worktree riêng. Một writer/task/branch. Chỉ thống nhất contract, quyền dữ liệu, guideline và acceptance. Không chờ module người khác: typed mocks và unit tests riêng; merge PR nhỏ thường xuyên, integration preview ở checkpoint, không merge preview có code chưa review vào main.
| Role | Task khởi đầu | Công việc |
|---|---|---|
| lead | VF-006 | CVAT adapter, đọc đủ objects, event/revision/viewport, runtime, integration/performance; kiêm user tester UI |
| face | VF-002 | VF-50/WFLW QC, gợi ý, optional model research |
| pose | VF-003 | HumanPose-17/COCO QC, gợi ý, optional model research |
| extension | VF-004 | Icon V, overlay, popover, dismiss/feedback/suggestion UI |
| benchmark | VF-005 | Dataset, independent gold, NME, review rounds, offline workbench |
Người làm Face/Pose có thể tự chọn rule-based/ML/pretrained/fine-tune và thử nghiệm trong research/face hoặc research/pose; không bắt train neural network từ đầu, không bắt GPU runtime. Giữ fallback nhẹ. Data có thể bận nhiều trong tuần: chia nhỏ công việc async, chuẩn bị split/harness và GT sớm, đánh giá khi có candidate; không chờ thụ động. Gold độc lập, train/dev/test tách theo ảnh và subject/sequence khi có, không lấy prediction làm gold. Lead test UI như user ở worktree riêng và gửi feedback để UI owner tự sửa.
- Username GitHub của 4 thành viên chưa có; chưa phân công chính thức. Không cần MSSV. Lead dự kiến PHai237, cần xác nhận role mapping. Scope hiện chỉ theo branch/path, lead wildcard không phải quyền cho phép tùy tiện. Cần bổ sung identity/task mapping, CODEOWNERS, branch protection và kiểm tra thực tế. Không khóa file local tuyệt đối bằng file markdown.
- Tài liệu canonical: AGENTS.md; docs/START_HERE.md (prompt cho coding agent); docs/roles/<role>.md; docs/PLAN.md; .github/scope.json.
- Branch dự kiến: lead/VF-006-cvat-adapter, face/VF-002-face-rules, pose/VF-003-pose-rules, extension/VF-004-ui, benchmark/VF-005-data. Chưa tạo chính thức tại snapshot này.

## 5. Trạng thái repo đã kiểm tra
Repository: VilaFive/N2-04B-Landmark-Pose-QC (private), default main.
Main quan sát được trước PR bàn giao: 9c34f17d4db73523686a7fcf826155f7f3201fdc.
- PR #3/#4: offline workbench WFLW TXT, COCO JSON, normalized points, QC/NME, review edit/undo/export và batch paired NME; CI #4 đã pass. Chưa có benchmark thực tế. Offline Python QC cũ cần parity với core mới nếu dùng cùng benchmark.
- PR #5/#6: thiết kế CVAT-first và advisory suggestions/feedback đã merge.
- PR #7: dọn repo và scope CI, đã merge. PR #8: shared TS contracts, 4 taxonomy, mock read-only adapter, injectable UI RuleModule, MV3 popup synthetic, scaffold face/pose trả unavailable, 5 role cards và research paths, đã merge. Đây chưa phải extension live, chưa có school QC hoàn chỉnh.
- PR #9: sửa lỗi job 140679028012 (checkout xóa credentials, Bearer fetch thất bại); đã merge. Main dùng persist-credentials true, git fetch với checkout-managed read-only token, không execute PR head ở pull_request_target. Không suy ra scope CI đã pass nếu chưa đọc run cụ thể.
- PR #10: startup prompt trong docs/START_HERE.md và README, đã merge.
- PR #11: bỏ một tham chiếu đề tài cũ trong AGENTS.md; đang mở khi kiểm tra, QC checks success. Phần GitHub About vẫn có mô tả lỗi thời; connector hiện không sửa metadata repo được. Lead tự sửa About → Description thành: N2-04B — Facial Landmark & Human Pose QC Assistant | VilaFive Team | VinUni AI in Action, Cohort 5A. Giữ lịch sử Git/branch cũ, không rewrite. Không cần xóa ignore model weights.
- Chưa xác minh: quyền CVAT Online, đọc annotation unsaved, viewport thực tế, độ chính xác QC/suggestion, latency/RAM, reviewer rounds/NME, branch protection và tên thành viên.
- Build scaffold: Node 22, npm install, npm test ở root. dist/ load unpacked chỉ là mock không host permission. Backend Python 3.11+ pytest, frontend npm run build. Xem README. Kiểm tra lệnh thực tế trước khi tuyên bố pass.

## 6. Việc tiếp theo (đọc live repo trước)
1. Xác nhận PR #11 và PR bàn giao đã merge, About sửa đúng; kiểm tra PR/CI mới phát sinh.
2. Khi người dùng gửi bốn GitHub usernames và role, xác nhận quyền repo, tạo ownership/task mapping, scope identity checks và CODEOWNERS bằng PR Lead. Chỉ cấu hình branch protection khi có quyền và xác nhận phù hợp; không giả định connector hỗ trợ. Kiểm thử trường hợp đúng/sai vai trò, tự đổi branch Lead, hỗ trợ chéo được duyệt.
3. Tạo/kiểm tra năm branch nhiệm vụ từ main đã cập nhật, hướng dẫn nhóm mở đúng branch đọc START_HERE.md. Không tạo trùng branch hoặc ghi đè thay đổi người khác.
4. Lead VF-006: xác minh khả năng tích hợp được phép trên CVAT Online; phát triển mapping/lifecycle bằng fixture, không cần Docker lúc này. Các thành viên tự làm module song song.
5. Khi UI có preview, Lead dùng như annotator và gửi bug/feedback; không tự sửa UI. Khi các module đủ, integration tests và benchmark thật trên dữ liệu được phép.

## 7. Quy tắc cập nhật handoff
Khi chuẩn bị sang chat mới, đọc main/PR/CI trước rồi cập nhật đúng file này qua PR Lead. Chỉ ghi quyết định mới, trạng thái đã xác minh, blocker, next task, SHA hoặc PR link cần thiết; chuyển chi tiết kỹ thuật vào tài liệu canonical thay vì nhân bản. Không lưu private data, credentials, raw guideline, thông tin sinh viên hoặc toàn bộ lịch sử hội thoại. Nếu tài liệu này mâu thuẫn code/main hoặc chỉ dẫn mới của người dùng, xác minh và báo rõ; không xem snapshot cũ là chân lý.

## 8. VF-023 — agent tooling / repository hygiene
Lead requested optional context tools and a clean repo before team clones. Keep native root discovery entrypoints (short AGENTS.md; thin CLAUDE/GEMINI/Copilot), detailed policy in docs/AGENT_POLICY.md, role references in docs/REFERENCES.md, tool instructions in docs/AGENT_TOOLING.md. RTK first optional CLI; Graphify code-only offline opt-in with ignored local index; Context7 only generic public docs queries. No auto-install, hooks, MCP, vendoring, shared generated graphs, or external private data. Layout gate extends scope check and existing unit-test CI; validate PR/main CI before calling it active. No actual tool install/token savings measured. VF-023 is a Lead maintenance change, not permission to modify other members' modules. Identity/task mapping and branch protection still pending.

## 9. VF-024 — detailed execution playbook
VF-023 PR #13 merged; main 6185b2efb51b885c80eb43e51c7dd806233af6b7, QC checks run 46054153634 success, PR scope/QC success. VF-024 adds seven evidence-based checkpoints per role (35 total), acceptance matrices, independent fallbacks, human demos, Lean default and optional Guided mode, and focused references (Superpowers/Agent Skills ideas only, Chrome samples, Playwright, fast-check, beginner web lessons). No extra dependency, new role, task ID, algorithm requirement or actual feature implementation; dates are relative and adjusted to available hours. Freeze and independent held-out rules unchanged. New task IDs require human assignment; no cross-role edits. Validate VF-024 PR/CI before treating it as merged. Next: obtain four GitHub handles/role choices, verify access, identity ownership and main protection, create task branches/issues and assign first checkpoint. Original school guideline files remain outside Git; seek authorized access/clarifications for uncertain cases.

Member onboarding refinement in same VF-024 PR: generic repo-summary/first-contact requests route to read-only role briefing via AGENTS.md and START_HERE sections 1–2. Resolve GitHub username against canonical Lead-owned PLAN roster/approved issue; no MSSV or credentials. All roster entries currently unassigned; ask preference among available roles but never self-assign or edit before confirmed task/branch. Explain project, own role, 3-week deliverables, acceptance, first checkpoint and fallback in plain Vietnamese; do not enumerate supporting tools/repos or other members' implementation unless asked. Separate intro prompt from execution prompt. Tomorrow fill roster after human assignment, then enforce identity in CI and protect main; this onboarding is not actual access control.

## 10. VF-025 — setup and Lead kickoff
PR #14 merged at main 3c55d0b5f0f28ae17c625cb46c7da3c5fea338ee (QC run 46055112290 success) before its onboarding follow-up commit 647c3b4d819b62f04a48df759733a513d0ba8e1c was included. VF-025 restores that follow-up on current main and adds scripts/setup.ps1, README/START_HERE setup commands. GitHub authenticated handle verified PHai237 with admin permission; Lead confirms desire to start VF-006, roster now records lead only, others remain unassigned. First task branch is planned from updated main after setup PR review/merge. No live CVAT access or adapter implementation claimed. Setup role defaults to core; benchmark/all additionally installs local backend venv and frontend. No system installs or optional agent tools, no transitive locks yet, Windows script not independently executed here. Check VF-025 PR and CI before treating changes as merged. Lead may start permission/capability research and synthetic fixtures independent of teammates; no Online data read without approval.
