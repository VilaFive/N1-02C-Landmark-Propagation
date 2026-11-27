# Benchmark protocol — bản đề xuất

Đo đúng ba chỉ số bắt buộc M26: mIoU, clicks/object, time saved.
- Gold: chọn nhãn instance phù hợp, review độc lập, không cho annotator nhìn khi đo. Chốt tập ảnh và object IDs trước benchmark. Chia dev/test không trùng ảnh; không tune trên test.
- Manual baseline: cùng UI/chức năng chỉnh mask, không dùng inference. Pilot: point/box + SAM/SAM2 rồi sửa. Cùng guideline và tiêu chuẩn accept; ghi model/checkpoint, device, annotator ẩn danh.
- Cân bằng thứ tự manual/AI giữa người và tập object tương đương độ khó; nếu cùng ảnh lặp lại thì ghi hạn chế learning effect. Practice riêng, không tính vào kết quả.
- Timing: từ bắt đầu object đến accept, bao gồm chờ inference và sửa; ghi idle/pause riêng theo quy tắc chốt trước. Đo cold/warm inference riêng, không thay thế thời gian annotation.
- Clicks: đếm pointer action có chủ đích phục vụ object, drag tính một thao tác, ghi keyboard/undo riêng; lưu định nghĩa chính xác trước chạy chính thức.
- IoU = intersection / union của mask cuối với gold cùng kích thước; mIoU = trung bình theo object, union=0 không hợp lệ (ghi riêng, không âm thầm bỏ qua). Ghi cả raw AI mask IoU nếu hữu ích. Báo cáo missing/failed objects và số mẫu.
- Time saved (%) = 100 × (t_manual - t_AI) / t_manual, với cùng tập/nhóm so sánh và t_manual > 0. Báo cáo median, mean, phân bố theo class/độ khó và từng người; không cherry-pick.

Schema log dự kiến: schema_version, run_id, annotator_id, image_id, object_id, class, mode, model, checkpoint, device, elapsed_ms, inference_ms, clicks, other_actions, status, mask_ref, gold_ref (offline only), IoU (offline).
Không tự tạo số liệu demo thành kết quả. Chốt protocol và cỡ mẫu với mentor trước đo.
