# VilaFive — phân công và kế hoạch 21 ngày

Phân công chính thức theo quyết định của Lead ngày 02/12/2026. Đây là **nguồn duy nhất** về người phụ trách và việc hiện hành (§6); không suy diễn từ tên tài khoản hay tên branch. MSSV chỉ dùng cho danh sách nội bộ repo private, không dùng xác thực hay đưa ra public/bản build. Không ghi email/token. Cách nhận việc: [START_HERE](START_HERE.md); trạng thái: [CHAT_HANDOFF](CHAT_HANDOFF.md).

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
| [Dương](roles/geometry.md) | VF-044 gold, quy tắc và mẫu tổng hợp, ánh xạ MediaPipe | VF-049 bộ kiểm tra hình học, thử cảnh báo sai | VF-054 kiểm tra độc lập bản đã chốt |
| [Hùng](roles/hardcases.md) | VF-045 gold, danh mục và phân loại, chỉ số chất lượng ảnh | VF-050 phân tích mất dấu, thử xử lý ảnh, đề xuất khôi phục | VF-055 kiểm tra ca khó trên tập đã khóa |
| [Quang](roles/tracking.md) | VF-046 M0–M2, test, chạy browser-local | VF-051 kết hợp M3/M4, so sánh và chốt cấu hình | VF-056 kiểm thử hồi quy, bàn giao module |
| [Hạ](roles/benchmark.md) | VF-047 QC và công thức | VF-052 kiểm tra cấu hình, thử metric, chốt protocol | VF-057 audit pilot và báo cáo |

## 4. Luồng thuật toán và thực nghiệm
Đọc [METHODOLOGY](METHODOLOGY.md) và [ALGORITHM_THEORY](ALGORITHM_THEORY.md) theo role. M0 Copy → M1 LK → M2 kiểm tra thuận–ngược → M3 kiểm tra hình học (Dương) → M4 thích nghi/khôi phục (Hùng nghiên cứu chính sách, Quang triển khai). M0–M4 là mã phương pháp, không phải mã thành viên. MediaPipe tùy chọn; không bắt buộc train. Chỉ giữ cải tiến có bằng chứng; kết quả âm cũng có giá trị. Dương/Hùng làm nghiên cứu độc lập ngay, không chờ Quang; có thể dùng agent làm script trong phạm vi riêng. Hạ QC linh hoạt, không chặn phát triển. Mỗi người nộp phương pháp/công thức, giả định, cấu hình, test tái lập, ví dụ thất bại, kết quả thật hoặc blocker.
Ngày ~7 có đầu ra riêng từng người; ~14 khóa phiên bản/cấu hình/seed/split/normalizer/tolerance; ngày 15–21 kiểm thử độc lập và pilot gán tay vs hỗ trợ nếu sẵn. Không tinh chỉnh trên gold ẩn; lỗi sau khóa cần tập kiểm chứng độc lập mới. NME trên gold lấy mẫu khác pilot đo số điểm sửa/thời gian thực tế.

