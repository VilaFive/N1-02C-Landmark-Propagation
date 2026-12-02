/**
 * PROPOSAL (not production, needs Lead approval) — packages/qc-core/src/contracts/lineage.ts
 * Additive: does not change existing LandmarkFrame / PairwiseTracker callers. Owners:
 *   contracts + session + DraftStore: Lead (VF-048)   tracker validation change: TV4 (VF-046)
 *   evaluator input/outputs: TV5 (VF-047/052)         M3 input mapping: TV2 (VF-049)
 */
import type {FrameKey, LandmarkFrame, Visibility, XY} from "./types.js";
import type {FramePixels} from "./tracking.js";

/** Stable identity of one frame of one sequence. contentHash = hash of the frame's reviewed
 *  annotations (semantic ID, rounded x/y, visibility), NOT a per-visit session counter. */
export type FrameRef = Readonly<{sequenceId: string; originalFrame: number; cvatFrame: number; contentHash: string}>;

/** The only thing that may start or restart propagation. Created by an explicit human action
 *  ("Xác nhận seed") after the two-pass BP1 check; native annotations never become a HumanSeed by themselves. */
export type HumanSeed = Readonly<{
  ref: FrameRef;
  guideline: "VF50-BP1";
  frame: LandmarkFrame;            // every point state "seed" | "corrected"
  approvedBy: string;              // anonymous reviewer id
  approvedAtMs: number;            // monotonic clock (pilot timing)
}>;

export type DraftPoint = Readonly<{
  semanticId: number;
  position: XY | null;             // original pixels; null when lost or seed Outside
  visibility: "unknown";           // tracker never infers human visibility
  seedVisibility: Visibility;      // inherited from the human seed, informative only
  state: "proposed" | "lost";
  lostAtOriginalFrame: number | null;
  reason: null | "seed-outside" | "edge" | "tracker-lost" | "fb-inconsistent" | "ambiguous" | "step-failed";
}>;

export type DraftFrame = Readonly<{
  target: Omit<FrameRef, "contentHash">;
  humanSeed: FrameRef;             // lineage root; draft is valid only while this hash is current
  parentOriginalFrame: number;     // previous step (seed or draft)
  hops: number;                    // target.originalFrame - humanSeed.originalFrame (stride 1)
  method: "M0" | "M1" | "M2" | "M3" | "M4" | "MP";
  algorithm: string;               // e.g. "lucas-kanade-pyramidal-fb-v2"
  configHash: string;              // sha256 of the locked config JSON
  generation: number;              // session generation; late results of older generations are dropped
  faces: readonly Readonly<{faceId: string; points: readonly DraftPoint[]}>[];
}>;

/** TV4 change (VF-046): one step may start from a human seed OR the previous draft.
 *  Validation keeps every current check but accepts reference states seed|corrected|proposed,
 *  skips null points, and marks a point outside [0,width)x[0,height) as lost instead of rejecting the frame. */
export type TrackStepInput = Readonly<{
  previous: FramePixels;           // key = reference.key
  next: FramePixels;               // same sequence, originalFrame + 1
  reference: LandmarkFrame;        // seed or draft, states seed|corrected|proposed|lost
  humanSeed: FrameRef;             // carried through, never altered by the tracker
}>;
export interface StepTracker {
  readonly algorithm: string;
  readonly configHash: string;
  track(input: TrackStepInput, signal: AbortSignal): Promise<
    Readonly<{status: "available"; frame: LandmarkFrame /* states proposed|lost, visibility unknown */; reasons: Readonly<Record<number, string>>}>
    | Readonly<{status: "unavailable"; reason: string}>>;
}

/** Lead (VF-048): what the overlay may show for the frame currently open in CVAT. */
export interface DraftStore {
  begin(seed: HumanSeed): number;                                   // new generation, clears drafts
  put(draft: DraftFrame): void;                                     // ignored unless generation & seed hash current
  show(sequenceId: string, cvatFrame: number, nativeSkeletons: number): DraftFrame | null;
  onSeedFrameObserved(contentHash: string): void;                   // seed edited -> drop all drafts
  onFrameEdited(cvatFrame: number): void;                           // hide drafts after an edited frame until reseed
}

// ---------------------------------------------------------------- examples (synthetic values)
// HumanSeed.ref       {sequenceId:"S01", originalFrame:3900, cvatFrame:0, contentHash:"9f2c41d0a7e3b511"}
// TrackStepInput      previous.key={sequenceId:"S01",frameIndex:41,revision:"9f2c41d0a7e3b511"}
//                     next.key    ={sequenceId:"S01",frameIndex:42,revision:"9f2c41d0a7e3b511"}
//                     reference.faces[0].points[14] = {semanticId:14, position:{x:612.40,y:301.88}, visibility:"unknown", state:"proposed"}
// StepTracker output  points[14] = {semanticId:14, position:{x:613.02,y:301.51}, visibility:"unknown", state:"proposed"}
//                     points[15] = {semanticId:15, position:null, visibility:"unknown", state:"lost"}, reasons[15]="fb-inconsistent"
// DraftFrame          {target:{sequenceId:"S01",originalFrame:3942,cvatFrame:42}, humanSeed:<ref above>, parentOriginalFrame:3941,
//                      hops:42, method:"M2", algorithm:"lucas-kanade-pyramidal-fb-v2", configHash:"…", generation:3, faces:[…]}
// Research export     strict vf50 Obj per frame (backend/app/contracts.py) + sidecar lineage JSON (method, config, seed hash, lost reasons)
