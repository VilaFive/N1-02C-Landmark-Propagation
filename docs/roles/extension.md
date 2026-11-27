# EXTENSION — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-004, then VF-007. Follow root AGENTS.md and docs/PLAN.md; start only after prerequisites merge and assignment.
Allowed scope: extension/src/ui/**; extension/src/feedback/**; extension/tests/ui/**; extension/tests/feedback/**

Implement mountUi(root,adapter) with one V icon, count, passive overlay and optional popover; never mutate annotation. Consume snapshot, viewport and core result; no inferred CVAT APIs or fake success. Test UI events, dispose, stale results, dismiss and suggestion display. Request lead for shell/manifest changes.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: extension/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.
