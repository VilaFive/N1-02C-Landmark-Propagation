import type {XY} from "../contracts/types.js";

export type MotionSample = Readonly<{x: number; y: number}>;

/** Robust per-landmark constant-velocity prior from recent accepted steps. */
export function estimateMotionPrior(samples: readonly MotionSample[], minSamples = 2): XY | null {
  if (!Number.isSafeInteger(minSamples) || minSamples < 2) {
    throw new RangeError("minSamples must be an integer of at least 2");
  }
  const finite = samples.filter(sample => Number.isFinite(sample.x) && Number.isFinite(sample.y));
  if (finite.length < minSamples) return null;
  const median = (values: readonly number[]): number => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  let x = median(finite.map(sample => sample.x));
  let y = median(finite.map(sample => sample.y));
  const distances = finite.map(sample => Math.hypot(sample.x - x, sample.y - y));
  const medianDistance = median(distances);
  const mad = median(distances.map(distance => Math.abs(distance - medianDistance)));
  const cutoff = Math.max(1.5, medianDistance + 3 * 1.4826 * mad);
  const inliers = finite.filter(sample => Math.hypot(sample.x - x, sample.y - y) <= cutoff);
  if (inliers.length < minSamples) return null;
  x = median(inliers.map(sample => sample.x));
  y = median(inliers.map(sample => sample.y));
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
}
