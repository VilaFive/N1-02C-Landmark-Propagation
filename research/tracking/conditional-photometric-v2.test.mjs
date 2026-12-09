import assert from "node:assert/strict";
import test from "node:test";
import {createStepTracker, trackPairWithDiagnostics} from "../../dist/packages/qc-core/src/tracking/pairwise.js";
import {trackPointLK} from "../../dist/packages/qc-core/src/tracking/image.js";
import {makeValidationPair} from "./validation-fixtures.mjs";

const CONFIG = Object.freeze({windowSize: 21, maxLevel: 3, maxIterations: 30, epsilon: 0.01,
  minEigenvalue: 1e-5, coarseSearchRadius: 4, coarseSearchMinMargin: 1e-5});
const TEST_SEED = 46997;

function fixture(name, effects = {}, extra = {}) {
  return makeValidationPair({name, width: 256, height: 192, transform: {dx: 1, dy: 0.35}, effects, ...extra}, TEST_SEED);
}

async function run(input, photometricMode = "none") {
  return trackPairWithDiagnostics(input, new AbortController().signal, "m2", {...CONFIG, photometricMode});
}

async function runFbRetry(input, enabled) {
  return trackPairWithDiagnostics(input, new AbortController().signal, "m2", {...CONFIG, fbRefinementEnabled: enabled});
}

function pointSignature(frame) {
  return frame.faces.map(face => ({faceId: face.faceId, points: face.points.map(point => ({
    semanticId: point.semanticId, position: point.position, visibility: point.visibility, state: point.state,
  }))}));
}

test("conditional photometric V2 has distinct algorithm identity and records bounded decisions", async () => {
  const {input} = fixture("photo-positive", {brightness: 24});
  const candidate = await run(input, "conditional-affine-gain-bias-v2");
  assert.equal(candidate.result.status, "available");
  assert.match(candidate.result.frame.algorithm, /conditional-photometric-v2/);
  assert.ok(candidate.diagnostics.length > 0);
  assert.ok(candidate.diagnostics.some(item => item.photometricDecision?.activated), "brightness offset did not activate normalization");
  assert.ok(candidate.diagnostics.every(item => item.photometricDecision &&
    Number.isFinite(item.photometricDecision.gain ?? 1) && Number.isFinite(item.photometricDecision.bias ?? 0)));
  const baselineConfig = await createStepTracker("m2", CONFIG);
  const candidateConfig = await createStepTracker("m2", {...CONFIG, photometricMode: "conditional-affine-gain-bias-v2"});
  assert.notEqual(candidateConfig.algorithm, baselineConfig.algorithm);
  assert.notEqual(candidateConfig.configHash, baselineConfig.configHash);
  assert.equal(candidateConfig.effectiveConfig.photometricMode, "conditional-affine-gain-bias-v2");
});

test("clean, noise, blur, occlusion, and low-texture patches reject and preserve exact baseline point outputs", async t => {
  const controls = [
    ["clean", {}, {}],
    ["noise", {noiseSigma: 5}, {}],
    ["blur", {gaussianBlurRadius: 2}, {}],
    ["occlusion", {occlusion: {center: [0.5, 0.5], size: [0.2, 0.2]}}, {}],
    ["low-texture", {}, {texture: "low"}],
  ];
  for (const [name, effects, extra] of controls) {
    await t.test(name, async () => {
      const {input} = fixture(`photo-negative-${name}`, effects, extra);
      const baseline = await run(input);
      const candidate = await run(input, "conditional-affine-gain-bias-v2");
      assert.equal(baseline.result.status, "available");
      assert.equal(candidate.result.status, "available");
      assert.ok(candidate.diagnostics.every(item => item.photometricDecision?.activated === false),
        `${name} unexpectedly activated: ${candidate.diagnostics.filter(item => item.photometricDecision?.activated).length}`);
      assert.deepEqual(pointSignature(candidate.result.frame), pointSignature(baseline.result.frame));
    });
  }
});

test("conditional photometric decision remains cancellation-aware", async () => {
  const {input} = fixture("photo-cancel", {brightness: 24});
  const controller = new AbortController();
  controller.abort();
  const cancelled = await trackPairWithDiagnostics(input, controller.signal, "m2",
    {...CONFIG, photometricMode: "conditional-affine-gain-bias-v2"});
  assert.equal(cancelled.result.status, "unavailable");
  assert.equal(cancelled.result.reason, "Tracking cancelled");
});

test("invalid NaN patches are rejected without making a photometric proposal", async () => {
  const source={width:32,height:32,data:new Float32Array(32*32).fill(Number.NaN)};
  const target={width:32,height:32,data:new Float32Array(32*32).fill(0.5)};
  const flow=await trackPointLK([source],[target],{x:16,y:16},21,30,0.01,1e-5,
    new AbortController().signal,{x:0,y:0},0,false,undefined,undefined,
    {photometricMode:"conditional-affine-gain-bias-v2"});
  assert.equal(flow.ok,false);
  assert.equal(flow.photometricDecision?.activated,false);
  assert.equal(flow.photometricDecision?.reason,"non-finite-patch");
});

test("a prior lost landmark remains null and is never reactivated", async () => {
  const {input}=fixture("photo-prior-lost",{brightness:24},{missingIds:[17]});
  const candidate=await run(input,"conditional-affine-gain-bias-v2");
  const lost=candidate.result.frame.faces[0].points.find(point=>point.semanticId===17);
  assert.equal(lost.position,null);
  assert.equal(lost.visibility,"unknown");
  assert.equal(candidate.diagnostics.find(item=>item.semanticId===17).reason,"seed-point-missing");
  assert.equal(candidate.diagnostics.find(item=>item.semanticId===17).photometricDecision,undefined);
});

test("opt-in FB retry preserves baseline output and config identity when no retry is needed", async () => {
  const {input}=fixture("fb-clean");
  const baseline=await runFbRetry(input,false),candidate=await runFbRetry(input,true);
  assert.equal(candidate.result.status,"available");
  assert.match(candidate.result.frame.algorithm,/fb-refinement-v1/);
  assert.ok(candidate.diagnostics.every(item=>item.retryAttempted===false));
  assert.deepEqual(pointSignature(candidate.result.frame),pointSignature(baseline.result.frame));
  const baselineConfig=await createStepTracker("m2",CONFIG);
  const candidateConfig=await createStepTracker("m2",{...CONFIG,fbRefinementEnabled:true});
  assert.notEqual(candidateConfig.algorithm,baselineConfig.algorithm);
  assert.notEqual(candidateConfig.configHash,baselineConfig.configHash);
  assert.equal(candidateConfig.effectiveConfig.fbRefinementEnabled,true);
});

test("FB correction retry stays bounded and accepted retries pass the unchanged consistency gate", async () => {
  const {input}=fixture("fb-large-displacement",{}, {transform:{dx:18,dy:6}});
  const candidate=await runFbRetry(input,true);
  for(const item of candidate.diagnostics){
    assert.ok(item.retryCorrectionPx===undefined||item.retryCorrectionPx<=CONFIG.coarseSearchRadius*2**CONFIG.maxLevel);
    if(item.retryAccepted){
      assert.equal(item.retryAttempted,true);
      assert.ok(item.fbError<=CONFIG.fbThreshold);
    }
  }
});
