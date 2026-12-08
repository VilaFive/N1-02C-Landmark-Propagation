import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  createCopyTracker,
  createForwardBackwardTracker,
  createLucasKanadeTracker,
  createStepTracker,
  forwardBackwardError,
  estimateMotionPrior,
  passesForwardBackwardCheck,
  trackPairWithDiagnostics,
  trackReferencePairForResearch,
} from "../../../../dist/packages/qc-core/src/tracking/index.js";
import {validateStepInput, validateStepOutput} from "../../../../dist/packages/qc-core/src/tracking/validation.js";
import {buildPyramid, centralGradient, estimateCoarseDisplacement, rgbaToGray, sampleBilinear} from "../../../../dist/packages/qc-core/src/tracking/image.js";
import {createHumanSeed, propagate} from "../../../../dist/extension/src/integration/lineage.js";
import {blurTexture, makePair, makeTexture, transformTexture} from "../../../../research/tracking/synthetic-fixtures.mjs";
import {makeValidationPair} from "../../../../research/tracking/validation-fixtures.mjs";
import {hashRgba, makeSyntheticHumanSeed, runOpenLoopSequence} from "../../../../research/tracking/multiframe-runner.mjs";
import {
  scorePredictions,
  summarizeMilliseconds,
} from "../../../../research/tracking/run-steptracker-synthetic-120.mjs";

