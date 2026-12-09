import {copyBaseline} from "../baseline.js";
import type {LossReason, StepTracker as StepTrackerContract, TrackStepInput} from "../contracts/lineage.js";
import type {Face, Landmark, LandmarkFrame, PropagationResult, XY} from "../contracts/types.js";
import type {PairwiseTracker, TrackPairInput} from "../contracts/tracking.js";
import {createLKConfig, type LKConfig, type LKConfigOptions, type TrackingMethod} from "./config.js";
import {forwardBackwardError, passesForwardBackwardCheck} from "./forward-backward.js";
import {estimateMotionPrior, type MotionSample} from "./motion-prior.js";
import {
  type ConditionalPhotometricDecision,
  CONDITIONAL_PHOTOMETRIC_V2,
  CooperativeScheduler,
  buildPyramid,
  estimateCoarseDisplacement,
  rgbaToGray,
  trackPointLK,
  type GrayImage,
  type CoarseSearchScratch,
  type LKResearchOptions,
} from "./image.js";
import {validateResearchReferencePair, validateStepInput, validateStepOutput, validateStepPair, validateTrackPair} from "./validation.js";

export type {StepTracker} from "../contracts/lineage.js";

export type PointTrackingDiagnostic = Readonly<{
  faceId: string;
  semanticId: number;
  forwardStatus: boolean;
  backwardStatus: boolean | null;
  fbError: number | null;
  reason: string | null;
  levelsUsed: number;
  iterations: number;
  failedLevel: number | null;
  coarseMatchMargin: number | null;
  forwardIterationsByLevel: readonly number[];
  backwardIterationsByLevel: readonly number[];
  coarseLevel?: number | null;
  initialDisplacement?: Readonly<{x: number; y: number}> | null;
  finalDisplacement?: Readonly<{x: number; y: number}> | null;
  failureMinEigenvalue?: number | null;
  failureUpdateStepMagnitude?: number | null;
  photometricDecision?: ConditionalPhotometricDecision;
  backwardPhotometricDecision?: ConditionalPhotometricDecision;
  retryAttempted?: boolean;
  retryAccepted?: boolean;
  retryReason?: string | null;
  retryCorrectionPx?: number | null;
}>;

export type StepPointTrace = Readonly<{
  previousFrameIndex: number;
  nextFrameIndex: number;
  faceId: string;
  semanticId: number;
  previousState: Landmark["state"];
  currentState: Landmark["state"];
  failureStage: "existing-lost" | "seed-outside" | "coarse-search" | "lk-forward" | "lk-backward" | "fb-rejection" | "output-normalization" | null;
  forwardAttempted: boolean;
  forwardStatus: boolean | null;
  forwardReason: string | null;
  backwardAttempted: boolean;
  backwardStatus: boolean | null;
  backwardReason: string | null;
  coarseStatus: "not-attempted" | "matched" | "unmatched" | "rejected";
  coarseLevel: number | null;
  coarseMatchMargin: number | null;
  failedLevel: number | null;
  forwardIterationsByLevel: readonly number[];
  backwardIterationsByLevel: readonly number[];
  initialDisplacement: Readonly<{x: number; y: number}> | null;
  finalDisplacement: Readonly<{x: number; y: number}> | null;
  failureMinEigenvalue: number | null;
  failureUpdateStepMagnitude: number | null;
  photometricDecision: ConditionalPhotometricDecision | null;
  backwardPhotometricDecision: ConditionalPhotometricDecision | null;
  retryAttempted: boolean | null;
  retryAccepted: boolean | null;
  retryReason: string | null;
  retryCorrectionPx: number | null;
  fbError: number | null;
  fbThreshold: number | null;
  rawReason: string | null;
  sharedReason: LossReason | null;
}>;

export type StepStageTrace = Readonly<{
  previousFrameIndex: number;
  nextFrameIndex: number;
  trackerMs: number;
  stagesMs: Readonly<Record<string, number>>;
  schedulerYieldCount: number;
  schedulerWaitMs: number;
}>;

export type TrackingRun = Readonly<{
  result: PropagationResult;
  diagnostics: readonly PointTrackingDiagnostic[];
}>;

export type EffectiveStepTrackerConfig = Readonly<{
  algorithm: string;
  method: TrackingMethod;
  config: LKConfig;
  /** Present only for an explicitly selected P2 factorial variant. */
  experiment?: Readonly<{
    variant: "A00" | "A10" | "A01" | "A11";
    forwardBackwardEnabled: boolean;
    ambiguityRejectionEnabled: boolean;
  }>;
  ablation: Readonly<{
    pyramidFallbackEnabled: boolean;
    ambiguityRejectionEnabled: boolean;
    backwardInitializationEnabled: boolean;
    coarsePatchNormalizationEnabled: boolean;
  }>;
  pyramidReuseEnabled: boolean;
  motionPriorEnabled?: boolean;
  photometricMode?: LKResearchOptions["photometricMode"];
  fbRefinementEnabled?: boolean;
  coarseSearchScratchReuseEnabled?: boolean;
}>;

export type ConfiguredStepTracker = StepTrackerContract & Readonly<{
  effectiveConfig: EffectiveStepTrackerConfig;
}>;

export type TrackingExperimentOptions = LKConfigOptions & Readonly<{
  forwardBackwardEnabled?: boolean;
  pyramidFallbackEnabled?: boolean;
  ambiguityRejectionEnabled?: boolean;
  backwardInitializationEnabled?: boolean;
  coarsePatchNormalizationEnabled?: boolean;
  photometricMode?: LKResearchOptions["photometricMode"];
  fbRefinementEnabled?: boolean;
  coarseSearchScratchReuseEnabled?: boolean;
}>;

export type StepTrackerExperimentOptions = TrackingExperimentOptions & Readonly<{
  motionPriorEnabled?: boolean;
  pyramidReuseEnabled?: boolean;
  pyramidReuseStats?: PyramidReuseStats;
  schedulerStats?: SchedulerStats;
  diagnosticSink?: (trace: readonly StepPointTrace[]) => void;
  stageSink?: (trace: StepStageTrace) => void;
}>;

