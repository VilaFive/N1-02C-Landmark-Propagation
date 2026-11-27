# Architecture — D002 (27/11/2026)

Trạng thái: người điều phối đồng ý local web app và tech stack; nhóm review PR trước merge.
Frontend React/TypeScript + Konva; backend FastAPI/Python; AI PyTorch (SAM/SAM2); mask processing OpenCV/NumPy; SQLite + local files.
Lý do: chia module độc lập, chạy trên laptop/PC, không cần server chung, dễ benchmark.

## Boundaries
- frontend: canvas, prompt, object editor, manual mode và sự kiện UI.
- backend/app: API, session orchestration, storage.
- backend/app/engines (kế hoạch): adapter chung cho SAM và SAM2, lazy-load checkpoint, cache embedding theo ảnh/model, trả lỗi rõ khi model chưa có. Không giả mask khi lỗi.
- backend/app/metrics.py: metric thuần, không import model.
- integrations (kế hoạch): định dạng CVAT được chọn sau khi xác minh round-trip.

## Contract dự kiến (chưa hiện thực)
Tọa độ pixel gốc, x/y; box [x_min,y_min,x_max,y_max] với max exclusive. Point label 1 positive/0 negative. Mask nhị phân đúng H×W. Mỗi prediction gắn image_id, model/version, request_id; kết quả cũ không ghi đè ảnh/prompt mới. Backend kiểm tra kích thước và tọa độ.
- GET /api/health (đã có).
- POST /api/images, POST /api/predict, PUT /api/annotations/{id}, POST /api/events, GET /api/benchmark/export (dự kiến).
Lưu annotation và metadata tách riêng khỏi GT, log JSON/CSV có schema version, SQLite giao dịch atomic. Không cho UI benchmark nhìn gold.
Localhost only mặc định, CORS whitelist, giới hạn upload và không ghi dữ liệu ngoài thư mục cấu hình. Chưa triển khai auth/multi-user.