const config = {windowSize: 21, maxLevel: 2, maxIterations: 30, epsilon: 0.01, minEigenvalue: 1e-5, fbThreshold: 2};
const signal = () => new AbortController().signal;
const pointById = (frame, id) => frame.faces[0].points.find(point => point.semanticId === id);
const validPoints = frame => frame.faces[0].points.filter(point => point.position !== null);
const makeResearchPixels = (fixture, sequenceId, frameIndex, sourceFrameIndex, revision) => {
  const rgba = fixture.input.next.rgba;
  return {
    key: {sequenceId, frameIndex, revision},
    sourceFrameIndex,
    imageId: `${sequenceId}:image-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba,
    expectedRgbaSha256: hashRgba(rgba),
  };
};
const meanError = (frame, expected) => {
  const errors = expected.map(point => {
    const actual = pointById(frame, point.semanticId)?.position;
    return actual ? Math.hypot(actual.x - point.position.x, actual.y - point.position.y) : null;
  }).filter(error => error !== null);
  return errors.length ? errors.reduce((sum, error) => sum + error, 0) / errors.length : Infinity;
};

test("RGBA conversion, Gaussian pyramid, central gradient and bilinear interpolation", async () => {
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 255, 255,
  ]);
  const gray = await rgbaToGray(rgba, 2, 2, signal());
  assert.ok(Math.abs(gray.data[0] - 0.299) < 0.002);
  assert.ok(Math.abs(gray.data[1] - 0.587) < 0.002);
  assert.ok(Math.abs(gray.data[2] - 0.114) < 0.002);
  const smallPyramid = await buildPyramid(gray, 3, 3, signal());
  assert.deepEqual(smallPyramid.map(image => [image.width, image.height]), [[2, 2]]);

  const data = Float32Array.from({length: 64 * 64}, (_, i) => ((i % 64) * 2 + Math.floor(i / 64) * 3) / 255);
  const image = {width: 64, height: 64, data};
  const pyramid = await buildPyramid(image, 3, 15, signal());
  assert.deepEqual(pyramid.map(level => [level.width, level.height]), [[64, 64], [32, 32]]);
  assert.ok(Math.abs(pyramid[1].data[10 * 32 + 10] - 100 / 255) < 1e-6);
  assert.ok(Math.abs(sampleBilinear(image, 10.5, 11.5) - ((10.5 * 2 + 11.5 * 3) / 255)) < 1e-6);
  const gradient = centralGradient(image, 20, 20);
  assert.ok(Math.abs(gradient.x - 2 / 255) < 1e-6);
  assert.ok(Math.abs(gradient.y - 3 / 255) < 1e-6);
  assert.equal(centralGradient(image, 0, 0), null);
  const oddImage = {width: 65, height: 49, data: new Float32Array(65 * 49)};
  const oddPyramid = await buildPyramid(oddImage, 3, 15, signal());
  assert.deepEqual(oddPyramid.map(level => [level.width, level.height]), [[65, 49], [32, 24]]);
});

test("M0 is a non-mutating proposal baseline with target identity and stable VF50 IDs", async () => {
  const pair = makePair({transform: {dx: 7, dy: -3}});
  const before = structuredClone(pair.input.seed);
  const pixelsBefore = new Uint8ClampedArray(pair.input.previous.rgba);
  const result = await createCopyTracker().track(pair.input, signal());
  assert.equal(result.status, "available");
  assert.deepEqual(result.frame.key, pair.input.next.key);
  assert.equal(result.frame.algorithm, "copy-baseline-v1");
  assert.deepEqual(pair.input.seed, before);
  assert.deepEqual(pair.input.previous.rgba, pixelsBefore);
  assert.equal(result.frame.faces[0].points.length, 50);
  for (const point of result.frame.faces[0].points) {
    assert.equal(point.state, "proposed");
    assert.equal(point.visibility, "unknown");
    assert.deepEqual(point.position, pointById(pair.input.seed, point.semanticId).position);
  }
  assert.ok(meanError(result.frame, pair.expected) > 1);
});

test("M0 preserves missing points as lost without inventing coordinates", async () => {
  const points = [
    {semanticId: 0, position: null, visibility: "outside", state: "seed"},
    {semanticId: 49, position: {x: 80, y: 80}, visibility: "visible", state: "corrected"},
  ];
  const pair = makePair({points});
  const result = await createCopyTracker().track(pair.input, signal());
  assert.equal(result.status, "available");
  assert.deepEqual(result.frame.faces[0].points.map(point => [point.semanticId, point.position, point.state, point.visibility]), [
    [0, null, "lost", "unknown"],
    [49, {x: 80, y: 80}, "proposed", "unknown"],
  ]);
});

for (const transform of [
  {dx: 0, dy: 0},
  {dx: 4, dy: 0},
  {dx: 0, dy: -4},
  {dx: 3, dy: 2},
  {dx: 1.5, dy: -2.25},
]) {
  test(`M1 tracks synthetic translation (${transform.dx}, ${transform.dy})`, async () => {
    const pair = makePair({transform});
    const before = structuredClone(pair.input.seed);
    const bufferBefore = new Uint8ClampedArray(pair.input.previous.rgba);
    const result = await createLucasKanadeTracker(config).track(pair.input, signal());
    assert.equal(result.status, "available");
    assert.equal(result.frame.algorithm, "lucas-kanade-pyramidal-v2");
    assert.equal(result.frame.faces[0].points.length, 50);
    assert.equal(validPoints(result.frame).length, 50);
    assert.ok(meanError(result.frame, pair.expected) < 0.35, `mean error ${meanError(result.frame, pair.expected)}`);
    assert.deepEqual(result.frame.faces[0].points.map(point => point.semanticId), Array.from({length: 50}, (_, i) => i));
    assert.ok(result.frame.faces[0].points.every(point => point.state === "proposed" && point.visibility === "unknown"));
    assert.deepEqual(pair.input.seed, before);
    assert.deepEqual(pair.input.previous.rgba, bufferBefore);
  });
}

test("M1 uses the pyramid for a larger known translation", async () => {
  const pair = makePair({width: 512, height: 384, transform: {dx: 20, dy: 10}});
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m1", {...config, maxLevel: 3});
  assert.equal(run.result.status, "available");
  assert.equal(validPoints(run.result.frame).length, 50);
  assert.ok(run.diagnostics.every(item => item.levelsUsed === 4));
  assert.ok(run.diagnostics.every(item => item.forwardIterationsByLevel.length === 4));
  assert.ok(meanError(run.result.frame, pair.expected) < 0.8, `mean error ${meanError(run.result.frame, pair.expected)}`);

  const previousGray = await rgbaToGray(pair.input.previous.rgba, 512, 384, signal());
  const nextGray = await rgbaToGray(pair.input.next.rgba, 512, 384, signal());
  const previousPyramid = await buildPyramid(previousGray, 3, 21, signal());
  const nextPyramid = await buildPyramid(nextGray, 3, 21, signal());
  const coarse = await estimateCoarseDisplacement(
    previousPyramid,
    nextPyramid,
    pair.input.seed.faces[0].points[0].position,
    21,
    4,
    0.00001,
    signal(),
  );
  assert.ok(coarse?.ok);
  assert.equal(coarse.margin, coarse.runnerUpScore - coarse.bestScore);
  assert.notDeepEqual(coarse.displacement, coarse.runnerUpDisplacement);
});

test("M2 falls back from an edge-limited coarse level without losing large-motion points", async () => {
  const pair = makePair({width: 512, height: 384, transform: {dx: 32, dy: -16}});
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m2", {...config, maxLevel: 3});
  assert.equal(run.result.status, "available");
  assert.equal(validPoints(run.result.frame).length, 50);
  assert.ok(meanError(run.result.frame, pair.expected) < 0.01);
  const edgePoint = run.diagnostics.find(item => item.semanticId === 7);
  assert.ok(edgePoint);
  assert.equal(edgePoint.backwardIterationsByLevel[3], 0);
  assert.ok(edgePoint.backwardIterationsByLevel[2] > 0);
});

test("research ablation switches isolate coarse, pyramid fallback, ambiguity and backward initialization", async () => {
  const edgeMotion = makePair({width: 512, height: 384, transform: {dx: 32, dy: -16}});
  const coarseOnly = await trackPairWithDiagnostics(edgeMotion.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
    pyramidFallbackEnabled: false,
  });
  const coarseWithFallback = await trackPairWithDiagnostics(edgeMotion.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
    pyramidFallbackEnabled: true,
  });
  assert.ok(validPoints(coarseOnly.result.frame).length < 50);
  assert.equal(validPoints(coarseWithFallback.result.frame).length, 50);

  const width = 256;
  const height = 192;
  const repeated = makePair({width, height, transform: {dx: 4, dy: -2}});
  const checker = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 220 : 30;
      const offset = (y * width + x) * 4;
      checker[offset] = checker[offset + 1] = checker[offset + 2] = value;
      checker[offset + 3] = 255;
    }
  }
  repeated.input.previous.rgba.set(checker);
  repeated.input.next.rgba.set(transformTexture(checker, width, height, {dx: 4, dy: -2}));
  const factorialRuns = [];
  for (const [variant, fb, ambiguity] of [
    ["A00", false, false], ["A10", true, false], ["A01", false, true], ["A11", true, true],
  ]) {
    factorialRuns.push([variant, await trackPairWithDiagnostics(repeated.input, signal(), "m1", {
      ...config,
      forwardBackwardEnabled: fb,
      ambiguityRejectionEnabled: ambiguity,
    })]);
  }
  const runByVariant = new Map(factorialRuns);
  for (const [variant, run] of factorialRuns) {
    assert.equal(run.result.frame.algorithm, `lucas-kanade-pyramidal-p2-${variant}`);
  }
  assert.ok(validPoints(runByVariant.get("A00").result.frame).length > 0);
  assert.ok(validPoints(runByVariant.get("A10").result.frame).length > 0);
  assert.equal(validPoints(runByVariant.get("A01").result.frame).length, 0);
  assert.equal(validPoints(runByVariant.get("A11").result.frame).length, 0);
  assert.ok(runByVariant.get("A00").diagnostics.every(item => item.backwardStatus === null));
  assert.ok(runByVariant.get("A10").diagnostics.some(item => item.backwardStatus !== null));
  assert.ok(runByVariant.get("A01").diagnostics.every(item => item.reason === "ambiguous-coarse-match"));
  assert.ok(runByVariant.get("A11").diagnostics.every(item => item.reason === "ambiguous-coarse-match"));

  const smallTranslation = makePair({transform: {dx: 4, dy: -2}});
  const forwardOnly = await trackPairWithDiagnostics(smallTranslation.input, signal(), "m1", {
    ...config,
    forwardBackwardEnabled: false,
  });
  const forwardBackward = await trackPairWithDiagnostics(smallTranslation.input, signal(), "m1", {
    ...config,
    forwardBackwardEnabled: true,
  });
  const bothEnabled = await trackPairWithDiagnostics(smallTranslation.input, signal(), "m1", {
    ...config,
    forwardBackwardEnabled: true,
    ambiguityRejectionEnabled: true,
  });
  assert.equal(forwardOnly.result.status, "available");
  assert.equal(forwardBackward.result.status, "available");
  assert.ok(forwardOnly.diagnostics.every(item => item.backwardStatus === null));
  assert.ok(forwardBackward.diagnostics.some(item => item.backwardStatus !== null));
  assert.ok(bothEnabled.diagnostics.some(item => item.backwardStatus !== null));
  const ambiguityOnly = await trackPairWithDiagnostics(smallTranslation.input, signal(), "m1", {
    ...config,
    forwardBackwardEnabled: false,
    ambiguityRejectionEnabled: true,
  });
  assert.ok(validPoints(ambiguityOnly.result.frame).length > 0);
  assert.ok(ambiguityOnly.diagnostics.every(item => item.backwardStatus === null));

  const inconsistentPair = makePair({width: 256, height: 192, transform: {dx: 3, dy: -2}});
  inconsistentPair.input.next.rgba.set(makeTexture(256, 192, 135));
  const unstableCycle = await trackPairWithDiagnostics(inconsistentPair.input, signal(), "m1", {
    ...config,
    maxLevel: 3,
    coarseSearchEnabled: false,
    forwardBackwardEnabled: true,
    ambiguityRejectionEnabled: false,
  });
  assert.ok(unstableCycle.diagnostics.some(item => item.forwardStatus && item.backwardStatus === false));
  assert.ok(unstableCycle.diagnostics.some(item => item.reason === "forward-backward-inconsistent" &&
    item.backwardStatus === true && item.fbError > config.fbThreshold));

  const variants = [];
  const variantConfigs = [];
  for (const [variant, fb, ambiguity] of [
    ["A00", false, false], ["A10", true, false], ["A01", false, true], ["A11", true, true],
  ]) {
    const tracker = await createStepTracker("m1", {
      ...config,
      forwardBackwardEnabled: fb,
      ambiguityRejectionEnabled: ambiguity,
    });
    assert.equal(tracker.effectiveConfig.experiment.variant, variant);
    assert.equal(tracker.effectiveConfig.experiment.forwardBackwardEnabled, fb);
    assert.equal(tracker.effectiveConfig.experiment.ambiguityRejectionEnabled, ambiguity);
    assert.equal(tracker.algorithm, `lucas-kanade-pyramidal-p2-${variant}`);
    variants.push(tracker.configHash);
    variantConfigs.push(tracker.effectiveConfig);
  }
  assert.equal(new Set(variants).size, 4);
  assert.ok(variantConfigs.every(item => JSON.stringify(item.config) === JSON.stringify(variantConfigs[0].config)));
  assert.ok(variantConfigs.every(item => item.ablation.pyramidFallbackEnabled === variantConfigs[0].ablation.pyramidFallbackEnabled &&
    item.ablation.backwardInitializationEnabled === variantConfigs[0].ablation.backwardInitializationEnabled &&
    item.ablation.coarsePatchNormalizationEnabled === variantConfigs[0].ablation.coarsePatchNormalizationEnabled));
  const sameA00 = await createStepTracker("m1", {...config, forwardBackwardEnabled: false, ambiguityRejectionEnabled: false});
  assert.equal(sameA00.configHash, variants[0]);
  const ambiguityOnlyIdentity = await createStepTracker("m1", {...config, ambiguityRejectionEnabled: true});
  assert.equal(ambiguityOnlyIdentity.effectiveConfig.algorithm, "lucas-kanade-pyramidal-p2-A01");
  assert.deepEqual(ambiguityOnlyIdentity.effectiveConfig.experiment,
    {variant: "A01", forwardBackwardEnabled: false, ambiguityRejectionEnabled: true});
  const ambiguityOnlyM2Identity = await createStepTracker("m2", {...config, ambiguityRejectionEnabled: false});
  assert.equal(ambiguityOnlyM2Identity.effectiveConfig.algorithm, "lucas-kanade-pyramidal-p2-A10");
  assert.deepEqual(ambiguityOnlyM2Identity.effectiveConfig.experiment,
    {variant: "A10", forwardBackwardEnabled: true, ambiguityRejectionEnabled: false});
  const legacyM1 = await createStepTracker("m1", config);
  const legacyM2 = await createStepTracker("m2", config);
  assert.equal("experiment" in legacyM1.effectiveConfig, false);
  assert.equal("experiment" in legacyM2.effectiveConfig, false);
  assert.equal(legacyM1.algorithm, "lucas-kanade-pyramidal-v2");
  assert.equal(legacyM2.algorithm, "lucas-kanade-pyramidal-fb-v2");
  for (const [method, tracker] of [["m1", legacyM1], ["m2", legacyM2]]) {
    const {algorithm, config: effectiveLk, ablation: effectiveAblation, pyramidReuseEnabled} = tracker.effectiveConfig;
    const legacyHashInput = {
      algorithm,
      method,
      config: effectiveLk,
      ablation: {
        pyramidFallbackEnabled: effectiveAblation.pyramidFallbackEnabled,
        ambiguityRejectionEnabled: method === "m2",
        backwardInitializationEnabled: effectiveAblation.backwardInitializationEnabled,
        coarsePatchNormalizationEnabled: effectiveAblation.coarsePatchNormalizationEnabled,
      },
      pyramidReuseEnabled,
    };
    assert.equal(tracker.configHash, createHash("sha256").update(JSON.stringify(legacyHashInput)).digest("hex"));
  }

  const translation = makePair({width: 512, height: 384, transform: {dx: 24, dy: 12}});
  const backwardInitialized = await trackPairWithDiagnostics(translation.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
    backwardInitializationEnabled: true,
  });
  const backwardUninitialized = await trackPairWithDiagnostics(translation.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
    backwardInitializationEnabled: false,
  });
  assert.equal(backwardInitialized.result.status, "available");
  assert.equal(backwardUninitialized.result.status, "available");
  assert.ok(backwardInitialized.diagnostics.some((item, index) =>
    item.backwardIterationsByLevel.join(",") !== backwardUninitialized.diagnostics[index].backwardIterationsByLevel.join(",")));
});

test("M2 accepts consistent forward-backward tracks with the same LK configuration", async () => {
  const pair = makePair({transform: {dx: 4, dy: -2}});
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m2", config);
  assert.equal(run.result.status, "available");
  assert.equal(run.result.frame.algorithm, "lucas-kanade-pyramidal-fb-v2");
  assert.equal(validPoints(run.result.frame).length, 50);
  assert.ok(run.diagnostics.every(item => item.forwardStatus && item.backwardStatus && item.fbError <= config.fbThreshold));
  assert.ok(meanError(run.result.frame, pair.expected) < 0.35);
  assert.deepEqual(await createForwardBackwardTracker(config).track(pair.input, signal()), run.result);
});

test("coarse matching fixes the (24, 12) regression and rejects its low-FB false match", async () => {
  const pair = makePair({width: 512, height: 384, transform: {dx: 24, dy: 12}});
  const baseline = await trackPairWithDiagnostics(pair.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
    coarseSearchEnabled: false,
  });
  const falseMatch = pointById(baseline.result.frame, 5);
  const falseDiagnostic = baseline.diagnostics.find(item => item.semanticId === 5);
  assert.ok(falseMatch.position);
  assert.ok(Math.hypot(
    falseMatch.position.x - pair.expected[5].position.x,
    falseMatch.position.y - pair.expected[5].position.y,
  ) > 50);
  assert.equal(falseDiagnostic.backwardStatus, true);
  assert.ok(falseDiagnostic.fbError < config.fbThreshold);

  const corrected = await trackPairWithDiagnostics(pair.input, signal(), "m2", {
    ...config,
    maxLevel: 3,
  });
  assert.equal(validPoints(corrected.result.frame).length, 50);
  assert.ok(meanError(corrected.result.frame, pair.expected) < 0.001);
  assert.ok(corrected.diagnostics.every(item => item.coarseMatchMargin !== null));
});

test("M2 rejects ambiguous repeated texture even when the baseline FB cycle closes", async () => {
  const width = 256;
  const height = 192;
  const pair = makePair({width, height, transform: {dx: 4, dy: -2}});
  const checker = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 220 : 30;
      const offset = (y * width + x) * 4;
      checker[offset] = checker[offset + 1] = checker[offset + 2] = value;
      checker[offset + 3] = 255;
    }
  }
  pair.input.previous.rgba.set(checker);
  pair.input.next.rgba.set(transformTexture(checker, width, height, {dx: 4, dy: -2}));

  const baseline = await trackPairWithDiagnostics(pair.input, signal(), "m2", {
    ...config,
    maxLevel: 2,
    coarseSearchEnabled: false,
  });
  assert.ok(validPoints(baseline.result.frame).length > 0);
  assert.ok(baseline.diagnostics.some(item => item.backwardStatus && item.fbError <= config.fbThreshold));

  const checked = await trackPairWithDiagnostics(pair.input, signal(), "m2", {...config, maxLevel: 2});
  assert.equal(validPoints(checked.result.frame).length, 0);
  assert.ok(checked.diagnostics.every(item => item.reason === "ambiguous-coarse-match"));
});

test("low texture and aperture-problem patches become lost, not fabricated", async () => {
  const flat = makePair();
  flat.input.previous.rgba.fill(120);
  flat.input.next.rgba.fill(120);
  const flatResult = await trackPairWithDiagnostics(flat.input, signal(), "m1", config);
  assert.equal(flatResult.result.status, "available");
  assert.equal(validPoints(flatResult.result.frame).length, 0);
  assert.ok(flatResult.diagnostics.every(item => item.reason === "low-texture-or-singular-gradient"));
  assert.ok(flatResult.diagnostics.every(item => item.failureMinEigenvalue === 0));

  const width = 256;
  const height = 192;
  const stripes = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = x % 16 < 8 ? 220 : 30;
      const offset = (y * width + x) * 4;
      stripes[offset] = stripes[offset + 1] = stripes[offset + 2] = value;
      stripes[offset + 3] = 255;
    }
  }
  const aperture = makePair({points:[{semanticId: 14, position:{x:120,y:90}, visibility:"visible", state:"seed"}]});
  aperture.input.previous.rgba.set(stripes);
  aperture.input.next.rgba.set(stripes);
  const apertureRun = await trackPairWithDiagnostics(aperture.input, signal(), "m1", config);
  assert.equal(apertureRun.result.status, "available");
  assert.equal(validPoints(apertureRun.result.frame).length, 0);
});

test("boundary loss is represented as null instead of clamping coordinates", async () => {
  const pair = makePair({
    points: [{semanticId: 0, position: {x: 250, y: 90}, visibility: "visible", state: "seed"}],
    transform: {dx: 12, dy: 0},
  });
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m1", config);
  assert.equal(run.result.status, "available");
  assert.equal(pointById(run.result.frame, 0).position, null);
  assert.equal(pointById(run.result.frame, 0).state, "lost");
  assert.equal(pointById(run.result.frame, 0).visibility, "unknown");
});

test("scale, rotation, blur, brightness, noise and partial occlusion remain explicit stress cases", async () => {
  const pair = makePair({transform: {dx: 1, dy: -1, scale: 1.02, angle: 0.025}});
  const blurred = blurTexture(pair.input.next.rgba, pair.input.next.width, pair.input.next.height, 1);
  pair.input.next.rgba.set(blurred);
  for (let i = 0; i < pair.input.next.rgba.length; i += 4) {
    pair.input.next.rgba[i] = Math.min(255, pair.input.next.rgba[i] + 12);
  }
  for (let i = 0; i < pair.input.next.rgba.length; i += 97) {
    pair.input.next.rgba[i] = (pair.input.next.rgba[i] + (i % 251)) & 255;
  }
  const center = pair.input.seed.faces[0].points[20].position;
  const occlusionX = Math.floor(center.x);
  const occlusionY = Math.floor(center.y);
  for (let y = occlusionY - 5; y <= occlusionY + 5; y++) {
    for (let x = occlusionX - 5; x <= occlusionX + 5; x++) {
      const offset = (y * pair.input.next.width + x) * 4;
      pair.input.next.rgba.fill(0, offset, offset + 3);
    }
  }
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m2", config);
  assert.equal(run.result.status, "available");
  assert.equal(run.result.frame.faces[0].points.length, 50);
  const survivingPoints = validPoints(run.result.frame).length;
  assert.ok(survivingPoints > 0 && survivingPoints < 50);
  assert.ok(run.result.frame.faces[0].points.every(point =>
    point.position === null || (Number.isFinite(point.position.x) && Number.isFinite(point.position.y))));
  assert.ok(run.result.frame.faces[0].points.every(point => point.visibility === "unknown"));
});

test("M2 uses Euclidean FB error with an inclusive threshold", () => {
  const error = forwardBackwardError({x: 10, y: 10}, {x: 12, y: 11});
  assert.equal(error, Math.sqrt(5));
  assert.equal(passesForwardBackwardCheck(error, Math.sqrt(5)), true);
  assert.equal(passesForwardBackwardCheck(error, 2), false);
  assert.equal(passesForwardBackwardCheck(null, 2), false);
});

test("validation rejects bad identity, order, dimensions, buffers, IDs, seed state and coordinates", async () => {
  const tracker = createLucasKanadeTracker(config);
  const pair = makePair();
  const cases = [
    {...pair.input, next: {...pair.input.next, key: {...pair.input.next.key, sequenceId: "other"}}},
    {...pair.input, next: {...pair.input.next, key: {...pair.input.next.key, frameIndex: 2}}},
    {...pair.input, seed: {...pair.input.seed, key: {...pair.input.seed.key, revision: "stale"}}},
    {...pair.input, next: {...pair.input.next, width: 255}},
    {...pair.input, previous: {...pair.input.previous, rgba: new Uint8ClampedArray(4)}},
    {...pair.input, seed: {...pair.input.seed, profile: "other"}},
    {...pair.input, seed: {...pair.input.seed, source: "remote"}},
    {...pair.input, next: {...pair.input.next, key: {...pair.input.next.key, revision: ""}}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      pair.input.seed.faces[0].points[0], pair.input.seed.faces[0].points[0],
    ]}]}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      {...pair.input.seed.faces[0].points[0], semanticId: 50},
    ]}]}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      {...pair.input.seed.faces[0].points[0], position: {x: Number.NaN, y: 1}},
    ]}]}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      {...pair.input.seed.faces[0].points[0], position: {x: Number.POSITIVE_INFINITY, y: 1}},
    ]}]}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      {...pair.input.seed.faces[0].points[0], position: {x: pair.input.seed.width, y: 1}},
    ]}]}},
    {...pair.input, seed: {...pair.input.seed, faces: [
      pair.input.seed.faces[0], {...pair.input.seed.faces[0]},
    ]}},
    {...pair.input, seed: {...pair.input.seed, faces: [{...pair.input.seed.faces[0], points: [
      {...pair.input.seed.faces[0].points[0], state: "proposed"},
    ]}]}},
  ];
  for (const invalid of cases) {
    assert.equal((await tracker.track(invalid, signal())).status, "unavailable");
  }
  assert.equal((await tracker.track(null, signal())).status, "unavailable");
  assert.equal((await tracker.track(pair.input, null)).status, "unavailable");
  assert.throws(() => createLucasKanadeTracker({windowSize: 4}), /windowSize/);
  assert.throws(() => createForwardBackwardTracker({fbThreshold: 0}), /fbThreshold/);
  assert.throws(() => createLucasKanadeTracker({coarseSearchRadius: 0}), /coarseSearchRadius/);
  assert.throws(() => createLucasKanadeTracker({coarseSearchMinMargin: Number.NaN}), /coarseSearchMinMargin/);
  assert.throws(() => createLucasKanadeTracker({maxLevel: 5}), /maxLevel/);
  assert.throws(() => createLucasKanadeTracker({maxIterations: 0}), /maxIterations/);
  assert.throws(() => createLucasKanadeTracker({epsilon: Number.NaN}), /epsilon/);
  assert.throws(() => createLucasKanadeTracker({minEigenvalue: -1}), /minEigenvalue/);
});

test("research maxLevel 4 builds an additional pyramid level without changing defaults", async () => {
  const pair = makePair({width: 512, height: 384, seed: 74104, transform: {dx: 2, dy: -1}});
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m1", {...config, maxLevel: 4});
  assert.equal(run.result.status, "available");
  assert.equal(run.result.frame.algorithm, "lucas-kanade-pyramidal-v2");
  assert.equal(createLucasKanadeTracker().algorithm, "lucas-kanade-pyramidal-v2");
  assert.ok(run.result.frame.faces[0].points.every(point => point.position === null ||
    (Number.isFinite(point.position.x) && Number.isFinite(point.position.y))));
});

test("missing and duplicate-coordinate landmarks preserve their semantic IDs", async () => {
  const points = [
    {semanticId: 14, position: {x: 80, y: 80}, visibility: "visible", state: "seed"},
    {semanticId: 15, position: {x: 80, y: 80}, visibility: "visible", state: "seed"},
    {semanticId: 16, position: null, visibility: "unknown", state: "seed"},
  ];
  const pair = makePair({points, transform: {dx: 2, dy: 1}});
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m2", config);
  assert.equal(run.result.status, "available");
  assert.deepEqual(run.result.frame.faces[0].points.map(point => point.semanticId), [14, 15, 16]);
  assert.deepEqual(run.result.frame.faces[0].points.map(point => point.position === null), [false, false, true]);
});

test("generalization fixtures separate eligibility, observability, missing seeds and shuffled semantic IDs", async () => {
  const shuffled = makeValidationPair({
    name: "fixture-shuffled",
    group: "geometry-data",
    shufflePoints: true,
    transform: {dx: 2, dy: -1},
  }, 73149);
  assert.deepEqual(
    shuffled.input.seed.faces[0].points.map(point => point.semanticId),
    Array.from({length: 50}, (_, index) => 49 - index),
  );
  assert.equal(shuffled.eligible.length, 50);
  const shuffledRun = await trackPairWithDiagnostics(shuffled.input, signal(), "m1", {
    ...config,
    maxLevel: 3,
  });
  assert.equal(shuffledRun.result.status, "available");
  assert.deepEqual(
    shuffledRun.result.frame.faces[0].points.map(point => point.semanticId),
    shuffled.input.seed.faces[0].points.map(point => point.semanticId),
  );
  for (const point of shuffledRun.result.frame.faces[0].points) {
    const expected = shuffled.expected.find(target => target.semanticId === point.semanticId).position;
    assert.ok(point.position);
    assert.ok(Math.hypot(point.position.x - expected.x, point.position.y - expected.y) < 0.5);
  }

  const partialLoss = makeValidationPair({
    name: "fixture-partial-loss",
    group: "geometry-data",
    missingIds: [1, 8, 17, 26, 35, 44],
  }, 73149);
  assert.equal(partialLoss.eligible.length, 44);
  assert.equal(partialLoss.missingSeed.length, 6);

  const fullLoss = makeValidationPair({
    name: "fixture-complete-loss",
    group: "geometry-data",
    effects: {completeLoss: true},
    observable: false,
  }, 73149);
  assert.equal(fullLoss.eligible.length, 0);
  assert.equal(fullLoss.unobservable.length, 50);
  const unsupported = await createCopyTracker().track(fullLoss.input, signal());
  assert.equal(unsupported.status, "available");
  assert.equal(validPoints(unsupported.frame).length, 50);

  const leavingFrame = makeValidationPair({
    name: "fixture-out-of-frame",
    group: "geometry-data",
    transform: {dx: 180, dy: 0},
  }, 73149);
  assert.ok(leavingFrame.outsideFrame.length > 0);
  assert.equal(leavingFrame.eligible.length + leavingFrame.outsideFrame.length, 50);

  const invalidSeed = makeValidationPair({
    name: "fixture-invalid-seed",
    group: "geometry-data",
    points: "outside-seed",
  }, 73149);
  assert.equal((await createCopyTracker().track(invalidSeed.input, signal())).status, "unavailable");
});

test("BP1 face proxy assigns all 50 IDs by driver anatomy and landmark order", () => {
  const fixture = makeValidationPair({
    name: "bp1-semantic-layout",
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "open-mouth",
  }, 73149);
  const points = new Map(fixture.input.seed.faces[0].points.map(point => [point.semanticId, point.position]));
  const x = id => points.get(id).x;
  const y = id => points.get(id).y;
  const centerX = fixture.metadata.width / 2;

  assert.deepEqual([...points.keys()], Array.from({length: 50}, (_, id) => id));
  assert.ok(x(0) > x(4) && x(0) > centerX);
  assert.ok(x(5) > x(9) && x(5) < centerX);
  assert.ok(Math.abs(x(10) - (x(18) + x(22)) / 2) < 1e-9);
  assert.ok(y(10) < y(11) && y(11) < y(12) && y(12) < y(13));

  assert.ok(x(14) > x(15) && x(15) > x(16) && x(16) > x(17) && x(17) > x(18));
  assert.ok(x(18) < x(19) && x(19) < x(20) && x(20) < x(21) && x(21) < x(14));
  assert.ok(y(16) < y(20));
  assert.ok(x(22) > x(23) && x(23) > x(24) && x(24) > x(25) && x(25) > x(26));
  assert.ok(x(26) < x(27) && x(27) < x(28) && x(28) < x(29) && x(29) < x(22));
  assert.ok(y(24) < y(28));

  assert.ok(x(30) > x(31) && x(31) > x(32) && x(32) > x(33) &&
    x(33) > x(34) && x(34) > x(35) && x(35) > x(36));
  assert.ok(y(33) < y(31) && y(33) < y(35));
  assert.ok(x(36) < x(37) && x(37) < x(38) && x(38) < x(39) &&
    x(39) < x(40) && x(40) < x(41) && x(41) < x(30));
  assert.ok(y(39) > y(37) && y(39) > y(41));
  assert.ok(x(42) > x(43) && x(43) > x(44) && x(44) > x(45) && x(45) > x(46));
  assert.ok(y(44) < y(43) && y(44) < y(45));
  assert.ok(x(46) < x(47) && x(47) < x(48) && x(48) < x(49) && x(49) < x(42));
  assert.ok(y(48) > y(47) && y(48) > y(49));
});

test("multi-frame research preserves reviewed-seed lineage and never revives lost drafts", async () => {
  const sequenceId = "synthetic-lineage-regression";
  const blankSeedFrame = makeValidationPair({
    name: "lineage-blank-source",
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    effects: {completeLoss: true},
    observable: false,
  }, 73149);
  const targetFrames = [1, 2].map(frameIndex => makeValidationPair({
    name: `lineage-target-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex, dy: 0},
  }, 73149));
  const framePixels = [blankSeedFrame, ...targetFrames].map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, 3900 + frameIndex, "lineage-frame"));
  const seedFrame = structuredClone(blankSeedFrame.input.seed);
  seedFrame.key = {...framePixels[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, framePixels[0].sourceFrameIndex);
  const seedBefore = structuredClone(humanSeed);

  const run = await runOpenLoopSequence({
    frameCount: framePixels.length,
    getFramePixels: async frameIndex => framePixels[frameIndex],
    humanSeed,
    reviewStatus: "synthetic_fixture",
    method: "M1",
    options: {...config, coarseSearchEnabled: false},
    signal: signal(),
  });

  assert.deepEqual(humanSeed, seedBefore);
  assert.deepEqual(run.lineage.humanSeed, humanSeed.ref);
  assert.deepEqual(run.reviewedSeed, humanSeed.frame);
  assert.equal(run.predictions.length, 2);
  assert.equal(run.peakCachedRgbaBytes, framePixels[0].width * framePixels[0].height * 4);
  const reuseStats = {cacheHits: 0, cacheMisses: 0, contentHashMs: 0};
  const reusedRun = await runOpenLoopSequence({
    frameCount: framePixels.length,
    getFramePixels: async frameIndex => framePixels[frameIndex],
    humanSeed,
    reviewStatus: "synthetic_fixture",
    method: "M1",
    options: {
      ...config,
      coarseSearchEnabled: false,
      pyramidReuseEnabled: true,
      pyramidReuseStats: reuseStats,
    },
    signal: signal(),
  });
  assert.deepEqual(reusedRun.predictions.map(prediction => prediction.frame), run.predictions.map(prediction => prediction.frame));
  assert.deepEqual(humanSeed, seedBefore);
  assert.equal(reuseStats.cacheHits, 1);
  assert.equal(reuseStats.cacheMisses, 3);
  assert.ok(reuseStats.contentHashMs > 0);

  for (const [index, prediction] of run.predictions.entries()) {
    assert.deepEqual(prediction.sourceDraftKey, framePixels[index].key);
    assert.deepEqual(prediction.frame.key, framePixels[index + 1].key);
    assert.deepEqual(
      prediction.frame.faces[0].points.map(point => point.semanticId),
      Array.from({length: 50}, (_, id) => id),
    );
    assert.ok(prediction.frame.faces[0].points.every(point =>
      point.position === null && point.state === "lost" && point.visibility === "unknown"));
  }
});

