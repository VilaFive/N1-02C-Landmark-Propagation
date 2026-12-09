export type GrayImage = Readonly<{
  width: number;
  height: number;
  data: Float32Array;
}>;

export type Point = Readonly<{x: number; y: number}>;
export type CoarseSearchScratch = Readonly<{sourceValues: Float32Array; scores: Float64Array}>;
export type ConditionalPhotometricDecision = Readonly<{
  activated: boolean;
  reason: string;
  gain: number | null;
  bias: number | null;
  correlation: number | null;
  rawResidual: number | null;
  affineResidual: number | null;
  gradientEnergyRatio: number | null;
  clippedFraction: number | null;
}>;

export const CONDITIONAL_PHOTOMETRIC_V2 = Object.freeze({
  minVariance: 0.0001,
  maxClippedFraction: 0.02,
  minGainDelta: 0.08,
  maxGainDelta: 0.5,
  minBiasMagnitude: 0.04,
  maxBiasMagnitude: 0.25,
  minCorrelation: 0.9,
  maxResidualRatio: 0.55,
  minGradientEnergyRatio: 0.5,
  maxGradientEnergyRatio: 2,
  minGain: 0.5,
  maxGain: 2,
});

export type LKResearchOptions = Readonly<{
  /** Multiplicative bound applied to each LK update; 1 preserves the default solver. */
  dampingFactor?: number;
  /** Estimate and remove a bounded local gain/bias mismatch in the target patch. */
  photometricMode?: "none" | "affine-gain-bias" | "conditional-affine-gain-bias-v2";
  maxPhotometricGainDelta?: number;
  maxPhotometricBias?: number;
}>;

export type FlowResult =
  | Readonly<{ok: true; position: Point; levelsUsed: number; iterations: number; iterationsByLevel: readonly number[];
      minEigenvalue?: number | null; updateStepMagnitude?: number | null;
      photometricDecision?: ConditionalPhotometricDecision}>
  | Readonly<{
      ok: false;
      reason: string;
      levelsUsed: number;
      iterations: number;
      failedLevel: number | null;
      iterationsByLevel: readonly number[];
      minEigenvalue?: number | null;
      updateStepMagnitude?: number | null;
      photometricDecision?: ConditionalPhotometricDecision;
    }>;

export type Gradient = Readonly<{x: number; y: number}>;
export type SchedulerYieldObserver = (waitMs: number) => void;
export type CoarseMatch =
  | Readonly<{
      ok: true;
      displacement: Point;
      runnerUpDisplacement: Point;
      bestScore: number;
      runnerUpScore: number;
      margin: number;
      level: number;
    }>
  | Readonly<{
      ok: false;
      reason: "coarse-window-out-of-bounds" | "ambiguous-coarse-match";
      failedLevel: number;
    }>;

const GAUSSIAN = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
export const DEFAULT_SCHEDULER_BUDGET_MS = 8;

export class CooperativeScheduler {
  private readonly budgetMs: number;
  private startedAt: number;
  private readonly onYield: SchedulerYieldObserver | undefined;

  constructor(budgetMs = DEFAULT_SCHEDULER_BUDGET_MS, onYield?: SchedulerYieldObserver) {
    if (!Number.isFinite(budgetMs) || budgetMs <= 0) {
      throw new RangeError("scheduler budget must be a finite positive number");
    }
    this.budgetMs = budgetMs;
    this.startedAt = performance.now();
    this.onYield = onYield;
  }

  shouldYield(): boolean {
    return performance.now() - this.startedAt >= this.budgetMs;
  }

  async checkpoint(signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return false;
    if (performance.now() - this.startedAt < this.budgetMs) return true;
    const yieldStartedAt = performance.now();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    this.onYield?.(performance.now() - yieldStartedAt);
    this.startedAt = performance.now();
    return !signal.aborted;
  }
}

export async function rgbaToGray(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  signal: AbortSignal,
  onSchedulerYield?: SchedulerYieldObserver,
): Promise<GrayImage | null> {
  const data = new Float32Array(width * height);
  const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
  for (let i = 0; i < data.length; i++) {
    if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) return null;
    const offset = i * 4;
    data[i] = (0.299 * pixels[offset] + 0.587 * pixels[offset + 1] + 0.114 * pixels[offset + 2]) / 255;
  }
  return {width, height, data};
}

