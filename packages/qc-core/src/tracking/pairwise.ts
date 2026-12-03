import {copyBaseline} from "../baseline.js";
import type {LossReason, StepTracker as StepTrackerContract, TrackStepInput} from "../contracts/lineage.js";
import type {Face, Landmark, LandmarkFrame, PropagationResult, XY} from "../contracts/types.js";
import type {PairwiseTracker, TrackPairInput} from "../contracts/tracking.js";
import {createLKConfig, type LKConfig, type LKConfigOptions, type TrackingMethod} from "./config.js";
import {forwardBackwardError, passesForwardBackwardCheck} from "./forward-backward.js";
import {CooperativeScheduler, buildPyramid, estimateCoarseDisplacement, rgbaToGray, trackPointLK} from "./image.js";
import {validateStepInput, validateStepOutput, validateStepPair, validateTrackPair} from "./validation.js";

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
}>;

export type TrackingRun = Readonly<{
  result: PropagationResult;
  diagnostics: readonly PointTrackingDiagnostic[];
}>;

export type TrackingExperimentOptions = LKConfigOptions & Readonly<{
  pyramidFallbackEnabled?: boolean;
  ambiguityRejectionEnabled?: boolean;
  backwardInitializationEnabled?: boolean;
}>;

type AblationOptions = Readonly<{
  pyramidFallbackEnabled: boolean;
  ambiguityRejectionEnabled: boolean;
  backwardInitializationEnabled: boolean;
}>;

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
): Promise<TrackingRun> {
  if (!input) return {result: unavailable("Invalid tracking input"), diagnostics: []};
  if (!signal || typeof signal.aborted !== "boolean") {
    return {result: unavailable("Invalid AbortSignal"), diagnostics: []};
  }
  const invalid = allowDraftReference ? validateStepPair(input, signal) : validateTrackPair(input, signal);
  if (invalid) return {result: unavailable(invalid), diagnostics: []};
  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};

  const {previous, next, seed} = input;
  const previousGray = await rgbaToGray(previous.rgba, previous.width, previous.height, signal);
  if (!previousGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const nextGray = await rgbaToGray(next.rgba, next.width, next.height, signal);
  if (!nextGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const previousPyramid = await buildPyramid(previousGray, config.maxLevel, config.windowSize, signal);
  if (!previousPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const nextPyramid = await buildPyramid(nextGray, config.maxLevel, config.windowSize, signal);
  if (!nextPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};

  const diagnostics: PointTrackingDiagnostic[] = [];
  const faces: Face[] = [];
  let processedPoints = 0;
  const scheduler = new CooperativeScheduler();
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
          forwardIterationsByLevel: [],
          backwardIterationsByLevel: [],
        });
        continue;
      }

      const topLevel = previousPyramid.length - 1;
      const coarse = config.coarseSearchEnabled
        ? await estimateCoarseDisplacement(
          previousPyramid,
          nextPyramid,
          point.position,
          config.windowSize,
          config.coarseSearchRadius,
          config.coarseSearchMinMargin,
          signal,
          ablation.pyramidFallbackEnabled,
        )
        : null;
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (coarse && !coarse.ok && coarse.reason === "ambiguous-coarse-match" &&
          method === "m2" && ablation.ambiguityRejectionEnabled) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: false, backwardStatus: null, fbError: null, reason: coarse.reason,
          levelsUsed: previousPyramid.length, iterations: 0,
          failedLevel: coarse.failedLevel, coarseMatchMargin: null,
          forwardIterationsByLevel: [], backwardIterationsByLevel: [],
        });
        continue;
      }
      const initialDisplacement = coarse?.ok ? coarse.displacement : {x: 0, y: 0};
      const coarseMatchMargin = coarse?.ok ? coarse.margin : null;
      const initialLevel = coarse?.ok ? coarse.level : topLevel;

      const forward = await trackPointLK(
        previousPyramid, nextPyramid, point.position,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
        initialDisplacement, initialLevel, ablation.pyramidFallbackEnabled,
      );
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!forward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: false, backwardStatus: null, fbError: null, reason: forward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
          failedLevel: forward.failedLevel, coarseMatchMargin,
          forwardIterationsByLevel: forward.iterationsByLevel, backwardIterationsByLevel: [],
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
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: [],
        });
        continue;
      }

      if (method === "m1") {
        points.push(proposedPointInBounds(point, forward.position, next.width, next.height));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: null, fbError: null, reason: null,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
          failedLevel: null, coarseMatchMargin,
          forwardIterationsByLevel: forward.iterationsByLevel, backwardIterationsByLevel: [],
        });
        continue;
      }

      const backwardInitialDisplacement = ablation.backwardInitializationEnabled
        ? {
          x: -(forward.position.x - point.position.x) / (2 ** initialLevel),
          y: -(forward.position.y - point.position.y) / (2 ** initialLevel),
        }
        : {x: 0, y: 0};
      const backward = await trackPointLK(
        nextPyramid, previousPyramid, forward.position,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
        backwardInitialDisplacement,
        ablation.backwardInitializationEnabled && config.coarseSearchEnabled ? initialLevel : topLevel,
        ablation.pyramidFallbackEnabled,
      );
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!backward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: false, fbError: null, reason: backward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
          failedLevel: backward.failedLevel, coarseMatchMargin,
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: backward.iterationsByLevel,
        });
        continue;
      }

      const fbError = forwardBackwardError(point.position, backward.position);
      if (!passesForwardBackwardCheck(fbError, config.fbThreshold)) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: true, fbError,
          reason: "forward-backward-inconsistent",
          levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
          failedLevel: null, coarseMatchMargin,
          forwardIterationsByLevel: forward.iterationsByLevel,
          backwardIterationsByLevel: backward.iterationsByLevel,
        });
        continue;
      }

      points.push(proposedPointInBounds(point, forward.position, next.width, next.height));
      diagnostics.push({
        faceId: face.faceId, semanticId: point.semanticId,
        forwardStatus: true, backwardStatus: true, fbError, reason: null,
        levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
        failedLevel: null, coarseMatchMargin,
        forwardIterationsByLevel: forward.iterationsByLevel,
        backwardIterationsByLevel: backward.iterationsByLevel,
      });
    }
    faces.push({...face, points});
  }

  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const suffix = config.coarseSearchEnabled ? "v2" : "v1";
  const algorithm = method === "m1"
    ? `lucas-kanade-pyramidal-${suffix}`
    : `lucas-kanade-pyramidal-fb-${suffix}`;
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
    pyramidFallbackEnabled,
    ambiguityRejectionEnabled,
    backwardInitializationEnabled,
    ...configOptions
  } = options;
  const config = createLKConfig(configOptions);
  return runLK(input, signal, method, config, {
    pyramidFallbackEnabled: pyramidFallbackEnabled ?? config.coarseSearchEnabled,
    ambiguityRejectionEnabled: ambiguityRejectionEnabled ?? method === "m2",
    backwardInitializationEnabled: backwardInitializationEnabled ?? config.coarseSearchEnabled,
  });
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