export type PyramidReuseStats = {
  cacheHits: number;
  cacheMisses: number;
  contentHashMs: number;
};

export type SchedulerStats = {
  yieldCount: number;
  waitMs: number;
};

type AblationOptions = Readonly<{
  forwardBackwardEnabled: boolean;
  pyramidFallbackEnabled: boolean;
  ambiguityRejectionEnabled: boolean;
  backwardInitializationEnabled: boolean;
  coarsePatchNormalizationEnabled: boolean;
}>;

type CachedFramePyramid = Readonly<{
  sequenceId: string;
  frameIndex: number;
  revision: string;
  width: number;
  height: number;
  rgbaHash: string;
  gray: GrayImage;
  pyramid: readonly GrayImage[];
}>;

type StageTimes = Record<string, number>;

async function measured<T>(times: StageTimes | undefined, stage: string, action: () => Promise<T>): Promise<T> {
  if (!times) return action();
  const started = performance.now();
  try { return await action(); }
  finally { times[stage] = (times[stage] ?? 0) + performance.now() - started; }
}

const LK_DETAIL_STAGES = ["lk_patch_allocation_ms", "lk_gradient_calculation_exclusive_ms", "lk_bilinear_interpolation_estimated_ms", "lk_residual_calculation_exclusive_ms"] as const;

async function measuredLkExclusive<T>(times: StageTimes | undefined, stage: string, action: () => Promise<T>): Promise<T> {
  if (!times) return action();
  const detailBefore = LK_DETAIL_STAGES.reduce((sum, key) => sum + (times[key] ?? 0), 0);
  const started = performance.now();
  try { return await action(); }
  finally {
    const elapsed = performance.now() - started;
    const detailAfter = LK_DETAIL_STAGES.reduce((sum, key) => sum + (times[key] ?? 0), 0);
    const key = `${stage}_exclusive_ms`;
    times[key] = (times[key] ?? 0) + Math.max(0, elapsed - (detailAfter - detailBefore));
  }
}

function unavailable(reason: string): PropagationResult {
  return {status: "unavailable", reason};
}

function cancelled(signal: AbortSignal): boolean {
  return signal.aborted;
}

function proposedPoint(point: Landmark, position: XY | null): Landmark {
  return {
    ...point,
    position: position ? {x: position.x, y: position.y} : null,
    visibility: "unknown",
    state: position ? "proposed" : "lost",
  };
}

function proposedPointInBounds(point: Landmark, position: XY | null, width: number, height: number): Landmark {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
      position.x < 0 || position.x >= width || position.y < 0 || position.y >= height) {
    return proposedPoint(point, null);
  }
  return proposedPoint(point, position);
}

function frameFromSeed(seed: LandmarkFrame, target: TrackPairInput["next"], algorithm: string, faces: readonly Face[]): LandmarkFrame {
  return {
    ...seed,
    key: {...target.key},
    width: target.width,
    height: target.height,
    algorithm,
    faces,
  };
}

async function hashRgba(pixels: Uint8ClampedArray): Promise<string> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) throw new Error("Web Crypto is required to validate cached RGBA pixels");
  const digest = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", pixels));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function prepareFramePyramid(
  frame: TrackPairInput["previous"],
  config: LKConfig,
  signal: AbortSignal,
  cache: WeakMap<Uint8ClampedArray, CachedFramePyramid>,
  stats?: PyramidReuseStats,
  times?: StageTimes,
  onYield?: (waitMs: number) => void,
): Promise<CachedFramePyramid | null> {
  const hashStartedAt = performance.now();
  const rgbaHash = await measured(times, "cache_content_hash", () => hashRgba(frame.rgba));
  if (stats) stats.contentHashMs += performance.now() - hashStartedAt;
  if (signal.aborted) return null;

  const lookupStartedAt = times ? performance.now() : 0;
  const cached = cache.get(frame.rgba);
  if (cached &&
      cached.sequenceId === frame.key.sequenceId &&
      cached.frameIndex === frame.key.frameIndex &&
      cached.revision === frame.key.revision &&
      cached.width === frame.width &&
      cached.height === frame.height &&
      cached.rgbaHash === rgbaHash) {
    if (times) times.cache_lookup = (times.cache_lookup ?? 0) + performance.now() - lookupStartedAt;
    if (stats) stats.cacheHits++;
    return cached;
  }
  if (times) times.cache_lookup = (times.cache_lookup ?? 0) + performance.now() - lookupStartedAt;
  if (stats) stats.cacheMisses++;

  const gray = await measured(times, "rgba_to_gray", () => rgbaToGray(frame.rgba, frame.width, frame.height, signal, onYield));
  if (!gray || signal.aborted) return null;
  const pyramid = await measured(times, "gaussian_pyramid", () => buildPyramid(gray, config.maxLevel, config.windowSize, signal, onYield));
  if (!pyramid || signal.aborted) return null;
  const prepared = {
    sequenceId: frame.key.sequenceId,
    frameIndex: frame.key.frameIndex,
    revision: frame.key.revision,
    width: frame.width,
    height: frame.height,
    rgbaHash,
    gray,
    pyramid,
  };
  cache.set(frame.rgba, prepared);
  return prepared;
}

export function createCopyTracker(): PairwiseTracker {
  return {
    algorithm: "copy-baseline-v1",
    async track(input: TrackPairInput, signal: AbortSignal): Promise<PropagationResult> {
      if (signal?.aborted) return unavailable("Tracking cancelled");
      const invalid = validateTrackPair(input, signal);
      if (invalid) return unavailable(invalid);
      if (cancelled(signal)) return unavailable("Tracking cancelled");

      const copied = copyBaseline(input.seed, input.next.key, input.next.width, input.next.height);
      if (copied.status !== "available") return copied;
      const faces = copied.frame.faces.map(face => ({
        ...face,
        points: face.points.map(point =>
          proposedPoint(point, point.position === null ? null : point.position)),
      }));
      return {status: "available", frame: frameFromSeed(input.seed, input.next, "copy-baseline-v1", faces)};
    },
  };
}

