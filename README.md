# VilaFive — M26 SAM/SAM2 Assisted Segmentation

VinUni AI in Action · Cohort 5A · Project M26

Local-first AI Segmentation Workbench: tạo và chỉnh mask từ point/box, so sánh manual với AI-assisted, trao đổi dữ liệu CVAT.

## Trạng thái
Bootstrap: giao diện đọc ảnh và đặt point prompt, API health, hàm IoU và test. Chưa chạy SAM/SAM2, chưa có mask editor, SQLite hay CVAT import/export. Xem [roadmap](docs/ROADMAP.md).

## Chạy local (Windows PowerShell)
Yêu cầu đề xuất: Python 3.11, Node.js 22 LTS hoặc bản LTS tương thích, Git. Mở hai terminal ở thư mục repo.

Terminal 1 — backend:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 — frontend:
```powershell
cd frontend
npm install
npm run dev
```

Mở http://localhost:5173 ; API docs: http://127.0.0.1:8000/docs

Kiểm thử: tại backend chạy ` .\.venv\Scripts\python.exe -m pytest ` (bỏ khoảng trắng ở đầu/cuối); tại frontend chạy `npm run build`. Commit lockfile npm sau khi cài đặt và review.

## Tài liệu
- [Project spec](docs/PROJECT_SPEC.md)
- [Decisions](docs/DECISIONS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Benchmark](docs/BENCHMARK.md)
- [Roadmap và phân công](docs/ROADMAP.md)
- [Agent instructions](AGENTS.md)

Không commit ảnh/dataset riêng tư, checkpoint, secrets hay kết quả benchmark giả. Dữ liệu và model phải có quyền sử dụng phù hợp.
