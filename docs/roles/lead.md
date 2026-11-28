# Confidence calibration & system integration — lead

Assignment: docs/PLAN.md roster or Lead-approved issue. Proposed tasks VF-029 → VF-034 → VF-039. Allowed scope: Shared contracts, packages/qc-core/src/confidence/, adapter/runtime, API bridge, CI and release. Verify .github/scope.json before edits.

Determine which predicted points deserve human review and prove uncertainty is useful. Own confidence policy and integration, not the landmark model or ontology table.

## 21-day checkpoints
| Days | Task | Work / deliverable |
|---|---|---|
| 1–2 | VF-029 | Define normalized error event, score direction/availability and confidence contract; test null/unknown cases. |
| 3–4 | VF-029 | Prepare synthetic score/error pairs; compare candidate ranking metrics and establish dev protocol with Benchmark. |
| 5–7 | VF-029 | Implement initial confidence policy and explicit unknown/missing state; no made-up probability. |
| 8–10 | VF-034 | Use authorized dev predictions to compare score or disagreement measures; fit/evaluate calibration if appropriate. |
| 11–14 | VF-034 | Freeze threshold/version, integrate model/mapping/overlay via explicit bridge; measure runtime and check CVAT permissions. |
| 15–17 | VF-039 | Integrate reviewed modules, test stale/frame/identity/coverage, evaluate frozen confidence risk/coverage with Benchmark. |
| 18–21 | VF-039 | Release reproducible offline tool, report limits and approved Online smoke only if allowed. |

## Acceptance
Raw vs calibrated vs unknown, score direction, event threshold, dev-only tuning, risk/coverage/error recall and review burden, stale predictions, multiple faces, CPU latency and no unauthorized transmission.

## Fallback
No model yet: use synthetic score/error pairs and bridge fixtures. No point score: evaluate separately justified uncertainty proxy on dev or mark unknown. No Online permission: offline only. Continue within assigned task only; no cross-role edits.

## Handoff
Actual commands, tests, examples, limitations, version/SHA and next checkpoint in issue/PR. Explain input/output and demonstrate to a teammate. Use Lean/Guided in START_HERE. All roles can contribute independent authorized labels/review under Benchmark protocol; never tune on hidden gold.
