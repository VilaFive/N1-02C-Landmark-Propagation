import assert from "node:assert/strict";
import test from "node:test";
import {aggregateSyntheticFrames, commonSupportNme, eyeCornerMidpointNormalizer, scoreSyntheticFrame} from "./p3-synthetic-metrics.mjs";

const truth = [
  {semanticId: 0, position: {x: 0, y: 0}},
  {semanticId: 1, position: {x: 10, y: 0}},
  {semanticId: 2, position: {x: 20, y: 0}},
  {semanticId: 14, position: {x: 0, y: 0}},
  {semanticId: 18, position: {x: 4, y: 0}},
  {semanticId: 22, position: {x: 10, y: 0}},
  {semanticId: 26, position: {x: 14, y: 0}},
];
const normalizer = eyeCornerMidpointNormalizer(truth);
const regionForId = id => id < 5 ? "left_eyebrow" : "other";

test("eye-corner-midpoint normalizer uses independent ground-truth positions", () => {
  assert.equal(normalizer, 10);
  assert.equal(eyeCornerMidpointNormalizer([{semanticId: 14, position: {x: 1, y: 1}}]), null);
  assert.equal(eyeCornerMidpointNormalizer([
    {semanticId: 14, position: {x: 1, y: 1}}, {semanticId: 18, position: {x: 1, y: 1}},
    {semanticId: 22, position: {x: 1, y: 1}}, {semanticId: 26, position: {x: 1, y: 1}},
  ]), null);
});

test("micro/macro NME, pixel errors, coverage, unconditional and conditional PCK use explicit denominators", () => {
  const score = scoreSyntheticFrame({sequenceId: "synthetic", frameIndex: 1, eligibleIds: [0, 1, 2], groundTruth: truth,
    predictions: [{semantic_id: 0, state: "proposed", x: 3, y: 0}, {semantic_id: 1, state: "proposed", x: 10, y: 4},
      {semantic_id: 2, state: "lost", x: null, y: null}], normalizer, regionForId});
  assert.equal(score.pixelMean, 3.5);
  assert.equal(score.pixelMedian, 3.5);
  assert.equal(score.pixelP95, 4);
  assert.equal(score.nmeMicro, 0.35);
  assert.equal(score.nmeMacro, 0.35);
  assert.equal(score.coverage, 2 / 3);
  assert.equal(score.pck, 2 / 3);
  assert.equal(score.conditionalPck, 1);
  const aggregate = aggregateSyntheticFrames([score]);
  assert.equal(aggregate.nmeMicro, 0.35);
  assert.equal(aggregate.nmeMacro, 0.35);
  assert.equal(aggregate.lost, 1);
  assert.equal(aggregate.regions.find(row => row.region === "left_eyebrow").eligible, 3);
});

test("empty support and lost-only frames are N/A, and noneligible IDs do not enter denominators", () => {
  const empty = scoreSyntheticFrame({sequenceId: "synthetic", frameIndex: 1, eligibleIds: [], groundTruth: truth,
    predictions: [], normalizer});
  assert.equal(empty.coverage, null);
  assert.equal(empty.nmeMicro, null);
  assert.equal(empty.pixelMean, null);
  const lost = scoreSyntheticFrame({sequenceId: "synthetic", frameIndex: 2, eligibleIds: [0], groundTruth: truth,
    predictions: [{semantic_id: 0, state: "lost", x: null, y: null},
      {semantic_id: 99, state: "proposed", x: 0, y: 0}], normalizer});
  assert.equal(lost.eligible, 1);
  assert.equal(lost.proposed, 0);
  assert.equal(lost.nmeMicro, null);
  assert.equal(lost.pck, 0);
});

test("common-support NME compares only IDs proposed by every selected method", () => {
  const result = commonSupportNme({eligibleIds: [0, 1], groundTruth: truth, normalizer,
    predictionsByMethod: {
      A: [{semantic_id: 0, state: "proposed", x: 1, y: 0}, {semantic_id: 1, state: "lost", x: null, y: null}],
      B: [{semantic_id: 0, state: "proposed", x: 2, y: 0}, {semantic_id: 1, state: "proposed", x: 11, y: 0}],
    }});
  assert.deepEqual(result.commonIds, [0]);
  assert.equal(result.nmeByMethod.A, 0.1);
  assert.equal(result.nmeByMethod.B, 0.2);
});

test("malformed IDs, coordinates, and normalizers fail closed", () => {
  const base = {sequenceId: "synthetic", frameIndex: 0, eligibleIds: [0], groundTruth: truth, normalizer};
  assert.throws(() => scoreSyntheticFrame({...base, predictions: [
    {semantic_id: 0, state: "proposed", x: 1, y: 0}, {semantic_id: 0, state: "proposed", x: 2, y: 0}],
  }), /duplicate/);
  assert.throws(() => scoreSyntheticFrame({...base, predictions: [{semantic_id: 0, state: "proposed", x: NaN, y: 0}]}), /finite/);
  assert.throws(() => scoreSyntheticFrame({...base, predictions: [], normalizer: 0}), /finite and positive/);
  assert.throws(() => scoreSyntheticFrame({...base, eligibleIds: [77], predictions: []}), /lacks ground truth/);
  assert.throws(() => scoreSyntheticFrame({...base, groundTruth: [...truth, truth[0]], predictions: []}), /duplicate/);
  assert.throws(() => scoreSyntheticFrame({...base, predictions: [{semantic_id: 0, state: "lost", x: 0, y: 0}]}), /coordinates must be null/);
});