test("pyramid reuse rejects stale bytes and frame identity and keeps cancellation inert", async () => {
  const sequenceId = "synthetic-pyramid-cache";
  const fixtures = [0, 1].map(frameIndex => makeValidationPair({
    name: `pyramid-cache-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex, dy: 0},
  }, 73149));
  const framePixels = fixtures.map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, 5000 + frameIndex, "cache-revision-1"));
  const seedFrame = structuredClone(fixtures[0].input.seed);
  seedFrame.key = {...framePixels[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, framePixels[0].sourceFrameIndex);
  const stats = {cacheHits: 0, cacheMisses: 0, contentHashMs: 0};
  const schedulerStats = {yieldCount: 0, waitMs: 0};
  const tracker = await createStepTracker("m1", {
    ...config,
    coarseSearchEnabled: false,
    pyramidReuseEnabled: true,
    pyramidReuseStats: stats,
    schedulerStats,
  });
  const originalInput = {
    previous: framePixels[0],
    next: framePixels[1],
    reference: humanSeed.frame,
    humanSeed: humanSeed.ref,
  };
  assert.equal((await tracker.track(originalInput, signal())).status, "available");
  assert.equal(stats.cacheMisses, 2);
  assert.ok(schedulerStats.yieldCount > 0);
  assert.ok(schedulerStats.waitMs > 0);

  const sequenceB = "synthetic-pyramid-cache-b";
  const sequenceSeedFrame = structuredClone(seedFrame);
  sequenceSeedFrame.key = {...sequenceSeedFrame.key, sequenceId: sequenceB};
  const sequenceSeed = await makeSyntheticHumanSeed(sequenceSeedFrame, framePixels[0].sourceFrameIndex);
  const sequenceInput = {
    previous: {...framePixels[0], key: {...framePixels[0].key, sequenceId: sequenceB}},
    next: {...framePixels[1], key: {...framePixels[1].key, sequenceId: sequenceB}},
    reference: sequenceSeed.frame,
    humanSeed: sequenceSeed.ref,
  };
  assert.equal((await tracker.track(sequenceInput, signal())).status, "available");
  assert.equal(stats.cacheMisses, 4);
  assert.equal(stats.cacheHits, 0);

  const revisionSeedFrame = structuredClone(sequenceSeedFrame);
  revisionSeedFrame.key = {...revisionSeedFrame.key, revision: "cache-revision-2"};
  const revisionSeed = await makeSyntheticHumanSeed(revisionSeedFrame, framePixels[0].sourceFrameIndex);
  const revisionInput = {
    previous: {...sequenceInput.previous, key: {...sequenceInput.previous.key, revision: "cache-revision-2"}},
    next: {...sequenceInput.next, key: {...sequenceInput.next.key, revision: "cache-revision-2"}},
    reference: revisionSeed.frame,
    humanSeed: revisionSeed.ref,
  };
  assert.equal((await tracker.track(revisionInput, signal())).status, "available");
  assert.equal(stats.cacheMisses, 6);
  assert.equal(stats.cacheHits, 0);

  framePixels[1].rgba[0] = (framePixels[1].rgba[0] + 1) % 256;
  const changedInput = {
    ...revisionInput,
    previous: {...revisionInput.previous, rgba: framePixels[0].rgba},
    next: {...revisionInput.next, rgba: framePixels[1].rgba},
  };
  assert.equal((await tracker.track(changedInput, signal())).status, "available");
  assert.equal(stats.cacheMisses, 7);
  assert.equal(stats.cacheHits, 1);

  const hitsBeforeInFlightCancel = stats.cacheHits;
  const missesBeforeInFlightCancel = stats.cacheMisses;
  const inFlightAbort = new AbortController();
  const inFlight = tracker.track(originalInput, inFlightAbort.signal);
  inFlightAbort.abort();
  assert.equal((await inFlight).status, "unavailable");
  assert.equal(stats.cacheHits, hitsBeforeInFlightCancel);
  assert.equal(stats.cacheMisses, missesBeforeInFlightCancel);

  const hashBeforeCancellation = stats.contentHashMs;
  const cancelled = new AbortController();
  cancelled.abort();
  assert.equal((await tracker.track(originalInput, cancelled.signal)).status, "unavailable");
  assert.equal(stats.cacheMisses, 7);
  assert.equal(stats.contentHashMs, hashBeforeCancellation);

  const changedConfigTracker = await createStepTracker("m1", {
    ...config,
    coarseSearchEnabled: false,
    windowSize: 23,
    pyramidReuseEnabled: true,
  });
  assert.notEqual(changedConfigTracker.configHash, tracker.configHash);
});

test("BP1 research first-pair output matches runtime M1/M2 without relabeling drafts", async () => {
  const sequenceId = "synthetic-bp1-runtime-parity";
  const fixtures = [0, 1].map(frameIndex => makeValidationPair({
    name: `bp1-runtime-parity-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex * 1.2, dy: frameIndex * 0.65},
  }, 884213));
  const frames = fixtures.map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, frameIndex, "bp1-runtime-parity"));
  const seedFrame = structuredClone(fixtures[0].input.seed);
  seedFrame.key = {...frames[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, frames[0].sourceFrameIndex);

  for (const method of ["M1", "M2"]) {
    const pair = {previous: frames[0], next: frames[1], seed: humanSeed.frame};
    const runtime = await trackPairWithDiagnostics(pair, signal(), method.toLowerCase(), {
      ...config,
      maxLevel: 3,
    });
    const research = await runOpenLoopSequence({
      frameCount: frames.length,
      getFramePixels: async frameIndex => frames[frameIndex],
      humanSeed,
      reviewStatus: "synthetic_fixture",
      method,
      options: {...config, maxLevel: 3},
      signal: signal(),
    });

    assert.equal(runtime.result.status, "available");
    assert.deepEqual(runtime.result.frame.faces, research.predictions[0].frame.faces);
    assert.equal(research.predictions[0].lineage.configHash, research.configHash);
  }
});

