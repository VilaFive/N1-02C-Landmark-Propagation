# M28 — five parallel workstreams (21 relative days)

Five people, one repo, one writer per task branch. Independent algorithm choices; shared prediction contract and privacy constraints. Scope .github/scope.json. All five participate in authorized independent labeling/review as feasible; Benchmark coordinates splits/gold and no test leakage.

## Assignment roster (Lead-owned)
| Role | Confirmed GitHub handle | Active VF task | Branch / issue | Proposed first task |
|---|---|---|---|---|
| lead | PHai237 | — | — | VF-029 |
| inference | unassigned | — | — | VF-027 |
| mapping | unassigned | — | — | VF-028 |
| extension | unassigned | — | — | VF-030 |
| benchmark | unassigned | — | — | VF-031 |

Old task assignments superseded, no active implementation branch until explicit Lead assignment. Match handle case-insensitively; issue/roster conflict = read-only. Preference is not authorization; do not store student IDs. Identity CI and main protection still pending. Role cards: docs/roles/<role>.md.

| Role | Days 1–7 | Days 8–14 | Days 15–21 |
|---|---|---|---|
| inference | VF-027 native real-image baseline, detection/crop, score interface | VF-032 compare candidate/optional fine-tune and CPU runtime | VF-037 frozen model audit, reproducible release |
| mapping | VF-028 verified native/target correspondence and fixtures | VF-033 transforms, ambiguous/missing, independent dev check | VF-038 target mapping audit / regression |
| lead | VF-029 confidence score/event definition and integration contract | VF-034 calibration, thresholds, runtime/bridge and permission check | VF-039 integration, performance and release |
| extension | VF-030 synthetic prelabel overlay/review | VF-035 review state, correction evidence, offline UI | VF-040 usability / regression with user tester |
| benchmark | VF-031 license, split, gold and baseline protocol | VF-036 metrics incl reviewed PCR, dry run, frozen setup | VF-041 held-out audit and actual pilot/results |

Checkpoint day 7: independently runnable module/demo with real or explicitly synthetic evidence. Day 14: freeze model, mapping, confidence and pilot protocol; resolve shared contracts. Days 15–21: evaluate frozen version; no tuning on held-out results, critical changes require new independent validation. No fake metrics. Relative schedule, adjust to real availability; early finish allowed, new VF task needs human approval.

## Work without waiting
Inference uses public authorized sample/crop, mapping uses synthetic native point fixtures, confidence uses synthetic raw score/error pairs then dev outputs, UI consumes typed mock predictions, benchmark develops evaluator/gold before model completion. Missing Online authorization: offline/local primary, no bypass. If external dependency blocks, complete independent checklist in current task; ask Lead for next task if all done/blocked.

## Merge and review
One role/VF-NNN-short-title branch from updated main, one writer/worktree. No direct main push/force push/auto merge. Read other code but do not edit it. Shared interface/deps only via Lead approved change. Small PRs: task, scoped files, actual test evidence, limitations, next checkpoint. Scope/layout + full CI + human review. Integration preview may combine unmerged branches for testing only; merge reviewed role PRs first. Keep handoffs in issue/PR, not scattered notes. No real data/weights in Git.
