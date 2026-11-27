# FACE — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-002, then VF-008. Follow root AGENTS.md and docs/PLAN.md; start only after prerequisites merge and assignment.
Allowed scope: packages/qc-core/src/face/**; packages/qc-core/tests/face/**

Implement evaluateFace(snapshot) and proposeFace(snapshot,finding) using the shared contract. VF-50 and WFLW-98 remain separate. Preserve semantic IDs; valid closed eyes/lips, Outside, missing flags and contour exceptions. Never modify pose, UI or shared contracts. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: face/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.
