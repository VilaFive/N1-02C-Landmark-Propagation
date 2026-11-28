# VilaFive — M28 Face Landmark Pre-Labeling Assistant

VinUni AI in Action · Advanced · AI-assisted Annotation.

**Official scope:** pre-label facial landmarks, flag low-confidence points. WFLW / in-cabin data. Deliver inference tool + ontology mapping + overlay. Baseline → pilot: NME and point correction rate.

**Current baseline:** face-only offline WFLW import/review/evaluator, shared TypeScript prediction contract, synthetic extension scaffold. No trained model, real inference, verified WFLW→VF-50 mapping, confidence calibration or live CVAT integration yet. No fabricated metrics. CVAT integration requires explicit permission; the offline authorized-data workflow is the primary deliverable until approved.

## Start
- [Member onboarding](docs/START_HERE.md), [AGENTS.md](AGENTS.md)
- [Plan / assignment](docs/PLAN.md), [Design](docs/DESIGN.md), [Contracts](docs/CONTRACTS.md)
- [Benchmark](docs/BENCHMARK.md), [References](docs/REFERENCES.md), [Optional agent tooling](docs/AGENT_TOOLING.md)
- [Lead chat handoff](docs/CHAT_HANDOFF.md)

## Setup (Windows)
Install Git, Node 22 and Python 3.11+ first. Clone the private repo only after access is granted. From repo root:
```powershell
.\scripts\setup.ps1 -Role core
```
Roles: lead, inference, mapping, extension, benchmark, all. Core/lead/mapping install TypeScript; inference also installs the base Python environment; extension/benchmark/all also install offline frontend/backend. Model dependencies and checkpoints are deliberately not selected or installed yet. No GPU, Docker, CVAT, optional agent tools or downloads of data/models are required by setup. Use -InstallOnly to skip tests.

Manual root setup: `npm install --no-audit --no-fund --no-package-lock`, `npm test`, `python -m unittest discover -s scripts -p 'test_*.py'`, `python scripts/check_scope.py --layout`. No complete dependency lock yet. Do not change shared dependencies without approval. Load dist/ unpacked in Chrome/Edge for synthetic extension scaffold only.

## Offline review workbench (authorized data only)
Two terminals from root:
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
Open http://localhost:5173. WFLW annotations or normalized face predictions can be loaded and edited locally; importing coordinates is not inference. See BENCHMARK for evaluator. Never load or export restricted Online data here.

## Contribution
One assigned task/branch/writer. Scope/layout gate, actual tests and human review. No direct main push. Old project history remains in Git; active project is M28 only. Repository URL may still reflect the previous title until Lead renames it in Settings.
