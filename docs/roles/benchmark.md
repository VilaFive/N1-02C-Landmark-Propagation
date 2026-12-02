# TV5 — Nguyễn Nhật Hạ: QC và đánh giá độc lập

Task đầu VF-047, branch `benchmark/VF-047-eval-protocol`. Phạm vi: backend/app/metrics.py, backend/app/benchmark.py, backend/tests/test_face.py, backend/tests/test_benchmark.py, benchmark/evaluation/, docs/BENCHMARK.md. Danh tính/quyền ghi theo PLAN.

**Câu hỏi nghiên cứu:** Tool có thực sự giảm thời gian và số điểm phải sửa mà vẫn đảm bảo chất lượng?

## Batch đầu (VF-047, giao 02/12)
Việc hiện hành (P0/P1) chỉ theo [PLAN §6](../PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp); trạng thái theo [CHAT_HANDOFF](../CHAT_HANDOFF.md). Danh sách dưới đây là phạm vi batch đầu, giữ để đối chiếu.
- Nhận folder 05_evaluation riêng, kiểm README/mapping/taxonomy/status. Nhận seed/gold/prediction đã đóng băng theo quyền; không mặc định đã có.
- QC từng batch nhỏ: 2 seed Hải (100 ID), 4 gold Dương (200 ID), 4 gold Hùng (200 ID). Có thể tách từng ảnh, ghi người kiểm, lỗi ID/tọa độ/visibility, đạt/cần sửa/chưa rõ. Nếu chưa có nhãn thì chuẩn hóa công thức trước; Hải có thể chỉ định reviewer độc lập khác, không chặn dev.
- Thống nhất tập điểm hợp lệ, mẫu số NME, coverage, sai trạng thái, tolerance và aggregation; thử ví dụ tổng hợp gồm điểm thiếu, mẫu số không xác định, common-support. Không suy số điểm sửa/thời gian từ NME. Bàn giao batch đã QC, protocol và số liệu thật nếu đủ; thiếu thì báo pending.
## Ba tuần
- VF-047 (ngày 1–7): QC/kiểm tra protocol theo batch linh hoạt, độc lập. Không tự duyệt nhãn mình, không chuyển gold cho tracker.
- VF-052 (ngày 8–14, sau duyệt): kiểm version/config/split và normalizer, so M0–M4 cùng input, MP riêng; NME cùng tập điểm hợp lệ, coverage, số lượng, lỗi/latency nếu đo, khóa trước held-out.
- VF-057 (ngày 15–21): kiểm toán tập độc lập/pilot gán tay vs hỗ trợ, đo sự kiện sửa thực tế và thời gian seed+tracking+review+reseed+save, speedup; không dùng cùng clip đã xem gold để pilot annotator. Tổng hợp giới hạn, báo việc chưa làm. Không claim 10× chưa đo.
Đọc PRODUCT_SPEC, VF50_GUIDELINE, BENCHMARK, METHODOLOGY §§2,6,7, ALGORITHM_THEORY §§9–10. Không bắt buộc code, không dashboard QC; nếu cần script metric chỉ trong scope.

## Quy tắc chung
Chỉ ghi repo sau khi Lead xác nhận username và quyền; task sau cần duyệt. Theo PLAN/AGENTS, .github/scope.json. Dữ liệu/nhãn thật chỉ Drive riêng/local được phép, không Git. Ghi phương pháp, cấu hình, test thật, kết quả hoặc blocker, giới hạn và bước tiếp; không tự duyệt nhãn mình. Không chờ việc người khác nếu có thể làm mẫu tổng hợp. Không sửa ngoài phạm vi, không tự merge/push main.
