import type {TrackingControls} from "../../../packages/qc-core/src/contracts/session.js";
export type {TrackingControls,SessionState,Phase} from "../../../packages/qc-core/src/contracts/session.js";
export interface HumanReviewControls{
  getReviewState():Readonly<{canReview:boolean;canReseed:boolean}>;
  subscribe(listener:()=>void):()=>void;
  reviewCurrent():void;reseed():void;
  getVisibilityState?():Readonly<{token:string;groups:readonly {name:string;ids:readonly number[]}[];points:readonly {id:number;value:"visible"|"occluded"|null;blocked:string|null}[]}>|null;
  confirmVisibility?(ids:readonly number[],value:"visible"|"occluded",token:string):void;
}
export type MountOptions=Readonly<{controls?:TrackingControls;human?:HumanReviewControls}>;