function reflected(index: number, size: number): number {
  if (size <= 1) return 0;
  if (index < 0) return -index;
  if (index >= size) return 2 * size - index - 2;
  return index;
}

async function downsampleGaussian(
  image: GrayImage,
  signal: AbortSignal,
  onSchedulerYield?: SchedulerYieldObserver,
): Promise<GrayImage | null> {
  const width = Math.floor(image.width / 2);
  const height = Math.floor(image.height / 2);
  const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
  const horizontal = new Float32Array(width * image.height);
  for (let y = 0; y < image.height; y++) {
    const row = y * image.width;
    for (let x = 0; x < width; x++) {
      const sourceX = 2 * x;
      const index = y * width + x;
      if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) return null;
      let value = 0;
      for (let k = -2; k <= 2; k++) {
        value += image.data[row + reflected(sourceX + k, image.width)] * GAUSSIAN[k + 2];
      }
      horizontal[index] = value;
    }
  }

  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) return null;
      const sourceX = 2 * x;
      const sourceY = 2 * y;
      let value = 0;
      for (let k = -2; k <= 2; k++) {
        value += horizontal[reflected(sourceY + k, image.height) * width + x] * GAUSSIAN[k + 2];
      }
      data[index] = value;
    }
  }
  return {width, height, data};
}

export async function buildPyramid(
  image: GrayImage,
  maxLevel: number,
  windowSize: number,
  signal: AbortSignal,
  onSchedulerYield?: SchedulerYieldObserver,
): Promise<readonly GrayImage[] | null> {
  const pyramid = [image];
  for (let level = 0; level < maxLevel; level++) {
    const previous = pyramid[pyramid.length - 1];
    const nextWidth = Math.floor(previous.width / 2);
    const nextHeight = Math.floor(previous.height / 2);
    if (nextWidth < windowSize + 2 || nextHeight < windowSize + 2) break;
    const next = await downsampleGaussian(previous, signal, onSchedulerYield);
    if (!next) return null;
    pyramid.push(next);
  }
  return pyramid;
}

export function sampleBilinear(image: GrayImage, x: number, y: number): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 ||
      x > image.width - 1 || y > image.height - 1) {
    return null;
  }
  return sampleBilinearUnchecked(image, x, y);
}

function sampleBilinearUnchecked(image: GrayImage, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, image.width - 1);
  const y1 = Math.min(y0 + 1, image.height - 1);
  const dx = x - x0;
  const dy = y - y0;
  const top = image.data[y0 * image.width + x0] * (1 - dx) +
    image.data[y0 * image.width + x1] * dx;
  const bottom = image.data[y1 * image.width + x0] * (1 - dx) +
    image.data[y1 * image.width + x1] * dx;
  return top * (1 - dy) + bottom * dy;
}

export function centralGradient(image: GrayImage, x: number, y: number): Gradient | null {
  const left = sampleBilinear(image, x - 1, y);
  const right = sampleBilinear(image, x + 1, y);
  const top = sampleBilinear(image, x, y - 1);
  const bottom = sampleBilinear(image, x, y + 1);
  if (left === null || right === null || top === null || bottom === null) return null;
  return {x: (right - left) / 2, y: (bottom - top) / 2};
}

function patchFits(image: GrayImage, x: number, y: number, radius: number, gradient: boolean): boolean {
  const margin = radius + (gradient ? 1 : 0);
  return x - margin >= 0 && y - margin >= 0 &&
    x + margin <= image.width - 1 && y + margin <= image.height - 1;
}