async function runLK(
  input: TrackPairInput | null | undefined,
  signal: AbortSignal | null | undefined,
  method: TrackingMethod,
  config: LKConfig,
  ablation: AblationOptions,
  allowDraftReference = false,
  preserveOutOfBoundsProposal = false,
  pyramidCache?: WeakMap<Uint8ClampedArray, CachedFramePyramid>,
  pyramidReuseStats?: PyramidReuseStats,
  schedulerStats?: SchedulerStats,
  stageTimes?: StageTimes,
  algorithmOverride?: string,
  motionPriors?: ReadonlyMap<string, XY>,
  allowNonAdjacentReference = false,
  photometricMode: LKResearchOptions["photometricMode"] = "none",
  fbRefinementEnabled = false,
  coarseSearchScratchReuseEnabled = false,
): Promise<TrackingRun> {
  if (!input) return {result: unavailable("Invalid tracking input"), diagnostics: []};
  if (!signal || typeof signal.aborted !== "boolean") {
    return {result: unavailable("Invalid AbortSignal"), diagnostics: []};
  }
  const validationStartedAt = stageTimes ? performance.now() : 0;
  const invalid = allowNonAdjacentReference ? validateResearchReferencePair(input, signal)
    : allowDraftReference ? validateStepPair(input, signal) : validateTrackPair(input, signal);
  if (stageTimes) stageTimes.input_validation = (stageTimes.input_validation ?? 0) + performance.now() - validationStartedAt;
  if (invalid) return {result: unavailable(invalid), diagnostics: []};
  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};

  const {previous, next, seed} = input;
  const onYield = schedulerStats ? (waitMs: number) => {
    schedulerStats.yieldCount++;
    schedulerStats.waitMs += waitMs;
  } : undefined;
  let previousPyramid: readonly GrayImage[] | null;
  let nextPyramid: readonly GrayImage[] | null;
  if (pyramidCache) {
    const previousPrepared = await prepareFramePyramid(previous, config, signal, pyramidCache, pyramidReuseStats, stageTimes, onYield);
    if (!previousPrepared || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
    const nextPrepared = await prepareFramePyramid(next, config, signal, pyramidCache, pyramidReuseStats, stageTimes, onYield);
    if (!nextPrepared || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
    previousPyramid = previousPrepared.pyramid;
    nextPyramid = nextPrepared.pyramid;
  } else {
    const previousGray = await measured(stageTimes, "rgba_to_gray", () => rgbaToGray(previous.rgba, previous.width, previous.height, signal, onYield));
    if (!previousGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
    const nextGray = await measured(stageTimes, "rgba_to_gray", () => rgbaToGray(next.rgba, next.width, next.height, signal, onYield));
    if (!nextGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
    previousPyramid = await measured(stageTimes, "gaussian_pyramid", () => buildPyramid(previousGray, config.maxLevel, config.windowSize, signal, onYield));
    if (!previousPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
    nextPyramid = await measured(stageTimes, "gaussian_pyramid", () => buildPyramid(nextGray, config.maxLevel, config.windowSize, signal, onYield));
    if (!nextPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  }

  const diagnostics: PointTrackingDiagnostic[] = [];
  const coarseScratch: CoarseSearchScratch | undefined = coarseSearchScratchReuseEnabled
    ? {sourceValues: new Float32Array(config.windowSize * config.windowSize),
      scores: new Float64Array((config.coarseSearchRadius * 2 ** Math.max(0, previousPyramid.length - 1) * 2 + 1) ** 2)}
    : undefined;
  const faces: Face[] = [];
  let processedPoints = 0;
  const scheduler = schedulerStats
    ? new CooperativeScheduler(undefined, waitMs => {
      schedulerStats.yieldCount++;
      schedulerStats.waitMs += waitMs;
    })
    : new CooperativeScheduler();
  for (const face of seed.faces) {
    const points: Landmark[] = [];
    for (const point of face.points) {
      if (signal.aborted || (scheduler.shouldYield() && !(await scheduler.checkpoint(signal)))) {
        return {result: unavailable("Tracking cancelled"), diagnostics: []};
      }
      processedPoints++;
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (point.position === null) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId,
          semanticId: point.semanticId,
          forwardStatus: false,
          backwardStatus: null,
          fbError: null,
          reason: point.visibility === "outside"
            ? "seed-outside"
            : point.state === "lost" ? "source-point-lost" : "seed-point-missing",
          levelsUsed: 0,
          iterations: 0,
          failedLevel: null,
          coarseMatchMargin: null,
          coarseLevel: null,
          initialDisplacement: null,
          finalDisplacement: null,
          forwardIterationsByLevel: [],
          backwardIterationsByLevel: [],
        });
        continue;
      }

      const topLevel = previousPyramid.length - 1;
      const motionPrior = motionPriors?.get(`${face.faceId}:${point.semanticId}`) ?? {x: 0, y: 0};
      const coarse = config.coarseSearchEnabled
        ? await measured(stageTimes, "coarse_search", () => estimateCoarseDisplacement(
          previousPyramid,
          nextPyramid,
          point.position!,
          config.windowSize,
          config.coarseSearchRadius,
          config.coarseSearchMinMargin,
          signal,
          ablation.pyramidFallbackEnabled,
          ablation.coarsePatchNormalizationEnabled,
          onYield,
          motionPrior,
          coarseScratch,
        ))
        : null;
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (coarse && !coarse.ok && coarse.reason === "ambiguous-coarse-match" &&
          ablation.ambiguityRejectionEnabled) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: false, backwardStatus: null, fbError: null, reason: coarse.reason,
          levelsUsed: previousPyramid.length, iterations: 0,
          failedLevel: coarse.failedLevel, coarseMatchMargin: null,
          coarseLevel: coarse.failedLevel, initialDisplacement: null, finalDisplacement: null,
          forwardIterationsByLevel: [], backwardIterationsByLevel: [],
          photometricDecision: photometricMode === "conditional-affine-gain-bias-v2" ? {
            activated: false, reason: `coarse-${coarse.reason}`, gain: null, bias: null,
            correlation: null, rawResidual: null, affineResidual: null,
            gradientEnergyRatio: null, clippedFraction: null,
          } : undefined,
        });
        continue;
      }
      const initialDisplacement = coarse?.ok ? coarse.displacement : {x: 0, y: 0};
      const coarseMatchMargin = coarse?.ok ? coarse.margin : null;
      const initialLevel = coarse?.ok ? coarse.level : topLevel;
      const coarseLevel = coarse?.ok ? coarse.level : coarse?.failedLevel ?? null;

      const forward = await measuredLkExclusive(stageTimes, "lk_forward", () => trackPointLK(
        previousPyramid, nextPyramid, point.position!,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
        initialDisplacement, initialLevel, ablation.pyramidFallbackEnabled,
        onYield,
        stageTimes ? (stage, duration) => { stageTimes[stage] = (stageTimes[stage] ?? 0) + duration; } : undefined,
        photometricMode && photometricMode !== "none" ? {photometricMode} : {},
      ));
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!forward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: false, backwardStatus: null, fbError: null, reason: forward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
          failedLevel: forward.failedLevel, coarseMatchMargin,
          coarseLevel, initialDisplacement, finalDisplacement: null,
          failureMinEigenvalue: forward.minEigenvalue ?? null,
          failureUpdateStepMagnitude: forward.updateStepMagnitude ?? null,
          forwardIterationsByLevel: forward.iterationsByLevel, backwardIterationsByLevel: [],
          photometricDecision: forward.photometricDecision,
        });
        continue;
      }

      if (forward.position.x < 0 || forward.position.x >= next.width ||
          forward.position.y < 0 || forward.position.y >= next.height) {
        points.push(proposedPoint(point, preserveOutOfBoundsProposal ? forward.position : null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: null, fbError: null,
          reason: "outside-frame-bounds",
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
          failedLevel: null, coarseMatchMargin,
          coarseLevel, initialDisplacement,
          finalDisplacement: {x: forward.position.x - point.position.x, y: forward.position.y - point.position.y},
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: [],
          photometricDecision: forward.photometricDecision,
        });
        continue;
      }

      if (!ablation.forwardBackwardEnabled) {
        points.push(proposedPointInBounds(point, forward.position, next.width, next.height));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: null, fbError: null, reason: null,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
          failedLevel: null, coarseMatchMargin,
          coarseLevel, initialDisplacement,
          finalDisplacement: {x: forward.position.x - point.position.x, y: forward.position.y - point.position.y},
          forwardIterationsByLevel: forward.iterationsByLevel, backwardIterationsByLevel: [],
          photometricDecision: forward.photometricDecision,
        });
        continue;
      }

      const backwardInitialDisplacement = ablation.backwardInitializationEnabled
        ? {
          x: -(forward.position.x - point.position.x) / (2 ** initialLevel),
          y: -(forward.position.y - point.position.y) / (2 ** initialLevel),
        }
        : {x: 0, y: 0};
      const backward = await measuredLkExclusive(stageTimes, "lk_backward", () => trackPointLK(
        nextPyramid, previousPyramid, forward.position,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
        backwardInitialDisplacement,
        ablation.backwardInitializationEnabled && config.coarseSearchEnabled ? initialLevel : topLevel,
        ablation.pyramidFallbackEnabled,
        onYield,
        stageTimes ? (stage, duration) => { stageTimes[stage] = (stageTimes[stage] ?? 0) + duration; } : undefined,
        photometricMode && photometricMode !== "none" ? {photometricMode} : {},
      ));
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!backward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: false, fbError: null, reason: backward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
          failedLevel: backward.failedLevel, coarseMatchMargin,
          coarseLevel, initialDisplacement,
          finalDisplacement: {x: forward.position.x - point.position.x, y: forward.position.y - point.position.y},
          failureMinEigenvalue: backward.minEigenvalue ?? null,
          failureUpdateStepMagnitude: backward.updateStepMagnitude ?? null,
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: backward.iterationsByLevel,
          photometricDecision: forward.photometricDecision,
          backwardPhotometricDecision: backward.photometricDecision,
        });
        continue;
      }

      const fbStartedAt = stageTimes ? performance.now() : 0;
      const fbError = forwardBackwardError(point.position, backward.position);
      const passesFb = passesForwardBackwardCheck(fbError, config.fbThreshold);
      if (stageTimes) stageTimes.fb_check = (stageTimes.fb_check ?? 0) + performance.now() - fbStartedAt;
      let retryAttempted = false;
      let retryAccepted = false;
      let retryReason: string | null = null;
      let retryCorrectionPx: number | null = null;
      let acceptedForward = forward;
      let acceptedBackward = backward;
      let acceptedFbError = fbError;
      if (!passesFb && fbRefinementEnabled) {
        const correction = {x: point.position!.x - backward.position.x, y: point.position!.y - backward.position.y};
        retryCorrectionPx = Math.hypot(correction.x, correction.y);
        const correctionLimit = config.coarseSearchRadius * (2 ** config.maxLevel);
        if (!Number.isFinite(retryCorrectionPx) || retryCorrectionPx > correctionLimit) {
          retryReason = "retry-correction-out-of-bounds";
        } else {
          retryAttempted = true;
          const scale = 2 ** initialLevel;
          const retryInitialDisplacement = {
            x: (forward.position.x - point.position!.x + correction.x) / scale,
            y: (forward.position.y - point.position!.y + correction.y) / scale,
          };
          const retryForward = await measuredLkExclusive(stageTimes, "lk_retry_forward", () => trackPointLK(
            previousPyramid, nextPyramid, point.position!,
            config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
            retryInitialDisplacement, initialLevel, ablation.pyramidFallbackEnabled, onYield,
            stageTimes ? (stage, duration) => { stageTimes[stage] = (stageTimes[stage] ?? 0) + duration; } : undefined,
          ));
          if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
          if (!retryForward.ok) {
            retryReason = `retry-forward-${retryForward.reason}`;
          } else if (retryForward.position.x < 0 || retryForward.position.x >= next.width ||
              retryForward.position.y < 0 || retryForward.position.y >= next.height) {
            retryReason = "retry-forward-out-of-bounds";
          } else {
            const retryBackwardInitialDisplacement = ablation.backwardInitializationEnabled
              ? {x: -(retryForward.position.x - point.position!.x) / scale,
                y: -(retryForward.position.y - point.position!.y) / scale}
              : {x: 0, y: 0};
            const retryBackward = await measuredLkExclusive(stageTimes, "lk_retry_backward", () => trackPointLK(
              nextPyramid, previousPyramid, retryForward.position,
              config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
              retryBackwardInitialDisplacement,
              ablation.backwardInitializationEnabled && config.coarseSearchEnabled ? initialLevel : topLevel,
              ablation.pyramidFallbackEnabled, onYield,
              stageTimes ? (stage, duration) => { stageTimes[stage] = (stageTimes[stage] ?? 0) + duration; } : undefined,
            ));
            if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
            if (!retryBackward.ok) {
              retryReason = `retry-backward-${retryBackward.reason}`;
            } else {
              const retryFbError = forwardBackwardError(point.position!, retryBackward.position);
              if (passesForwardBackwardCheck(retryFbError, config.fbThreshold)) {
                acceptedForward = retryForward;
                acceptedBackward = retryBackward;
                acceptedFbError = retryFbError;
                retryAccepted = true;
                retryReason = null;
              } else {
                retryReason = "retry-forward-backward-inconsistent";
              }
            }
          }
        }
      }
      const retryDiagnostic = fbRefinementEnabled ? {
        retryAttempted, retryAccepted, retryReason, retryCorrectionPx,
      } : {};
      if (!passesFb && !retryAccepted) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: true, fbError,
          reason: "forward-backward-inconsistent",
          levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
          failedLevel: null, coarseMatchMargin,
          coarseLevel, initialDisplacement,
          finalDisplacement: {x: forward.position.x - point.position.x, y: forward.position.y - point.position.y},
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: backward.iterationsByLevel,
          photometricDecision: forward.photometricDecision,
          backwardPhotometricDecision: backward.photometricDecision,
          ...retryDiagnostic,
        });
        continue;
      }

      points.push(proposedPointInBounds(point, acceptedForward.position, next.width, next.height));
      diagnostics.push({
        faceId: face.faceId, semanticId: point.semanticId,
        forwardStatus: true, backwardStatus: true, fbError: acceptedFbError, reason: null,
        levelsUsed: acceptedForward.levelsUsed, iterations: acceptedForward.iterations + acceptedBackward.iterations,
        failedLevel: null, coarseMatchMargin,
        coarseLevel, initialDisplacement,
        finalDisplacement: {x: acceptedForward.position.x - point.position!.x, y: acceptedForward.position.y - point.position!.y},
        forwardIterationsByLevel: acceptedForward.iterationsByLevel,
        backwardIterationsByLevel: acceptedBackward.iterationsByLevel,
        photometricDecision: acceptedForward.photometricDecision,
        backwardPhotometricDecision: acceptedBackward.photometricDecision,
        ...retryDiagnostic,
      });
    }
    faces.push({...face, points});
  }

  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const suffix = config.coarseSearchEnabled ? "v2" : "v1";
  const algorithm = algorithmOverride ?? (method === "m1"
    ? `lucas-kanade-pyramidal-${suffix}`
    : `lucas-kanade-pyramidal-fb-${suffix}`);
  return {
    result: {status: "available", frame: frameFromSeed(seed, next, algorithm, faces)},
    diagnostics,
  };
}

