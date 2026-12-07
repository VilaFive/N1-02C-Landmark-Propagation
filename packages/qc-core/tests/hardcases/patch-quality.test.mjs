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
