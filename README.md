# VilaFive — N2-04B Landmark & Pose QC

VinUni AI in Action · Cohort 5A. CPU-first quality control for WFLW face landmarks and COCO person keypoints.

## Status
Initial QC vertical slice: normalized schema, WFLW/COCO import, rule-based QC, NME, review UI. No training or GPU required. Geometry findings are warnings, not proof. Review editing, undo, before/after export and offline batch NME are included; CVAT import/export and real benchmark are pending. See [review workflow](docs/REVIEW_WORKFLOW.md).

## Run (Windows PowerShell)
Python 3.11+ and Node 22 LTS recommended. In two terminals at repository root:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Load an annotation file (WFLW txt, COCO JSON or normalized JSON), choose an object, optionally open its matching image, review QC findings and export report. Image remains in browser. Check image filename and size before visual review. API docs: http://127.0.0.1:8000/docs.

Tests: from backend, run `python -m pytest` in the activated venv; frontend: `npm run build`. No actual benchmark results yet.

See [spec](docs/PROJECT_SPEC.md), [architecture](docs/ARCHITECTURE.md), [benchmark](docs/BENCHMARK.md), [roadmap](docs/ROADMAP.md) and [agent instructions](AGENTS.md).
Do not commit datasets, private annotations, model weights or credentials.
