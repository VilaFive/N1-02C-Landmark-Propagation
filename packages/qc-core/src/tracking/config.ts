export type LKConfig = Readonly<{
  windowSize: number;
  maxLevel: number;
  maxIterations: number;
  epsilon: number;
  minEigenvalue: number;
  fbThreshold: number;
  coarseSearchEnabled: boolean;
  coarseSearchRadius: number;
  coarseSearchMinMargin: number;
}>;

export type LKConfigOptions = Partial<LKConfig>;
export type TrackingMethod = "m1" | "m2";

export const DEFAULT_LK_CONFIG: LKConfig = Object.freeze({
  windowSize: 21,
  maxLevel: 3,
  maxIterations: 30,
  epsilon: 0.01,
  minEigenvalue: 1e-5,
  fbThreshold: 2,
  coarseSearchEnabled: true,
  coarseSearchRadius: 4,
  coarseSearchMinMargin: 0.00001,
});

export function createLKConfig(options: LKConfigOptions = {}): LKConfig {
  const config = { ...DEFAULT_LK_CONFIG, ...options };
  if (!Number.isInteger(config.windowSize) || config.windowSize < 3 || config.windowSize > 31 || config.windowSize % 2 === 0) {
    throw new RangeError("windowSize must be an odd integer between 3 and 31");
  }
  if (!Number.isInteger(config.maxLevel) || config.maxLevel < 0 || config.maxLevel > 3) {
    throw new RangeError("maxLevel must be an integer between 0 and 3");
  }
  if (!Number.isInteger(config.maxIterations) || config.maxIterations < 1 || config.maxIterations > 100) {
    throw new RangeError("maxIterations must be an integer between 1 and 100");
  }
  if (!Number.isFinite(config.epsilon) || config.epsilon <= 0 || config.epsilon > 1) {
    throw new RangeError("epsilon must be finite and in (0, 1]");
  }
  if (!Number.isFinite(config.minEigenvalue) || config.minEigenvalue < 0) {
    throw new RangeError("minEigenvalue must be finite and non-negative");
  }
  if (!Number.isFinite(config.fbThreshold) || config.fbThreshold <= 0) {
    throw new RangeError("fbThreshold must be finite and positive");
  }
  if (typeof config.coarseSearchEnabled !== "boolean") {
    throw new TypeError("coarseSearchEnabled must be a boolean");
  }
  if (!Number.isInteger(config.coarseSearchRadius) || config.coarseSearchRadius < 1 || config.coarseSearchRadius > 20) {
    throw new RangeError("coarseSearchRadius must be an integer between 1 and 20");
  }
  if (!Number.isFinite(config.coarseSearchMinMargin) || config.coarseSearchMinMargin < 0) {
    throw new RangeError("coarseSearchMinMargin must be finite and non-negative");
  }
  return Object.freeze(config);
}
