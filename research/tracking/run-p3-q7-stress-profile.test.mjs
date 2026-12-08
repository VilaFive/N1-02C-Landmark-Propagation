import assert from "node:assert/strict";
import test from "node:test";
import {paretoFlags} from "./run-p3-q7-stress-profile.mjs";

test("Pareto NME frontier excludes unsupported null scores", () => {
  const rows = paretoFlags([
    {method:"M1", nme_micro:0.001, coverage:0.5, runtime_median_ms:10},
    {method:"M2", nme_micro:null, coverage:0, runtime_median_ms:20},
  ]);
  assert.equal(rows[0].nme_runtime_frontier, true);
  assert.equal(rows[1].nme_runtime_frontier, false);
  assert.equal(rows[1].coverage_runtime_frontier, false);
});
