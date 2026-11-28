# VilaFive — N1-02C Landmark Propagation

VinUni AI in Action · Trung bình · Giảm thao tác tay.

**Đề tài:** Propagate landmark qua frame video. Đặt landmark ở frame đầu, tool dùng optical flow hoặc model landmark đề xuất cho các frame sau, người chỉ sửa điểm lệch. Dữ liệu: DMD (video khoang xe). Chỉ số baseline → pilot: NME so với ground truth, số điểm phải sửa/frame, thời gian/chuỗi.

**Current baseline:** local single-frame review/editor scaffold, explicit sequence/frame/point contracts, copy-coordinate baseline function, normalized face annotation import, NME and net-change diagnostic. Optical flow, video playback/decoding, tracking pipeline, recovery, full correction logging, independent DMD gold and pilot are NOT implemented. No real CVAT access. No fabricated evidence.

## Start
- [Nhận nhiệm vụ / prompt cho agent](docs/START_HERE.md)
- [Plan & roster](docs/PLAN.md), [Design](docs/DESIGN.md), [Contracts](docs/CONTRACTS.md)
- [Benchmark protocol](docs/BENCHMARK.md), [References](docs/REFERENCES.md)
- [Lead handoff](docs/CHAT_HANDOFF.md)

## Setup (Windows)
Git, Node 22, Python 3.11+. Clone after Lead grants access. From repo root:
```powershell
.\scripts\setup.ps1 -Role lead
```
Roles: lead, geometry, hardcases, tracking, benchmark, all (core also supported). Core/geometry/hardcases use root TypeScript and scope tests; tracking/benchmark add backend Python; lead/all add backend and frontend. Optional role-specific model/OpenCV dependencies must be approved first. No Docker, GPU, model, datasets, or agent tools automatically installed. -InstallOnly skips checks. Non-coders may label/review with an approved existing tool; no setup required unless running code.

Manual root setup: `npm install --no-audit --no-fund --no-package-lock`, `npm test`, `python -m unittest discover -s scripts -p 'test_*.py'`, `python scripts/check_scope.py --layout`.
Offline single-frame scaffold, two terminals from root:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
```powershell
cd frontend
npm install --no-audit --no-fund --no-package-lock
npm run dev
```
Open http://localhost:5173. Only normalized annotations and authorized local frame images. Video workflow remains Lead's task. dist/ is an optional synthetic extension harness, not live CVAT.

## Contribute
One role/task/branch/writer, scope/layout checks and reviewed PR. Never push main. No real video, labels, credentials, weights or outputs in Git. Historical topics remain in Git history only; current task is N1-02C.
