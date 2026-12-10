import type {TrackingControls} from "../../../packages/qc-core/src/contracts/session.js";
export type {TrackingControls,SessionState,Phase} from "../../../packages/qc-core/src/contracts/session.js";
export type IdGroup=Readonly<{name:string;ids:readonly number[]}>;

/** Group status on the frame on screen. ready: fully proposed, can be Applied. lost: some IDs lost/Outside at
 * anchor, annotate natively. native: annotator/pre-existing labels (kept). applied: written by VilaFive Apply and
 * unchanged since. stale: proposal outdated by an edit/new anchor. none: no proposal for this frame. */
export type GroupStatus="ready"|"lost"|"native"|"applied"|"stale"|"none";
export type GroupRow=Readonly<{name:string;label:string;ids:readonly number[];count:number;status:GroupStatus;proposed:number;lost:readonly number[];selected:boolean;selectable:boolean;reason:string}>;
export type Feedback=Readonly<{tone:"info"|"ok"|"warn"|"error";text:string;frame?:number}>;
export type BatchScope=Readonly<{kind:"all"}>|Readonly<{kind:"from-current"}>|Readonly<{kind:"range";first:number;last:number}>;
export type BatchPreview=Readonly<{frames:number;groups:number;points:number;lost:number;nativeKnown:number;stale:number;outside:number;first:number|null;last:number|null;reason:string}>;
export type FrameView=Readonly<{
  frame:number;index:number;count:number;first:number;last:number;
  anchor:Readonly<{frame:number;generation:number|null;done:number;total:number}>|null;
  proposal:Readonly<{state:"current"|"stale"|"pending"|"none";anchorFrame:number|null;generation:number|null;reason:string;loss:string}>;
  groups:readonly GroupRow[];
  counts:Readonly<{proposed:number;lost:number;selectedGroups:number;selectedPoints:number;nativeGroups:number;readyGroups:number}>;
  frameComplete:boolean;missingGroups:readonly string[];canConfirm:boolean;
  apply:Readonly<{granted:boolean;grant:string;notice:string;access:string;reason:string|null;canSelected:boolean;canFrame:boolean;canBatch:boolean}>;
  batch:Readonly<{done:number;total:number;frame:number}>|null;
  feedback:Feedback|null;running:boolean;
}>;
/** Annotator workflow controls (VF-FINAL). All writes go through the authorized native writer and never Save. */
export interface AnnotatorControls{
  getFrameView():FrameView|null;
  subscribe(listener:()=>void):()=>void;
  toggleGroup(name:string,on?:boolean):void;selectAll(on?:boolean):void;
  applySelected():Promise<void>|void;applyFrame():Promise<void>|void;
  previewBatch(scope:BatchScope):BatchPreview;applyBatch(scope:BatchScope):Promise<void>|void;stopBatch():void;
  confirmAndContinue():void;dismissFeedback():void;
}
export interface HumanReviewControls{
  /** authority: unverified review-proof notice. Shown even when Start/Resume stays enabled for an explicit retry. */
  getReviewState():Readonly<{canReview:boolean;canReseed:boolean;authority?:string}>;
  subscribe(listener:()=>void):()=>void;
  reviewCurrent():void;reseed():void;
}
export type MountOptions=Readonly<{controls?:TrackingControls;human?:HumanReviewControls;annotator?:AnnotatorControls}>;
