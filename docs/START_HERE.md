# Bắt đầu làm việc — VilaFive N1-02C

## 1. Giới thiệu theo thành viên (read-only)
Khi hỏi tóm tắt repo, đọc README, PLAN roster và git status/branch/log. Nếu chưa biết GitHub username thì hỏi một câu; đối chiếu roster/issue được Lead xác nhận. Git config, tên branch và tự khai không chứng minh quyền. Không hỏi MSSV/token. Nếu chưa giao, giới thiệu các role còn trống, hỏi nguyện vọng; không tự nhận task hoặc sửa code. Nếu đã giao, đọc toàn bộ role card riêng và phần DESIGN/CONTRACTS liên quan; kiểm tra code/test để phân biệt có sẵn, mock, chưa làm.
Giải thích bằng tiếng Việt: đề tài N1-02C, nhiệm vụ của người đó, input/output, công việc 3 tuần, nghiệm thu, bước đầu và fallback. Không kể danh sách repo hỗ trợ, công cụ token hay lịch sử Lead nếu không được hỏi.

## 2. Prompt giới thiệu
```text
Đọc AGENTS.md, docs/START_HERE.md và docs/PRODUCT_SPEC.md. Xác định phần việc của tôi theo GitHub username và phân công của Lead. Nếu chưa biết username thì hỏi; nếu chưa phân công thì giải thích các phần còn trống và hỏi nguyện vọng. Đọc kỹ role card của tôi, giải thích đề tài N1-02C, công việc 3 tuần, sản phẩm bàn giao, tiêu chí kiểm tra, việc đầu tiên và cách tiếp tục nếu bị chặn. Phân biệt đã có, mock và chưa làm. Không tóm tắt toàn repo hay kể công cụ hỗ trợ. Chỉ giới thiệu, chưa sửa code.
```

## 3. Khi bắt đầu / resume
Build Phase 03/12: đọc BUILD_PHASE.md và DATA_PROTOCOL.md để biết việc đầu tiên, link DMD, seed/gold và tiêu chí bàn giao. S01/S02 đã duyệt dev, data/ lưu local; dừng tải thêm. Bắt đầu song song trên fixture được phép, không chờ 10 clip.
Đọc AGENTS, PRODUCT_SPEC, VF50_GUIDELINE (nếu liên quan landmark/adapter/metrics), TRACKING_RESEARCH (nếu tracking/mapping/preprocess), AGENT_POLICY, role card, PLAN task, CONTRACTS/DESIGN liên quan và scope.json. Chạy git status --short --branch, git branch --show-current, git log -1 --oneline; xác nhận assignment, branch, scope, checkpoint, test. Không tự checkout/reset hay sửa phần người khác. Một writer mỗi worktree. VF-043 và VF-060 đã merge. VF-048 checkpoint 1 đã merge PR #30; Codex độc quyền checkpoint tích hợp tiếp theo khi Lead giao, đọc INTEGRATION.md và UI_SPEC.md; Claude chỉ review UI read-only nếu chưa có task mới; người 2–5 chờ Lead xác nhận task/handle. Agent đổi phiên đọc issue/PR và diff, không cần kể lại lịch sử.
Lean mặc định: một checkpoint, tìm symbol/diff trước, test nhỏ rồi test đầy đủ trước PR, không quét lại repo, không subagent/cài tool mặc định. Sau hai lần sửa cùng cách không hiệu quả, đổi giả thuyết hoặc báo blocker và fallback trong task. Guided tùy chọn: giải thích 2–4 câu mục tiêu/input/output trước, cách chạy và dấu hiệu đúng/sai sau. Hỏi khi thiếu quyền, guideline, contract hoặc quyết định lớn. Không tự nhận VF task mới.
Prompt thực thi: "Tiếp tục task được giao theo role card và Lean (thêm Guided nếu cần). Xác minh branch/scope, làm checkpoint chưa xong, chạy test thật, báo giới hạn và bước tiếp theo."