export async function createStepTracker(
  method: TrackingMethod,
  options: TrackingExperimentOptions = {},
): Promise<StepTrackerContract> {
  if (method !== "m1" && method !== "m2") {
    throw new RangeError("StepTracker supports only M1 or M2");
  }
  const {
    pyramidFallbackEnabled,
    ambiguityRejectionEnabled,
    backwardInitializationEnabled,
    ...configOptions
  } = options;
  const config = createLKConfig(configOptions);
  const ablation = {
    pyramidFallbackEnabled: pyramidFallbackEnabled ?? config.coarseSearchEnabled,
    ambiguityRejectionEnabled: ambiguityRejectionEnabled ?? method === "m2",
    backwardInitializationEnabled: backwardInitializationEnabled ?? config.coarseSearchEnabled,
  };
  const suffix = config.coarseSearchEnabled ? "v2" : "v1";
  const algorithm = method === "m1"
    ? `lucas-kanade-pyramidal-${suffix}`
    : `lucas-kanade-pyramidal-fb-${suffix}`;
  const configHash = await hashConfig({algorithm, method, config, ablation});

  return {
    algorithm,
    configHash,
    async track(input: TrackStepInput, signal: AbortSignal): Promise<Awaited<ReturnType<StepTrackerContract["track"]>>> {
      const invalid = validateStepInput(input, signal);
      if (invalid) return {status: "unavailable", reason: invalid};
      const pair: TrackPairInput = {
        previous: input.previous,
        next: input.next,
        seed: input.reference,
      };
      const tracked = await runLK(pair, signal, method, config, ablation, true, true);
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
      const outputError = validateStepOutput(tracked.result.frame, input, algorithm, reasons);
      if (outputError) return {status: "unavailable", reason: outputError};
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
        pyramidFallbackEnabled: config.coarseSearchEnabled,
        ambiguityRejectionEnabled: false,
        backwardInitializationEnabled: config.coarseSearchEnabled,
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
        pyramidFallbackEnabled: config.coarseSearchEnabled,
        ambiguityRejectionEnabled: true,
        backwardInitializationEnabled: config.coarseSearchEnabled,
      })).result;
    },
  };
}