function assessConditionalPhotometricPatch(
  source: GrayImage,
  target: GrayImage,
  point: Point,
  displacement: Point,
  windowSize: number,
  signal: AbortSignal,
): ConditionalPhotometricDecision {
  const reject = (reason: string): ConditionalPhotometricDecision => ({
    activated: false, reason, gain: null, bias: null, correlation: null,
    rawResidual: null, affineResidual: null, gradientEnergyRatio: null, clippedFraction: null,
  });
  if (source.width !== target.width || source.height !== target.height ||
      !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      !Number.isFinite(displacement.x) || !Number.isFinite(displacement.y)) return reject("invalid-patch-or-displacement");
  const radius = Math.floor(windowSize / 2);
  const cx = point.x + displacement.x;
  const cy = point.y + displacement.y;
  if (!patchFits(source, point.x, point.y, radius, true) || !patchFits(target, cx, cy, radius, true)) {
    return reject("patch-out-of-bounds");
  }
  const sourceValues: number[] = [];
  const targetValues: number[] = [];
  let clipped = 0;
  let sourceGradientEnergy = 0;
  let targetGradientEnergy = 0;
  let index = 0;
  for (let oy = -radius; oy <= radius; oy++) {
    for (let ox = -radius; ox <= radius; ox++, index++) {
      if ((index & 63) === 0 && signal.aborted) return reject("cancelled");
      const sx = point.x + ox, sy = point.y + oy;
      const tx = cx + ox, ty = cy + oy;
      const sourceValue = sampleBilinearUnchecked(source, sx, sy);
      const targetValue = sampleBilinearUnchecked(target, tx, ty);
      if (!Number.isFinite(sourceValue) || !Number.isFinite(targetValue)) return reject("non-finite-patch");
      sourceValues.push(sourceValue);
      targetValues.push(targetValue);
      if (sourceValue <= 0.01 || sourceValue >= 0.99 || targetValue <= 0.01 || targetValue >= 0.99) clipped++;
      const sgx = (sampleBilinearUnchecked(source, sx + 1, sy) - sampleBilinearUnchecked(source, sx - 1, sy)) / 2;
      const sgy = (sampleBilinearUnchecked(source, sx, sy + 1) - sampleBilinearUnchecked(source, sx, sy - 1)) / 2;
      const tgx = (sampleBilinearUnchecked(target, tx + 1, ty) - sampleBilinearUnchecked(target, tx - 1, ty)) / 2;
      const tgy = (sampleBilinearUnchecked(target, tx, ty + 1) - sampleBilinearUnchecked(target, tx, ty - 1)) / 2;
      sourceGradientEnergy += sgx * sgx + sgy * sgy;
      targetGradientEnergy += tgx * tgx + tgy * tgy;
    }
  }
  const area = sourceValues.length;
  const clippedFraction = clipped / (2 * area);
  if (clippedFraction > CONDITIONAL_PHOTOMETRIC_V2.maxClippedFraction) {
    return {...reject("excessive-clipping"), clippedFraction};
  }
  const sourceMean = sourceValues.reduce((sum, value) => sum + value, 0) / area;
  const targetMean = targetValues.reduce((sum, value) => sum + value, 0) / area;
  let sourceVariance = 0, targetVariance = 0, covariance = 0, rawResidual = 0;
  for (let i = 0; i < area; i++) {
    const ds = sourceValues[i] - sourceMean;
    const dt = targetValues[i] - targetMean;
    sourceVariance += ds * ds;
    targetVariance += dt * dt;
    covariance += ds * dt;
    const residual = targetValues[i] - sourceValues[i];
    rawResidual += residual * residual;
  }
  sourceVariance /= area;
  targetVariance /= area;
  rawResidual /= area;
  if (sourceVariance < CONDITIONAL_PHOTOMETRIC_V2.minVariance || targetVariance < CONDITIONAL_PHOTOMETRIC_V2.minVariance) {
    return {...reject("low-variance"), clippedFraction};
  }
  const estimatedGain = covariance / (sourceVariance * area);
  const gain = Math.max(CONDITIONAL_PHOTOMETRIC_V2.minGain, Math.min(CONDITIONAL_PHOTOMETRIC_V2.maxGain, estimatedGain));
  const bias = targetMean - gain * sourceMean;
  let affineResidual = 0;
  for (let i = 0; i < area; i++) {
    const residual = targetValues[i] - (gain * sourceValues[i] + bias);
    affineResidual += residual * residual;
  }
  affineResidual /= area;
  const correlation = covariance / Math.sqrt(sourceVariance * targetVariance * area * area);
  const gradientEnergyRatio = sourceGradientEnergy > Number.EPSILON
    ? targetGradientEnergy / sourceGradientEnergy
    : Number.POSITIVE_INFINITY;
  const details = {gain, bias, correlation, rawResidual, affineResidual, gradientEnergyRatio, clippedFraction};
  if (!Number.isFinite(gain) || !Number.isFinite(bias) || !Number.isFinite(correlation) ||
      !Number.isFinite(affineResidual) || !Number.isFinite(gradientEnergyRatio)) {
    return {...reject("invalid-photometric-fit"), ...details};
  }
  if (gradientEnergyRatio < CONDITIONAL_PHOTOMETRIC_V2.minGradientEnergyRatio ||
      gradientEnergyRatio > CONDITIONAL_PHOTOMETRIC_V2.maxGradientEnergyRatio) {
    return {...reject("gradient-energy-mismatch"), ...details};
  }
  if (correlation < CONDITIONAL_PHOTOMETRIC_V2.minCorrelation || rawResidual <= Number.EPSILON ||
      affineResidual / rawResidual > CONDITIONAL_PHOTOMETRIC_V2.maxResidualRatio) {
    return {...reject("affine-fit-not-coherent"), ...details};
  }
  const gainDelta = Math.abs(gain - 1);
  const biasMagnitude = Math.abs(bias);
  if (gainDelta < CONDITIONAL_PHOTOMETRIC_V2.minGainDelta &&
      biasMagnitude < CONDITIONAL_PHOTOMETRIC_V2.minBiasMagnitude) {
    return {...reject("photometric-change-below-threshold"), ...details};
  }
  if (gainDelta > CONDITIONAL_PHOTOMETRIC_V2.maxGainDelta ||
      biasMagnitude > CONDITIONAL_PHOTOMETRIC_V2.maxBiasMagnitude) {
    return {...reject("photometric-fit-out-of-bounds"), ...details};
  }
  return {activated: true, reason: "coherent-photometric-change", ...details};
}