test("120-frame scorer keeps lost eligible slots and reports unsupported proposals separately", () => {
  assert.deepEqual(summarizeMilliseconds([1, 2, 3, 4]), {
    count: 4,
    mean_ms: 2.5,
    median_ms: 2.5,
    p95_ms: 4,
    max_ms: 4,
  });

  const scored = scorePredictions([{
    frame: {
      key: {frameIndex: 1},
      faces: [{points: [
        {semanticId: 0, position: {x: 13, y: 14}},
        {semanticId: 1, position: {x: 25, y: 20}},
        {semanticId: 2, position: {x: 36, y: 30}},
        {semanticId: 3, position: null},
      ]}],
    },
  }], [null, {
    expected: [
      {semanticId: 0, position: {x: 10, y: 10}},
      {semanticId: 1, position: {x: 20, y: 20}},
      {semanticId: 2, position: {x: 30, y: 30}},
      {semanticId: 3, position: {x: 40, y: 40}},
    ],
    eligible: [0, 2, 3],
    unobservable: [1],
  }]);

  assert.equal(scored.total_slots, 4);
  assert.equal(scored.eligible, 3);
  assert.equal(scored.proposed, 3);
  assert.equal(scored.proposed_eligible, 2);
  assert.equal(scored.lost_eligible, 1);
  assert.equal(scored.correct_within_5px_per_eligible.count, 1);
  assert.equal(scored.wrong_over_5px_on_eligible_proposals, 1);
  assert.equal(scored.proposed_on_unobservable, 1);
  assert.equal(scored.coverage, 2 / 3);
  assert.equal(scored.error_px_on_all_proposed_with_known_truth.p95_px, 6);
  assert.equal(scored.error_px_on_all_proposed_with_known_truth.max_px, 6);
});

