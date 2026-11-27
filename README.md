# VilaFive QC — N2-04B

VinUni AI in Action · QC landmark khuôn mặt và khớp người.

**Primary product:** lightweight CVAT Online assistant (planned): one floating V icon, in-image warning rings, optional advisory suggestions and feedback. CPU/browser-first, read-only MVP, no export/import or external transmission. Online integration must be explicitly permitted.

**Secondary tool:** existing offline React + FastAPI workbench for authorized WFLW/COCO experiments and NME. Not an Online editor. Browser extension has synthetic-only scaffold; school rules and Online integration are not implemented yet.

## Start here
- **[Tiếp tục dự án trong chat mới / ChatGPT handoff](docs/CHAT_HANDOFF.md)** — snapshot cho Lead và trợ lý hội thoại; verify live repo trước khi làm tiếp.
- **[Bắt đầu làm việc / prompt cho agent](docs/START_HERE.md)** — copy prompt, nhận nhiệm vụ, đổi agent và bàn giao.
- [AGENTS.md](AGENTS.md): short discovery entrypoint for coding agents; [detailed policy](docs/AGENT_POLICY.md).
- [Agent tooling](docs/AGENT_TOOLING.md): optional local context tools and layout checks; no mandatory installations.
- [References](docs/REFERENCES.md): public documentation and research by role.
- [Design](docs/DESIGN.md): official scope, guideline profiles, UX, privacy and runtime contracts.
- [Plan and ownership](docs/PLAN.md): 5 roles, tasks, dependencies and acceptance gates.
- [Benchmark](docs/BENCHMARK.md): experimental protocol and offline workflow.
- [.github/scope.json](.github/scope.json): machine-readable path ownership.

## Development scaffold (no Docker)
Node 22: from repo root run `npm install` then `npm test`. Build output `dist/` can be loaded unpacked in Chrome/Edge developer mode. This is a synthetic popup harness, not a CVAT-integrated extension. It requests no host permissions. Read [contracts](docs/CONTRACTS.md) and your [role card](docs/PLAN.md#role-entrypoints).

## Run existing offline workbench
Python 3.11+, Node 22. Two terminals from root:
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
Open http://localhost:5173. Tests: backend `python -m pytest -q`, frontend `npm run build` after dependency installation. Offline batch NME instructions are in Benchmark.

## Contribute
Assign one task to one writer; use a separate branch and worktree per agent. Example: `face/VF-002-face-rules`. Open reviewed PR; no direct main edits. See AGENTS.md for scope and layout checks (stage intended files, then `python scripts/check_scope.py --layout`). Never commit actual school data or credentials.
