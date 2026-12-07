import type {Point} from "../tracking/image.js";

/** Row-major grayscale intensities in the range 0–255. */
export type Gray8Image = Readonly<{width: number; height: number; data: Uint8Array}>;

export type PatchMetrics = Readonly<{
  mean: number;
  contrast: number;
  dark: number;
  bright: number;
  laplacianVariance: number;
  minEigenvalue: number;
  conditioning: number;
  residual: number;
  margin: number;
}>;

export type QualityReason =
  | "blur" | "exposure" | "low_contrast" | "texture" | "residual" | "ambiguity"
  | "incomplete_patch";

export type QualityAction = "continue" | "warn" | "stop" | "reseed";

export type QualityAssessment = Readonly<{
  metrics: PatchMetrics | null;
  reasons: readonly QualityReason[];
  action: QualityAction;
}>;

const RADIUS = 6;
const OFFSET = 4;
const SIDE = 2 * RADIUS + 1;
const AREA = SIDE ** 2;
const INTERIOR_AREA = (SIDE - 2) ** 2;

function patchFits(image: Gray8Image, center: Point, radius: number): boolean {
  return center.x >= radius && center.y >= radius &&
    center.x < image.width - radius && center.y < image.height - radius;
}

function validateImageAndCenter(image: Gray8Image, center: Point): void {
  if (!Number.isSafeInteger(image.width) || image.width <= 0 ||
      !Number.isSafeInteger(image.height) || image.height <= 0 ||
      !(image.data instanceof Uint8Array) || image.data.length !== image.width * image.height) {
    throw new RangeError("Expected a complete 8-bit grayscale image");
  }
  if (!Number.isSafeInteger(center.x) || !Number.isSafeInteger(center.y)) {
    throw new RangeError("Expected an integer patch center in original pixels");
  }
}

/** Copy the 13 × 13 reference patch in row-major order. */
export function captureReferencePatch(image: Gray8Image, center: Point): Uint8Array | null {
  validateImageAndCenter(image, center);
  if (!patchFits(image, center, RADIUS)) return null;

  const reference = new Uint8Array(AREA);
  for (let row = 0; row < SIDE; row++) {
    const start = (center.y - RADIUS + row) * image.width + center.x - RADIUS;
    reference.set(image.data.subarray(start, start + SIDE), row * SIDE);
  }
  return reference;
}

function residual(reference: Uint8Array, image: Gray8Image, x: number, y: number): number {
  let squares = 0;
  let index = 0;
  for (let row = y - RADIUS; row <= y + RADIUS; row++) {
    const start = row * image.width + x - RADIUS;
    for (let column = 0; column < SIDE; column++) {
      squares += (reference[index++] - image.data[start + column]) ** 2;
    }
  }
  return Math.sqrt(squares / AREA);
}

function measurePatch(reference: Uint8Array, image: Gray8Image, center: Point): PatchMetrics {
  const {x, y} = center;
  const {data, width} = image;
  let sum = 0;
  let squares = 0;
  let dark = 0;
  let bright = 0;
  let laplacianSum = 0;
  let laplacianSquares = 0;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let dy = -RADIUS; dy <= RADIUS; dy++) {
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      const index = (y + dy) * width + x + dx;
      const value = data[index];
      sum += value;
      squares += value ** 2;
      if (value <= 8) dark++;
      if (value >= 247) bright++;
      if (Math.abs(dx) === RADIUS || Math.abs(dy) === RADIUS) continue;

      const left = data[index - 1];
      const right = data[index + 1];
      const up = data[index - width];
      const down = data[index + width];
      const gx = (right - left) / 2;
      const gy = (down - up) / 2;
      xx += gx ** 2;
      xy += gx * gy;
      yy += gy ** 2;
      const laplacian = left + right + up + down - 4 * value;
      laplacianSum += laplacian;
      laplacianSquares += laplacian ** 2;
    }
  }

  const match = residual(reference, image, x, y);
  let alternative = Infinity;
  for (const dx of [-OFFSET, 0, OFFSET]) {
    for (const dy of [-OFFSET, 0, OFFSET]) {
      if (dx === 0 && dy === 0) continue;
      alternative = Math.min(alternative, residual(reference, image, x + dx, y + dy));
    }
  }

  const spread = Math.hypot(xx - yy, 2 * xy);
  const low = Math.max(0, (xx + yy - spread) / (2 * INTERIOR_AREA));
  const high = (xx + yy + spread) / (2 * INTERIOR_AREA);
  return {
    mean: sum / AREA,
    contrast: Math.sqrt((AREA * squares - sum ** 2) / AREA ** 2),
    dark: dark / AREA,
    bright: bright / AREA,
    laplacianVariance: (INTERIOR_AREA * laplacianSquares - laplacianSum ** 2) / INTERIOR_AREA ** 2,
    minEigenvalue: low,
    conditioning: high === 0 ? 0 : low / high,
    residual: match,
    margin: alternative - match,
  };
}

function qualityReasons(metrics: PatchMetrics): QualityReason[] {
  const reasons: QualityReason[] = [];
  if (metrics.laplacianVariance < 100) reasons.push("blur");
  if (metrics.dark >= 0.25 || metrics.bright >= 0.25) reasons.push("exposure");
  if (metrics.contrast < 12) reasons.push("low_contrast");
  if (metrics.minEigenvalue < 45 || metrics.conditioning < 0.08) reasons.push("texture");
  if (metrics.residual > 38) reasons.push("residual");
  if (metrics.margin < 5) reasons.push("ambiguity");
  return reasons;
}

/**
 * Evaluate one integer proposal using the exploratory Python VF-045 thresholds.
 * The caller supplies the consecutive stop/reseed count for this same point.
 * Reset that count after a continue, warning, or explicit reseed.
 */
export function assessPatchQuality(
  reference: Uint8Array,
  image: Gray8Image,
  center: Point,
  previousStops = 0,
): QualityAssessment {
  validateImageAndCenter(image, center);
  if (!(reference instanceof Uint8Array) || reference.length !== AREA) {
    throw new RangeError("Expected a 13 × 13 reference patch");
  }
  if (!Number.isSafeInteger(previousStops) || previousStops < 0) {
    throw new RangeError("Expected a nonnegative consecutive stop count");
  }
  const metrics = patchFits(image, center, RADIUS + OFFSET) ? measurePatch(reference, image, center) : null;
  const reasons: QualityReason[] = metrics ? qualityReasons(metrics) : ["incomplete_patch"];
  if (reasons.length === 0) return {metrics, reasons, action: "continue"};
  if (!metrics || reasons.length >= 2 || reasons.includes("residual") || reasons.includes("ambiguity")) {
    return {metrics, reasons, action: previousStops > 0 ? "reseed" : "stop"};
  }
  return {metrics, reasons, action: "warn"};
}
