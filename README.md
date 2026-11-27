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

## Development setup (no Docker)
Prerequisites: Git, Node.js 22 (recommended; root requires >=22), Python 3.11+ on PATH. Clone only after Lead grants access. Open the repo root. Windows PowerShell, after reviewing the script:
```powershell
.\scripts\setup.ps1 -Role core
```
`core`, `lead`, `face`, `pose`, `extension` install root TypeScript and run baseline tests. `benchmark` or `all` also installs offline backend requirements into `backend/.venv` and frontend dependencies, then runs their tests/build. No system tools, models, datasets, Docker, CVAT, agent plugins or browser automation are installed. `-InstallOnly` explicitly skips tests. Setup does not change branch or grant task permission. If local policy prevents script execution, use manual commands below; do not weaken global policy.

Manual root setup (PowerShell; equivalent npm/python commands on other OS):
```powershell
npm install --no-audit --no-fund --no-package-lock
npm test
python -m unittest discover -s scripts -p 'test_*.py'
python scripts/check_scope.py --layout
```
No lockfiles currently tracked; setup uses npm ci when an approved lockfile exists, otherwise avoids generating one. Python requirements and frontend ranges are not a complete transitive lock. Do not commit generated lockfiles or change dependencies without Lead approval.

## Development scaffold
 Build output `dist/` can be loaded unpacked in Chrome/Edge developer mode. This is a synthetic popup harness, not a CVAT-integrated extension. It requests no host permissions. Read [contracts](docs/CONTRACTS.md) and your [role card](docs/PLAN.md#ownership-and-entrypoints).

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
npm install --no-audit --no-fund --no-package-lock
npm run dev
```
Open http://localhost:5173. Tests: backend `python -m pytest -q`, frontend `npm run build` after dependency installation. Offline batch NME instructions are in Benchmark.

## Contribute
Assign one task to one writer; use a separate branch and worktree per agent. Example: `face/VF-002-face-rules`. Open reviewed PR; no direct main edits. See AGENTS.md for scope and layout checks (stage intended files, then `python scripts/check_scope.py --layout`). Never commit actual school data or credentials.
