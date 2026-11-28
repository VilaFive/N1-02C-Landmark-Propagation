# Ontology mapping & geometry — mapping

Assignment: docs/PLAN.md roster or Lead-approved issue. Proposed tasks VF-028 → VF-033 → VF-038. Allowed scope: packages/qc-core/src/mapping/, packages/qc-core/tests/mapping/, research/mapping/. Verify .github/scope.json before edits.

Convert model native landmarks into the target annotation ontology without guessing semantic correspondence. Own versioned WFLW-98 → VF-50 mapping and validation.

## 21-day checkpoints
| Days | Task | Work / deliverable |
|---|---|---|
| 1–2 | VF-028 | Read WFLW and authorized school diagrams; list every target ID and source semantic candidates. |
| 3–4 | VF-028 | Create reviewed correspondence table: exact/interpolated/unsupported, rationale, source IDs, side convention. |
| 5–7 | VF-028 | Implement mapping using synthetic native coordinates, explicit null and provenance, no guessed points. |
| 8–10 | VF-033 | Test mirrored/rotated/closed-eye/lip/occluded cases; validate transforms and uncertainty propagation policy with Lead. |
| 11–14 | VF-033 | Compare against independent dev target labels, freeze table and report unsupported points. |
| 15–17 | VF-038 | Audit held-out target mapping with Benchmark aggregate metrics; do not tune on hidden gold. |
| 18–21 | VF-038 | Deliver versioned mapping, evidence per group, coverage/error and demo. |

## Acceptance
All target IDs explicitly represented, verified source diagrams, exact vs interpolated vs unsupported, provenance, identity and coordinate preservation, unknown visibility, independent target gold and coverage.

## Fallback
Missing guideline/mentor confirmation: implement native passthrough and table schema with unsupported entries. Do not fabricate cross-profile mapping. Continue within assigned task only; no cross-role edits.

## Handoff
Actual commands, tests, examples, limitations, version/SHA and next checkpoint in issue/PR. Explain input/output and demonstrate to a teammate. Use Lean/Guided in START_HERE. All roles can contribute independent authorized labels/review under Benchmark protocol; never tune on hidden gold.
