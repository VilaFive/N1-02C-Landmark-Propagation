import type {XY} from "../contracts/types.js";

export function forwardBackwardError(original: XY, returned: XY): number | null {
  if (!Number.isFinite(original.x) || !Number.isFinite(original.y) ||
      !Number.isFinite(returned.x) || !Number.isFinite(returned.y)) {
    return null;
  }
  const error = Math.hypot(original.x - returned.x, original.y - returned.y);
  return Number.isFinite(error) ? error : null;
}

export function passesForwardBackwardCheck(error: number | null, threshold: number): boolean {
  return error !== null && Number.isFinite(threshold) && threshold > 0 && error <= threshold;
}
