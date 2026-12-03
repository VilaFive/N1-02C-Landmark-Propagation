# VilaFive — phân công và kế hoạch 21 ngày

Phân công chính thức theo quyết định của Lead ngày 02/12/2026, điều chỉnh quyền sở hữu module ngày 03/12. Đây là **nguồn duy nhất** về người phụ trách và việc hiện hành (§6); không suy diễn từ tên tài khoản hay tên branch. MSSV chỉ dùng cho danh sách nội bộ repo private, không dùng xác thực hay đưa ra public/bản build. Không ghi email/token. Cách nhận việc: [START_HERE](START_HERE.md); trạng thái: [CHAT_HANDOFF](CHAT_HANDOFF.md).

## 1. Thành viên
| TV | Họ tên | MSSV | Vai trò kỹ thuật | GitHub username | Task đầu | Branch làm việc |
|---|---|---|---|---|---|---|
| 1 | Phạm Hải | 2A202604047 | lead | PHai237 | VF-048 bước tiếp theo (PR30 đã xong bước 1) | lead/VF-048-integration |
| 2 | Phạm Văn Dương | 2A202603332 | geometry | pvd2201 | VF-044 | geometry/VF-044-guideline-gold |
| 3 | Lê Trần Phi Hùng | 2A202603353 | hardcases | hung-1503 | VF-045 | hardcases/VF-045-case-taxonomy |
| 4 | Nguyễn Thanh Quang | 2A202603083 | tracking | ThanhQuangPK03714 | VF-046 | tracking/VF-046-optical-flow |
| 5 | Nguyễn Nhật Hạ | 2A202603325 | benchmark | hanguyen1406 | VF-047 | benchmark/VF-047-eval-protocol |

