import type {TrackingControls} from "../../../packages/qc-core/src/contracts/session.js";
export type {TrackingControls,SessionState,Phase} from "../../../packages/qc-core/src/contracts/session.js";
export interface HumanReviewControls{
  getReviewState():Readonly<{canReview:boolean;canReseed:boolean}>;
  subscribe(listener:()=>void):()=>void;
  reviewCurrent():void;reseed():void;
}
export type MountOptions=Readonly<{controls?:TrackingControls;human?:HumanReviewControls}>;
