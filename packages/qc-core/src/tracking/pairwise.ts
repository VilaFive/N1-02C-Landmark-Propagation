import {copyBaseline} from "../baseline.js";
import type {Face, Landmark, LandmarkFrame, PropagationResult, XY} from "../contracts/types.js";
import type {PairwiseTracker, TrackPairInput} from "../contracts/tracking.js";
import {createLKConfig, type LKConfig, type LKConfigOptions, type TrackingMethod} from "./config.js";
import {forwardBackwardError, passesForwardBackwardCheck} from "./forward-backward.js";
import {buildPyramid, rgbaToGray, trackPointLK} from "./image.js";
import {validateTrackPair} from "./validation.js";

export type PointTrackingDiagnostic = Readonly<{
  faceId: string;
  semanticId: number;
  forwardStatus: boolean;
  backwardStatus: boolean | null;
  fbError: number | null;
  reason: string | null;
  levelsUsed: number;
  iterations: number;
}>;

export type TrackingRun = Readonly<{
  result: PropagationResult;
  diagnostics: readonly PointTrackingDiagnostic[];
}>;

function unavailable(reason: string): PropagationResult {
  return {status: "unavailable", reason};
}

function cancelled(signal: AbortSignal): boolean {
  return signal.aborted;
}

async function yieldToEventLoop(): Promise<void> {
  await new Promise<void>(resolve => setTimeout(resolve, 0));
}

function proposedPoint(point: Landmark, position: XY | null): Landmark {
  return {
    ...point,
    position: position ? {x: position.x, y: position.y} : null,
    visibility: "unknown",
    state: position ? "proposed" : "lost",
  };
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
): Promise<TrackingRun> {
  if (!input) return {result: unavailable("Invalid tracking input"), diagnostics: []};
  if (!signal || typeof signal.aborted !== "boolean") {
    return {result: unavailable("Invalid AbortSignal"), diagnostics: []};
  }
  const invalid = validateTrackPair(input, signal);
  if (invalid) return {result: unavailable(invalid), diagnostics: []};
  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};

  const {previous, next, seed} = input;
  const previousPixels = new Uint8ClampedArray(previous.rgba);
  const nextPixels = new Uint8ClampedArray(next.rgba);
  const previousGray = await rgbaToGray(previousPixels, previous.width, previous.height, signal);
  if (!previousGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const nextGray = await rgbaToGray(nextPixels, next.width, next.height, signal);
  if (!nextGray || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const previousPyramid = await buildPyramid(previousGray, config.maxLevel, config.windowSize, signal);
  if (!previousPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const nextPyramid = await buildPyramid(nextGray, config.maxLevel, config.windowSize, signal);
  if (!nextPyramid || signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};

  const diagnostics: PointTrackingDiagnostic[] = [];
  const faces: Face[] = [];
  let processedPoints = 0;
  for (const face of seed.faces) {
    const points: Landmark[] = [];
    for (const point of face.points) {
      if ((processedPoints & 3) === 0) await yieldToEventLoop();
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
          reason: "seed-point-missing",
          levelsUsed: 0,
          iterations: 0,
        });
        continue;
      }

      const forward = await trackPointLK(
        previousPyramid, nextPyramid, point.position,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
      );
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!forward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: false, backwardStatus: null, fbError: null, reason: forward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
        });
        continue;
      }

      if (method === "m1") {
        points.push(proposedPoint(point, forward.position));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: null, fbError: null, reason: null,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations,
        });
        continue;
      }

      const backward = await trackPointLK(
        nextPyramid, previousPyramid, forward.position,
        config.windowSize, config.maxIterations, config.epsilon, config.minEigenvalue, signal,
      );
      if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
      if (!backward.ok) {
        points.push(proposedPoint(point, null));
        diagnostics.push({
          faceId: face.faceId, semanticId: point.semanticId,
          forwardStatus: true, backwardStatus: false, fbError: null, reason: backward.reason,
          levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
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
        });
        continue;
      }

      points.push(proposedPoint(point, forward.position));
      diagnostics.push({
        faceId: face.faceId, semanticId: point.semanticId,
        forwardStatus: true, backwardStatus: true, fbError, reason: null,
        levelsUsed: forward.levelsUsed, iterations: forward.iterations + backward.iterations,
      });
    }
    faces.push({...face, points});
  }

  if (signal.aborted) return {result: unavailable("Tracking cancelled"), diagnostics: []};
  const algorithm = method === "m1" ? "lucas-kanade-pyramidal-v1" : "lucas-kanade-pyramidal-fb-v1";
  return {
    result: {status: "available", frame: frameFromSeed(seed, next, algorithm, faces)},
    diagnostics,
  };
}

export async function trackPairWithDiagnostics(
  input: TrackPairInput | null | undefined,
  signal: AbortSignal | null | undefined,
  method: TrackingMethod,
  options: LKConfigOptions = {},
): Promise<TrackingRun> {
  if (method !== "m1" && method !== "m2") {
    return {result: unavailable("Unsupported tracking method"), diagnostics: []};
  }
  const config = createLKConfig(options);
  return runLK(input, signal, method, config);
}

export function createLucasKanadeTracker(options: LKConfigOptions = {}): PairwiseTracker {
  const config = createLKConfig(options);
  return {
    algorithm: "lucas-kanade-pyramidal-v1",
    async track(input: TrackPairInput, signal: AbortSignal): Promise<PropagationResult> {
      return (await runLK(input, signal, "m1", config)).result;
    },
  };
}

export function createForwardBackwardTracker(options: LKConfigOptions = {}): PairwiseTracker {
  const config = createLKConfig(options);
  return {
    algorithm: "lucas-kanade-pyramidal-fb-v1",
    async track(input: TrackPairInput, signal: AbortSignal): Promise<PropagationResult> {
      return (await runLK(input, signal, "m2", config)).result;
    },
  };
}
