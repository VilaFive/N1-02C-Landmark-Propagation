# Member 1 — CVAT Tracking Pipeline & Extension

Read PRODUCT_SPEC.md and VF50_GUIDELINE.md. VF-043 automatic job detection/adapter / VF-060 minimal V UI in parallel (Codex and Claude separate exclusive scopes in PLAN); VF-048 integration; VF-053 release. Shared files only through separate Lead task. VF-043/060/063 completed and merged. Lead assigns Codex VF-048 checkpoint 1, branch lead/VF-048-integration; read INTEGRATION.md, UI_SPEC.md. Approved shared integration surfaces only, no tracker algorithm. Claude paused/read-only review.
Research: reduce manual landmark work inside CVAT without extra job transfer or quality loss.
Label: ordinary motion, speech/expression; manually label authorized dev batch natively, independently cross-review.

| Days | Task | Deliverable |
|---|---|---|
| 1–2 | VF-043 / VF-060 | Verify CVAT version, allowed read/write and metrics, agree interface; mock V design. |
| 3–4 | VF-043 / VF-060 | Approved local/mock frame/skeleton identity and viewport; compact V/panel and passive proposal overlay on mock, one main action, no QC dashboard. |
| 5–7 | VF-043 / VF-060 | Frame/revision/identity regressions, UI cleanup, review lane PRs; report live blockers. |
| 8–10 | VF-048 | Integrate browser tracker/worker, cancellation, stale guard, all remaining valid frames as drafts, human reseed/recompute, approved apply or native manual edit. |
| 11–14 | VF-048 | Correction/review log and timer with permission, preserve original, native undo/save, freeze. |
| 15–17 | VF-053 | Integrated regression and approved manual/assisted pilot. |
| 18–21 | VF-053 | Fix verified release defects, package extension, actual performance and limits. |

Acceptance: authorized adapter, identity, viewport, no stale/fake points, compact V, native CVAT edits/undo/save, no transfer/server, actual evidence. Read-only fallback if write denied; local/synthetic CVAT only if read denied, never claim Online support. No separate editor. Benchmark busy: independent dev fixtures, approved backup review. VF-063 Git Pull distribution complete; preserve publisher allowlist and workflow. One writer/worktree; actual tests/blocker/next in PR.


## Immediate Build Phase 03/12
Read BUILD_PHASE.md and DATA_PROTOCOL.md. VF-048 integrate adapter/UI now on approved local/synthetic; S01/S02 approved dev, target 2 seed + 8 independently reviewed gold frames, actual prototype/blockers by Thursday. Distribution ready; runtime tracking not ready. Actual counts/limits, no mandatory quota. Follow assigned branch/scope.
