# VilaFive — phân công và kế hoạch 21 ngày

Phân công chính thức theo quyết định của Lead ngày 02/12/2026. Đây là nguồn duy nhất về người phụ trách, không tự suy diễn từ tên tài khoản hay tên branch. Lead đã xác nhận họ tên, MSSV, GitHub username, vai trò, task đầu và branch trong bảng dưới. MSSV chỉ dùng cho danh sách nội bộ repo private, không dùng xác thực hay đưa ra public/bản build. Không ghi email/token.

## 1. Thành viên
| TV | Họ tên | MSSV | Vai trò kỹ thuật | GitHub username | Task đầu | Branch làm việc |
|---|---|---|---|---|---|---|
| 1 | Phạm Hải | 2A202604047 | lead | PHai237 | VF-048 bước tiếp theo (PR30 đã xong bước 1) | lead/VF-048-integration |
| 2 | Phạm Văn Dương | 2A202603332 | geometry | pvd2201 | VF-044 | geometry/VF-044-guideline-gold |
| 3 | Lê Trần Phi Hùng | 2A202603353 | hardcases | hung-1503 | VF-045 | hardcases/VF-045-case-taxonomy |
| 4 | Nguyễn Thanh Quang | 2A202603083 | tracking | ThanhQuangPK03714 | VF-046 | tracking/VF-046-optical-flow |
| 5 | Nguyễn Nhật Hạ | 2A202603325 | benchmark | hanguyen1406 | VF-047 | benchmark/VF-047-eval-protocol |

Phân công, username, task đầu và branch đã được Lead xác nhận; chưa kiểm tra quyền tài khoản thực tế, chưa tạo GitHub issue hay cấp Drive. Không yêu cầu chọn lại role hoặc xin MSSV. Agent lấy username phiên GitHub đang đăng nhập (nếu có GitHub CLI: `gh api user --jq .login`; nếu có connector: dùng thông tin tài khoản xác thực tương ứng), so khớp không phân biệt hoa/thường với bảng. `git config user.name`, remote URL, tên branch và tên tác giả commit không chứng minh tài khoản. Nếu không xác minh được hoặc xung đột thì hỏi username một lần để hướng dẫn đúng role, chỉ đọc/nghiên cứu/data được phép, không ghi/push cho tới khi quyền được xác minh. Nếu khớp và có quyền, thực hiện task đầu khi người dùng yêu cầu; không tự chuyển task/branch, task tiếp theo cần Lead duyệt. Xem [hướng dẫn agent](START_HERE.md).

## 2. Việc trước tối 03/12 và folder nhận riêng
| Người | Nhận từ Drive (link chung, Limited access riêng) | Bàn giao đầu tiên |
|---|---|---|
| Hải | 01_seed | 2 frame đầu S01/S02, 100 điểm, QC độc lập; tiếp tục tích hợp |
| Dương | 02_gold_m2 | 4 gold (200 điểm), bảng quy tắc hình học, ví dụ đúng/sai tổng hợp |
| Hùng | 03_gold_m3 | 4 gold (200 điểm), tiếp quản danh mục clip, phân loại ca khó, ví dụ chất lượng ảnh |
| Quang | 04_tracking | Copy M0, LK M1, FB M2 nếu kịp, test dữ liệu tổng hợp, prediction khi có seed |
| Hạ | 05_evaluation | QC seed/gold theo batch nhỏ, thống nhất NME/coverage và kiểm thử công thức |

00_protocol chung; 06_report chỉ tổng hợp được phép. Folder cha Restricted có thể Viewer cả nhóm nếu 01–05 Limited access thật; nếu không dùng link riêng. Quang chỉ 04, không gold. [Bàn giao dữ liệu](DATA_HANDOFF.md). Kiểm tra số ảnh thực tế và quyền trước khi nhận; không mặc định upload xong hay nhãn đã duyệt. S01/S02 cùng session, chỉ dev. Không chờ đủ 10 clip mới nghiên cứu. Không buộc 200 video; 10 clip ứng viên là mục tiêu xem xét, không quota. Dương/Hùng gán thêm khi Hùng phân phối batch được phép, dựa vào thời gian gán thực tế, không dừng ở 4 ảnh. Chỉ người được phép nhận raw data. Gold ẩn khỏi Quang, evaluator kiểm tra độc lập. Nếu Hạ bận, Hải chỉ định người kiểm chéo không phải tác giả nhãn. Không bịa số liệu.

