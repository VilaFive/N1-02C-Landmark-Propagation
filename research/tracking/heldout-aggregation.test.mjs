import assert from "node:assert/strict";
import test from "node:test";
import {scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";
import {summarizeHeldoutDifficulty} from "./heldout-aggregation.mjs";

const score = (error, frameIndex) => scoreSyntheticFrame({sequenceId: "fixture", frameIndex, eligibleIds: [1],
  groundTruth: [{semanticId: 1, position: {x: 0, y: 0}}],
  predictions: [{semantic_id: 1, state: "proposed", x: error, y: 0}], normalizer: 10});

test("difficulty rows use only that group's pixel and runtime measurements", () => {
  const rows = [
    {difficulty: "easy", runtime_ms: 2, score: score(1, 0)},
    {difficulty: "easy", runtime_ms: 4, score: score(3, 1)},
    {difficulty: "hard", runtime_ms: 100, score: score(90, 2)},
  ];
  assert.deepEqual(summarizeHeldoutDifficulty(rows, "easy"), {
    eligible: 2, proposed: 2, lost: 0, coverage: 1, nme_micro: 0.2, pck_at_5px: 1,
    pixel_mean: 2, pixel_median: 2, pixel_p95: 3, runtime_median_ms: 3, runtime_p95_ms: 4,
    sample_count: 2,
  });
  assert.equal(summarizeHeldoutDifficulty(rows, "missing"), null);
});