test("multi-frame research drafts do not relax the reviewed-seed PairwiseTracker contract", async () => {
  const sequenceId = "synthetic-lineage-contract";
  const fixtures = [0, 1, 2].map(frameIndex => makeValidationPair({
    name: `lineage-contract-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex, dy: 0},
  }, 73149));
  const framePixels = fixtures.map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, 690 + frameIndex, "contract-frame"));
  const seedFrame = structuredClone(fixtures[0].input.seed);
  seedFrame.key = {...framePixels[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, framePixels[0].sourceFrameIndex);
  const run = await runOpenLoopSequence({
    frameCount: framePixels.length,
    getFramePixels: async frameIndex => framePixels[frameIndex],
    humanSeed,
    reviewStatus: "synthetic_fixture",
    method: "M0",
    signal: signal(),
  });
  const draft = run.predictions[0].frame;
  assert.ok(draft.faces[0].points.every(point => point.state === "proposed"));
  const rejected = await createLucasKanadeTracker(config).track({
    previous: framePixels[1],
    next: framePixels[2],
    seed: draft,
  }, signal());
  assert.equal(rejected.status, "unavailable");
  assert.match(rejected.reason, /unreviewed landmark/i);
});

test("multi-frame research rejects repeated source images and nonconsecutive mapping", async () => {
  const sequenceId = "synthetic-lineage-mapping";
  const fixtures = [0, 1, 2].map(frameIndex => makeValidationPair({
    name: `lineage-mapping-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
  }, 73149));
  const framePixels = fixtures.map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, 3900 + frameIndex, "mapping-frame"));
  const seedFrame = structuredClone(fixtures[0].input.seed);
  seedFrame.key = {...framePixels[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, framePixels[0].sourceFrameIndex);
  const duplicatedImage = framePixels.map(frame => ({...frame}));
  duplicatedImage[2].imageId = duplicatedImage[0].imageId;
  await assert.rejects(() => runOpenLoopSequence({
    frameCount: duplicatedImage.length,
    getFramePixels: async frameIndex => duplicatedImage[frameIndex],
    humanSeed,
    reviewStatus: "synthetic_fixture",
    method: "M0",
    signal: signal(),
  }), /repeated source image/i);

  const skippedSourceIndex = framePixels.map(frame => ({...frame}));
  skippedSourceIndex[2].sourceFrameIndex += 1;
  await assert.rejects(() => runOpenLoopSequence({
    frameCount: skippedSourceIndex.length,
    getFramePixels: async frameIndex => skippedSourceIndex[frameIndex],
    humanSeed,
    reviewStatus: "synthetic_fixture",
    method: "M0",
    signal: signal(),
  }), /identity, mapping or gap/i);
});