Username, vai trò, task đầu và branch đã được Lead xác nhận. Xác minh tài khoản theo [AGENTS](../AGENTS.md#danh-tính-và-quyền); không yêu cầu chọn lại role hoặc xin MSSV. Task/VF ID tiếp theo cần Lead duyệt trước khi chuyển branch.

## 2. Batch đầu (giao 02/12) và folder nhận riêng
| Người | Nhận từ Drive (link chung, Limited access riêng) | Bàn giao đầu tiên |
|---|---|---|
| Hải | 01_seed | 2 frame đầu S01/S02, 100 điểm, QC độc lập; tiếp tục tích hợp |
| Dương | 02_gold_m2 | 4 gold (200 điểm), bảng quy tắc hình học, ví dụ đúng/sai tổng hợp |
| Hùng | 03_gold_m3 | 4 gold (200 điểm), tiếp quản danh mục clip, phân loại ca khó, ví dụ chất lượng ảnh |
| Quang | 04_tracking | Copy M0, LK M1, FB M2 nếu kịp, test dữ liệu tổng hợp, prediction khi có seed |
| Hạ | 05_evaluation | QC seed/gold theo batch nhỏ, thống nhất NME/coverage và kiểm thử công thức |

00_protocol chung; 06_report chỉ chứa tổng hợp được phép. Quang chỉ dùng 04, không gold. Quyền, frame gốc và cấu trúc revision: [DATA_HANDOFF](DATA_HANDOFF.md); tiến độ từng batch: CHAT_HANDOFF. S01/S02 cùng session, chỉ dùng cho dev. 10 clip ứng viên là mục tiêu xem xét, không phải quota; không buộc 200 video. Dương/Hùng gán thêm khi Hùng phân phối batch được phép, dựa vào thời gian gán thực tế, không dừng ở 4 ảnh. Nếu Hạ bận, Hải chỉ định người kiểm chéo không phải tác giả nhãn.

## 3. Kế hoạch và tài liệu từng người
| Người | Ngày 1–7 | Ngày 8–14 | Ngày 15–21 |
|---|---|---|---|
| Hải | Seed, pixel ảnh gốc, test hợp đồng | VF-048 tích hợp tracker, hủy/stale/reseed/apply | VF-053 kiểm thử, pilot và phát hành |
| [Dương](roles/geometry.md) | VF-044 gold, quy tắc và mẫu tổng hợp, ánh xạ MediaPipe | VF-049 M3 TypeScript, thử cảnh báo sai | VF-054 kiểm tra độc lập bản đã chốt |
| [Hùng](roles/hardcases.md) | VF-045 gold, danh mục và phân loại, chỉ số chất lượng ảnh | VF-050 M4 quality/policy TypeScript, thử xử lý ảnh | VF-055 kiểm tra ca khó trên tập đã khóa |
| [Quang](roles/tracking.md) | VF-046 M0–M2, test, chạy browser-local | VF-051 bảo trì M0–M2, hỗ trợ interface tracker | VF-056 kiểm thử hồi quy, bàn giao module |
| [Hạ](roles/benchmark.md) | VF-047 QC và công thức | VF-052 kiểm tra cấu hình, thử metric, chốt protocol | VF-057 audit pilot và báo cáo |

## 4. Luồng thuật toán và thực nghiệm
Đọc [METHODOLOGY](METHODOLOGY.md) và [ALGORITHM_THEORY](ALGORITHM_THEORY.md) theo role. M0 Copy → M1 LK → M2 kiểm tra thuận–ngược → M3 kiểm tra hình học (Dương) → M4 thích nghi/khôi phục (Hùng sở hữu module quality/policy); Dương sở hữu M3 từ nghiên cứu đến TypeScript/test; Lead/Codex kết nối các module. Quang chỉ sửa phần LK/FB core cần thiết theo yêu cầu interface đã duyệt. M0–M4 là mã phương pháp, không phải mã thành viên. MediaPipe tùy chọn; không bắt buộc train. Chỉ giữ cải tiến có bằng chứng; kết quả âm cũng có giá trị. Dương/Hùng làm nghiên cứu độc lập ngay, không chờ Quang; có thể dùng agent làm script trong phạm vi riêng. Hạ QC linh hoạt, không chặn phát triển. Mỗi người nộp phương pháp/công thức, giả định, cấu hình, test tái lập, ví dụ thất bại, kết quả thật hoặc blocker.
Ngày ~7 có đầu ra riêng từng người; ~14 khóa phiên bản/cấu hình/seed/split/normalizer/tolerance; ngày 15–21 kiểm thử độc lập và pilot gán tay vs hỗ trợ nếu sẵn. Không tinh chỉnh trên gold ẩn; lỗi sau khóa cần tập kiểm chứng độc lập mới. NME trên gold lấy mẫu khác pilot đo số điểm sửa/thời gian thực tế.

## 5. Phạm vi và phối hợp
Đường dẫn được phép theo `.github/scope.json`. Quy tắc writer, dependency, contract, main và extension-build theo [AGENTS](../AGENTS.md#thực-thi-và-bàn-giao). Codex độc quyền bước VF-048 được Hải giao, không triển khai VF-046. Claude chỉ review, trừ task riêng có worktree riêng (ví dụ VF-069: dọn tài liệu và bàn giao). Lịch sử đã merge: VF-060 UI (PR24), VF-043 adapter (PR25), VF-063 phân phối (PR26), VF-048 bước 1 (PR30). Phạm vi tích hợp: [INTEGRATION](INTEGRATION.md); hướng dẫn Codex/Claude: [METHODOLOGY §8](METHODOLOGY.md#8-hướng-dẫn-triển-khai-codex-và-claude).

## 6. NHẬN VIỆC TIẾP — 03/12 sau audit tích hợp

Hàng đợi cập nhật sau báo cáo Codex ngày 03/12 (để Lead giao việc khi thành viên trở lại). Giữ nguyên role/task/branch tại §1; scope hardcases được mở rộng riêng cho module của Hùng; chưa chuyển sang VF-049/050/051/052. Nhận việc bằng prompt chung trong [START_HERE](START_HERE.md). Kiểm checkpoint và GitHub live trước khi làm. Đọc tài liệu tại PR41 nếu chưa merge; không merge branch tài liệu vào branch member. P0 là ưu tiên, P1 có thể thực hiện song song nếu không xung đột và đủ quyền. Không bắt đầu lại phần đã hoàn thành.

**Contract C1 đã được Lead duyệt về phạm vi ngày 03/12.** Nguồn implementation: PR38 head `b43f307c20a5d198823a0739fc4f598a184d5162`, `packages/qc-core/src/contracts/lineage.ts` và `docs/CONTRACTS.md` tại ref đó cho tới khi merge main. Giữ PairwiseTracker cũ tương thích; StepTracker nhận seed hoặc draft đúng state; root human approval không giả mạo. Biên pixel 0 ≤ x < width, 0 ≤ y < height; seed sai tọa độ báo QC, prediction hữu hạn ngoài biên lost/null/unknown riêng điểm, không clamp; lỗi cấu trúc/identity/buffer/quyền từ chối input. Không sửa shared contract ngoài quyết định đã duyệt. Gói Claude là prototype lịch sử, không thay nguồn này.

| Người | P0 — việc ưu tiên | P1 — đầu ra tiếp theo |
|---|---|---|
| Hải/Codex VF-048 | PR38 đã merge; reviewed seed đã bàn giao theo báo cáo Lead/Codex. Review PR42 và tích hợp M0–M2 sau nghiệm thu. | Sở hữu orchestration kết nối M3/M4 sau khi module riêng được duyệt; giữ quyền, lineage, cancellation, draft, browser acceptance; chưa bật Apply khi chưa nghiệm thu. Không viết thay thuật toán thành viên. |
| Dương VF-044 | Đã review độc lập hai seed, kết luận reviewed; PR39 đã merge. Hoàn thiện giới hạn và stress test geometry (noise 1/1.5/2 px, eye scale 100/130 px, yaw/pitch, ngáp/chớp mắt, lag mặt/môi/mí). | Sở hữu M3: chuyển checker sang TypeScript trong scope geometry, test parity Python, input/output theo contract được Lead duyệt, cảnh báo/lý do/unknown; không sửa điểm/state. Báo FP/recall/precision/unknown, không ép ngưỡng. Không tự duyệt gold. Không sửa tracker/UI. |
| Hùng VF-045 | 4 gold đã upload pending_review; PR43 prototype Python đã merge. Hoàn thiện phân tích false alarm do ánh sáng, giới hạn fixture, quản lý taxonomy/dữ liệu. | Sở hữu M4 quality/policy TypeScript trong packages/qc-core/src/hardcases/ và tests/hardcases/: blur, exposure, texture, residual/ambiguity; output evidence và continue/warn/stop/reseed, giới hạn retry. Test parity Python, synthetic held-out, không tự phục hồi điểm mất dấu hoặc suy visibility. Nếu cần sửa LK/FB core, đề xuất interface cho Quang/Lead; không sửa tracker/UI. |
| Quang VF-046 | PR42 đã mở, StepTracker và runner 120 frame synthetic theo báo cáo; xử lý nhận xét review, giảm báo cáo JSON sinh tự động cồng kềnh. Chạy M0–M2 offline S01/S02 từ reviewed seed khi xác minh quyền/hash/mapping; freeze prediction/config/lineage, báo proposed/lost và timing, không đọc gold. | Chỉ bảo trì M0–M2, regression và tối ưu core nếu có bằng chứng. Không giao M3/M4, evaluator, extension hoặc port Python của TV2/TV3 cho Quang. Hỗ trợ interface tracker khi Lead yêu cầu; không mở rộng thuật toán hôm nay. |
| Hạ VF-047 | **Tạm hoãn việc bắt buộc ở checkpoint này theo Lead (bận).** Không chặn Quang hoặc Codex vì Hạ chưa làm evaluator. | Khi Lead giao lại và có thời gian: ưu tiên việc nhẹ độc lập, đọc protocol, kiểm một batch gold/prediction đã freeze hoặc phản biện định nghĩa metric bằng ví dụ nhỏ; chưa giao port evaluator, deadline hay task mới. Vẫn là owner benchmark khi trở lại, không chuyển trách nhiệm vĩnh viễn. |

### Bàn giao và dependency

- Codex giữ sole writer VF-048. Quang giữ tracking M0–M2; Dương và Hùng sở hữu module riêng, Lead/Codex sở hữu kết nối module tại lớp tích hợp, không sửa code của thành viên. Shared contract cần Lead duyệt trước; không thêm dependency, không mở quyền gold hoặc bật recovery tự động chưa nghiệm thu. TypeScript module/test riêng có thể chuẩn bị trong VF-044/045; kích hoạt M3/M4 chỉ sau review và acceptance, không ép hoàn thành hôm nay. Thử merge các ref trong worktree tạm, không sửa contract/extension để chữa I5. Nếu PR38 chưa merge, đọc contract đúng ref; khi cần build chung dùng merge thử tạm, không đưa file ngoài scope vào PR Quang. Sau merge PR38 thì cập nhật main và test lại.
- Dương độc lập review seed Lead; Lead có thể QC gold Dương/Hùng nếu có quyền và không phải tác giả nhãn, hoặc chỉ định reviewer khác. Không tự duyệt, không bỏ QC vì Hạ bận. Dương chưa cần hoàn thiện gold người khác.
- Lead có thể chạy prototype C3/C4 synthetic độc lập để học/demo và chuẩn bị offline, không thay code benchmark của Hạ. Nếu cần đánh giá thật khi Hạ vắng, Lead chỉ định người đánh giá độc lập có quyền, xác minh gold reviewed, khóa protocol/normalizer/eligible set trước và báo kết quả exploratory nếu protocol chưa duyệt. Không dùng gold để tuning tracker; success@BP1 vẫn là ứng viên (lost eligible không thành công, tách state/visibility), chưa phải metric đã chốt.
- Prototype và test tái lập: [research/lead-handoff](../research/lead-handoff/README.md). I1×4, I2, I3, I6 đã pass theo báo cáo Codex; I4 cũ là yêu cầu khác quyết định Lead, giữ lịch sử và dùng regression seed QC/prediction loss; I5 cần nghiệm thu lại với StepTracker thật PR42; không coi test fixture là nghiệm thu xuyên module. Không sửa test để che lỗi.
- Mỗi người giao code/test tái lập, config/version, kết quả/giới hạn và PR đúng scope; raw data/annotation/prediction thật chỉ Drive riêng. Không push main, không auto-merge.

Mentor Duty tối 03/12: module/PoC synthetic có bằng chứng; nếu seed QC và runner đủ thì demo offline S01/S02, chỉ báo metric khi đủ gold QC/protocol. Chưa có production tracking, NME DMD hay time/correction savings. Không ép M3/M4 hoặc bịa số.
