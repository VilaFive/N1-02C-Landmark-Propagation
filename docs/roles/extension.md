# EXTENSION — role card

Member/handle and active task: see the Lead-owned Assignment roster in docs/PLAN.md or Lead-approved assignment issue. Do not guess identity or self-assign; this card describes the role, not write authorization.
Tasks: VF-004 → VF-007 → VF-018. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: extension/src/ui/**; extension/src/feedback/**; extension/tests/ui/**; extension/tests/feedback/**

Implement mountUi(root,adapter) with one V icon, count, passive overlay and optional popover; never mutate annotation. Consume snapshot, viewport and core result; no inferred CVAT APIs or fake success. Test UI events, dispose, stale results, dismiss and suggestion display. Request lead for shell/manifest changes.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: extension/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-004 synthetic UI, VF-007 feedback/suggestions, VF-018 usability and browser regression. Inject typed evaluate/propose functions in local harness; no real adapter or face/pose implementation required.

## Start here (first session)
You own the annotator-facing UI: V icon, status, rings, popover, dismiss and suggestions. Input: ReadOnlyAdapter and injectable RuleModule. Output: DOM/overlay and dispose function, not annotation writes. Read DESIGN UX, CONTRACTS and adapter/types.ts. The current demo is a synthetic popup, not a live CVAT page.
First task branch (after human assignment): `extension/VF-004-ui`. Do not create it if it already exists; use assigned branch. See START_HERE for setup, lean/guided modes and resume. Checkpoints below are sub-items of existing VF tasks, not separate branches or automatic assignments. Dates are relative targets, not mandatory daily attendance.

## 21-day execution checklist
| Target days | Task / checkpoint | Work | Evidence / exit condition |
|---|---|---|---|
| 1–2 | VF-004 / A | Build independently runnable synthetic UI using mountUi(root, adapter, rules); plan compact states and realistic fixture scenarios. | Can demonstrate mock findings and unavailable status without Lead or core modules. Mock labeled synthetic. |
| 3–4 | VF-004 / B | Implement small draggable V, status count, compact popover, viewport bounds and accessible controls. | No permanent panel, no dead controls, click/drag distinction, reopen/close without workspace resize. |
| 5–7 | VF-004 / C | Implement hollow warning rings projected via adapter viewport; group findings and handle missing positions. | Pass through pointer events; rings follow pan/zoom/rotation; no invented marker; dispose listeners; first demo. |
| 8–10 | VF-007 / A | Implement fingerprint-scoped session dismiss/restore and status distinction. | Unrelated edits preserve dismiss, relevant changes invalidate; structural errors remain visible in status. |
| 11–14 | VF-007 / B | Show selected advisory suggestion, optional reason where allowed, explicit unsupported/stale/partial states and no mutation. | Never persist Online feedback, never force proposal; old results ignored on frame/revision changes; freeze interface. |
| 15–17 | VF-018 / A | Run manual/browser regression on mock and approved integration if available; keyboard, drag, zoom, cleanup, repeated frame changes. | Record browser, build SHA, steps, expected/actual; request Lead approval before new test dependency. |
| 18–21 | VF-018 / B | Fix reproducible usability/performance issues within owned paths and prepare demo. | Lead/user tester feedback addressed or documented; release candidate has evidence and no unapproved permissions. |

## Acceptance cases (minimum review matrix, not implementation prescription)
Unavailable is not zero; checking vs no findings; full vs partial/editing; repeated mount/dispose; object deletion; frame/revision switch; native undo/redo represented as snapshot updates; pan/zoom/rotation; no pointer interception; missing positions; drag bounds; dismiss fingerprint changed/unchanged; restore; stale suggestion; keyboard and compact viewport. Real Online smoke is separate.

## If blocked — continue within current approved task
Core not ready: inject deterministic RuleModule. Adapter not ready: use MockAdapter with synthetic viewport/revision changes. No DOM test dependency approved: test pure state functions with node:test and record manual browser checklist; ask Lead for approved harness/manifest change rather than editing outside scope.
Do not bypass permissions, change shared interfaces or start a different VF task without assignment. Report dependency, attempted approach, missing evidence and independent next item in issue/PR. If all assigned items blocked/done, ask Lead for next task rather than inventing work.

## Handoff / human demonstration
Show V dragging, opening findings, passive rings during pan/zoom, dismiss then relevant edit recheck and unavailable state. User continues editing via native CVAT only.
Before PR: actual commands/results, expected vs actual cases, limitations, scope/layout checks and next checkpoint. Root TS workflow: `npm run build` then `node --test <specific existing test file>` for a targeted test; `npm test` before PR. Benchmark backend: from backend, `python -m pytest -q` (target a test file while iterating); frontend `npm run build` from frontend if affected. Follow README for setup, do not run unrelated builds repeatedly. Tests are evidence, not a replacement for human review.
