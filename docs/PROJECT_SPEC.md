# Project specification — M26

Nguồn: de-tai-cohort-5a-20261127.xlsx, sheet Đề tài, dòng M26.
- Tên: SAM/SAM2 Assisted Segmentation.
- Mô tả: Tạo mask gợi ý từ box/point rồi annotator chỉnh.
- Chủ đề gốc: AI-assisted Annotation; dữ liệu: BDD100K segmentation; mức độ: Nâng cao.
- Đầu ra: Demo app/CVAT workflow + time comparison.
- Chỉ số đo (baseline → pilot): mIoU, clicks/object, time saved.
- Tech stack: ô trống trong Excel.

## Phạm vi do nhóm đề xuất
Local Web App (React + TypeScript + Konva; FastAPI; PyTorch; OpenCV/NumPy; SQLite). Không xây lại toàn bộ CVAT.
MVP: mở ảnh, zoom/pan, object/class, positive/negative point, box, SAM và SAM2, preview mask, chỉnh mask và undo/redo, baseline thủ công, lưu kết quả, benchmark và một định dạng import/export CVAT được kiểm thử round-trip.
SAM3, batch inference, server nhiều người dùng và CVAT API trực tiếp là mở rộng.

## Acceptance criteria MVP
1. Một ảnh BDD100K hợp lệ được mở, point/box tọa độ gốc chính xác và sinh mask thật bằng model đã chọn.
2. Annotator chỉnh mask, xác nhận nhãn; phiên thủ công có thể làm không cần AI.
3. Lưu/mở lại annotation và xuất định dạng đã chọn; kiểm thử round-trip trên fixture.
4. Ghi thời gian, clicks/object theo protocol; đánh giá mIoU với gold độc lập; export log thô và báo cáo.
5. Có hướng dẫn chạy từ clone sạch, model/version rõ ràng và test.
Các mục tiêu cải thiện chỉ là giả thuyết, không phải ngưỡng chấm điểm chính thức.

## Cần xác minh
Deadline, rubric, quyền dùng dataset/weights, loại ground truth instance phù hợp (không coi semantic mask là instance), máy từng thành viên và quyền sử dụng code có sẵn.
