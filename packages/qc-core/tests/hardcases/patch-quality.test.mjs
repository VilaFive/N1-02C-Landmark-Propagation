import test from "node:test";
import assert from "node:assert/strict";
import {
  assessPatchQuality,
  captureReferencePatch,
} from "../../../../dist/packages/qc-core/src/hardcases/patch-quality.js";

const width = 31;
const height = 27;
const center = {x: 15, y: 13};
const image = {
  width,
  height,
  data: Uint8Array.from({length: width * height}, (_, index) =>
    50 + (index * 79 + Math.floor(index / width) * 23 + index ** 2) % 150),
};

test("reference capture follows row-major coordinates and owns its bytes", () => {
  const reference = captureReferencePatch(image, center);
  const offset = (center.y - 6) * width + center.x - 6;
  assert.equal(reference.length, 169);
  assert.equal(reference[0], image.data[offset]);
  assert.equal(reference[13], image.data[offset + width]);
  assert.notEqual(reference.buffer, image.data.buffer);
  assert.equal(captureReferencePatch(image, {x: 5, y: 13}), null);
  const result = assessPatchQuality(reference, image, center);
  assert.equal(result.metrics.residual, 0);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.action, "continue");
});

test("an incomplete search ring requests a stop and then a reseed", () => {
  const edge = {x: 9, y: 13};
  const reference = captureReferencePatch(image, edge);
  assert.deepEqual(assessPatchQuality(reference, image, edge), {
    metrics: null, reasons: ["incomplete_patch"], action: "stop",
  });
  assert.equal(assessPatchQuality(reference, image, edge, 1).action, "reseed");
});

test("a saturated flat patch has zero gradient and ambiguous alternatives", () => {
  const flat = {...image, data: new Uint8Array(width * height).fill(255)};
  const result = assessPatchQuality(captureReferencePatch(flat, center), flat, center);
  assert.equal(result.metrics.bright, 1);
  assert.equal(result.metrics.conditioning, 0);
  assert.equal(result.metrics.margin, 0);
  assert.deepEqual(result.reasons, ["blur", "exposure", "low_contrast", "texture", "ambiguity"]);
  assert.equal(result.action, "stop");
});

test("rejects fractional centers, truncated images, wrong patch sizes and invalid streaks", () => {
  const reference = captureReferencePatch(image, center);
  assert.throws(() => captureReferencePatch(image, {...center, x: 10.5}), RangeError);
  assert.throws(() => assessPatchQuality(reference, {...image, height: height - 1}, center), RangeError);
  assert.throws(() => assessPatchQuality(reference.subarray(1), image, center), RangeError);
  assert.throws(() => assessPatchQuality(reference, image, center, -1), RangeError);
});

test("a matched patch at a 38-level brightness shift stays below the stop condition", () => {
  const reference = captureReferencePatch(image, center);
  for (const shift of [37, 38, 39]) {
    const brighter = {...image, data: image.data.map(value => value + shift)};
    const result = assessPatchQuality(reference, brighter, center);
    assert.equal(result.metrics.residual, shift);
    assert.deepEqual(result.reasons, shift > 38 ? ["residual"] : []);
    assert.equal(result.action, shift > 38 ? "stop" : "continue");
    assert.equal(assessPatchQuality(reference, brighter, center, 1).action,
      shift > 38 ? "reseed" : "continue");
  }
});

test("rejects non-finite centers and streaks and non-Gray8 pixel storage", () => {
  const reference = captureReferencePatch(image, center);
  for (const value of [NaN, Infinity, -Infinity, 10.5, null]) {
    assert.throws(() => captureReferencePatch(image, {...center, y: value}), RangeError);
    assert.throws(() => assessPatchQuality(reference, image, {...center, x: value}), RangeError);
    assert.throws(() => assessPatchQuality(reference, image, center, value), RangeError);
  }
  const floatImage = {...image, data: Float32Array.from(image.data)};
  assert.throws(() => captureReferencePatch(floatImage, center), RangeError);
  assert.throws(() => assessPatchQuality(reference, floatImage, center), RangeError);
});
