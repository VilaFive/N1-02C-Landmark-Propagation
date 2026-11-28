import type {FrameKey,LandmarkFrame,PropagationResult} from "./types.js";
/** Proposed browser-local boundary; original image pixels, row-major RGBA. */
export type FramePixels=Readonly<{key:FrameKey;width:number;height:number;rgba:Uint8ClampedArray}>;
export type TrackPairInput=Readonly<{previous:FramePixels;next:FramePixels;seed:LandmarkFrame}>;
/** Member 4 implements; caller owns permissions, buffer lifetime and stale guards. */
export interface PairwiseTracker{
 readonly algorithm:string;
 track(input:TrackPairInput,signal:AbortSignal):Promise<PropagationResult>;
}
