import type {FrameKey, LandmarkFrame} from "./types.js";
import type {PairwiseTracker} from "./tracking.js";
/** Shared integration/UI boundary. Capabilities are never inferred from native annotations. */
export type Phase="detecting"|"unsupported"|"no-seed"|"ready"|"blocked"|"running"|"needs-seed"|"done";
export type SessionState=Readonly<{
  phase:Phase; reason?:string; key?:FrameKey; jobId?:number; currentFrame?:number;
  range?:Readonly<{first:number;last:number}>;
  progress?:Readonly<{done:number;total:number}>;
  canStart?:boolean; canResume?:boolean; canApply?:boolean;
}>;
export interface TrackingControls {
  readonly simulated?:boolean;
  getState():SessionState;
  subscribe(listener:()=>void):()=>void;
  start():void; stop():void; resume():void; apply?():void;
}
/** Future VF-046 dependency, not an implementation or a permission grant.
 * Later checkpoints must validate seed lineage, pixels, cancellation and stale results.
 * Gold is deliberately absent.
 */
export interface TrackingDependencies {
  readonly tracker:PairwiseTracker|null;
  readonly reviewedSeed:LandmarkFrame|null;
  readonly pixelsAvailable:boolean;
  readonly applyAllowed:boolean;
}
