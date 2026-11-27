# POSE — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-003, then VF-009. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: research/pose/** (optional offline experiments); packages/qc-core/src/pose/**; packages/qc-core/tests/pose/**

Implement evaluatePose(snapshot) and proposePose(snapshot,finding). HumanPose-17 uses image sides; COCO-17 anatomical semantics. No forced correction; handle crossed/occluded/Outside/duplicate Visible points and ambiguous geometry. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: pose/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-003 rules/fixtures, VF-009 proposals and dev calibration, VF-017 held-out audit and failure analysis. Own tests run direct module; no adapter/UI prerequisite.

Optional model experiments: choose method independently, use authorized train/dev data only, keep weights/datasets local, retain rule-based fallback, and hand off frozen candidate for independent evaluation. No mandatory runtime model or GPU; request lead review for new shared interfaces/dependencies. Never use held-out gold for training/tuning.