export async function trackPairWithDiagnostics(
  input: TrackPairInput | null | undefined,
  signal: AbortSignal | null | undefined,
  method: TrackingMethod,
  options: TrackingExperimentOptions = {},
): Promise<TrackingRun> {
  if (method !== "m1" && method !== "m2") {
    return {result: unavailable("Unsupported tracking method"), diagnostics: []};
  }
  const {
    forwardBackwardEnabled,
    pyramidFallbackEnabled,
    ambiguityRejectionEnabled,
    backwardInitializationEnabled,
    coarsePatchNormalizationEnabled,
    photometricMode = "none",
    fbRefinementEnabled = false,
    coarseSearchScratchReuseEnabled = false,
    ...configOptions
  } = options;
  const config = createLKConfig(configOptions);
  if (fbRefinementEnabled && !(forwardBackwardEnabled ?? method === "m2")) {
    throw new RangeError("FB refinement requires forward-backward validation");
  }
  const experiment = forwardBackwardEnabled === undefined && ambiguityRejectionEnabled === undefined
    ? undefined
    : `p2-A${(forwardBackwardEnabled ?? method === "m2") ? 1 : 0}${(ambiguityRejectionEnabled ?? method === "m2") ? 1 : 0}`;
  const baseAlgorithmOverride = experiment
    ? `lucas-kanade-pyramidal-${experiment}`
    : photometricMode !== "none" || fbRefinementEnabled
      ? method === "m1" ? `lucas-kanade-pyramidal-${config.coarseSearchEnabled ? "v2" : "v1"}`
        : `lucas-kanade-pyramidal-fb-${config.coarseSearchEnabled ? "v2" : "v1"}`
      : undefined;
  const baseIdentity = baseAlgorithmOverride === undefined ? undefined
    : `${baseAlgorithmOverride}${photometricMode === "conditional-affine-gain-bias-v2" ? "-conditional-photometric-v2" : photometricMode === "affine-gain-bias" ? "-affine-photometric-control" : ""}${fbRefinementEnabled ? "-fb-refinement-v1" : ""}`;
  const algorithmOverride = coarseSearchScratchReuseEnabled
    ? `${baseIdentity ?? (method === "m1" ? `lucas-kanade-pyramidal-${config.coarseSearchEnabled ? "v2" : "v1"}`
      : `lucas-kanade-pyramidal-fb-${config.coarseSearchEnabled ? "v2" : "v1"}`)}-coarse-scratch-v1`
    : baseIdentity;
  return runLK(input, signal, method, config, {
    forwardBackwardEnabled: forwardBackwardEnabled ?? method === "m2",
    pyramidFallbackEnabled: pyramidFallbackEnabled ?? config.coarseSearchEnabled,
    ambiguityRejectionEnabled: ambiguityRejectionEnabled ?? method === "m2",
    backwardInitializationEnabled: backwardInitializationEnabled ?? config.coarseSearchEnabled,
    coarsePatchNormalizationEnabled: coarsePatchNormalizationEnabled ?? false,
  }, false, false, undefined, undefined, undefined, undefined,
  algorithmOverride,
  undefined, false, photometricMode, fbRefinementEnabled, coarseSearchScratchReuseEnabled);
}

