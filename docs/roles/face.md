# FACE — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-002, then VF-008. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: research/face/** (optional offline experiments); packages/qc-core/src/face/**; packages/qc-core/tests/face/**

Implement evaluateFace(snapshot) and proposeFace(snapshot,finding) using the shared contract. VF-50 and WFLW-98 remain separate. Preserve semantic IDs; valid closed eyes/lips, Outside, missing flags and contour exceptions. Never modify pose, UI or shared contracts. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: face/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-002 rules/fixtures, VF-008 proposals and dev calibration, VF-016 held-out audit and failure analysis. Own tests run direct module; no adapter/UI prerequisite.

Optional model experiments: choose method independently, use authorized train/dev data only, keep weights/datasets local, retain rule-based fallback, and hand off frozen candidate for independent evaluation. No mandatory runtime model or GPU; request lead review for new shared interfaces/dependencies. Never use held-out gold for training/tuning.
