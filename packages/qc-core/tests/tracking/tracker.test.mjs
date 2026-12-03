import test from "node:test";
import assert from "node:assert/strict";
import {
  createCopyTracker,
  createForwardBackwardTracker,
  createLucasKanadeTracker,
  createStepTracker,
  forwardBackwardError,
  passesForwardBackwardCheck,
  trackPairWithDiagnostics,
} from "../../../../dist/packages/qc-core/src/tracking/index.js";
import {buildPyramid, centralGradient, estimateCoarseDisplacement, rgbaToGray, sampleBilinear} from "../../../../dist/packages/qc-core/src/tracking/image.js";
import {blurTexture, makePair, makeTexture, transformTexture} from "../../../../research/tracking/synthetic-fixtures.mjs";
import {makeValidationPair} from "../../../../research/tracking/validation-fixtures.mjs";
import {runOpenLoopSequence} from "../../../../research/tracking/multiframe-runner.mjs";

const config = {windowSize: 21, maxLevel: 2, maxIterations: 30, epsilon: 0.01, minEigenvalue: 1e-5, fbThreshold: 2};
const signal = () => new AbortController().signal;
const pointById = (frame, id) => frame.faces[0].points.find(point => point.semanticId === id);
const validPoints = frame => frame.faces[0].points.filter(point => point.position !== null);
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
  const ambiguityRejected = await trackPairWithDiagnostics(repeated.input, signal(), "m2", config);
  const ambiguityAllowed = await trackPairWithDiagnostics(repeated.input, signal(), "m2", {
    ...config,
    ambiguityRejectionEnabled: false,
  });
  assert.equal(validPoints(ambiguityRejected.result.frame).length, 0);
  assert.ok(validPoints(ambiguityAllowed.result.frame).length > 0);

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
  assert.throws(() => createLucasKanadeTracker({maxLevel: 4}), /maxLevel/);
  assert.throws(() => createLucasKanadeTracker({maxIterations: 0}), /maxIterations/);
  assert.throws(() => createLucasKanadeTracker({epsilon: Number.NaN}), /epsilon/);
  assert.throws(() => createLucasKanadeTracker({minEigenvalue: -1}), /minEigenvalue/);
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
  const framePixels = [blankSeedFrame, ...targetFrames].map((fixture, frameIndex) => ({
    key: {sequenceId, frameIndex, revision: `lineage-frame-${frameIndex}`},
    sourceFrameIndex: 3900 + frameIndex,
    imageId: `${sequenceId}:image-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba: fixture.input.next.rgba,
  }));
  const reviewedSeed = structuredClone(blankSeedFrame.input.seed);
  reviewedSeed.key = {...framePixels[0].key};
  const seedBefore = structuredClone(reviewedSeed);

  const run = await runOpenLoopSequence({
    frameCount: framePixels.length,
    getFramePixels: async frameIndex => framePixels[frameIndex],
    reviewedSeed,
    method: "M1",
    options: {...config, coarseSearchEnabled: false},
    signal: signal(),
  });

  assert.deepEqual(reviewedSeed, seedBefore);
  assert.deepEqual(run.lineage.reviewedSeedKey, framePixels[0].key);
  assert.deepEqual(run.reviewedSeed, seedBefore);
  assert.equal(run.predictions.length, 2);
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

test("BP1 research first-pair output matches runtime M1/M2 without relabeling drafts", async () => {
  const sequenceId = "synthetic-bp1-runtime-parity";
  const fixtures = [0, 1].map(frameIndex => makeValidationPair({
    name: `bp1-runtime-parity-${frameIndex}`,
    group: "synthetic-face-proxy",
    texture: "face-proxy",
    points: "face-proxy",
    transform: {dx: frameIndex * 1.2, dy: frameIndex * 0.65},
  }, 884213));
  const frames = fixtures.map((fixture, frameIndex) => ({
    key: {sequenceId, frameIndex, revision: `bp1-runtime-parity-${frameIndex}`},
    sourceFrameIndex: frameIndex,
    imageId: `${sequenceId}:frame-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba: fixture.input.next.rgba,
  }));
  const reviewedSeed = structuredClone(fixtures[0].input.seed);
  reviewedSeed.key = {...frames[0].key};

  for (const method of ["M1", "M2"]) {
    const pair = {previous: frames[0], next: frames[1], seed: reviewedSeed};
    const runtime = await trackPairWithDiagnostics(pair, signal(), method.toLowerCase(), {
      ...config,
      maxLevel: 3,
    });
    const research = await runOpenLoopSequence({
      frameCount: frames.length,
      getFramePixels: async frameIndex => frames[frameIndex],
      reviewedSeed,
      method,
      options: {...config, maxLevel: 3},
      signal: signal(),
    });

    assert.equal(runtime.result.status, "available");
    assert.deepEqual(runtime.result.frame.faces, research.predictions[0].frame.faces);
    assert.deepEqual(runtime.diagnostics, research.predictions[0].diagnostics);
  }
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
  const framePixels = fixtures.map((fixture, frameIndex) => ({
    key: {sequenceId, frameIndex, revision: `contract-frame-${frameIndex}`},
    sourceFrameIndex: 690 + frameIndex,
    imageId: `${sequenceId}:image-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba: fixture.input.next.rgba,
  }));
  const reviewedSeed = structuredClone(fixtures[0].input.seed);
  reviewedSeed.key = {...framePixels[0].key};
  const run = await runOpenLoopSequence({
    frameCount: framePixels.length,
    getFramePixels: async frameIndex => framePixels[frameIndex],
    reviewedSeed,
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
  const framePixels = fixtures.map((fixture, frameIndex) => ({
    key: {sequenceId, frameIndex, revision: `mapping-frame-${frameIndex}`},
    sourceFrameIndex: 3900 + frameIndex,
    imageId: `${sequenceId}:image-${frameIndex}`,
    width: fixture.metadata.width,
    height: fixture.metadata.height,
    rgba: fixture.input.next.rgba,
  }));
  const reviewedSeed = structuredClone(fixtures[0].input.seed);
  reviewedSeed.key = {...framePixels[0].key};
  const duplicatedImage = framePixels.map(frame => ({...frame}));
  duplicatedImage[2].imageId = duplicatedImage[0].imageId;
  await assert.rejects(() => runOpenLoopSequence({
    frameCount: duplicatedImage.length,
    getFramePixels: async frameIndex => duplicatedImage[frameIndex],
    reviewedSeed,
    method: "M0",
    signal: signal(),
  }), /frame identity or dimensions differ/i);

  const skippedSourceIndex = framePixels.map(frame => ({...frame}));
  skippedSourceIndex[2].sourceFrameIndex += 1;
  await assert.rejects(() => runOpenLoopSequence({
    frameCount: skippedSourceIndex.length,
    getFramePixels: async frameIndex => skippedSourceIndex[frameIndex],
    reviewedSeed,
    method: "M0",
    signal: signal(),
  }), /frame identity or dimensions differ/i);
});

test("I4 rejects out-of-bounds human seed and keeps other predictions while one point is outside", async () => {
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

test("I5 StepTracker preserves human seed lineage and uses a draft unchanged for the next frame", async () => {
  const pair0 = makePair({width: 128, height: 96, transform: {dx: 1, dy: 0}});
  const pair1 = makePair({width: 128, height: 96, transform: {dx: 2, dy: 0}});
  const seed = structuredClone(pair0.input.seed);
  seed.key = {sequenceId: "step-sequence", frameIndex: 0, revision: "seed-revision"};
  pair0.input.previous.key = seed.key;
  pair0.input.next.key = {sequenceId: "step-sequence", frameIndex: 1, revision: "draft-revision"};
  pair1.input.previous.key = pair0.input.next.key;
  pair1.input.next.key = {sequenceId: "step-sequence", frameIndex: 2, revision: "draft-revision-2"};
  pair0.input.seed.key = seed.key;
  pair0.input.seed.algorithm = "human-seed";
  const tracker = createStepTracker("m1", {...config, coarseSearchEnabled: false});

  const draft1 = await tracker.track(pair0.input, signal());
  assert.equal(draft1.status, "available");
  assert.deepEqual(tracker.getLineage(), {
    humanSeedKey: seed.key,
    sourceDraftKey: pair0.input.next.key,
  });
  const draftBeforeFrame2 = structuredClone(draft1.frame);
  pair1.input.seed = draft1.frame;
  pair1.input.seed.key = pair0.input.next.key;
  const draft2 = await tracker.track(pair1.input, signal());
  assert.equal(draft2.status, "available");
  assert.deepEqual(draftBeforeFrame2.key, pair0.input.next.key);
  assert.deepEqual(tracker.getLineage().humanSeedKey, seed.key);
  assert.deepEqual(tracker.getLineage().sourceDraftKey, pair1.input.next.key);
  assert.equal(draft2.frame.faces.length, 1);

  pair1.input.seed.faces[0].points[0] = {
    semanticId: 0,
    position: null,
    visibility: "unknown",
    state: "lost",
  };
  const lostPair = makePair({width: 128, height: 96, transform: {dx: 3, dy: 0}});
  lostPair.input.previous.key = pair1.input.next.key;
  lostPair.input.next.key = {sequenceId: "step-sequence", frameIndex: 3, revision: "draft-revision-3"};
  lostPair.input.seed = pair1.input.seed;
  lostPair.input.seed.key = lostPair.input.previous.key;
  const lostDraft = await tracker.track(lostPair.input, signal());
  assert.equal(lostDraft.status, "available");
  assert.equal(pointById(lostDraft.frame, 0).position, null);
  assert.equal(pointById(lostDraft.frame, 0).state, "lost");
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
