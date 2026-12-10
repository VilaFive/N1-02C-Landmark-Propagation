# VF-046 R02 — Báo cáo nghiên cứu dữ liệu thực

**Bản:** Công bố giới hạn
**Cập nhật:** 09/12/2026
**Phụ trách:** TV4 Tracking
**Trạng thái:** `AWAITING_LEAD_ACCEPTANCE`; `INDEPENDENT_EVALUATION_PENDING`

## Tóm tắt điều hành

Lượt R02 được thực thi theo phê duyệt Lead trên gói tracking được bàn giao. Artifact lưu riêng ghi nhận preflight, prediction freeze và kiểm tra toàn vẹn đã hoàn tất. Quang trực tiếp xác minh hash S05/M0 trên máy chứa artifact bằng PowerShell và đối chiếu khớp inventory; Codex không tự tính lại hash artifact. Phụ lục đính chính private lưu checksum đúng và phạm vi bằng chứng. Do quyền công bố aggregate R02 chưa được xác nhận, bản GitHub này không chứa bảng sequence/method, số coverage/runtime khác, frame mapping, seed identity hoặc prediction. Bản đầy đủ và các freeze được giữ trong vùng bàn giao private để Lead nghiệm thu.

R02 chưa phải đánh giá accuracy: chưa tính NME, PCK hoặc gold coverage, và evaluator độc lập chưa nhận package. Coverage của đề xuất, khi được công bố trong một kênh được phép, phải được hiểu là tỷ lệ slot có đầu ra trên slot danh nghĩa, không phải độ chính xác. Không có thay đổi cấu hình mặc định M1/M2.

## Vai trò và mục tiêu

TV4 Tracking phụ trách M0–M2 trong phạm vi module Tracking. Mục tiêu VF-046 là tạo đề xuất landmark qua frame liên tiếp, giữ semantic ID và lineage, để người có quyền kiểm tra và sửa bằng workflow native. Đề xuất của máy là bản nháp; `lost`/`null`/`unknown` không được biến thành tọa độ hoặc visibility suy đoán. Native label đã được review luôn có ưu tiên.

## Phạm vi, dữ liệu và protocol

S05 trong R02 được phân loại là nhóm đánh giá riêng, evaluation-only, no-tune và được báo cáo riêng theo split đã khóa. Phân loại này không khẳng định độc lập subject/session. Nhóm đánh giá khóa không được dùng để tune. Bản công khai này không ghi mapping, frame index, seed, nội dung ảnh, định danh nguồn hoặc số đo theo split.

Thực thi dùng source/runtime identity và cấu hình M0/M1/M2 đã được đóng băng. Không chạy lại Tracking, build runtime, tải lại dữ liệu, đổi config, chạy candidate mới hoặc đọc gold để viết báo cáo này. Đánh giá locked không được dùng để chọn ngưỡng hay thay đổi thuật toán.

## Phương pháp

### M0 — Copy baseline

M0 sao chép tọa độ seed sang frame đích, tạo đối chứng không mô hình hóa chuyển động. Phương pháp nhanh và có thể đề xuất cho nhiều slot, nhưng không theo chuyển động của đối tượng. Tỷ lệ đề xuất cao không chứng minh tọa độ đúng.

### M1 — Pyramidal Lucas–Kanade

M1 ước lượng optical flow giữa hai frame liên tiếp. Brightness constancy giả định cường độ của patch cục bộ ít thay đổi khi patch di chuyển. Lucas–Kanade giả định pixel trong cửa sổ nhỏ chia sẻ cùng chuyển động và giải bình phương tối thiểu cho vector dịch chuyển. Kim tự tháp ảnh tìm chuyển động ở mức thô rồi tinh chỉnh ở các mức mịn hơn.

Phương pháp có thể từ chối patch thiếu cấu trúc hoặc nghiệm không ổn định. Blur, occlusion, thay đổi sáng mạnh, texture lặp, biến dạng phi cứng và chuyển động lớn có thể phá vỡ giả định cục bộ. Sai số định vị có thể tích lũy qua nhiều bước; mức pyramid lớn hơn không bảo đảm độ chính xác cao hơn.

### M2 — Forward–Backward Validation

M2 thêm theo dõi thuận và ngược. Sai số giữa vị trí ban đầu và vị trí sau khi đi-về được dùng làm tín hiệu nhất quán; ambiguity rejection của cấu hình cũng có thể loại kết quả mơ hồ. Proposal bị loại được ghi là lost. Điều này không chứng minh điểm bị che khuất và không tự phục hồi landmark.

Forward–backward consistency là phép kiểm tra tính nhất quán của đường đi, không phải xác nhận ngữ nghĩa. Texture lặp có thể tạo kết quả nhất quán nhưng vẫn sai về semantic location. Nếu cấu hình bật đồng thời kiểm tra xuôi–ngược và ambiguity rejection, chênh lệch giữa M1/M2 không thể được quy hoàn toàn cho một trong hai cơ chế.

