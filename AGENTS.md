# VilaFive — M28 agent entrypoint

M28: facial landmark pre-labeling, low-confidence review, WFLW / authorized in-cabin. Deliver inference + ontology mapping + overlay; NME and point correction rate. Real model/mapping/confidence/Online integration not yet implemented. Never pretend mock output is inference.

## First contact
Follow docs/START_HERE.md: resolve GitHub username against Lead-approved roster/issue, read the full assigned role card and brief in plain Vietnamese. If unassigned, show available roles and ask preference; no edits. Do not list tooling or other modules unless asked.

## Start / resume / switch
Read START_HERE, AGENT_POLICY, assigned role card, relevant PLAN/DESIGN/CONTRACTS sections and .github/scope.json. Verify branch/task/assignment and git status, git log. State next checkpoint, scope and tests. Lean default; Guided optional. One writer/task/worktree. No other-role edits or shared contract changes without Lead approval. No direct main push, force push or auto-merge.

## Safety and context
No restricted school images/annotations, credentials, weights or datasets in Git or external services. No Online image/annotation access, export/import or mutation without explicit authorization. CPU-friendly goal; model/runtime choice must be justified and verified. Keep raw score, calibrated confidence and visibility distinct; unknown stays unknown. No invented mapping or confidence.
Use targeted git grep/symbol reads, not whole repo. Optional tools per AGENT_TOOLING only; no auto-install. No new root paths, nested clones, generated artifacts or duplicate agent prompts. CHAT_HANDOFF for Lead only.

## Before PR
Inspect diff, run targeted and full applicable tests. Stage intended files, run `python scripts/check_scope.py --layout`; after commit run `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. Report real evidence, limitations, next checkpoint; CI + human review required.