## 3. Kế hoạch và tài liệu từng người
| Người | Ngày 1–7 | Ngày 8–14 | Ngày 15–21 |
|---|---|---|---|
| Hải | Seed, pixel ảnh gốc, test hợp đồng | VF-048 tích hợp tracker, hủy/stale/reseed/apply | VF-053 kiểm thử, pilot và phát hành |
| [Dương](roles/geometry.md) | VF-044 gold, quy tắc và mẫu tổng hợp, ánh xạ MediaPipe | VF-049 bộ kiểm tra hình học, thử cảnh báo sai | VF-054 kiểm tra độc lập bản đã chốt |
| [Hùng](roles/hardcases.md) | VF-045 gold, danh mục và phân loại, chỉ số chất lượng ảnh | VF-050 phân tích mất dấu, thử xử lý ảnh, đề xuất khôi phục | VF-055 kiểm tra ca khó trên tập đã khóa |
| [Quang](roles/tracking.md) | VF-046 M0–M2, test, chạy browser-local | VF-051 kết hợp M3/M4, so sánh và chốt cấu hình | VF-056 kiểm thử hồi quy, bàn giao module |
| [Hạ](roles/benchmark.md) | VF-047 QC và công thức | VF-052 kiểm tra cấu hình, thử metric, chốt protocol | VF-057 audit pilot và báo cáo |

## 4. Luồng thuật toán và thực nghiệm
Đọc [METHODOLOGY](METHODOLOGY.md) và [ALGORITHM_THEORY](ALGORITHM_THEORY.md) theo role. M0 Copy → M1 LK → M2 kiểm tra thuận–ngược → M3 kiểm tra hình học (Dương) → M4 thích nghi/khôi phục (Hùng nghiên cứu chính sách, Quang triển khai). M0–M4 là mã phương pháp, không phải mã thành viên. MediaPipe tùy chọn; không bắt buộc train. Chỉ giữ cải tiến có bằng chứng; kết quả âm cũng có giá trị. Dương/Hùng làm nghiên cứu độc lập ngay, không chờ Quang; có thể dùng agent làm script trong phạm vi riêng. Hạ QC linh hoạt, không chặn phát triển. Mỗi người nộp phương pháp/công thức, giả định, cấu hình, test tái lập, ví dụ thất bại, kết quả thật hoặc blocker.
Ngày ~7 có đầu ra riêng từng người; ~14 khóa phiên bản/cấu hình/seed/split/normalizer/tolerance; ngày 15–21 kiểm thử độc lập và pilot gán tay vs hỗ trợ nếu sẵn. Không tinh chỉnh trên gold ẩn; lỗi sau khóa cần tập kiểm chứng độc lập mới. NME trên gold lấy mẫu khác pilot đo số điểm sửa/thời gian thực tế.