test("multi-frame research requires reviewed seed status and exact pixel hashes", async () => {
  const sequenceId = "synthetic-lineage-validation";
  const fixtures = [0, 1].map(frameIndex => makeValidationPair({
    name: `lineage-validation-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
  }, 73149));
  const frames = fixtures.map((fixture, frameIndex) =>
    makeResearchPixels(fixture, sequenceId, frameIndex, 120 + frameIndex, "validation-frame"));
  const seedFrame = structuredClone(fixtures[0].input.seed);
  seedFrame.key = {...frames[0].key};
  const humanSeed = await makeSyntheticHumanSeed(seedFrame, frames[0].sourceFrameIndex);
  const args = {
    frameCount: frames.length,
    getFramePixels: async frameIndex => frames[frameIndex],
    humanSeed,
    method: "M0",
    signal: signal(),
  };

  await assert.rejects(() => runOpenLoopSequence({...args, reviewStatus: "pending_review"}),
    /pending_review is not usable/i);
  const corrupted = frames.map(frame => ({...frame}));
  corrupted[1].expectedRgbaSha256 = "0".repeat(64);
  await assert.rejects(() => runOpenLoopSequence({
    ...args,
    reviewStatus: "synthetic_fixture",
    getFramePixels: async frameIndex => corrupted[frameIndex],
  }), /RGBA SHA-256 mismatch/i);
});

test("legacy PairwiseTracker keeps its reviewed-seed contract and partial point loss", async () => {
  const pair = makePair({
    width: 96,
    height: 96,
    points: [
      {semanticId: 0, position: {x: 96, y: 10}, visibility: "outside", state: "seed"},
      {semanticId: 49, position: {x: 40, y: 40}, visibility: "visible", state: "seed"},
    ],
  });
  const rejected = await createLucasKanadeTracker(config).track(pair.input, signal());
  assert.equal(rejected.status, "unavailable");
  assert.match(rejected.reason, /invalid seed landmark coordinate/i);

  const outsidePair = makePair({
    width: 96,
    height: 96,
    transform: {dx: 100, dy: 0},
    points: [
      {semanticId: 0, position: {x: 10, y: 10}, visibility: "visible", state: "seed"},
      {semanticId: 49, position: {x: 40, y: 40}, visibility: "visible", state: "seed"},
    ],
  });
  const partial = await createLucasKanadeTracker({...config, coarseSearchEnabled: false}).track(outsidePair.input, signal());
  assert.equal(partial.status, "available");
  assert.ok(partial.frame.faces[0].points.every(point =>
    point.position === null ||
    (point.position.x >= 0 && point.position.x < 96 && point.position.y >= 0 && point.position.y < 96)));
});

test("I4 StepTracker rejects an invalid human seed and validates isolated edge loss", async () => {
  const pair = makePair({width: 256, height: 192});
  const seed = structuredClone(pair.input.seed);
  seed.key = {sequenceId: "step-sequence", frameIndex: 0, revision: "seed-revision"};
  const input = {
    previous: {...pair.input.previous, key: seed.key},
    next: {...pair.input.next, key: {sequenceId: "step-sequence", frameIndex: 1, revision: "seed-revision"}},
    reference: seed,
    humanSeed: {
      sequenceId: "step-sequence",
      originalFrame: 3900,
      cvatFrame: 0,
      contentHash: "a".repeat(64),
    },
  };
  const tracker = await createStepTracker("m1", {...config, coarseSearchEnabled: false});
  for (const position of [
    {x: input.reference.width, y: 10},
    {x: 10, y: input.reference.height},
  ]) {
    const invalidSeed = structuredClone(input);
    invalidSeed.reference.faces[0].points[0].position = position;
    const rejected = await tracker.track(invalidSeed, signal());
    assert.equal(rejected.status, "unavailable");
    assert.match(rejected.reason, /seed qc/i);
  }

  const outsideSeed = structuredClone(input);
  outsideSeed.reference.faces[0].points[0] = {
    ...outsideSeed.reference.faces[0].points[0],
    position: null,
    visibility: "outside",
  };
  const outsideResult = await tracker.track(outsideSeed, signal());
  assert.equal(outsideResult.status, "available");
  const outsidePoint = pointById(outsideResult.frame, 0);
  assert.equal(outsidePoint.position, null);
  assert.equal(outsidePoint.visibility, "unknown");
  assert.equal(outsidePoint.state, "lost");
  assert.equal(outsideResult.reasons["synthetic-driver:0"], "seed-outside");

  assert.equal(validateStepInput(input, signal()), null);
  const edgeFrame = {
    ...seed,
    key: input.next.key,
    algorithm: tracker.algorithm,
    faces: seed.faces.map(face => ({
      ...face,
      points: face.points.map(point => ({
        ...point,
        position: point.semanticId === 0 ? {x: input.next.width, y: 10} : point.position,
        visibility: "unknown",
        state: "proposed",
      })),
    })),
  };
  assert.equal(validateStepOutput(edgeFrame, input, tracker.algorithm, {
    "synthetic-driver:0": "edge",
  }), null);
  assert.notEqual(edgeFrame.faces[0].points[0].position, null);
  assert.equal(edgeFrame.faces[0].points.filter(point => point.state === "proposed").length, 50);

  const draftPreviousKey = input.next.key;
  const invalidDraftInput = {
    ...input,
    previous: {...input.next, key: draftPreviousKey},
    next: {...input.next, key: {...draftPreviousKey, frameIndex: 2}},
    reference: {...edgeFrame, key: draftPreviousKey},
  };
  assert.match(validateStepInput(invalidDraftInput, signal()), /draft point must have finite coordinates/i);
});

test("I5 StepTracker chains a draft without relabelling and retains root lineage metadata", async () => {
  const width = 256;
  const height = 192;
  const pair0 = makePair({width, height, transform: {dx: 1, dy: 0}});
  const seed = structuredClone(pair0.input.seed);
  seed.key = {sequenceId: "step-sequence", frameIndex: 0, revision: "seed-revision"};
  const root = {
    sequenceId: "step-sequence",
    originalFrame: 3900,
    cvatFrame: 0,
    contentHash: "b".repeat(64),
  };
  const previous0 = {...pair0.input.previous, key: seed.key};
  const next1 = {sequenceId: "step-sequence", frameIndex: 1, revision: "seed-revision"};
  const next2 = {sequenceId: "step-sequence", frameIndex: 2, revision: "seed-revision"};
  const tracker = await createStepTracker("m1", {...config, coarseSearchEnabled: false});
  assert.match(tracker.configHash, /^[0-9a-f]{64}$/);
  const sameConfigTracker = await createStepTracker("m1", {...config, coarseSearchEnabled: false});
  const changedConfigTracker = await createStepTracker("m1", {
    ...config,
    coarseSearchEnabled: false,
    windowSize: 15,
  });
  assert.equal(sameConfigTracker.configHash, tracker.configHash);
  assert.notEqual(changedConfigTracker.configHash, tracker.configHash);

  const firstInput = {
    previous: previous0,
    next: {...pair0.input.next, key: next1},
    reference: seed,
    humanSeed: root,
  };
  const draft1 = await tracker.track(firstInput, signal());
  assert.equal(draft1.status, "available");
  assert.equal(draft1.frame.algorithm, tracker.algorithm);
  assert.ok(draft1.frame.faces[0].points.every(point =>
    point.visibility === "unknown" && ["proposed", "lost"].includes(point.state)));
  const draftSnapshot = structuredClone(draft1.frame);

  const secondPixels = transformTexture(pair0.input.next.rgba, width, height, {dx: 1, dy: 0});
  const draft2 = await tracker.track({
    previous: {...pair0.input.next, key: next1},
    next: {key: next2, width, height, rgba: secondPixels},
    reference: draft1.frame,
    humanSeed: root,
  }, signal());
  assert.equal(draft2.status, "available");
  assert.deepEqual(draft1.frame, draftSnapshot);
  assert.deepEqual(draft2.frame.key, next2);
  assert.equal(draft2.frame.algorithm, tracker.algorithm);
  assert.ok(Object.keys(draft2.reasons).every(key => /^synthetic-driver:\d+$/.test(key)));
  assert.ok(draft2.frame.faces[0].points.every(point => point.visibility === "unknown"));
});

test("opt-in step diagnostics classify stages and preserve exact output", async () => {
  const pair = makePair({width: 256, height: 192, transform: {dx: 2, dy: 1}});
  const seed = structuredClone(pair.input.seed);
  seed.key = {sequenceId: "diagnostic-sequence", frameIndex: 0, revision: "r1"};
  seed.faces[0].points[0] = {...seed.faces[0].points[0], position: null, visibility: "outside"};
  const input = {
    previous: {...pair.input.previous, key: seed.key},
    next: {...pair.input.next, key: {...seed.key, frameIndex: 1}},
    reference: seed,
    humanSeed: {sequenceId: seed.key.sequenceId, originalFrame: 3900, cvatFrame: 0, contentHash: "c".repeat(64)},
  };
  const plain = await createStepTracker("m2", config);
  const traces = [], stages = [];
  const observed = await createStepTracker("m2", {
    ...config,
    diagnosticSink: trace => traces.push(trace),
    stageSink: stage => stages.push(stage),
  });
  const expected = await plain.track(input, signal());
  const actual = await observed.track(input, signal());
  assert.equal(expected.status, "available");
  assert.deepEqual(actual, expected);
  assert.equal(observed.configHash, plain.configHash);
  assert.equal(traces.length, 1);
  assert.equal(traces[0].length, 50);
  assert.equal(traces[0][0].failureStage, "seed-outside");
  assert.equal(traces[0][0].forwardAttempted, false);
  assert.equal(traces[0][0].fbError, null);
  assert.ok(traces[0].every(trace => trace.previousFrameIndex === 0 && trace.nextFrameIndex === 1));
  assert.equal(stages.length, 1);
  assert.ok(stages[0].trackerMs > 0);
  assert.ok("lk_patch_allocation_ms" in stages[0].stagesMs);
  assert.ok("lk_gradient_calculation_exclusive_ms" in stages[0].stagesMs);
  assert.ok("lk_bilinear_interpolation_estimated_ms" in stages[0].stagesMs);
  assert.ok("lk_residual_calculation_exclusive_ms" in stages[0].stagesMs);
  assert.ok("lk_forward_exclusive_ms" in stages[0].stagesMs);
  assert.ok("lk_backward_exclusive_ms" in stages[0].stagesMs);
  assert.ok(stages[0].stagesMs.lk_forward_exclusive_ms > 0);
  assert.ok(stages[0].stagesMs.lk_backward_exclusive_ms > 0);
  assert.ok("fb_check" in stages[0].stagesMs);
  assert.ok("output_validation" in stages[0].stagesMs);
  for (const duration of Object.values(stages[0].stagesMs)) assert.ok(Number.isFinite(duration) && duration >= 0);
  const stageTotal = Object.values(stages[0].stagesMs).reduce((sum, duration) => sum + duration, 0);
  assert.ok(stageTotal <= stages[0].trackerMs * 1.2 + 5, `stage counters appear nested or over-counted: ${stageTotal}ms / ${stages[0].trackerMs}ms`);
  assert.ok(traces.flat().every(trace => "failureUpdateStepMagnitude" in trace));
  assert.ok(traces.flat().every(trace => !("failureConvergenceResidual" in trace)));
  const throwing = await createStepTracker("m2", {...config, diagnosticSink: () => {throw Error("observer");}});
  assert.deepEqual(await throwing.track(input, signal()), expected);
});

test("lineage retains the human seed and normalizes Outside, edge, and absorbed draft loss", async () => {
  const width = 256;
  const height = 192;
  const pair = makePair({width, height});
  const seedFrame = structuredClone(pair.input.seed);
  seedFrame.key = {sequenceId: "synthetic-edge-lineage", frameIndex: 0, revision: "synthetic-revision"};
  seedFrame.faces[0].points[0] = {
    ...seedFrame.faces[0].points[0],
    position: null,
    visibility: "outside",
  };
  const humanSeed = await createHumanSeed(seedFrame, {
    confirmed: true,
    approvedBy: "unit-test-only simulated reviewer",
    approvedAtMs: 1,
    originalFrame: 3900,
    cvatFrame: 0,
  });
  const pixels = Array.from({length: 3}, (_, frameIndex) => {
    const rgba = frameIndex === 0 ? pair.input.previous.rgba : pair.input.next.rgba;
    return {
      key: {...seedFrame.key, frameIndex},
      width,
      height,
      rgba: new Uint8ClampedArray(rgba),
    };
  });
  const algorithm = "synthetic-step-tracker-test-v1";
  const configHash = "d".repeat(64);
  const observed = [];
  const tracker = {
    algorithm,
    configHash,
    async track(input) {
      observed.push(structuredClone(input));
      const reasons = {};
      const faces = input.reference.faces.map(face => ({
        ...face,
        points: face.points.map(point => {
          const key = `${face.faceId}:${point.semanticId}`;
          if (point.semanticId === 0) {
            reasons[key] = "seed-outside";
            return {...point, position: null, visibility: "unknown", state: "lost"};
          }
          if (point.semanticId === 1 && input.next.key.frameIndex === 1) {
            reasons[key] = "edge";
            return {
              ...point,
              position: {x: input.next.width, y: 10},
              visibility: "unknown",
              state: "proposed",
            };
          }
          if (point.state === "lost") {
            reasons[key] = "tracker-lost";
            return {...point, position: null, visibility: "unknown", state: "lost"};
          }
          return {
            ...point,
            position: {...point.position},
            visibility: "unknown",
            state: "proposed",
          };
        }),
      }));
      return {
        status: "available",
        frame: {
          ...input.reference,
          key: input.next.key,
          width: input.next.width,
          height: input.next.height,
          algorithm,
          faces,
        },
        reasons,
      };
    },
  };
  const frames = Array.from({length: pixels.length}, (_, cvatFrame) => ({
    cvatFrame,
    originalFrame: 3900 + cvatFrame,
  }));
  const drafts = [];
  for await (const draft of propagate({
    seed: humanSeed,
    tracker,
    method: "M1",
    generation: 1,
    frames,
    readFrame: async cvatFrame => ({
      cvatFrame,
      originalFrame: 3900 + cvatFrame,
      pixels: pixels[cvatFrame],
    }),
    signal: signal(),
    isCurrent: () => true,
  })) {
    drafts.push(draft);
  }

  assert.equal(drafts.length, 2);
  assert.deepEqual(drafts[0].humanSeed, humanSeed.ref);
  assert.equal(drafts[0].configHash, configHash);
  const outside = drafts[0].faces[0].points.find(point => point.semanticId === 0);
  assert.deepEqual(
    [outside.position, outside.state, outside.lostAtOriginalFrame, outside.reason],
    [null, "lost", null, "seed-outside"],
  );
  const edgeDraft = drafts[0].faces[0].points.find(point => point.semanticId === 1);
  assert.deepEqual(
    [edgeDraft.position, edgeDraft.state, edgeDraft.lostAtOriginalFrame, edgeDraft.reason],
    [null, "lost", 3901, "edge"],
  );
  assert.deepEqual(
    drafts[0].originalPrediction.faces[0].points.find(point => point.semanticId === 1).position,
    {x: width, y: 10},
  );
  assert.deepEqual(
    drafts[1].faces[0].points.find(point => point.semanticId === 1),
    edgeDraft,
  );
  assert.deepEqual(observed[1].humanSeed, humanSeed.ref);
  assert.equal(pointById(observed[1].reference, 1).state, "lost");
  assert.equal(pointById(observed[1].reference, 1).position, null);
});

test("StepTracker rejects invalid identity, gaps and cancellation while preserving per-point loss", async () => {
  const pair = makePair({width: 256, height: 192});
  const seed = structuredClone(pair.input.seed);
  seed.key = {sequenceId: "step-sequence", frameIndex: 0, revision: "seed-revision"};
  seed.faces[0].points[0] = {...seed.faces[0].points[0], position: null, visibility: "unknown"};
  const root = {
    sequenceId: "step-sequence",
    originalFrame: 3900,
    cvatFrame: 0,
    contentHash: "c".repeat(64),
  };
  const input = {
    previous: {...pair.input.previous, key: seed.key},
    next: {...pair.input.next, key: {sequenceId: "step-sequence", frameIndex: 1, revision: "seed-revision"}},
    reference: seed,
    humanSeed: root,
  };
  const tracker = await createStepTracker("m1", {...config, coarseSearchEnabled: false});
  const result = await tracker.track(input, signal());
  assert.equal(result.status, "available", result.status === "unavailable" ? result.reason : "");
  assert.equal(pointById(result.frame, 0).state, "lost");
  assert.equal(pointById(result.frame, 0).position, null);
  assert.equal(result.reasons["synthetic-driver:0"], "tracker-lost");
  assert.ok(result.frame.faces[0].points.some(point => point.state === "proposed"));

  const wrongRoot = {...input, humanSeed: {...root, sequenceId: "other-sequence"}};
  assert.equal((await tracker.track(wrongRoot, signal())).status, "unavailable");
  const gap = {...input, next: {...input.next, key: {...input.next.key, frameIndex: 2}}};
  assert.equal((await tracker.track(gap, signal())).status, "unavailable");
  const cancelledController = new AbortController();
  cancelledController.abort();
  const cancelledResult = await tracker.track(input, cancelledController.signal);
  assert.equal(cancelledResult.status, "unavailable");
  assert.match(cancelledResult.reason, /cancelled/i);
});

test("pre-cancelled and in-flight work never returns a successful frame", async () => {
  const pair = makePair();
  const aborted = new AbortController();
  aborted.abort();
  assert.equal((await createLucasKanadeTracker(config).track(pair.input, aborted.signal)).status, "unavailable");

  const previous = await rgbaToGray(pair.input.previous.rgba, pair.input.previous.width, pair.input.previous.height, signal());
  const next = await rgbaToGray(pair.input.next.rgba, pair.input.next.width, pair.input.next.height, signal());
  const previousPyramid = await buildPyramid(previous, 3, 21, signal());
  const nextPyramid = await buildPyramid(next, 3, 21, signal());
  const coarseController = new AbortController();
  const coarseLarge = makePair({width: 1280, height: 720});
  const coarsePrevious = await rgbaToGray(coarseLarge.input.previous.rgba, 1280, 720, signal());
  const coarseNext = await rgbaToGray(coarseLarge.input.next.rgba, 1280, 720, signal());
  const coarsePreviousPyramid = await buildPyramid(coarsePrevious, 3, 21, signal());
  const coarseNextPyramid = await buildPyramid(coarseNext, 3, 21, signal());
  coarseController.abort();
  const coarse = estimateCoarseDisplacement(
    coarsePreviousPyramid,
    coarseNextPyramid,
    {x: 640, y: 360},
    21,
    20,
    0.00001,
    coarseController.signal,
  );
  assert.equal(await coarse, null);

  const large = makePair({width: 512, height: 512});
  const controller = new AbortController();
  const pending = createLucasKanadeTracker(config).track(large.input, controller.signal);
  setTimeout(() => controller.abort(), 0);
  const result = await pending;
  assert.equal(result.status, "unavailable");
  assert.match(result.reason, /cancelled/i);
});

test("repeated LK runs are deterministic and do not mutate either RGBA input", async () => {
  const pair = makePair({transform: {dx: 2.5, dy: -1.25}});
  const previousBefore = new Uint8ClampedArray(pair.input.previous.rgba);
  const nextBefore = new Uint8ClampedArray(pair.input.next.rgba);
  const seedBefore = structuredClone(pair.input.seed);
  const tracker = createLucasKanadeTracker(config);
  const first = await tracker.track(pair.input, signal());
  const second = await tracker.track(pair.input, signal());
  assert.deepEqual(first, second);
  assert.deepEqual(pair.input.previous.rgba, previousBefore);
  assert.deepEqual(pair.input.next.rgba, nextBefore);
  assert.deepEqual(pair.input.seed, seedBefore);
});

test("textureless and boundary stress outputs contain no invalid coordinates", async () => {
  const width = 96;
  const height = 96;
  const previous = makeTexture(width, height, 99);
  const next = transformTexture(previous, width, height, {dx: 3, dy: 0});
  const pair = makePair({
    width,
    height,
    points: [
      {semanticId: 0, position: {x: 10, y: 10}, visibility: "visible", state: "seed"},
      {semanticId: 49, position: {x: 40, y: 40}, visibility: "visible", state: "seed"},
    ],
  });
  pair.input.previous.rgba.set(previous);
  pair.input.next.rgba.set(next);
  const run = await trackPairWithDiagnostics(pair.input, signal(), "m1", {...config, maxLevel: 0});
  assert.equal(run.result.status, "available");
  assert.ok(run.result.frame.faces[0].points.every(point =>
    point.position === null ||
    (Number.isFinite(point.position.x) && Number.isFinite(point.position.y) &&
      point.position.x >= 0 && point.position.x < width && point.position.y >= 0 && point.position.y < height)));
});

test("motion prior robustly rejects a gross displacement outlier", () => {
  assert.deepEqual(estimateMotionPrior([
    {x: 3, y: -2}, {x: 3.2, y: -1.9}, {x: 2.9, y: -2.1}, {x: 80, y: 40},
  ]), {x: 3, y: -2});
  assert.equal(estimateMotionPrior([{x: 1, y: 2}, {x: Number.NaN, y: 0}]), null);
  assert.equal(estimateMotionPrior([{x: 1, y: 2}]), null);
});

test("opt-in motion prior shifts coarse search around prior motion", async () => {
  const width = 96;
  const height = 96;
  const sourcePixels = makeTexture(width, height, 46046);
  const targetPixels = transformTexture(sourcePixels, width, height, {dx: 12, dy: -6});
  const source = await rgbaToGray(sourcePixels, width, height, signal());
  const target = await rgbaToGray(targetPixels, width, height, signal());
  const sourcePyramid = await buildPyramid(source, 0, 21, signal());
  const targetPyramid = await buildPyramid(target, 0, 21, signal());
  const noPrior = await estimateCoarseDisplacement(sourcePyramid, targetPyramid, {x: 48, y: 48}, 21, 4, 0, signal());
  const withPrior = await estimateCoarseDisplacement(sourcePyramid, targetPyramid, {x: 48, y: 48}, 21, 4, 0, signal(), true, false, undefined, {x: 12, y: -6});
  assert.ok(!noPrior?.ok || Math.hypot(noPrior.displacement.x - 12, noPrior.displacement.y + 6) > 3,
    "search without a prior should not recover the known translation accurately");
  assert.equal(withPrior?.ok, true);
  assert.deepEqual(withPrior.displacement, {x: 12, y: -6});
});

test("motion prior is opt-in and has a distinct algorithm/config identity", async () => {
  const baseline = await createStepTracker("m1");
  const experimental = await createStepTracker("m1", {motionPriorEnabled: true});
  assert.equal(baseline.effectiveConfig.motionPriorEnabled, undefined);
  assert.equal(experimental.effectiveConfig.motionPriorEnabled, true);
  assert.notEqual(experimental.algorithm, baseline.algorithm);
  assert.notEqual(experimental.configHash, baseline.configHash);
});

test("research reference-to-target entry point accepts honest non-adjacent frame identities", async () => {
  const pair = makePair({transform: {dx: 2, dy: -1}});
  pair.input.next.key.frameIndex = 5;
  const regular = await trackPairWithDiagnostics(pair.input, signal(), "m1", config);
  assert.equal(regular.result.status, "unavailable", "production pair API must keep adjacent-frame validation");
  const research = await trackReferencePairForResearch(pair.input, signal(), "m1", config);
  assert.equal(research.result.status, "available");
  assert.equal(research.result.frame.key.frameIndex, 5);
  assert.equal(research.result.frame.algorithm, "lucas-kanade-reference-research-v1");
  const badOrder = {...pair.input, next: {...pair.input.next, key: {...pair.input.next.key, frameIndex: 0}}};
  assert.equal((await trackReferencePairForResearch(badOrder, signal(), "m1", config)).result.status, "unavailable");
  const withLost = structuredClone(pair.input);
  const lostPoint = pointById(withLost.seed, 0);
  lostPoint.position = null;
  lostPoint.visibility = "unknown";
  lostPoint.state = "lost";
  const preserved = await trackReferencePairForResearch(withLost, signal(), "m1", config);
  assert.equal(preserved.result.status, "available");
  assert.equal(pointById(preserved.result.frame, 0).position, null, "research reference tracking must not revive lost points");
});
