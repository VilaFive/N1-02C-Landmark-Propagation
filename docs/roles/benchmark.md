# BENCHMARK — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-005, then VF-011. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: backend/**; frontend/**; benchmark/**; docs/BENCHMARK.md

Use permitted public data only. Gold mapping, review rounds, NME and controlled baseline/pilot. Separate profiles and report missing coverage. Offline Python engine is legacy; coordinate parity with lead, not independent Online rule changes. No real datasets in Git.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: benchmark/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-005 data/gold and evaluation harness, VF-019 synthetic corruption and report pipeline, VF-011 frozen-version pilot. Develop and dry-run with fixtures without waiting for core/UI.