export async function estimateCoarseDisplacement(
  sourcePyramid: readonly GrayImage[],
  targetPyramid: readonly GrayImage[],
  point: Point,
  windowSize: number,
  searchRadius: number,
  minMargin: number,
  signal: AbortSignal,
  allowLevelFallback = true,
  normalizePatch = false,
  onSchedulerYield?: SchedulerYieldObserver,
  motionPrior: Point = {x: 0, y: 0},
  scratch?: CoarseSearchScratch,
): Promise<CoarseMatch | null> {
  const radius = Math.floor(windowSize / 2);
  const levels = Math.min(sourcePyramid.length, targetPyramid.length);
  const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
  let ambiguousLevel: number | null = null;
  for (let level = levels - 1; level >= (allowLevelFallback ? 0 : levels - 1); level--) {
    if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) return null;
    const source = sourcePyramid[level];
    const target = targetPyramid[level];
    const scale = 2 ** level;
    const centerX = point.x / scale;
    const centerY = point.y / scale;
    if (source.width !== target.width || source.height !== target.height ||
        !patchFits(source, centerX, centerY, radius, true)) {
      continue;
    }

    const scaledSearchRadius = searchRadius * 2 ** (levels - 1 - level);
    const area = windowSize * windowSize;
    const sourceValues = scratch?.sourceValues ?? new Float32Array(area);
    if (sourceValues.length < area) throw new RangeError("Coarse source scratch buffer is too small");
    let patchIndex = 0;
    for (let oy = -radius; oy <= radius; oy++) {
      for (let ox = -radius; ox <= radius; ox++) {
        sourceValues[patchIndex++] = sampleBilinearUnchecked(source, centerX + ox, centerY + oy);
      }
    }
    let sourceMean = 0;
    let sourceVariance = 0;
    if (normalizePatch) {
      sourceMean = sourceValues.reduce((sum, value) => sum + value, 0) / area;
      sourceVariance = sourceValues.reduce((sum, value) => sum + (value - sourceMean) ** 2, 0) / area;
      if (!Number.isFinite(sourceVariance) || sourceVariance <= Number.EPSILON) {
        ambiguousLevel = level;
        continue;
      }
    }

    const priorCenterX = Math.round(motionPrior.x / scale);
    const priorCenterY = Math.round(motionPrior.y / scale);
    const side = scaledSearchRadius * 2 + 1;
    const scoreCount = side * side;
    const scores = scratch?.scores ?? new Float64Array(scoreCount);
    if (scores.length < scoreCount) throw new RangeError("Coarse score scratch buffer is too small");
    scores.fill(Number.POSITIVE_INFINITY, 0, scoreCount);
    let candidateIndex = 0;
    for (let dy = -scaledSearchRadius; dy <= scaledSearchRadius; dy++) {
      for (let dx = -scaledSearchRadius; dx <= scaledSearchRadius; dx++) {
        if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) return null;
        const candidateX = priorCenterX + dx;
        const candidateY = priorCenterY + dy;
        if (patchFits(target, centerX + candidateX, centerY + candidateY, radius, false)) {
          let score = 0;
          let targetMean = 0;
          let targetSquareSum = 0;
          patchIndex = 0;
          for (let oy = -radius; oy <= radius; oy++) {
            for (let ox = -radius; ox <= radius; ox++) {
              const value = sampleBilinearUnchecked(target, centerX + candidateX + ox, centerY + candidateY + oy);
              if (normalizePatch) {
                targetMean += value;
                targetSquareSum += value * value;
              } else {
                const difference = sourceValues[patchIndex] - value;
                score += difference * difference;
              }
              patchIndex++;
            }
          }
          if (normalizePatch) {
            targetMean /= area;
            const targetVariance = Math.max(0, targetSquareSum / area - targetMean * targetMean);
            if (targetVariance > Number.EPSILON) {
              const sourceScale = Math.sqrt(sourceVariance);
              const targetScale = Math.sqrt(targetVariance);
              patchIndex = 0;
              for (let oy = -radius; oy <= radius; oy++) {
                for (let ox = -radius; ox <= radius; ox++) {
                  const value = sampleBilinearUnchecked(target, centerX + candidateX + ox, centerY + candidateY + oy);
                  const difference = (sourceValues[patchIndex] - sourceMean) / sourceScale -
                    (value - targetMean) / targetScale;
                  score += difference * difference;
                  patchIndex++;
                }
              }
            } else {
              score = Number.POSITIVE_INFINITY;
            }
          }
          scores[candidateIndex] = score / area;
        }
        candidateIndex++;
      }
    }

    let bestIndex = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let index = 0; index < scoreCount; index++) {
      if (scores[index] < bestScore) {
        bestIndex = index;
        bestScore = scores[index];
      }
    }
    if (bestIndex < 0 || !Number.isFinite(bestScore)) continue;

    const bestX = bestIndex % side - scaledSearchRadius;
    const bestY = Math.floor(bestIndex / side) - scaledSearchRadius;
    let secondIndex = -1;
    let secondScore = Number.POSITIVE_INFINITY;
    for (let index = 0; index < scoreCount; index++) {
      const candidateX = index % side - scaledSearchRadius;
      const candidateY = Math.floor(index / side) - scaledSearchRadius;
      if (Math.abs(candidateX - bestX) <= 1 && Math.abs(candidateY - bestY) <= 1) continue;
      if (scores[index] < secondScore) {
        secondIndex = index;
        secondScore = scores[index];
      }
    }

    const margin = secondScore - bestScore;
    if (!Number.isFinite(margin) || margin < minMargin) {
      ambiguousLevel = level;
      continue;
    }
    return {
      ok: true,
      displacement: {x: priorCenterX + bestX, y: priorCenterY + bestY},
      runnerUpDisplacement: {
        x: priorCenterX + secondIndex % side - scaledSearchRadius,
        y: priorCenterY + Math.floor(secondIndex / side) - scaledSearchRadius,
      },
      bestScore,
      runnerUpScore: secondScore,
      margin,
      level,
    };
  }

  if (ambiguousLevel !== null) {
    return {ok: false, reason: "ambiguous-coarse-match", failedLevel: ambiguousLevel};
  }
  return {ok: false, reason: "coarse-window-out-of-bounds", failedLevel: 0};
}