/**
 * Offline-only reference-to-target experiment entry point. It does not change the
 * adjacent-frame PairwiseTracker or StepTracker contracts and is not product-integrated.
 */
export async function trackReferencePairForResearch(
  input: TrackPairInput,
  signal: AbortSignal,
  method: TrackingMethod,
  options: TrackingExperimentOptions = {},
): Promise<TrackingRun> {
  if (method !== "m1" && method !== "m2") return {result: unavailable("Unsupported tracking method"), diagnostics: []};
  const {forwardBackwardEnabled, pyramidFallbackEnabled, ambiguityRejectionEnabled,
    backwardInitializationEnabled, coarsePatchNormalizationEnabled, photometricMode = "none", fbRefinementEnabled = false,
    coarseSearchScratchReuseEnabled = false,
    ...configOptions} = options;
  const config = createLKConfig(configOptions);
  const ablation = {
    forwardBackwardEnabled: forwardBackwardEnabled ?? method === "m2",
    pyramidFallbackEnabled: pyramidFallbackEnabled ?? config.coarseSearchEnabled,
    ambiguityRejectionEnabled: ambiguityRejectionEnabled ?? method === "m2",
    backwardInitializationEnabled: backwardInitializationEnabled ?? config.coarseSearchEnabled,
    coarsePatchNormalizationEnabled: coarsePatchNormalizationEnabled ?? false,
  };
  return runLK(input, signal, method, config, ablation, true, true, undefined, undefined, undefined, undefined,
    `lucas-kanade-reference-research-v1${fbRefinementEnabled ? "-fb-refinement-v1" : ""}`,
    undefined, true, photometricMode, fbRefinementEnabled, coarseSearchScratchReuseEnabled);
}

