import assert from "node:assert/strict";
import test from "node:test";
import {selectOneFactorCandidate, validateProposalCorrectness} from "./candidate-selection.mjs";

const baseline = () => ({commonNme: 0.1, commonSupportSlots: 100, coverage: 0.99, coverageByDifficulty: {easy: 1, hard: 0.98},
  pck: 0.9, pckByDifficulty: {easy: 0.97, hard: 0.82}, hardPck: 0.82, pixelP95: 4, grossErrors: 3,
  runtimeMedian: 10, runtimeP95: 20, correctnessPass: true});
const candidate = () => ({...baseline(), commonNme: 0.09, runtimeMedian: 11, runtimeP95: 21});
const decide = (base = baseline(), next = candidate()) => selectOneFactorCandidate(base, next);

test("rejects an overall improvement that reduces hard-case PCK", () => {
  const next = candidate();
  next.hardPck = 0.81;
  next.pckByDifficulty.hard = 0.81;
  assert.equal(decide(baseline(), next).gates.hardPckPass, false);
  assert.equal(decide(baseline(), next).selectionEligible, false);
});

test("rejects a coverage drop over budget in any difficulty group", () => {
  const next = candidate();
  next.coverageByDifficulty.hard = 0.96;
  assert.equal(decide(baseline(), next).gates.coverageByDifficultyPass, false);
  assert.equal(decide(baseline(), next).selectionEligible, false);
});

test("rejects increased gross errors and invalid proposals", () => {
  const gross = candidate();
  gross.grossErrors++;
  assert.equal(decide(baseline(), gross).gates.grossErrorsPass, false);
  const invalid = candidate();
  invalid.correctnessPass = false;
  assert.equal(decide(baseline(), invalid).gates.correctnessPass, false);
});

test("empty support, null metrics, and invalid runtime cannot pass through coercion", () => {
  const empty = candidate();
  empty.commonSupportSlots = 0;
  empty.commonNme = null;
  assert.equal(decide(baseline(), empty).gates.commonSupportValid, false);
  assert.equal(decide(baseline(), empty).selectionEligible, false);
  const missing = candidate();
  missing.pixelP95 = null;
  missing.runtimeP95 = null;
  assert.equal(decide(baseline(), missing).gates.p95Pass, false);
  assert.equal(decide(baseline(), missing).gates.runtimePass, false);
});

test("a candidate passing all locked gates remains eligible", () => {
  const result = decide();
  assert.equal(result.selectionEligible, true);
  assert.ok(Object.values(result.gates).every(Boolean));
});

test("correctness gate rejects out-of-bounds, missing, malformed, and unavailable proposals", () => {
  const base = {status:"available", expectedIds:[0,1], width:10, height:8,
    predictions:[{semantic_id:0,state:"proposed",x:4,y:3},{semantic_id:1,state:"lost",x:null,y:null}]};
  assert.equal(validateProposalCorrectness(base), true);
  assert.equal(validateProposalCorrectness({...base,predictions:[{semantic_id:0,state:"proposed",x:10,y:3},{semantic_id:1,state:"lost",x:null,y:null}]}), false);
  assert.equal(validateProposalCorrectness({...base,predictions:[{semantic_id:0,state:"proposed",x:4,y:3}]}), false);
  assert.equal(validateProposalCorrectness({...base,predictions:[{semantic_id:0,state:"lost",x:0,y:null},{semantic_id:1,state:"lost",x:null,y:null}]}), false);
  assert.equal(validateProposalCorrectness({...base,status:"unavailable"}), false);
});