async function trackPointLKCore(
  source: readonly GrayImage[],
  target: readonly GrayImage[],
  point: Point,
  windowSize: number,
  maxIterations: number,
  epsilon: number,
  minEigenvalue: number,
  signal: AbortSignal,
  initialDisplacement: Point = {x: 0, y: 0},
  initialLevel?: number,
  allowLevelFallback = false,
  onSchedulerYield?: SchedulerYieldObserver,
  onStageTime?: (stage: string, durationMs: number) => void,
  researchOptions: LKResearchOptions = {},
): Promise<FlowResult> {
  const dampingFactor = researchOptions.dampingFactor ?? 1;
  const photometricMode = researchOptions.photometricMode === "affine-gain-bias" ? "affine-gain-bias" : "none";
  if (!Number.isFinite(dampingFactor) || dampingFactor <= 0 || dampingFactor > 1) {
    throw new RangeError("LK damping factor must be in (0, 1]");
  }
  const levels = Math.min(source.length, target.length);
  const radius = Math.floor(windowSize / 2);
  let startLevel = Math.min(initialLevel ?? levels - 1, levels - 1);
  let dx = initialDisplacement.x;
  let dy = initialDisplacement.y;
  if (allowLevelFallback) {
    while (startLevel > 0) {
      const scale = 2 ** startLevel;
      const sourceImage = source[startLevel];
      const targetImage = target[startLevel];
      const centerX = point.x / scale;
      const centerY = point.y / scale;
      if (patchFits(sourceImage, centerX, centerY, radius, true) &&
          patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
        break;
      }
      startLevel--;
      dx *= 2;
      dy *= 2;
    }
  }
  let iterations = 0;
  let lastMinEigenvalue: number | null = null;
  let lastUpdateStepMagnitude: number | null = null;
  const levelsUsed = startLevel + 1;
  const iterationsByLevel = Array<number>(levels).fill(0);
  const scheduler = new CooperativeScheduler(DEFAULT_SCHEDULER_BUDGET_MS, onSchedulerYield);
  const area = windowSize * windowSize;
  const allocationStarted = onStageTime ? performance.now() : 0;
  const sourceValues = new Float32Array(area);
  const targetValues = photometricMode === "affine-gain-bias" ? new Float32Array(area) : null;
  const gradientX = new Float32Array(area);
  const gradientY = new Float32Array(area);
  if (onStageTime) onStageTime("lk_patch_allocation_ms", performance.now() - allocationStarted);

  let bilinearCalls = 0, sampledBilinearCalls = 0, sampledBilinearMs = 0;
  const sample = (image: GrayImage, x: number, y: number): number => {
    if (!onStageTime) return sampleBilinearUnchecked(image, x, y);
    const sampleIndex = bilinearCalls++;
    if (sampleIndex % 32 !== 0) return sampleBilinearUnchecked(image, x, y);
    const started = performance.now();
    const value = sampleBilinearUnchecked(image, x, y);
    sampledBilinearMs += performance.now() - started;
    sampledBilinearCalls++;
    return value;
  };
  const bilinearEstimate = (fromCalls: number, fromSamples: number, fromMs: number, regionMs: number): number => {
    const samples = sampledBilinearCalls - fromSamples;
    const calls = bilinearCalls - fromCalls;
    const measuredMs = sampledBilinearMs - fromMs;
    return samples > 0 && calls > 0 ? Math.min(regionMs, measuredMs * calls / samples) : 0;
  };

  for (let level = startLevel; level >= 0; level--) {
    if (signal.aborted) {
      return {ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
    }
    if (level !== startLevel) {
      dx *= 2;
      dy *= 2;
    }
    const sourceImage = source[level];
    const targetImage = target[level];
    const scale = 2 ** level;
    const centerX = point.x / scale;
    const centerY = point.y / scale;
    if (!patchFits(sourceImage, centerX, centerY, radius, true)) {
      return {ok: false, reason: "source-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
    }

    let gxx = 0;
    let gxy = 0;
    let gyy = 0;
    let patchIndex = 0;
    const gradientCalls = bilinearCalls, gradientSamples = sampledBilinearCalls, gradientSampleMs = sampledBilinearMs;
    const gradientStarted = onStageTime ? performance.now() : 0;
    for (let oy = -radius; oy <= radius; oy++) {
      for (let ox = -radius; ox <= radius; ox++) {
        if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
          return {ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
        }
        const x = centerX + ox;
        const y = centerY + oy;
        const value = sample(sourceImage, x, y);
        const gx = (sample(sourceImage, x + 1, y) - sample(sourceImage, x - 1, y)) / 2;
        const gy = (sample(sourceImage, x, y + 1) - sample(sourceImage, x, y - 1)) / 2;
        sourceValues[patchIndex] = value;
        gradientX[patchIndex] = gx;
        gradientY[patchIndex] = gy;
        gxx += gx * gx;
        gxy += gx * gy;
        gyy += gy * gy;
        patchIndex++;
      }
    }
    if (onStageTime) {
      const elapsed = performance.now() - gradientStarted;
      const estimate = bilinearEstimate(gradientCalls, gradientSamples, gradientSampleMs, elapsed);
      onStageTime("lk_bilinear_interpolation_estimated_ms", estimate);
      onStageTime("lk_gradient_calculation_exclusive_ms", Math.max(0, elapsed - estimate));
    }

    const trace = gxx + gyy;
    const discriminant = Math.sqrt(Math.max(0, (gxx - gyy) ** 2 + 4 * gxy * gxy));
    const minEigen = (trace - discriminant) / (2 * area);
    lastMinEigenvalue = Number.isFinite(minEigen) ? minEigen : null;
    const determinant = gxx * gyy - gxy * gxy;
    if (!Number.isFinite(minEigen) || minEigen < minEigenvalue ||
        !Number.isFinite(determinant) || determinant <= Number.EPSILON * trace * trace) {
      return {ok: false, reason: "low-texture-or-singular-gradient", levelsUsed, iterations, failedLevel: level,
        iterationsByLevel, minEigenvalue: lastMinEigenvalue};
    }

    let converged = false;
    for (let iteration = 0; iteration < maxIterations; iteration++) {
      if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
        return {ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
      }
      if (!patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
        return {ok: false, reason: "target-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
      }

      let bx = 0;
      let by = 0;
      patchIndex = 0;
      let sourceMean = 0;
      let targetMean = 0;
      const residualCalls = bilinearCalls, residualSamples = sampledBilinearCalls, residualSampleMs = sampledBilinearMs;
      const residualStarted = onStageTime ? performance.now() : 0;
      for (let oy = -radius; oy <= radius; oy++) {
        for (let ox = -radius; ox <= radius; ox++) {
          if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
            return {ok: false, reason: "cancelled", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
          }
          const targetValue = sample(targetImage, centerX + dx + ox, centerY + dy + oy);
          if (targetValues) {
            targetValues[patchIndex] = targetValue;
            sourceMean += sourceValues[patchIndex];
            targetMean += targetValue;
          } else {
            const gx = gradientX[patchIndex];
            const gy = gradientY[patchIndex];
            const residual = targetValue - sourceValues[patchIndex];
            bx -= gx * residual;
            by -= gy * residual;
          }
          patchIndex++;
        }
      }
      if (targetValues) {
        sourceMean /= area;
        targetMean /= area;
        let sourceVariance = 0;
        let sourceTargetCovariance = 0;
        for (let index = 0; index < area; index++) {
          const sourceDelta = sourceValues[index] - sourceMean;
          sourceVariance += sourceDelta * sourceDelta;
          sourceTargetCovariance += sourceDelta * (targetValues[index] - targetMean);
        }
        if (!Number.isFinite(sourceVariance) || sourceVariance <= 1e-8 || !Number.isFinite(sourceTargetCovariance)) {
          return {ok: false, reason: "photometric-patch-low-variance", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
        }
        const estimatedGain = sourceTargetCovariance / sourceVariance;
        const maxGainDelta = researchOptions.maxPhotometricGainDelta;
        const gain = maxGainDelta === undefined
          ? Math.max(0.5, Math.min(2, estimatedGain))
          : Math.max(1 - maxGainDelta, Math.min(1 + maxGainDelta, estimatedGain));
        const fittedBias = targetMean - gain * sourceMean;
        const bias = researchOptions.maxPhotometricBias === undefined ? fittedBias
          : Math.max(-researchOptions.maxPhotometricBias, Math.min(researchOptions.maxPhotometricBias, fittedBias));
        for (let index = 0; index < area; index++) {
          const gx = gradientX[index];
          const gy = gradientY[index];
          const normalizedTarget = (targetValues[index] - bias) / gain;
          const residual = normalizedTarget - sourceValues[index];
          bx -= gx * residual;
          by -= gy * residual;
        }
      }
      if (onStageTime) {
        const elapsed = performance.now() - residualStarted;
        const estimate = bilinearEstimate(residualCalls, residualSamples, residualSampleMs, elapsed);
        onStageTime("lk_bilinear_interpolation_estimated_ms", estimate);
        onStageTime("lk_residual_calculation_exclusive_ms", Math.max(0, elapsed - estimate));
      }

      const stepX = ((gyy * bx - gxy * by) / determinant) * dampingFactor;
      const stepY = ((gxx * by - gxy * bx) / determinant) * dampingFactor;
      if (!Number.isFinite(stepX) || !Number.isFinite(stepY)) {
        return {ok: false, reason: "non-finite-flow", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
      }
      dx += stepX;
      dy += stepY;
      lastUpdateStepMagnitude = Math.hypot(stepX, stepY);
      iterations++;
      iterationsByLevel[level]++;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        return {ok: false, reason: "non-finite-flow", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
      }
      if (!patchFits(targetImage, centerX + dx, centerY + dy, radius, false)) {
        return {ok: false, reason: "target-window-out-of-bounds", levelsUsed, iterations, failedLevel: level, iterationsByLevel};
      }
      if (Math.hypot(stepX, stepY) <= epsilon) {
        converged = true;
        break;
      }
    }
    if (!converged) {
      return {ok: false, reason: "not-converged", levelsUsed, iterations, failedLevel: level,
        iterationsByLevel, minEigenvalue: lastMinEigenvalue, updateStepMagnitude: lastUpdateStepMagnitude};
    }
  }

  const position = {x: point.x + dx, y: point.y + dy};
  const original = source[0];
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y) ||
      position.x < 0 || position.x >= original.width ||
      position.y < 0 || position.y >= original.height) {
    return {ok: false, reason: "tracked-point-out-of-bounds", levelsUsed, iterations, failedLevel: 0, iterationsByLevel};
  }
  return {ok: true, position, levelsUsed, iterations, iterationsByLevel,
    minEigenvalue: lastMinEigenvalue, updateStepMagnitude: lastUpdateStepMagnitude};
}

export async function trackPointLK(
  source: readonly GrayImage[],
  target: readonly GrayImage[],
  point: Point,
  windowSize: number,
  maxIterations: number,
  epsilon: number,
  minEigenvalue: number,
  signal: AbortSignal,
  initialDisplacement: Point = {x: 0, y: 0},
  initialLevel?: number,
  allowLevelFallback = false,
  onSchedulerYield?: SchedulerYieldObserver,
  onStageTime?: (stage: string, durationMs: number) => void,
  researchOptions: LKResearchOptions = {},
): Promise<FlowResult> {
  if (researchOptions.photometricMode !== "conditional-affine-gain-bias-v2") {
    return trackPointLKCore(source, target, point, windowSize, maxIterations, epsilon, minEigenvalue,
      signal, initialDisplacement, initialLevel, allowLevelFallback, onSchedulerYield, onStageTime, researchOptions);
  }
  const levels = Math.min(source.length, target.length);
  const level = Math.max(0, Math.min(initialLevel ?? levels - 1, levels - 1));
  const decision = assessConditionalPhotometricPatch(
    source[level], target[level], {x: point.x / (2 ** level), y: point.y / (2 ** level)},
    initialDisplacement, windowSize, signal,
  );
  const result = await trackPointLKCore(source, target, point, windowSize, maxIterations, epsilon, minEigenvalue,
    signal, initialDisplacement, initialLevel, allowLevelFallback, onSchedulerYield, onStageTime,
    {...researchOptions, photometricMode: decision.activated ? "affine-gain-bias" : "none",
      ...(decision.activated ? {
        maxPhotometricGainDelta: CONDITIONAL_PHOTOMETRIC_V2.maxGainDelta,
        maxPhotometricBias: CONDITIONAL_PHOTOMETRIC_V2.maxBiasMagnitude,
      } : {})});
  return {...result, photometricDecision: decision};
}
