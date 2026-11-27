# LEAD — role card

Member/handle: unassigned (lead assigns explicitly; agent must not guess identity).
Tasks: VF-001, VF-006, VF-010, VF-012. Follow root AGENTS.md and docs/PLAN.md; start after assignment and shared baseline; external dependencies may use typed mocks during development.
Allowed scope: Shared contracts, core dispatcher, adapter, manifests/build, CI, integration and release.

Agree contracts and review cross-role PRs. Verify Online policy/version before real adapter; no bypass. Own mock and integration tests. Do not claim live integration on fixtures.

Read docs/CONTRACTS.md and docs/DESIGN.md as relevant. One task per branch: lead/VF-NNN-short-title. Run relevant tests and scope check; report actual results. No cross-role edits or main push. For blocked contract changes ask lead via a separate task. No changes to this role card by non-lead.

Continuous engineering: VF-006 adapter policy/mapping, VF-014 event/revision/viewport lifecycle, VF-015 approved smoke or synthetic simulator, VF-010 integration/performance, VF-012 release. Own adapter code and tests; do not wait for UI/core. Shared changes require affected owners' agreement.

Also test UI preview as an end user in a separate worktree while adapter work continues. File reproducible feedback with build SHA, expected/actual behavior and severity; UI owner implements fixes. Use synthetic or authorized data only.