async function hashConfig(value: unknown): Promise<string> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) throw new Error("Web Crypto is required to fingerprint tracker configuration");
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

function stepLossReason(reason: string | null): LossReason | null {
  if (reason === "seed-outside") return "seed-outside";
  if (reason === "outside-frame-bounds") return "edge";
  if (reason === "forward-backward-inconsistent") return "fb-inconsistent";
  if (reason === "ambiguous-coarse-match") return "ambiguous";
  return reason ? "tracker-lost" : null;
}

function pointTraces(
  input: TrackStepInput,
  frame: LandmarkFrame,
  diagnostics: readonly PointTrackingDiagnostic[],
  reasons: Readonly<Record<string, LossReason>>,
  ablation: AblationOptions,
  config: LKConfig,
): readonly StepPointTrace[] {
  const previousPoints = new Map<string, Landmark>(input.reference.faces.flatMap(face =>
    face.points.map(point => [`${face.faceId}:${point.semanticId}`, point] as const)));
  const currentPoints = new Map<string, Landmark>(frame.faces.flatMap(face =>
    face.points.map(point => [`${face.faceId}:${point.semanticId}`, point] as const)));
  return diagnostics.map(item => {
    const key = `${item.faceId}:${item.semanticId}`;
    const previous = previousPoints.get(key)!;
    const current = currentPoints.get(key)!;
    const rawReason = item.reason;
    const forwardAttempted = previous.position !== null && rawReason !== "ambiguous-coarse-match";
    const backwardAttempted = item.backwardStatus !== null;
    const failureStage: StepPointTrace["failureStage"] = rawReason === "seed-outside" ? "seed-outside"
      : rawReason === "source-point-lost" || rawReason === "seed-point-missing" ? "existing-lost"
      : rawReason === "ambiguous-coarse-match" ? "coarse-search"
      : rawReason === "outside-frame-bounds" ? "output-normalization"
      : rawReason === "forward-backward-inconsistent" ? "fb-rejection"
      : item.backwardStatus === false ? "lk-backward"
      : item.forwardStatus === false ? "lk-forward" : null;
    return {
      previousFrameIndex: input.previous.key.frameIndex,
      nextFrameIndex: input.next.key.frameIndex,
      faceId: item.faceId,
      semanticId: item.semanticId,
      previousState: previous.state,
      currentState: current.state,
      failureStage,
      forwardAttempted,
      forwardStatus: forwardAttempted ? item.forwardStatus : null,
      forwardReason: failureStage === "lk-forward" ? rawReason : null,
      backwardAttempted,
      backwardStatus: backwardAttempted ? item.backwardStatus : null,
      backwardReason: failureStage === "lk-backward" ? rawReason : null,
      coarseStatus: !config.coarseSearchEnabled || previous.position === null ? "not-attempted"
        : rawReason === "ambiguous-coarse-match" ? "rejected"
        : item.coarseMatchMargin !== null ? "matched" : "unmatched",
      coarseLevel: item.coarseLevel ?? null,
      coarseMatchMargin: item.coarseMatchMargin,
      failedLevel: item.failedLevel,
      forwardIterationsByLevel: [...item.forwardIterationsByLevel],
      backwardIterationsByLevel: [...item.backwardIterationsByLevel],
      initialDisplacement: item.initialDisplacement ? {...item.initialDisplacement} : null,
      finalDisplacement: item.finalDisplacement ? {...item.finalDisplacement} : null,
      failureMinEigenvalue: item.failureMinEigenvalue ?? null,
      failureUpdateStepMagnitude: item.failureUpdateStepMagnitude ?? null,
      photometricDecision: item.photometricDecision ?? null,
      backwardPhotometricDecision: item.backwardPhotometricDecision ?? null,
      retryAttempted: item.retryAttempted ?? null,
      retryAccepted: item.retryAccepted ?? null,
      retryReason: item.retryReason ?? null,
      retryCorrectionPx: item.retryCorrectionPx ?? null,
      fbError: item.fbError,
      fbThreshold: item.backwardStatus === true ? config.fbThreshold : null,
      rawReason,
      sharedReason: reasons[key] ?? null,
    };
  });
}

