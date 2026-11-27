# POSE — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-003, then VF-009. Follow root AGENTS.md and docs/PLAN.md; start only after prerequisites merge and assignment.
Allowed scope: packages/qc-core/src/pose/**; packages/qc-core/tests/pose/**

Implement evaluatePose(snapshot) and proposePose(snapshot,finding). HumanPose-17 uses image sides; COCO-17 anatomical semantics. No forced correction; handle crossed/occluded/Outside/duplicate Visible points and ambiguous geometry. Unit tests import compiled modules from dist.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: pose/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.
