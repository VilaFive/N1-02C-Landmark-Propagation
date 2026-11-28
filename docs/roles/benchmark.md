# Data, gold & independent evaluation — benchmark

Assignment: docs/PLAN.md roster or Lead-approved issue. Proposed tasks VF-031 → VF-036 → VF-041. Allowed scope: backend/app/metrics.py, importers.py, benchmark.py; backend/tests/test_face.py, test_benchmark.py; benchmark/; docs/BENCHMARK.md. Verify .github/scope.json before edits.

Prove whether prelabeling helps, with independent gold, NME and reviewed point correction rate. Coordinate labeling across five people; do not label everything alone.

## 21-day checkpoints
| Days | Task | Work / deliverable |
|---|---|---|
| 1–2 | VF-031 | Verify WFLW/in-cabin license and data access; define split, face identity and sample budget. |
| 3–4 | VF-031 | Prepare split/manifest, duplicate checks and blinded label/review assignments; hold test gold separately. |
| 5–7 | VF-031 | Build independent gold validation and baseline vs pilot protocol including no-face/missing coverage. |
| 8–10 | VF-036 | Verify NME and correction-event denominators; implement reviewed PCR from logs, retain net proxy separately. |
| 11–14 | VF-036 | Dry run with synthetic data, agree tolerance/threshold and frozen model/mapping/overlay versions. |
| 15–17 | VF-041 | Run held-out audit and controlled pilot when ready; record real counts and incomplete cases. |
| 18–21 | VF-041 | Report NME/PCR/coverage/time, uncertainty, limitations and reproducible commands. |

## Acceptance
Independent gold, split leakage checks, WFLW interocular normalization, invalid/missing/excluded cases, PCR reviewed denominator and reverted edits, paired metrics, actual sample counts, no proxy claimed as official result.

## Fallback
If data inaccessible use synthetic metric tests; if model/UI late dry-run protocol and report actual pilot blocked. Small verified gold beats unreviewed large set. Continue within assigned task only; no cross-role edits.

## Handoff
Actual commands, tests, examples, limitations, version/SHA and next checkpoint in issue/PR. Explain input/output and demonstrate to a teammate. Use Lean/Guided in START_HERE. All roles can contribute independent authorized labels/review under Benchmark protocol; never tune on hidden gold.