export async function createStepTracker(
  method: TrackingMethod,
  options: StepTrackerExperimentOptions = {},
): Promise<ConfiguredStepTracker> {
  if (method !== "m1" && method !== "m2") {
    throw new RangeError("StepTracker supports only M1 or M2");
  }
  const {
    forwardBackwardEnabled,
    pyramidFallbackEnabled,
    ambiguityRejectionEnabled,
    backwardInitializationEnabled,
    coarsePatchNormalizationEnabled,
    pyramidReuseEnabled,
    pyramidReuseStats,
    schedulerStats,
    diagnosticSink,
    stageSink,
    motionPriorEnabled = false,
    photometricMode = "none",
    fbRefinementEnabled = false,
    coarseSearchScratchReuseEnabled = false,
    ...configOptions
  } = options;
  if (pyramidReuseStats &&
      (!Number.isSafeInteger(pyramidReuseStats.cacheHits) || pyramidReuseStats.cacheHits < 0 ||
       !Number.isSafeInteger(pyramidReuseStats.cacheMisses) || pyramidReuseStats.cacheMisses < 0 ||
       !Number.isFinite(pyramidReuseStats.contentHashMs) || pyramidReuseStats.contentHashMs < 0)) {
    throw new RangeError("Pyramid reuse stats must start at finite non-negative values");
  }
  if (schedulerStats &&
      (!Number.isSafeInteger(schedulerStats.yieldCount) || schedulerStats.yieldCount < 0 ||
       !Number.isFinite(schedulerStats.waitMs) || schedulerStats.waitMs < 0)) {
    throw new RangeError("Scheduler stats must start at finite non-negative values");
  }
  const config = createLKConfig(configOptions);
  const ablation = {
    forwardBackwardEnabled: forwardBackwardEnabled ?? method === "m2",
    pyramidFallbackEnabled: pyramidFallbackEnabled ?? config.coarseSearchEnabled,
    ambiguityRejectionEnabled: ambiguityRejectionEnabled ?? method === "m2",
    backwardInitializationEnabled: backwardInitializationEnabled ?? config.coarseSearchEnabled,
    coarsePatchNormalizationEnabled: coarsePatchNormalizationEnabled ?? false,
  };
  const suffix = config.coarseSearchEnabled ? "v2" : "v1";
  const experiment = forwardBackwardEnabled === undefined && ambiguityRejectionEnabled === undefined ? undefined : Object.freeze({
    variant: `${ablation.forwardBackwardEnabled ? "A1" : "A0"}${ablation.ambiguityRejectionEnabled ? "1" : "0"}` as "A00" | "A10" | "A01" | "A11",
    forwardBackwardEnabled: ablation.forwardBackwardEnabled,
    ambiguityRejectionEnabled: ablation.ambiguityRejectionEnabled,
  });
  const baseAlgorithm = experiment
    ? `lucas-kanade-pyramidal-p2-${experiment.variant}`
    : method === "m1" ? `lucas-kanade-pyramidal-${suffix}` : `lucas-kanade-pyramidal-fb-${suffix}`;
  const algorithm = `${baseAlgorithm}${motionPriorEnabled ? "-motion-prior-v1" : ""}${photometricMode === "conditional-affine-gain-bias-v2" ? "-conditional-photometric-v2" : photometricMode === "affine-gain-bias" ? "-affine-photometric-control" : ""}${fbRefinementEnabled ? "-fb-refinement-v1" : ""}${coarseSearchScratchReuseEnabled ? "-coarse-scratch-v1" : ""}`;
  if (fbRefinementEnabled && !ablation.forwardBackwardEnabled) {
    throw new RangeError("FB refinement requires forward-backward validation");
  }
  const effectiveConfig = Object.freeze({
    algorithm,
    method,
    config,
    ...(experiment ? {experiment} : {}),
    ablation: Object.freeze({
      pyramidFallbackEnabled: ablation.pyramidFallbackEnabled,
      ambiguityRejectionEnabled: ablation.ambiguityRejectionEnabled,
      backwardInitializationEnabled: ablation.backwardInitializationEnabled,
      coarsePatchNormalizationEnabled: ablation.coarsePatchNormalizationEnabled,
    }),
    pyramidReuseEnabled: Boolean(pyramidReuseEnabled),
    ...(coarseSearchScratchReuseEnabled ? {coarseSearchScratchReuseEnabled: true} : {}),
    ...(motionPriorEnabled ? {motionPriorEnabled: true} : {}),
    ...(photometricMode && photometricMode !== "none" ? {
      photometricMode,
      ...(photometricMode === "conditional-affine-gain-bias-v2" ? {conditionalPhotometricActivation: CONDITIONAL_PHOTOMETRIC_V2} : {}),
    } : {}),
    ...(fbRefinementEnabled ? {fbRefinementEnabled: true, fbRefinement: Object.freeze({maxRetriesPerPoint: 1,
      retryReason: "forward-backward-inconsistent", maxCorrectionPx: config.coarseSearchRadius * (2 ** config.maxLevel)})} : {}),
  });
  const configHash = await hashConfig(effectiveConfig);
  const motionHistory = new Map<string, MotionSample[]>();
  const effectiveConfigWithPrior = effectiveConfig;
  const pyramidCache = pyramidReuseEnabled
    ? new WeakMap<Uint8ClampedArray, CachedFramePyramid>()
    : undefined;

  return {
    algorithm,
    configHash,
    effectiveConfig: effectiveConfigWithPrior,
    async track(input: TrackStepInput, signal: AbortSignal): Promise<Awaited<ReturnType<StepTrackerContract["track"]>>> {
      const trackStartedAt = stageSink ? performance.now() : 0;
      const stageTimes: StageTimes | undefined = stageSink ? {} : undefined;
      const beforeScheduler = schedulerStats
        ? {yieldCount: schedulerStats.yieldCount, waitMs: schedulerStats.waitMs}
        : null;
      const validationStartedAt = stageTimes ? performance.now() : 0;
      const invalid = validateStepInput(input, signal);
      if (stageTimes) stageTimes.input_validation = performance.now() - validationStartedAt;
      if (invalid) return {status: "unavailable", reason: invalid};
      const pair: TrackPairInput = {
        previous: input.previous,
        next: input.next,
        seed: input.reference,
      };
      const tracked = await runLK(
        pair,
        signal,
        method,
        config,
        ablation,
        true,
        true,
        pyramidCache,
        pyramidReuseStats,
        schedulerStats,
        stageTimes,
        algorithm,
        motionPriorEnabled ? new Map<string, XY>([...motionHistory].flatMap(([key, samples]) => {
          const prior = estimateMotionPrior(samples);
          return prior ? [[key, prior] as const] : [];
        })) : undefined,
        false,
        photometricMode,
        fbRefinementEnabled,
        coarseSearchScratchReuseEnabled,
      );
      if (tracked.result.status !== "available") {
        return {status: "unavailable", reason: tracked.result.reason};
      }

      const reasons: Record<string, LossReason> = {};
      for (const diagnostic of tracked.diagnostics) {
        const key = `${diagnostic.faceId}:${diagnostic.semanticId}`;
        const reason = stepLossReason(diagnostic.reason);
        const point = tracked.result.frame.faces.find(face => face.faceId === diagnostic.faceId)
          ?.points.find(candidate => candidate.semanticId === diagnostic.semanticId);
        if (reason || point?.state === "lost") reasons[key] = reason ?? "tracker-lost";
      }
      const outputStartedAt = stageTimes ? performance.now() : 0;
      const outputError = validateStepOutput(tracked.result.frame, input, algorithm, reasons);
      if (stageTimes) stageTimes.output_validation = performance.now() - outputStartedAt;
      if (outputError) return {status: "unavailable", reason: outputError};
      if (motionPriorEnabled) {
        const oldPoints = new Map<string, Landmark>(input.reference.faces.flatMap(face => face.points.map(point => [`${face.faceId}:${point.semanticId}`, point] as const)));
        const accepted = new Set<string>(tracked.diagnostics.filter(item => item.reason === null && item.forwardStatus && item.backwardStatus !== false)
          .map(item => `${item.faceId}:${item.semanticId}`));
        for (const face of tracked.result.frame.faces) for (const point of face.points) {
          const key = `${face.faceId}:${point.semanticId}`;
          const previous = oldPoints.get(key);
          if (!accepted.has(key) || !previous?.position || !point.position) continue;
          const samples = motionHistory.get(key) ?? [];
          samples.push({x: point.position.x - previous.position.x, y: point.position.y - previous.position.y});
          if (samples.length > 5) samples.shift();
          motionHistory.set(key, samples);
        }
      }
      if (diagnosticSink) {
        const traces = pointTraces(input, tracked.result.frame, tracked.diagnostics, reasons, ablation, config);
        try { diagnosticSink(traces); } catch { /* Observer errors cannot alter predictions. */ }
      }
      if (stageSink) {
        try {
          stageSink({
            previousFrameIndex: input.previous.key.frameIndex,
            nextFrameIndex: input.next.key.frameIndex,
            trackerMs: performance.now() - trackStartedAt,
            stagesMs: {...stageTimes},
            schedulerYieldCount: schedulerStats ? schedulerStats.yieldCount - (beforeScheduler?.yieldCount ?? 0) : 0,
            schedulerWaitMs: schedulerStats ? schedulerStats.waitMs - (beforeScheduler?.waitMs ?? 0) : 0,
          });
        } catch { /* Observer errors cannot alter predictions. */ }
      }
      return {status: "available", frame: tracked.result.frame, reasons};
    },
  };
}

