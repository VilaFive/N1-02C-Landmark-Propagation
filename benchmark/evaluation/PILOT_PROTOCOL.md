> **Lịch sử — không dùng để thực hiện pilot hiện hành.** Xem [Checkpoint 11/12](../../docs/CHECKPOINT_2026-12-11.md#3-pilot--chưa-đo) và package pilot 0.10.2 do Lead bàn giao riêng. Native Apply có grant; cùng 31 frame và seed, Manual trước Assisted. Không dùng protocol 11 frame/overlay-only cũ.

# Pilot gán tay và hỗ trợ CVAT — single-annotator, bản đề xuất chờ Lead duyệt, chưa chạy

Protocol log `vf047-pilot-v1-draft`, theo [BENCHMARK](../../docs/BENCHMARK.md). Bản này cập nhật theo workflow single-annotator (PR #72) và **chờ Lead duyệt**; chưa có kết quả correction/time hoặc người tham gia pilot trong các mẫu này. Normalizer `eye-corner-midpoints-v1` do Lead duyệt cho dev ngày 06/12/2026, không phải xác nhận của mentor. Thuật ngữ: [GLOSSARY](../../docs/GLOSSARY.md).

## Phạm vi và điều kiện bắt đầu

**Ba lượt, một annotator, thứ tự cố định:** Practice → Manual A → Assisted B (hoặc đảo, Lead chốt trước và ghi lại). Mỗi lượt đo A/B gồm 11 frame liên tiếp, tính cả frame seed (1 seed + 10 target); mô tả đoạn bằng frame gốc thật trước khi chạy.
- **Practice:** làm quen UI, Start/Stop/Resume, dấu `+`, reseed, Save/reload; riêng một đoạn, **không tính vào kết quả**. Checklist: [PILOT_B_DECISION](PILOT_B_DECISION.md#practice--checklist-acceptance).
- **Manual A:** gán toàn bộ trong CVAT native, không dùng extension.
- **Assisted B (`overlay-assisted read-only` trên DMD):** annotator gán seed (self-confirmed seed: bấm Bắt đầu tracking là xác nhận), xem proposal làm tham chiếu và **tự tạo mọi nhãn native**. Không reviewer seed, không `seed_package`, không issue/receipt, không hai tài khoản. Không Apply (DMD chưa cấp writer), không đổi tracker/config (M2 mặc định, cache pyramid tắt), không dùng gold để reseed. Không gọi B là gán nhãn tự động hay "giảm thao tác" khi chưa có kết quả.
- **Quy tắc cách làm B (dùng `+` hay reseed, khi nào): chờ Lead chốt** theo [PILOT_B_DECISION](PILOT_B_DECISION.md) (hướng hiện tại: ưu tiên quy tắc 1, chỉ khóa sau kết quả Practice); phải khóa trước khi chạy và ghi vào `protocol_revision`/`notes`. Chưa có quy tắc khóa thì không mở B.
- **QC cuối độc lập cho cả A và B:** reviewer khác annotator kiểm nhãn cuối của cả hai lượt theo guideline, hai lượt. Công của reviewer ghi riêng (trial `reviewer_effort`), không cộng vào `T`. Đây không phải review seed.

**Trước khi mở A/B, kiểm và ghi kết quả thật (không đoán):**
1. Không trùng frame/đoạn với gold S01–S03 và seed/gold đã dùng; annotator không pilot trên clip từng xem gold.
2. Frame gốc và định danh nguồn khớp `mapping.csv`/checksum; ảnh đúng kích thước.
3. A và B tương đương độ khó (so bằng mắt + thống kê ảnh; thống kê toàn ảnh không đủ chứng minh độ khó landmark).
4. Thứ tự lượt đã khóa; annotator chưa xem hai đoạn đo chính; cùng máy, CVAT 2.83.0, extension bản đã khóa.
5. Logger dùng cho **cả A và B** theo cùng cách; reviewer QC cuối đã chỉ định (dự kiến Hạ, cần xác nhận trước A/B).
Thiếu một điều kiện thì ghi blocked, không giả thao tác thành công.

- Một annotator/job mỗi lượt; ẩn gold khỏi annotator. n=1 không cân bằng được thứ tự: hiệu ứng học và nhớ guideline có thể lợi cho lượt sau; chỉ công khai giới hạn, không điều chỉnh bằng suy đoán.
- Lead chốt thứ tự/đoạn, guideline, tiêu chí cần sửa và hoàn tất review, phần cứng/runtime/config, điểm bắt đầu/kết thúc và reviewer QC cuối trước chạy. Dung sai ±5/±20 px không tự trở thành tiêu chí event sửa. Nếu dùng dung sai Euclidean cho quyết định correction, phải chốt riêng trước pilot.
- Copy hai CSV header vào vùng local/private bị Git ignore. Không ghi event, ảnh, nhãn, định danh thật hoặc link Drive vào bản template trên Git. Không ghi tên/email; dùng mã annotator/trial nội bộ và mapping danh tính lưu riêng.
- Chi phí setup (dựng tệp quyền/mapping, cài hoặc cập nhật extension, tạo task, chuẩn bị CVAT 2.83.0) **không nằm trong `T`**; báo riêng khi báo cáo để không đánh giá thấp chi phí dùng thật.

## Ghi thời gian

[pilot_time_log.csv](pilot_time_log.csv): mỗi dòng là một khoảng thời gian **thực sự đo** của một phase. Dùng đồng hồ đơn điệu cùng `clock_id` trong mỗi trial; không lấy wall-clock, NME, timing runner hoặc khoảng cách hai lần Save để suy duration.

`phase`: `seed`, `processing`, `waiting`, `review`, `correction`, `reseed`, `save`, `pause`. Đầu trial là bắt đầu công việc trên đoạn; cuối trial là **Save cuối** hoàn tất (không có review seed; QC cuối độc lập nằm ngoài `T`). `processing` gồm thời gian xử lý đồng bộ người phải chờ; `waiting` là chờ khác, không tính lại cùng khoảng xử lý. Nếu xử lý và review song song, ghi timeline người dùng thành các khoảng không chồng lấn; latency thuật toán riêng không cộng thêm vào tổng.

**Ánh xạ phase cho B read-only:** `seed` = gán và Save seed; `processing` = từ lúc bấm Bắt đầu tracking tới "Đã tạo đề xuất" (cận trên độ trễ thuật toán, gồm đọc pixel; báo riêng); `correction` = annotator tạo nhãn native ở các frame target (tên phase theo protocol, **không** phải sửa prediction); `reseed` = mỗi lần Bắt đầu lại từ frame đã gán và chờ chạy; `waiting`/`pause` như trên; `save` = Save cuối. Không có phase review seed. Ghi mỗi lần Start/Stop/reseed vào `notes`. Manual A dùng cùng logger: `seed` = gán frame đầu, `correction` = gán các frame sau, không có `processing`.

`duration_s = end_monotonic_s - start_monotonic_s`, không âm. Bao phủ trọn timeline, không khoảng trống vô cớ; nghỉ ghi `pause` và trừ khỏi active total. Không tự dừng đồng hồ khi ca khó/mất dấu. Giữ đầy đủ trial bị hủy/loại và `exclusion_reason`; không xóa để chọn kết quả đẹp. `excluded` của trial phải nhất quán trên mọi dòng; reviewer hoàn tất mới đặt `review_complete=true`.

`T = seed + processing + waiting + review + correction + reseed + save`. Báo cả active total, pause, phạm vi, số frame, người và thiết bị. Speedup `T_manual / T_assisted`, saving `100 * (1 - T_assisted / T_manual)` chỉ khi phạm vi/chất lượng tương đương và cả hai T đo đầy đủ, dương. Không ngoại suy pilot nhỏ ra throughput toàn bộ dữ liệu.

## Ghi correction và review

> **Correction N/A trên DMD read-only.** Extension không lưu snapshot proposal bất biến và không Apply, nên không thể xác minh "điểm này là sửa của proposal". Mọi điểm annotator tạo ở B là `added`, không gọi là correction và không tính `corrections_per_frame`. Chỉ báo correction khi có snapshot proposal gốc (SHA256) cùng bằng chứng đối chiếu (ví dụ Apply synthetic có snapshot). Không suy correction từ nhãn cuối. Các quy tắc dưới đây áp dụng khi điều kiện đó thỏa.

[pilot_correction_log.csv](pilot_correction_log.csv): một dòng cho mỗi event thực tế, `event_id` duy nhất trong trial, timestamp đơn điệu cùng clock với time log. `event_type`: `reviewed`, `corrected`, `visibility_changed`, `added`, `missing`, `reverted`, `seed`, `reseed`, `frame_review_complete`.

- Giữ snapshot proposal gốc bất biến và SHA256; `before/after_snapshot_sha256` theo event. Không ghi đè proposal bằng nhãn sau sửa. Lost có tọa độ null (CSV để trống), visibility tracker unknown khác visibility người gán.
- `semantic_id` 0–49 theo BP1, face/sequence/frame gốc ổn định. Frame-level `frame_review_complete` để trống semantic/face nếu không cần; đây là bằng chứng mẫu số frame đã review, không phải correction. Không ép có mặt/50 prediction nếu thực tế không có.
- `needed_correction_confirmed` chỉ true khi event được xác minh là cần sửa theo tiêu chí đã chốt; việc nhấp hoặc thay đổi net-diff chưa đủ. Đếm số ID duy nhất `(trial, sequence, frame, face, semantic_id)` cần sửa trên frame **không seed/reseed** đã review hoàn chỉnh. Sửa nhiều lần cùng ID chỉ tính một ID trong corrections/frame.
- Báo riêng số event/ID added, missing, reverted, visibility-changed. Một event có thể đổi cả tọa độ và visibility nhưng chỉ một ID trong tổng unique. Revert/Undo không tự chứng minh lỗi model; giữ log và quyết định reviewer. Manual gán 50 điểm ban đầu không phải 50 lỗi model: không so correction count manual như vậy.
- `corrections_per_frame = tổng unique ID cần sửa / số frame target không seed/reseed đã review đầy đủ`. Frame có 0 sửa vẫn phải có `frame_review_complete` để vào mẫu số. Nếu chỉ review một phần, ghi thiếu và không coi frame hoàn tất. Đếm số frame bị loại/không hoàn tất riêng, không làm mất chúng trong báo cáo coverage review.

## Kiểm tra và bàn giao sau pilot

Reviewer độc lập kiểm nhãn cuối, đủ hai lượt theo guideline, event/snapshot/revision và clock timeline. Chỉ đánh dấu reviewed sau quyết định thật. Ghi phạm vi và hạn chế nếu không có logger đáng tin hoặc không đo được một phase; không dựng lại event từ nhãn cuối. Nếu thiếu điều kiện so sánh, báo không so được, không tính speedup.

Hiện chỉ chuẩn bị protocol và header CSV; chưa thu log, chưa chạy A/B, chưa mở quy tắc B. Báo cáo pilot phải nêu: DMD read-only (không Apply), n=1 và thứ tự cố định, thời gian là thăm dò (tách `processing`/`waiting`/active/`pause`), correction = N/A, seed là self-confirmed, QC cuối độc lập cả hai lượt, chi phí setup báo riêng. Không khẳng định speedup tổng quát. Không dùng số synthetic evaluator hoặc thời gian chạy tracker làm số liệu pilot.
