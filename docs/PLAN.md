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
Hàng đợi hiện hành, không bắt đầu lại. Giữ nguyên role/task/branch/scope; chưa tự chuyển sang VF-049/050/051/052. Nhận việc bằng prompt chung trong [START_HERE](START_HERE.md). Shared contract mới phải có Lead duyệt. Prototype và test nghiệm thu C1–C4 (synthetic, tham khảo): [research/lead-handoff](../research/lead-handoff/README.md).

| Người | P0 — làm trước | P1 — tiếp theo |
|---|---|---|
| Hải/Codex VF-048 | Chốt contract với TV2/4/5 (state, biên, lineage, frame identity/revision). Sửa PR38 session nhận output thật, test stale/draft target và packaging trong scope. QC seed độc lập, chuyển reviewed_seed. | Điều phối offline runner, không viết lại LK; thay đổi ngoài scope tách approval. |
| Dương VF-044 | Review độc lập 2 seed Lead bằng PNG/technical, ghi decision theo ID/hash/revision, không sửa gốc; Reader nên gửi decision cho Lead qua Zalo hoặc output được phép. PR39 sửa README giới hạn, interface research nhận output tracker theo contract được duyệt. | Stress test noise 1–2px, eye scale ~100px, pitch/yaw, biểu cảm, lag cả mặt/môi/mí; báo FP/recall/unknown. Chỉ cảnh báo, chưa port M3 production; không tự duyệt gold mình. |
| Hùng VF-045 | Hoàn thành 4 gold BP1, PNG trực tiếp + technical revision, pending_review. CVAT 2.74.1 kiểm API/XML, không ép nâng cấp/reset. | Synthetic quality probes blur/exposure/occlusion, patch mismatch vẫn hợp hình học, first-loss/recovery, đề xuất stop/reseed/quality gating; không viết tracker. |
| Quang VF-046 | Bỏ nested VilaFive-Extension khỏi Git index, giữ thư mục local; cập nhật main, scope/CI, regression biên/partial loss/output, ablation backward-init/coarse/fallback; mở PR. | Đo scheduler theo hàng/pyramid optimization trước-sau cùng fixture/hardware; offline runner synthetic trong research/tracking, không giả draft reviewed. Sau Lead duyệt contract và seed, chạy M0–M2 trên 04, freeze config/prediction/lineage, chuyển evaluator qua Lead; không gold. |
| Hạ VF-047 | QC độc lập gold theo batch; nếu bận Lead chỉ định reviewer khác. Tái lập evaluator bằng backend/pydantic thật, sparse gold join và partial loss, khóa normalizer/eligible denominator. | NME/coverage/common support + success@BP1 ứng viên: lost eligible không thành công, state/visibility tách, ngoài phạm vi không tính; định nghĩa/test/Lead duyệt trước dùng. Chấm prediction freeze với gold reviewed. |

Mỗi người giao code/test tái lập trong scope, mở PR để Lead review kèm bằng chứng và giới hạn; data thật chỉ ở Drive riêng. Không đọc gold từ tracker. Không chờ người khác nếu có thể nghiên cứu synthetic.

**Bàn giao C1–C4 — ai đưa phần nào vào scope của mình.** Cơ chế, file và cách chạy ở [research/lead-handoff](../research/lead-handoff/README.md).

| Phần | Người | Đích (scope) | Nghiệm thu |
|---|---|---|---|
| Contract lineage (HumanSeed/DraftFrame/StepTracker/DraftStore) | Hải duyệt; Codex viết | `packages/qc-core/src/contracts/` | Lead duyệt `contract-proposal/lineage.ts` |
| Session nhận output tracker thật; một luật biên ảnh; packaging | Codex (VF-048) | `extension/` | acceptance I1, I4, I6 pass |
| contentHash + DraftStore + hiển thị proposal trên frame đích | Codex (VF-048, sau khi contract được duyệt) | `extension/` | I2, I3; L8, L9 pass |
| Validation nhận reference `proposed`, điểm biên chỉ mất riêng điểm đó; tắt backward-init mặc định | Quang (VF-046) | `packages/qc-core/src/tracking/` | I5 pass; generalization: số lỗi >5 px của M2 bằng 8 |
| Runner offline PNG → prediction + lineage | Quang (VF-046) | `research/tracking/` | chạy đủ 120 frame synthetic; từ chối seed pending |
| Chuyển XML → vf50 JSON (seed + gold) | Hạ (VF-047) | `benchmark/evaluation/` | `test_cvat_xml_to_vf50.py` |
| Evaluator: coverage, NME trên điểm hợp lệ, success@BP1, common support, theo offset | Hạ (VF-047); Lead duyệt định nghĩa | `backend/app/benchmark.py`, `docs/BENCHMARK.md` | `test_eval_v2.py` chuyển sang pytest |
| Validator nhận output tracker; ngưỡng theo nhiễu đo được; gating khi ngáp/quay đầu | Dương (VF-044 → VF-049) | `research/geometry/` | probe geometry: báo sai ≤5% ở khoảng cách mắt ≈100 px |

Mentor Duty tối 03/12: seed QC → M0–M2 offline → prediction đóng băng → evaluator độc lập với gold đã QC (nếu đủ). Nếu thiếu thì demo synthetic và nêu blocker. Không claim tracking trong CVAT hay tiết kiệm thời gian khi chưa đo.