## 4. Setup và bàn giao
Git, Node 22, Python 3.11+. Từ root Windows `./scripts/setup.ps1 -Role <role>` với lead/geometry/hardcases/tracking/benchmark. Xem README nếu dùng OS khác. OpenCV/model deps chưa chọn, không tự tải. Người làm nhãn/QC không bắt buộc cài code; dùng công cụ được phép. Người 5 nhận batch linh hoạt, không chặn dev. Extension CVAT-first; local/mock để dev, không chuyển job, không web/backend server/GPU bắt buộc. Node chỉ build extension. Layout check sau stage; scope check sau commit. Không push main, tự merge, lưu dữ liệu trường hay credentials. Ghi SHA, test, blocker và next checkpoint vào issue/PR. CHAT_HANDOFF chỉ dành cho Lead; optional tools và REFERENCES đọc khi cần.

## 5. Dùng extension đã build (không cần lập trình)
Xem INSTALL_EXTENSION.md: VF-063 đã publish extension-build, clone branch một lần, Load unpacked, Git Pull → Reload → refresh CVAT. Không cần ZIP, Node/Python hoặc script cập nhật. ZIP chỉ fallback. GitHub code/docs; Drive riêng đã tạo theo DATA_HANDOFF (chỉ truy cập đúng batch được cấp quyền). Không đưa data thật lên Git. Bản hiện tại tích hợp V + adapter local có điều kiện, chưa tracking/apply.

## 6. Nhận data và phân tích việc ngay (02/12)
Sau khi xác minh handle/role/task từ roster hoặc issue, đọc đầy đủ role card riêng và DATA_HANDOFF. Agent phải nói rõ seed là nhãn tay frame đầu, gold là đáp án độc lập, LK không train model. Bốn ảnh M2/M3 chỉ là batch đầu; giải thích cả việc nghiên cứu song song và nghiệm thu, không đợi M4. Khi thành viên yêu cầu bắt đầu, tự kiểm tra link Drive riêng do Lead gửi nếu có connector và quyền; đọc README.vi.md (có thể là Google Docs), mapping.csv, taxonomy_vf50.json, annotation_status.csv; đối chiếu input, output, số frame, thứ tự, trạng thái và file thiếu. Không mặc định upload đã xong. Không đọc gold nếu là tracking. Chỉ xử lý dữ liệu thật trong môi trường được phép, không gửi ảnh/nhãn vào Git hoặc dịch vụ AI chưa được phép. Nếu không có connector, tải batch bằng tài khoản đã cấp quyền rồi cung cấp đường dẫn local ngoài Git; agent hướng dẫn thao tác cụ thể. Nếu không mở được Drive thì báo lỗi thật, tiếp tục synthetic hoặc protocol trong phạm vi, không xin quyền công khai/credentials. Không tự share, xóa hoặc sửa file Drive; chỉ ghi output khi người dùng yêu cầu và được phép.

Prompt nhận việc (dùng chung, kèm link riêng Lead gửi):
```text
Đọc AGENTS.md, docs/START_HERE.md, xác minh GitHub username và task/role Lead giao theo PLAN hoặc issue. Đọc role card của tôi và DATA_HANDOFF. Link Drive riêng tôi gửi ở đây là batch của tôi. Nếu có quyền/connector, kiểm tra folder và đọc README, mapping, taxonomy, status để phân tích việc; nếu không, hướng dẫn tôi tải về local và làm phần không phụ thuộc data trước. Nói bằng tiếng Việt tôi nhận gì, làm gì hôm nay, làm gì tiếp theo, thuật toán/công cụ phù hợp, đầu ra, test và tiêu chí hoàn thành. Không đọc batch người khác, tự nhận task, sửa code hoặc upload khi chưa được tôi yêu cầu. Khi tôi yêu cầu thực hiện, chỉ làm task/branch/scope được giao.
```
