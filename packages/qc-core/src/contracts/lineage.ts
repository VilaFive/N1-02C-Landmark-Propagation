import type {LandmarkFrame,Visibility,XY} from "./types.js";
import type {FramePixels} from "./tracking.js";

/** Additive VF-048 contract approved by Lead on 2026-12-03. PairwiseTracker is unchanged. */
export type FrameRef=Readonly<{sequenceId:string;originalFrame:number;cvatFrame:number;contentHash:string}>;
export type HumanSeed=Readonly<{
  ref:FrameRef;guideline:"VF50-BP1";frame:LandmarkFrame;
  /** Explicit human confirmation supplied by an authorized review flow, never by a tracker/native read. */
  approvedBy:string;approvedAtMs:number;
}>;
export type LossReason="seed-outside"|"edge"|"tracker-lost"|"fb-inconsistent"|"ambiguous"|"step-failed";
export type DraftPoint=Readonly<{
  semanticId:number;position:XY|null;visibility:"unknown";seedVisibility:Visibility;
  state:"proposed"|"lost";lostAtOriginalFrame:number|null;reason:LossReason|null;
}>;
export type DraftFrame=Readonly<{
  target:Omit<FrameRef,"contentHash">;humanSeed:FrameRef;parentOriginalFrame:number;hops:number;
  method:"M0"|"M1"|"M2"|"M3"|"M4"|"MP";algorithm:string;configHash:string;generation:number;
  faces:readonly Readonly<{faceId:string;points:readonly DraftPoint[]}>[];
  /** Immutable raw tracker proposal before caller-side edge -> lost normalization. Not an approved label. */
  originalPrediction:LandmarkFrame;
}>;
export type TrackStepInput=Readonly<{
  previous:FramePixels;next:FramePixels;
  /** Human seed OR previous draft, passed unchanged. Never relabel a draft as seed/corrected. */
  reference:LandmarkFrame;humanSeed:FrameRef;
}>;
export interface StepTracker {
  readonly algorithm:string;readonly configHash:string;
  /** Reason keys are faceId:semanticId, not ambiguous IDs across multiple faces. */
  track(input:TrackStepInput,signal:AbortSignal):Promise<Readonly<{status:"available";frame:LandmarkFrame;reasons?:Readonly<Record<string,LossReason>>}>|Readonly<{status:"unavailable";reason:string}>>;
}
export interface DraftStore {
  begin(seed:HumanSeed):number;
  put(draft:DraftFrame):void;
  show(sequenceId:string,cvatFrame:number,nativeSkeletons:number):DraftFrame|null;
  onSeedFrameObserved(contentHash:string):void;
  onFrameEdited(cvatFrame:number):void;
}

// Coordinates are original pixels: 0 <= x < width, 0 <= y < height.
// Invalid human seed coordinates => QC error; never clamp/drop/reclassify human labels.
// Finite predicted points outside this rectangle => lost/null/unknown for that point only.
// Malformed structure, identity, buffers, permission or sequence => reject the entire input.
// Outside seed points remain null with reason seed-outside, not a new tracker failure.
// Root HumanSeed/generation must match; correction/reseed invalidates dependent drafts.