export function createLucasKanadeTracker(options: LKConfigOptions = {}): PairwiseTracker {
  const config = createLKConfig(options);
  return {
    algorithm: config.coarseSearchEnabled ? "lucas-kanade-pyramidal-v2" : "lucas-kanade-pyramidal-v1",
    async track(input: TrackPairInput, signal: AbortSignal): Promise<PropagationResult> {
      return (await runLK(input, signal, "m1", config, {
        forwardBackwardEnabled: false,
        pyramidFallbackEnabled: config.coarseSearchEnabled,
        ambiguityRejectionEnabled: false,
        backwardInitializationEnabled: config.coarseSearchEnabled,
        coarsePatchNormalizationEnabled: false,
      })).result;
    },
  };
}

export function createForwardBackwardTracker(options: LKConfigOptions = {}): PairwiseTracker {
  const config = createLKConfig(options);
  return {
    algorithm: config.coarseSearchEnabled ? "lucas-kanade-pyramidal-fb-v2" : "lucas-kanade-pyramidal-fb-v1",
    async track(input: TrackPairInput, signal: AbortSignal): Promise<PropagationResult> {
      return (await runLK(input, signal, "m2", config, {
        forwardBackwardEnabled: true,
        pyramidFallbackEnabled: config.coarseSearchEnabled,
        ambiguityRejectionEnabled: true,
        backwardInitializationEnabled: config.coarseSearchEnabled,
        coarsePatchNormalizationEnabled: false,
      })).result;
    },
  };
}