## 5. Phạm vi và phối hợp
Đường dẫn được phép theo `.github/scope.json`. Quy tắc writer, dependency, contract, main và extension-build theo [AGENTS](../AGENTS.md#thực-thi-và-bàn-giao). Codex độc quyền bước VF-048 được Hải giao, không triển khai VF-046. Claude chỉ review, trừ task riêng có worktree riêng (ví dụ VF-069: dọn tài liệu và bàn giao). Lịch sử đã merge: VF-060 UI (PR24), VF-043 adapter (PR25), VF-063 phân phối (PR26), VF-048 bước 1 (PR30). Phạm vi tích hợp: [INTEGRATION](INTEGRATION.md); hướng dẫn Codex/Claude: [METHODOLOGY §8](METHODOLOGY.md#8-hướng-dẫn-triển-khai-codex-và-claude).

## 6. NHẬN VIỆC TIẾP — 03/12 sau audit tích hợp

Hàng đợi cập nhật sau báo cáo Codex ngày 03/12 (để Lead giao việc khi thành viên trở lại). Giữ nguyên role/task/branch/scope tại §1; chưa chuyển sang VF-049/050/051/052. Nhận việc bằng prompt chung trong [START_HERE](START_HERE.md). Kiểm checkpoint và GitHub live trước khi làm. Đọc tài liệu tại PR41 nếu chưa merge; không merge branch tài liệu vào branch member. P0 là ưu tiên, P1 có thể thực hiện song song nếu không xung đột và đủ quyền. Không bắt đầu lại phần đã hoàn thành.

**Contract C1 đã được Lead duyệt về phạm vi ngày 03/12.** Nguồn implementation: PR38 head `b43f307c20a5d198823a0739fc4f598a184d5162`, `packages/qc-core/src/contracts/lineage.ts` và `docs/CONTRACTS.md` tại ref đó cho tới khi merge main. Giữ PairwiseTracker cũ tương thích; StepTracker nhận seed hoặc draft đúng state; root human approval không giả mạo. Biên pixel 0 ≤ x < width, 0 ≤ y < height; seed sai tọa độ báo QC, prediction hữu hạn ngoài biên lost/null/unknown riêng điểm, không clamp; lỗi cấu trúc/identity/buffer/quyền từ chối input. Không sửa shared contract ngoài quyết định đã duyệt. Gói Claude là prototype lịch sử, không thay nguồn này.

| Người | P0 — việc ưu tiên | P1 — đầu ra tiếp theo |
|---|---|---|
| Hải/Codex VF-048 | Checkpoint PR38 đã hoàn thành theo báo cáo và CI head; Lead duyệt/merge theo thứ tự ở CHAT_HANDOFF. Chốt review hai seed với reviewer độc lập, chuyển reviewed_seed đúng revision/hash vào 04. | Sau khi Quang có StepTracker đạt test, nối tracker/approval provider vào entry trong phạm vi VF-048, chạy acceptance và browser test trên gói thật bằng synthetic; chưa bật Apply/ghi nhãn nếu chưa có nghiệm thu và quyền. Không làm thuật toán thay Quang. Renderer preview local nếu còn chưa commit: sau PR41, bảo toàn worktree và đưa riêng vào PR đúng scope, không chép đè tài liệu. |
| Dương VF-044 | Review hai seed Lead bằng original/annotated/face + technical; đọc đủ 50 ID/state mỗi seed theo BP1. Ghi reviewer, revision/hash, ID/evidence, reviewed hoặc needs_correction; quyền Reader nên gửi decision cho Lead qua Zalo/kênh được phép. Không sửa gốc, không tự duyệt 4 gold mình. PR39 sửa README giới hạn và adapter nghiên cứu nhận output StepTracker (đọc contract PR38). | Thực nghiệm noise 1/1.5/2 px, eye scale ~100/130 px, pitch/yaw, ngáp/chớp mắt, lag mặt/môi/mí; đo FP/recall/precision/unknown, giữ fixture kiểm thử độc lập. Đề xuất gating/threshold và lý giải trade-off. Mục tiêu giảm false alarm (ví dụ ≤5%) chỉ là giả thuyết nghiên cứu, không gate ép đạt; báo cả kết quả âm. Chưa port M3 production. |
| Hùng VF-045 | Tiếp tục 4 gold BP1 chưa xong; CVAT 2.74.1 kiểm API/XML, không nâng cấp/reset hay tạo job trùng; export PNG trực tiếp + technical theo revision và pending_review. **Nhận ngay job nghiên cứu mới trong cùng VF-045, không đợi gán xong.** | Viết prototype `research/hardcases/` đánh giá patch/ROI theo blur (variance Laplacian), contrast/exposure/clipping, texture/gradient conditioning, photometric residual/ambiguity; tạo synthetic cases blur, tối/sáng, che khuất, texture lặp, landmark trễ nhưng shape hợp lệ. So sánh tín hiệu đơn lẻ/kết hợp; đo false alarm, missed detection, first-loss/recovery và chi phí nếu đo được. Trả bảng điều kiện → continue/cảnh báo/stop/reseed, lý do và giới hạn; không suy visibility, không tự sửa điểm, không triển khai M4 thay Quang. Code/test/README, PR đúng scope. Không cần dữ liệu bổ sung để bắt đầu. |
| Quang VF-046 | Bỏ nested VilaFive-Extension khỏi Git index (giữ local); sửa scope, cập nhật main an toàn. Triển khai StepTracker/validator theo contract PR38, nhận proposed/lost không relabel, giữ humanSeed, configHash/algorithm và reasons theo faceId:semanticId; seed QC, prediction per-point loss. Test I5 và I4 phiên bản đã chốt, identity/adjacency/cancellation/loss, giữ PairwiseTracker cũ. | Offline runner trong research/tracking: 120 frame synthetic liên tục, không shim draft thành seed, từ chối pending_review/gap/hash sai, lưu prediction + lineage. Ablation backward-init/coarse/fallback và đo scheduler/pyramid trước-sau cùng fixture/hardware; 8 gross errors là mốc đối chứng, không ép M2 phải đúng 8, báo coverage/tail/cost. Khi seed đã reviewed và quyền xác minh, chạy S01/S02 04, freeze prediction/config, gửi Lead; không đọc gold. Mở PR VF-046 sau scope/test. |
| Hạ VF-047 | **Tạm hoãn việc bắt buộc ở checkpoint này theo Lead (bận).** Không chặn Quang hoặc Codex vì Hạ chưa làm evaluator. | Khi Lead giao lại và có thời gian: ưu tiên việc nhẹ độc lập, đọc protocol, kiểm một batch gold/prediction đã freeze hoặc phản biện định nghĩa metric bằng ví dụ nhỏ; chưa giao port evaluator, deadline hay task mới. Vẫn là owner benchmark khi trở lại, không chuyển trách nhiệm vĩnh viễn. |

### Bàn giao và dependency

- Codex giữ sole writer VF-048. Quang giữ tracking; thử merge các ref trong worktree tạm, không sửa contract/extension để chữa I5. Nếu PR38 chưa merge, đọc contract đúng ref; khi cần build chung dùng merge thử tạm, không đưa file ngoài scope vào PR Quang. Sau merge PR38 thì cập nhật main và test lại.
- Dương độc lập review seed Lead; Lead có thể QC gold Dương/Hùng nếu có quyền và không phải tác giả nhãn, hoặc chỉ định reviewer khác. Không tự duyệt, không bỏ QC vì Hạ bận. Dương chưa cần hoàn thiện gold người khác.
- Lead có thể chạy prototype C3/C4 synthetic độc lập để học/demo và chuẩn bị offline, không thay code benchmark của Hạ. Nếu cần đánh giá thật khi Hạ vắng, Lead chỉ định người đánh giá độc lập có quyền, xác minh gold reviewed, khóa protocol/normalizer/eligible set trước và báo kết quả exploratory nếu protocol chưa duyệt. Không dùng gold để tuning tracker; success@BP1 vẫn là ứng viên (lost eligible không thành công, tách state/visibility), chưa phải metric đã chốt.
- Prototype và test tái lập: [research/lead-handoff](../research/lead-handoff/README.md). I1×4, I2, I3, I6 đã pass theo báo cáo Codex; I4 cũ là yêu cầu khác quyết định Lead, giữ lịch sử và dùng regression seed QC/prediction loss; I5 cần Quang. Không sửa test để che lỗi.
- Mỗi người giao code/test tái lập, config/version, kết quả/giới hạn và PR đúng scope; raw data/annotation/prediction thật chỉ Drive riêng. Không push main, không auto-merge.

Mentor Duty tối 03/12: module/PoC synthetic có bằng chứng; nếu seed QC và runner đủ thì demo offline S01/S02, chỉ báo metric khi đủ gold QC/protocol. Chưa có production tracking, NME DMD hay time/correction savings. Không ép M3/M4 hoặc bịa số.
