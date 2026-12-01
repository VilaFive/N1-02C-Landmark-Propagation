/**
 * UI-owned optional dependency (VF-060). The shared ReadOnlyAdapter has no job/seed/tracking info,
 * so the panel reads these from an injected `TrackingControls`. Production has none yet (VF-048):
 * without it the main action stays disabled. Anything with `simulated:true` is shown as "Mô phỏng".
 */
export type Phase="detecting"|"unsupported"|"no-seed"|"ready"|"running"|"needs-seed"|"done";
export type SessionState=Readonly<{
 phase:Phase;
 reason?:string;
 range?:Readonly<{first:number;last:number}>;
 progress?:Readonly<{done:number;total:number}>;
 canStart?:boolean;
 canResume?:boolean;
 /** Only true when an explicitly permitted apply mechanism exists. */
 canApply?:boolean;
}>;
export interface TrackingControls{
 readonly simulated?:boolean;
 getState():SessionState;
 subscribe(listener:()=>void):()=>void;
 start():void;
 stop():void;
 resume():void;
 apply?():void;
}
export type MountOptions=Readonly<{controls?:TrackingControls}>;
