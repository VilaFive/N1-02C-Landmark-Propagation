import assert from "node:assert/strict";
import {createInterface} from "node:readline";
import {assessPatchQuality} from "../../packages/qc-core/src/hardcases/patch-quality.ts";

const metricNames = {
  laplacian_variance: "laplacianVariance",
  min_eigenvalue: "minEigenvalue",
};
const counts = {tp: 0, fp: 0, fn: 0, tn: 0};
const falseStops = {};
const latency = [];
let streak = 0;

for await (const line of createInterface({input: process.stdin, crlfDelay: Infinity})) {
  const sample = JSON.parse(line);
  const context = `${sample.case} / ${sample.variant} / frame ${sample.frame}`;
  if (sample.frame === 0) streak = 0;
  const [x, y] = sample.proposal;
  const reference = Uint8Array.from(sample.reference);
  const image = {width: sample.width, height: sample.height, data: Uint8Array.from(sample.pixels)};
  const start = performance.now();
  const result = assessPatchQuality(reference, image, {x, y}, streak);
  latency.push((performance.now() - start) * 1000);
  assert.deepEqual(result.reasons, sample.reasons, context);
  assert.equal(result.action, sample.action, context);
  for (const [name, expected] of Object.entries(sample.metrics)) {
    const actual = result.metrics[metricNames[name] ?? name];
    assert.ok(Math.abs(actual - expected) <= 1e-9, `${context} / ${name}: ${actual} vs ${expected}`);
  }

  const warned = result.reasons.length > 0;
  const stopped = result.action === "stop" || result.action === "reseed";
  counts[sample.bad ? (warned ? "tp" : "fn") : (warned ? "fp" : "tn")]++;
  if (stopped && !sample.bad) falseStops[sample.case] = (falseStops[sample.case] ?? 0) + 1;
  streak = stopped ? streak + 1 : 0;
}

assert.equal(latency.length, 756, "Expected the complete synthetic experiment");
latency.sort((a, b) => a - b);
const middle = latency.length / 2;
console.log(JSON.stringify({
  parityFrames: latency.length,
  counts,
  falseStops,
  medianProbeMicroseconds: (latency[middle - 1] + latency[middle]) / 2,
}, null, 2));
