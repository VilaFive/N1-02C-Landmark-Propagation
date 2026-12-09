# TV4 — Nguyễn Thanh Quang: Thuật toán tracking M0–M2

Branch làm việc `tracking/VF-046-optical-flow`. Phạm vi: packages/qc-core/src/tracking/, packages/qc-core/tests/tracking/, backend/app/tracking/, backend/tests/tracking/, research/tracking/. Danh tính/quyền ghi theo PLAN.

**Câu hỏi nghiên cứu:** Làm sao lan truyền 50 landmark từ seed người gán, giảm drift/mất dấu, giữ đúng ID và chạy trên trình duyệt?

## Batch đầu (giao 02/12)
Việc hiện hành: [Checkpoint 09/12, mục "Cập nhật tối"](../CHECKPOINT_2026-12-09.md#cập-nhật-tối-0912--sau-pr-72-hiện-hành) và [CHAT_HANDOFF](../CHAT_HANDOFF.md). Của vai này: Chuẩn bị chạy freeze R02 theo runner khi đủ gate (preflight 15/15 theo báo cáo; chưa có freeze); không đọc gold; QALT V2/V3/FB/coarse scratch ngoài MVP/Demo. [PLAN §6](../PLAN.md) là kế hoạch lịch sử 03/12, không giao lại. Không giao lại quy trình reviewer hai tài khoản cho annotator. Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu (lịch sử).
- Nhận folder 04_tracking riêng, kiểm README/mapping/taxonomy/status; S01 gốc 3900–4019, S02 690–809, mỗi chuỗi 120 frame liên tiếp. Seed đã duyệt nhận từ Hải. Không truy cập gold/evaluation.
- M0 Copy (giữ tọa độ seed), M1 Lucas–Kanade tháp ảnh, M2 kiểm tra thuận–ngược nếu kịp. Không train model. Thiếu seed/ảnh thì làm mẫu chuyển động tổng hợp ngay. Python/OpenCV PoC chấp nhận cho milestone, sản phẩm cuối browser-local.
- Hiểu phương trình LK, least squares, điều kiện texture, pyramid, FB error; thử dịch chuyển đã biết, không chuyển động, mất texture, biên, điểm mất dấu. Giữ ID, tọa độ gốc, trạng thái lost/null, không suy visibility. Không dùng ngưỡng thử nghiệm làm guideline.
- Bàn giao code/test, cấu hình/phiên bản, prediction gốc theo frame/status và thời gian xử lý nếu đã đo. Tối đa 11.900 ID/method, không tuyên bố coverage khi chưa đo. Prediction thật ở Drive riêng, đóng băng rồi gửi evaluator.
## Ba tuần
- ngày 1–7: đọc PairwiseTracker, duyệt dependency/license/CSP với Hải, triển khai browser-local, kiểm M0/M1/M2 cùng seed/stride/config để tách tác dụng FB; cancellation, lỗi buffer/ID, finite/bounds, stale guard. Không tự tải weights.
- ngày 8–14, sau duyệt: bảo trì M0–M2, hỗ trợ interface tracker theo yêu cầu Lead, giữ draft lineage. Dương sở hữu M3, Hùng sở hữu M4 quality/policy, Lead/Codex kết nối; không port module thay họ. MediaPipe model-only/prior/hybrid chỉ là phương án nghiên cứu tùy chọn, phân công riêng khi Lead duyệt mapping/license/runtime; không tự lấy model làm gold, không chuyển sang mặt khác. Mất dấu chưa giải quyết thì cảnh báo/reseed người dùng, không bịa điểm. Báo CPU/RAM/latency thật.
- ngày 15–21: khóa cấu hình, regression, bàn giao module/browser runner tái lập; không chỉnh bằng gold ẩn. Nếu không có dữ liệu thật chỉ báo synthetic.
Đọc VF50_GUIDELINE, CONTRACTS, TRACKING_RESEARCH, METHODOLOGY §§2,3,5–7, ALGORITHM_THEORY §§2–5,8–10 (R1–R4/R6/R9). Repo tham khảo của Quang chỉ đọc, không copy nếu chưa có quyền/license. Hải/Codex làm adapter/UI/integration, không sửa chung hoặc tự thêm server/deps.

## Quy tắc chung
Chỉ ghi repo sau khi Lead xác nhận username và quyền; task sau cần duyệt. Theo PLAN/AGENTS, .github/scope.json. Dữ liệu/nhãn thật chỉ Drive riêng/local được phép, không Git. Ghi phương pháp, cấu hình, test thật, kết quả hoặc blocker, giới hạn và bước tiếp; không tự duyệt nhãn mình. Không chờ việc người khác nếu có thể làm mẫu tổng hợp. Không sửa ngoài phạm vi, không tự merge/push main.
