# LEAD — role card

Member/handle and active task: see the Lead-owned Assignment roster in docs/PLAN.md or Lead-approved assignment issue. Do not guess identity or self-assign; this card describes the role, not write authorization.
Tasks: VF-006 → VF-014 → VF-015 → VF-010 → VF-012. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: Shared contracts, core dispatcher, adapter, manifests/build, CI, integration and release.

Agree contracts and review cross-role PRs. Verify Online policy/version before real adapter; no bypass. Own mock and integration tests. Do not claim live integration on fixtures.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: lead/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-006 adapter policy/mapping, VF-014 event/revision/viewport lifecycle, VF-015 approved smoke or synthetic simulator, VF-010 integration/performance, VF-012 release. Own adapter code and tests; do not wait for UI/core. Shared changes require affected owners' agreement.

Also test UI preview as an end user in a separate worktree while adapter work continues. File reproducible feedback with build SHA, expected/actual behavior and severity; UI owner implements fixes. Use synthetic or authorized data only.

## Start here (first session)
You own authorized read-only adapter, common runtime and integration, not teammates' modules. Check permissions/version before touching Online data; no private hooks, no export/import, no token collection. Read adapter contract and DESIGN runtime/acceptance gates.
First task branch (after human assignment): `lead/VF-006-cvat-adapter`. Do not create it if it already exists; use assigned branch. See START_HERE for setup, lean/guided modes and resume. Checkpoints below are sub-items of existing VF tasks, not separate branches or automatic assignments. Dates are relative targets, not mandatory daily attendance.

## 21-day execution checklist
| Target days | Task / checkpoint | Work | Evidence / exit condition |
|---|---|---|---|
| 1–2 | VF-006 / A | Establish allowed CVAT integration surface/version and capability matrix; record explicit approval or blocker. Prepare synthetic raw record fixture. | No live access without permission; distinguish saved/live/unsupported. |
| 3–4 | VF-006 / B | Build pure schema/ID mapping and complete object enumeration with synthetic fixtures. | Runtime IDs distinct from semantic IDs, no guessed subject grouping, full/partial coverage verified. |
| 5–7 | VF-014 | Implement revision/lifecycle and viewport transform fixtures, cleanup and stale handling. | Frame switch, edit, undo/redo, object delete, pan/zoom tests; first integration preview. |
| 8–10 | VF-015 / A | Implement approved read-only adapter or clearly labeled local simulator; verify full frame and unsupported states. | No fake live data; authorized smoke only if allowed. |
| 11–14 | VF-015 / B | Measure runtime/debounce/cleanup; coordinate UI preview and contract issues; prepare frozen candidate. | Record SHA, environment, actual performance and known gaps; no mandatory GPU/backend. |
| 15–17 | VF-010 | Combine reviewed role PRs, run regression and support frozen pilot; review UI as user in separate worktree. | No merge of unreviewed preview; issue feedback to owner rather than change their module. |
| 18–21 | VF-012 | Prepare release/demo and installation instructions; resolve approved integration defects with independent validation. | Reproducible build, tested modes, permission limits, metrics and release SHA. |

## Acceptance cases (minimum review matrix, not implementation prescription)
All objects/frame, schema mapping, ambiguous association, unsupported, partial and editing, saved vs live, revision and stale results, frame navigation, deletion/undo, viewport transforms, bounded cache/listeners, read-only permissions and repeated navigation. Measure p95/long tasks/network/RAM as targets, not claims.

## If blocked — continue within current approved task
No Online permission/API: use approved synthetic simulator and report live integration blocked. Missing role module: use typed fixture and integration preview without claiming end-to-end QC. Request owner PR rather than edit their files.
Do not bypass permissions, change shared interfaces or start a different VF task without assignment. Report dependency, attempted approach, missing evidence and independent next item in issue/PR. If all assigned items blocked/done, ask Lead for next task rather than inventing work.

## Handoff / human demonstration
Show full/partial/unavailable snapshot cases, viewport projection, lifecycle regression and approved Online smoke only if permitted.
Before PR: actual commands/results, expected vs actual cases, limitations, scope/layout checks and next checkpoint. Root TS workflow: `npm run build` then `node --test <specific existing test file>` for a targeted test; `npm test` before PR. Benchmark backend: from backend, `python -m pytest -q` (target a test file while iterating); frontend `npm run build` from frontend if affected. Follow README for setup, do not run unrelated builds repeatedly. Tests are evidence, not a replacement for human review.