## 5. Phạm vi và phối hợp
Theo .github/scope.json, một người/agent ghi mỗi worktree. Không sửa chồng phần người khác, tự thêm dependency/hợp đồng chung, push main, force push, tự merge hoặc ghi extension-build. Lead duyệt PR; kiểm tra layout/scope và CI. Không đưa dữ liệu/nhãn thật, đường dẫn Drive riêng, credentials lên Git.
Codex độc quyền bước tích hợp VF-048 được Hải giao, không triển khai VF-046; Claude chỉ review UI read-only, chỉ sửa khi có task/worktree riêng và bàn giao writer. VF-043 (adapter) và VF-060 (UI) lịch sử đã merge PR25/24; VF-063 phân phối PR26; VF-048 bước 1 PR30. Phạm vi chi tiết [INTEGRATION](INTEGRATION.md), phương pháp [METHODOLOGY §8](METHODOLOGY.md#8-codex--claude-implementation-instructions). Không thay đổi scope/CI trong PR phân công này. CI kiểm đường dẫn/branch không thay thế phân quyền danh tính.

**VF50-BP1 (02/12):** bên giải phẫu người lái, 10 giữa hai khóe trong, 13 chóp mũi, môi ngoài cần 33/39 và ≥6/12, kính râm Outside hai mắt. Không trộn V1. Đọc VF50_GUIDELINE/START_HERE trước khi gán, mapping hay đánh giá.

## 6. NHẬN VIỆC TIẾP — 03/12 sau audit tích hợp
Lead yêu cầu cập nhật việc tiếp theo, không bắt đầu lại. Giữ nguyên role/task/branch/scope hiện tại; chưa tự chuyển VF-049/050/051/052. Agent xác minh tài khoản, kiểm git status/main/PR mới, đọc AGENTS và START_HERE. Nếu PR40 chưa merge, đọc mục này từ branch lead/VF-069-study-checkpoint-dec03; code vẫn trên branch của mình, không merge docs branch vào branch member. Một writer/worktree; shared contract mới phải có Lead duyệt. Prototype audit local của Claude là tham khảo; nếu chưa nhận được thì tự tái lập bằng synthetic trong scope, báo blocker.

| Người | P0 — làm trước | P1 — tiếp theo |
|---|---|---|
| Hải/Codex VF-048 | Chốt contract với TV2/4/5 (state, biên, lineage, frame identity/revision). Sửa PR38 session nhận output thật, test stale/draft target và packaging trong scope. QC seed độc lập, chuyển reviewed_seed. | Điều phối offline runner, không viết lại LK; thay đổi ngoài scope tách approval. |
| Dương VF-044 | Review độc lập 2 seed Lead bằng PNG/technical, ghi decision theo ID/hash/revision, không sửa gốc; Reader nên gửi decision cho Lead qua Zalo hoặc output được phép. PR39 sửa README giới hạn, interface research nhận output tracker theo contract được duyệt. | Stress test noise 1–2px, eye scale ~100px, pitch/yaw, biểu cảm, lag cả mặt/môi/mí; báo FP/recall/unknown. Chỉ cảnh báo, chưa port M3 production; không tự duyệt gold mình. |
| Hùng VF-045 | Hoàn thành 4 gold BP1, PNG trực tiếp + technical revision, pending_review. CVAT 2.74.1 kiểm API/XML, không ép nâng cấp/reset. | Synthetic quality probes blur/exposure/occlusion, patch mismatch vẫn hợp hình học, first-loss/recovery, đề xuất stop/reseed/quality gating; không viết tracker. |
| Quang VF-046 | Bỏ nested VilaFive-Extension khỏi Git index, giữ thư mục local; cập nhật main, scope/CI, regression biên/partial loss/output, ablation backward-init/coarse/fallback; mở PR. | Đo scheduler theo hàng/pyramid optimization trước-sau cùng fixture/hardware; offline runner synthetic trong research/tracking, không giả draft reviewed. Sau Lead duyệt contract và seed, chạy M0–M2 trên 04, freeze config/prediction/lineage, chuyển evaluator qua Lead; không gold. |
| Hạ VF-047 | QC độc lập gold theo batch; nếu bận Lead chỉ định reviewer khác. Tái lập evaluator bằng backend/pydantic thật, sparse gold join và partial loss, khóa normalizer/eligible denominator. | NME/coverage/common support + success@BP1 ứng viên: lost eligible không thành công, state/visibility tách, ngoài phạm vi không tính; định nghĩa/test/Lead duyệt trước dùng. Chấm prediction freeze với gold reviewed. |

Mỗi người giao code/test tái lập trong scope, PR Lead review và bằng chứng/giới hạn; data thật chỉ Drive riêng. Không đọc gold từ tracker. Không sửa chung contract/dependency/scope/CI khi chưa duyệt. Không chờ người khác nếu có thể nghiên cứu synthetic.
Audit báo 149/149 JS pass nhưng 9/9 acceptance xuyên module fail; PR38/39 request changes, PR39 chỉ research. C1–C4 prototype là tham khảo, không production; chưa có NME DMD/time/corrections. Mentor Duty tối 03/12: offline seed QC → M0–M2 → frozen prediction → evaluator độc lập với gold QC nếu đủ; nếu thiếu thì demo synthetic và nêu blocker. Không claim CVAT tracking hay speedup chưa đo.

**Một prompt chung:** Cập nhật main an toàn, đọc AGENTS.md, docs/START_HERE.md và docs/PLAN.md mục 6 (PR40/branch lead/VF-069-study-checkpoint-dec03 nếu chưa merge). Xác minh tài khoản, tiếp tục P0/P1 đúng role, không làm lại phần đã xong. Drive riêng Lead đã cấp. Làm/test đúng scope, báo blocker, commit/PR để Lead review; không push main.
