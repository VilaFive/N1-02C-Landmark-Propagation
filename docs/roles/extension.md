# EXTENSION — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-004, then VF-007. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: extension/src/ui/**; extension/src/feedback/**; extension/tests/ui/**; extension/tests/feedback/**

Implement mountUi(root,adapter) with one V icon, count, passive overlay and optional popover; never mutate annotation. Consume snapshot, viewport and core result; no inferred CVAT APIs or fake success. Test UI events, dispose, stale results, dismiss and suggestion display. Request lead for shell/manifest changes.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: extension/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-004 synthetic UI, VF-007 feedback/suggestions, VF-018 usability and browser regression. Inject typed evaluate/propose functions in local harness; no real adapter or face/pose implementation required.
