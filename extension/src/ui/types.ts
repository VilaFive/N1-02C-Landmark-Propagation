import type {TrackingControls} from "../../../packages/qc-core/src/contracts/session.js";
export type {TrackingControls,SessionState,Phase} from "../../../packages/qc-core/src/contracts/session.js";
/** guarded: seed Occluded or currently Occluded; a multi-ID Visible skips it. */
export type VisibilityPoint=Readonly<{id:number;value:"visible"|"occluded"|null;blocked:string|null;seed?:string;guarded?:boolean}>;
export type IdGroup=Readonly<{name:string;ids:readonly number[]}>;
/** Read-only proposal snapshot for the viewed frame. Not a draft, seed or Apply input. */
export type ReferenceState=Readonly<{key:Readonly<{sequenceId:string;frameIndex:number}>;frame:number;generation:number;seedFrame:number;groups:readonly IdGroup[];
  points:readonly Readonly<{id:number;position:Readonly<{x:number;y:number}>|null;status:"proposed"|"lost"|"seed-outside";seed?:string}>[]}>;
export interface HumanReviewControls{
  /** authority: unverified review-proof notice. Shown even when Start/Resume stays enabled for an explicit retry. */
  getReviewState():Readonly<{canReview:boolean;canReseed:boolean;authority?:string}>;
  subscribe(listener:()=>void):()=>void;
  reviewCurrent():void;reseed():void;
  getVisibilityState?():Readonly<{token:string;groups:readonly IdGroup[];points:readonly VisibilityPoint[]}>|null;
  /** Returns IDs a multi-ID Visible skipped (guarded), for display. */
  confirmVisibility?(ids:readonly number[],value:"visible"|"occluded",token:string):readonly number[]|void;
  getReferenceState?():ReferenceState|null;
}
export type MountOptions=Readonly<{controls?:TrackingControls;human?:HumanReviewControls}>;
