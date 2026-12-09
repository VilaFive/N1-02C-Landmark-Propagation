# Phân công và kế hoạch 21 ngày

Mục tiêu chung: MVP hoạt động trên CVAT và có số liệu thực. Mã VF chỉ để kiểm branch; không dùng làm tên công việc.

**Công việc hiện hành (09/12 tối, sau PR #72):** [Checkpoint Build Phase 09/12](CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành) là mốc điều phối mới nhất, tiếp nối [Sprint 08–10/12](EXPERIMENT_SPRINT_2026-12-08.md). Mục 6 dưới đây là kế hoạch lịch sử; không giao lại nhiệm vụ đã hoàn thành hoặc đang chạy.

## 1. Thành viên
| TV | Họ tên | MSSV | Vai trò kỹ thuật | GitHub username | Công việc chính | Branch làm việc |
|---|---|---|---|---|---|---|
| 1 | Phạm Hải | 2A202604047 | lead | PHai237 | Tích hợp CVAT và extension | lead/VF-048-integration |
| 2 | Phạm Văn Dương | 2A202603332 | geometry | pvd2201 | M3 kiểm tra hình học | geometry/VF-044-guideline-gold |
| 3 | Lê Trần Phi Hùng | 2A202603353 | hardcases | hung-1503 | M4 chất lượng ảnh và ca khó | hardcases/VF-045-case-taxonomy |
| 4 | Nguyễn Thanh Quang | 2A202603083 | tracking | ThanhQuangPK03714 | M0–M2 tracking | tracking/VF-046-optical-flow |
| 5 | Nguyễn Nhật Hạ | 2A202603325 | benchmark | hanguyen1406 | Đánh giá độc lập | benchmark/VF-047-eval-protocol |

Danh tính và quyền theo [AGENTS](../AGENTS.md#danh-tính-và-quyền); branch mới do Lead duyệt.

## 2. Batch đầu (giao 02/12) và folder nhận riêng
Hải: 01_seed; Dương: 02_gold_m2; Hùng: 03_gold_m3; Quang: 04_tracking; Hạ: 05_evaluation. 00_protocol chung, 06_report tổng hợp. Không chuyển gold sang tracking. [Mapping, revision và ACL](DATA_HANDOFF.md).

## 3. Kế hoạch và tài liệu từng người
| Giai đoạn | Đầu ra chung |
|---|---|
| Ngày 1–7 | Seed/gold, thuật toán nền, MVP CVAT và đối chứng DMD đầu |
| Ngày 8–14 | Thử M3/M4, chọn cấu hình tốt, khóa protocol và dữ liệu đánh giá |
| Ngày 15–21 | Kiểm tập độc lập, pilot gán tay vs tool, hoàn thiện demo/báo cáo |

Không ép số clip hoặc huấn luyện model. S01/S02 cùng session chỉ dev; mở rộng dữ liệu khi có quyền và thời gian.

## 4. Luồng thuật toán và thực nghiệm
M0 copy → M1 LK → M2 FB → M3 hình học → M4 xử lý ca khó. Giữ cải tiến có bằng chứng. M3/M4 không chặn MVP M0–M2. [Phương pháp](METHODOLOGY.md), [đánh giá](BENCHMARK.md).

## 5. Phạm vi và phối hợp
Scope theo `.github/scope.json`, branch trong bảng trên. Lead/Codex nối module, không viết thuật toán thay thành viên. Dương/Hùng tự port module TypeScript và test. Quang chỉ M0–M2. Hạ đánh giá độc lập. Hợp đồng dùng chung cần Lead duyệt; không tự sửa scope. Không chờ bàn giao writer lại nếu vẫn là người đang giữ worktree và công việc không đổi.

## 6. NHẬN VIỆC TIẾP — 03/12 sau audit tích hợp

> **LỊCH SỬ — superseded.** Kế hoạch ngày 03/12, không còn là phân công hiện hành. Không giao lại từ đây (ví dụ port M3/M4, nối approval/review cho annotator). Việc hiện hành: [Checkpoint 09/12](CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành).

Sau Mentor Duty 03/12: ưu tiên hoàn thành MVP và phép đo thật. Đây là kế hoạch nhóm, không phải yêu cầu mới đã xác nhận của mentor.

| Người | Việc ưu tiên | Đầu ra để nhận |
|---|---|---|
| Hải | Giải quyết batch local cho Quang; dùng Codex nối StepTracker + approval provider vào extension; test 5–10 frame liên tiếp trên CVAT local được phép | Demo thật seed→proposal→review; Start/Stop/reseed; không ghi đè hoặc tự lưu; ghi rõ nếu Apply chưa được phép |
| Dương | Hoàn thiện checker M3 TypeScript trong scope geometry; xử lý false alarm do noise/pose/biểu cảm | Module + test parity Python; cảnh báo theo ID/unknown, không sửa điểm; kết quả so với M2 khi đủ dữ liệu |
| Hùng | Hoàn thiện M4 quality/policy TypeScript trong scope hardcases; tập trung phát hiện ca khó và dừng/cảnh báo/reseed, chưa bắt buộc tự recovery | Module + test parity; bằng chứng false alarm/ca bỏ sót, thời gian; quản lý clip dev/held-out được phép |
| Quang | Runner PR46/47 đã merge; nhận batch local 04_tracking, dry-run S01/S02 rồi chạy M0–M2. Chỉ sửa lỗi nếu dry-run/thực nghiệm phát hiện | Prediction/config/lineage/timing đã freeze, proposed/lost; không đọc gold, không port M3/M4; output thật chỉ Drive |
| Hạ | Khi có thời gian trở lại: QC độc lập tám gold và chốt cách đo NME/coverage; thử evaluator trên prediction freeze | Bảng M0–M2 cùng mask/normalizer; chuẩn bị đo correction/time; nếu vẫn bận, Hải chỉ định reviewer độc lập thay thế |

Mỗi người tự kiểm thử, bàn giao PR đúng scope và một kết quả/giới hạn tái lập. Không ép chạy nhiều hướng cùng lúc. Dương/Hùng chỉ tích hợp vào sản phẩm sau khi module nghiệm thu; Codex không bật Apply khi thiếu quyền. Không tự duyệt gold/seed mình, không tune held-out. [Hợp đồng](CONTRACTS.md), [tích hợp](INTEGRATION.md), [MVP](PRODUCT_SPEC.md).

**Mốc tiếp theo (đề xuất cho báo cáo Chủ nhật 06/12):** chạy M0–M2 trên hai chuỗi dev; QC gold và bảng NME/coverage nếu đủ điều kiện; demo MVP hoặc nêu đúng phần còn chặn. Pilot đo gán tay vs tool chỉ khi workflow có thể dùng thật. Không lấy số synthetic thay số thực.

**Cập nhật Mentor Duty 06/12:** xem [góp ý mentor và hướng triển khai đề xuất](BUILD_PHASE.md#mentor-duty--06122026) về tăng gold, normalizer theo pose và công chỉnh sửa của annotator. Đây là đầu vào cho kế hoạch tiếp theo, chưa thay đổi phân công/scope hoặc protocol hiện hành; chờ Lead chốt trước khi giao việc mới.

## 7. Sprint 08–10/12 — ưu tiên hiện hành

Xem [Sprint thực nghiệm 08–10/12](EXPERIMENT_SPRINT_2026-12-08.md) cho lịch, gói nhiệm vụ Quang/Hùng/Codex, batch gold, pilot và acceptance criteria. Mục 6 giữ làm lịch sử; khi kế hoạch sprint được Lead merge và giao việc, mục 7 ưu tiên hơn mục 6. Branch mới và mở rộng phạm vi cần Lead xác nhận; không tự mở quyền hoặc thay baseline. Dương ưu tiên gold/pilot, Hạ phụ trách QC nếu thực hiện được, ghi đúng người review thực tế. Báo cáo 10/12 ưu tiên NME/coverage, correction/frame và time/sequence; Demo Day 17/12. Không dùng synthetic làm số liệu DMD.
