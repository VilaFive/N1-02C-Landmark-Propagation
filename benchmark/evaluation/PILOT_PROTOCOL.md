# Pilot gán tay và hỗ trợ CVAT — bản chuẩn bị, chưa chạy

Protocol log `vf047-pilot-v1-draft`, theo [BENCHMARK](../../docs/BENCHMARK.md). Normalizer `eye-corner-midpoints-v1` đã được Lead duyệt cho dev ban đầu ngày 06/12/2026; không phải xác nhận của mentor và không thay việc duyệt thiết kế pilot. Chưa có kết quả correction/time hoặc người tham gia pilot trong các mẫu này.

## Phạm vi và điều kiện bắt đầu

- Chọn hai đoạn tương đương khoảng 5–10 frame liên tiếp, cùng số frame, độ khó, chất lượng ảnh và mục tiêu review; ghi phạm vi thật trước khi chạy. Có thể mở rộng sau. S01/S02 cùng session chỉ là dev, không chứng minh tổng quát hóa.
- Một annotator/job mỗi lượt; ẩn gold khỏi annotator, không cho họ pilot trên clip đã xem gold. Có đoạn practice riêng; cân bằng thứ tự manual/assisted giữa người hoặc đổi đoạn để giảm nhớ nhãn và hiệu ứng học.
- `manual`: gán từ đầu trong CVAT native. `assisted`: nhận proposal từ seed đã review, chỉnh/review/save native theo quyền hiện có. Không thêm writer, bật Apply, đổi tracker/config, hoặc dùng gold reseed. Chỉ pilot assisted khi workflow hiện hành đã được Lead nghiệm thu và có quyền; thiếu thì ghi blocked, không giả thao tác thành công.
- Lead chốt thứ tự/đoạn, guideline, tiêu chí cần sửa và hoàn tất review, phần cứng/runtime/config, điểm bắt đầu/kết thúc và reviewer độc lập trước chạy. Dung sai ±5/±20 px không tự trở thành tiêu chí event sửa. Nếu dùng dung sai Euclidean cho quyết định correction, phải chốt riêng trước pilot.
- Copy hai CSV header vào vùng local/private bị Git ignore. Không ghi event, ảnh, nhãn, định danh thật hoặc link Drive vào bản template trên Git. Không ghi tên/email; dùng mã annotator/trial nội bộ và mapping danh tính lưu riêng.

## Ghi thời gian

[pilot_time_log.csv](pilot_time_log.csv): mỗi dòng là một khoảng thời gian **thực sự đo** của một phase. Dùng đồng hồ đơn điệu cùng `clock_id` trong mỗi trial; không lấy wall-clock, NME, timing runner hoặc khoảng cách hai lần Save để suy duration.

`phase`: `seed`, `processing`, `waiting`, `review`, `correction`, `reseed`, `save`, `pause`. Đầu trial là bắt đầu công việc trên đoạn; cuối trial là Save hoàn tất sau review. `processing` gồm thời gian xử lý đồng bộ người phải chờ; `waiting` là chờ khác, không tính lại cùng khoảng xử lý. Nếu xử lý và review song song, ghi timeline người dùng thành các khoảng không chồng lấn; latency thuật toán riêng không cộng thêm vào tổng.

`duration_s = end_monotonic_s - start_monotonic_s`, không âm. Bao phủ trọn timeline, không khoảng trống vô cớ; nghỉ ghi `pause` và trừ khỏi active total. Không tự dừng đồng hồ khi ca khó/mất dấu. Giữ đầy đủ trial bị hủy/loại và `exclusion_reason`; không xóa để chọn kết quả đẹp. `excluded` của trial phải nhất quán trên mọi dòng; reviewer hoàn tất mới đặt `review_complete=true`.

`T = seed + processing + waiting + review + correction + reseed + save`. Báo cả active total, pause, phạm vi, số frame, người và thiết bị. Speedup `T_manual / T_assisted`, saving `100 * (1 - T_assisted / T_manual)` chỉ khi phạm vi/chất lượng tương đương và cả hai T đo đầy đủ, dương. Không ngoại suy pilot nhỏ ra throughput toàn bộ dữ liệu.

## Ghi correction và review

[pilot_correction_log.csv](pilot_correction_log.csv): một dòng cho mỗi event thực tế, `event_id` duy nhất trong trial, timestamp đơn điệu cùng clock với time log. `event_type`: `reviewed`, `corrected`, `visibility_changed`, `added`, `missing`, `reverted`, `seed`, `reseed`, `frame_review_complete`.

- Giữ snapshot proposal gốc bất biến và SHA256; `before/after_snapshot_sha256` theo event. Không ghi đè proposal bằng nhãn sau sửa. Lost có tọa độ null (CSV để trống), visibility tracker unknown khác visibility người gán.
- `semantic_id` 0–49 theo BP1, face/sequence/frame gốc ổn định. Frame-level `frame_review_complete` để trống semantic/face nếu không cần; đây là bằng chứng mẫu số frame đã review, không phải correction. Không ép có mặt/50 prediction nếu thực tế không có.
- `needed_correction_confirmed` chỉ true khi event được xác minh là cần sửa theo tiêu chí đã chốt; việc nhấp hoặc thay đổi net-diff chưa đủ. Đếm số ID duy nhất `(trial, sequence, frame, face, semantic_id)` cần sửa trên frame **không seed/reseed** đã review hoàn chỉnh. Sửa nhiều lần cùng ID chỉ tính một ID trong corrections/frame.
- Báo riêng số event/ID added, missing, reverted, visibility-changed. Một event có thể đổi cả tọa độ và visibility nhưng chỉ một ID trong tổng unique. Revert/Undo không tự chứng minh lỗi model; giữ log và quyết định reviewer. Manual gán 50 điểm ban đầu không phải 50 lỗi model: không so correction count manual như vậy.
- `corrections_per_frame = tổng unique ID cần sửa / số frame target không seed/reseed đã review đầy đủ`. Frame có 0 sửa vẫn phải có `frame_review_complete` để vào mẫu số. Nếu chỉ review một phần, ghi thiếu và không coi frame hoàn tất. Đếm số frame bị loại/không hoàn tất riêng, không làm mất chúng trong báo cáo coverage review.

## Kiểm tra và bàn giao sau pilot

Reviewer độc lập kiểm nhãn cuối, đủ hai lượt theo guideline, event/snapshot/revision và clock timeline. Chỉ đánh dấu reviewed sau quyết định thật. Ghi phạm vi và hạn chế nếu không có logger đáng tin hoặc không đo được một phase; không dựng lại event từ nhãn cuối. Nếu thiếu điều kiện so sánh, báo không so được, không tính speedup.

Hiện chỉ chuẩn bị protocol và header CSV; chưa thu log, chưa chạy pilot, chưa xác minh writer/Apply hoặc workflow pilot production. Không dùng số synthetic evaluator làm số liệu pilot.