Các mô tả ở đây bám theo source đóng băng và effective config. Candidate nghiên cứu ngoại tuyến không được mô tả như tính năng đã bật trong R02.

## Thực thi và tính toàn vẹn

Artifact private ghi nhận danh tính source/runtime/config, kiểm tra input, preflight, freeze, lineage và checksum. Chi tiết số lượt, proposed/lost, coverage, runtime, per-freeze hash và ZIP inventory không đưa vào repository trước khi xác nhận quyền công bố.

Prediction ZIP đã được upload lên folder Drive do Lead chỉ định và tải lại để xác minh SHA-256. Gói vẫn chờ Lead acceptance trước khi chuyển evaluator; independent evaluation còn pending. Không đưa vào Git ảnh, gold, seed, prediction, AccessReceipt, dữ liệu theo frame, raw logs/timing, local path, token hoặc credentials. Đính chính hash không sửa ZIP, manifest, config, seed hoặc prediction freeze.

## Phân tích và giới hạn

- Proposal coverage mô tả mức độ có đầu ra; nó không đo độ chính xác, NME hay PCK.
- Không kết luận một method chính xác hơn chỉ từ coverage hoặc số lost. Cần gold độc lập, normalizer và aggregation protocol đã khóa.
- Tập đánh giá khóa không được dùng để tune.
- S05 được báo cáo evaluation-only, no-tune và riêng theo split đã khóa; báo cáo này không khẳng định subject/session independence.
- Nguyên nhân mất điểm chưa được xác minh. Giả thuyết liên quan tới seed ban đầu hoặc từng loại lỗi chỉ được kết luận sau khi Lead xác nhận quyền phân tích lineage/review tương ứng.
- Runtime của tracker không phải thời gian thao tác annotator, thời gian sửa, hay mức tiết kiệm thời gian.
- Chưa có NME/PCK/gold coverage R02; không tuyên bố độ chính xác hoặc evaluator acceptance.

## Lịch sử nghiên cứu liên quan

Các kết quả nghiên cứu trước được giữ tại artifact nguồn và không viết lại trong báo cáo R02:

- P0 là baseline phát triển; P1 khảo sát tái sử dụng pyramid để giảm chi phí runtime.
- P2 thực hiện ablation; các khác biệt cấu hình và giới hạn protocol được giữ trong hồ sơ lịch sử.
- Q1–Q8 bổ sung traceability, validation, runtime profiling, memory analysis, manifest-driven execution và fault injection.
- Motion Prior, Adaptive Reference V1/V2/V3, affine photometric normalization, Conditional Photometric V2, Forward–Backward refinement và Coarse Scratch Reuse đều được giữ như nghiên cứu riêng; chỉ candidate vượt gate đã đăng ký mới có thể được đề xuất tiếp.
- Kết quả tổng hợp/synthetic không được gộp với R02 hoặc trình bày như accuracy trên dữ liệu thật. Kết quả âm tính và giới hạn vẫn được bảo toàn.

Nguồn tham khảo: [hướng dẫn thuật toán](TRACKING_ALGORITHM_GUIDE.md), [hỏi đáp bảo vệ](TRACKING_DEFENSE_QA.md), [ma trận traceability Q1–Q8](Q1_Q8_REQUIREMENT_TRACEABILITY_MATRIX.csv), [báo cáo sprint](VILAFIVE_TRACKING_SPRINT_FINAL_REPORT.md), [bàn giao đánh giá đã đóng băng](FROZEN_REAL_EVALUATION_HANDOFF.vi.md).

## Tái lập và lưu trữ

Không tái lập bằng cách chạy lại R02. Reviewer do Lead chỉ định có thể xác minh báo cáo, checksums và freeze trong vùng private theo quyền được cấp. Repository này chỉ chứa báo cáo đã khử nhạy cảm; prediction package, dữ liệu nguồn và hồ sơ hash chi tiết không thuộc bản công bố.

## Trạng thái bàn giao và việc tiếp theo

1. Lead nghiệm thu report private và prediction package.
2. Lead kiểm tra package đã upload trước khi chuyển cho evaluator.
3. Sau ủy quyền, evaluator độc lập nhận freeze và áp dụng protocol NME/PCK/coverage đã khóa.
4. Aggregate chỉ được phát hành sau khi xác nhận quyền sử dụng và kênh chia sẻ.

**Kết luận:** R02 có freeze và bằng chứng toàn vẹn trong vùng private; chất lượng hình học chưa được xác định. S05 được báo cáo evaluation-only, no-tune và riêng theo split đã khóa. Lead nghiệm thu và đánh giá độc lập còn pending. Hash chi tiết, bằng chứng nguồn và thông tin provenance được giữ trong phụ lục private, không nằm trong repository.
