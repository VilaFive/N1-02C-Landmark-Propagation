import type {AdapterState,Viewport} from "../adapter/types.js";
import {project} from "../adapter/types.js";
import type {FrameKey,LandmarkFrame} from "../../../packages/qc-core/src/contracts/types.js";
import type {SessionState} from "./types.js";

/** Pure UI logic (no DOM) so state, drag and projection are unit-testable. */

export type ActionId="start"|"stop"|"resume"|"apply";
export type Tone="idle"|"busy"|"ok"|"warn"|"error";
export type ViewModel=Readonly<{
 status:string;tone:Tone;meta:string;progress:number|null;
 action:Readonly<{id:ActionId;label:string;enabled:boolean}>|null;
 /** Legacy single-frame Apply (controls without the annotator panel). Never the primary action. */
 secondaryAction?:Readonly<{id:"apply";label:string;enabled:boolean}>;
 why:string;note:string;mock:boolean;
}>;

const NO_PIPELINE="Chưa có pipeline tracking";

export function sameKey(a:FrameKey|null,b:FrameKey|null):boolean{
 return a===b||(!!a&&!!b&&a.sequenceId===b.sequenceId&&a.frameIndex===b.frameIndex&&a.revision===b.revision);
}
export function sameViewport(a:Viewport|null,b:Viewport|null):boolean{
 return a===b||(!!a&&!!b&&a.a===b.a&&a.b===b.b&&a.c===b.c&&a.d===b.d&&a.e===b.e&&a.f===b.f);
}

/** Single status/action derivation. Never claims job/seed validity the adapter or session did not confirm.
 * The primary action is only Start/Confirm, Stop or Resume; Apply lives in its own section. */
export function derive(adapter:AdapterState,mode:"mock"|"saved"|"live",session:SessionState|null,simulated:boolean,overlayCount:number):ViewModel{
 const mock=mode==="mock"||simulated;
 let meta="";
 if(session?.jobId!==undefined)meta=`Job ${session.jobId} · `;
 if(adapter.status==="ready")meta+=`Frame ${session?.currentFrame??adapter.frame.key.frameIndex}`;
 if(session?.range)meta+=`${meta?" · ":""}${session.range.first}–${session.range.last}`;
 const proposal=overlayCount>0?`Đề xuất ${overlayCount} điểm · chưa duyệt`:"";
 const frameReason=adapter.status==="unavailable"?adapter.reason:"";
 const start=(enabled:boolean)=>({id:"start" as const,label:"Bắt đầu tracking",enabled});
 const legacyApply=session?.canApply===true&&adapter.status==="ready"?{secondaryAction:{id:"apply" as const,label:"Áp dụng frame này",enabled:true}}:{};

 if(!session){
  return {status:adapter.status==="ready"?"Chưa xác nhận job/seed":"Chưa có dữ liệu",tone:"idle",meta,progress:null,mock,
   action:start(false),why:adapter.status==="ready"?NO_PIPELINE:frameReason||NO_PIPELINE,note:proposal};
 }
 const reason=session.reason??"";
 switch(session.phase){
  case "blocked":
   return {status:"Đã kết nối CVAT",tone:"warn",meta,progress:null,mock,action:start(false),why:reason||"Chưa có thuật toán tracking",note:proposal};
  case "detecting":
   return {status:"Đang nhận diện",tone:"busy",meta,progress:null,mock,action:start(false),why:"Đang nhận diện job",note:proposal};
  case "unsupported":
   return {status:"Job chưa hỗ trợ",tone:"idle",meta,progress:null,mock,action:start(false),why:reason||"Job không được hỗ trợ",note:proposal};
  case "no-seed":
   return {status:"Chưa có seed",tone:"idle",meta,progress:null,mock,action:start(false),why:reason||"Cần seed người đã duyệt trong CVAT",note:proposal};
  case "ready":{
   const ok=adapter.status==="ready"&&session.canStart===true; // explicit capability only
   return {status:"Sẵn sàng",tone:"ok",meta,progress:null,mock,action:start(ok),why:ok?"":(frameReason||reason||"Chưa đủ điều kiện bắt đầu"),note:proposal};
  }
  case "running":{ // Stop is always allowed: it is the safe action.
   const p=session.progress;
   const frac=p&&p.total>0?Math.min(1,Math.max(0,p.done/p.total)):null;
   return {status:"Đang tracking",tone:"busy",meta:p?`${meta}${meta?" · ":""}${p.done}/${p.total}`:meta,progress:frac,mock,
    action:{id:"stop",label:"Dừng",enabled:true},...legacyApply,why:reason,note:proposal};
  }
  case "needs-seed":{
   const ok=session.canResume===true&&adapter.status==="ready";
   return {status:ok?"Đã tạm dừng":"Cần seed mới",tone:"warn",meta,progress:null,mock,action:{id:"resume",label:"Tiếp tục",enabled:ok},...legacyApply,why:reason||(!ok?"Đặt hoặc duyệt seed mới trong CVAT":""),note:proposal};
  }
  case "done":
   return {status:"Đã tạo đề xuất",tone:"ok",meta,progress:null,mock,action:null,...legacyApply,why:reason,note:`${proposal||"Đề xuất chưa duyệt"} · kiểm tra bằng CVAT`};
 }
}

/* ---- overlay projection: one SVG path of thin rings ---- */
export const MARK_RADIUS=3.5;
const fix=(n:number)=>String(Math.round(n*10)/10);

/** Only unreviewed proposals; seeds/corrections are drawn natively by CVAT; lost/null never drawn. */
export function overlayPath(frame:LandmarkFrame,vp:Viewport,r:number=MARK_RADIUS):{d:string;count:number}{
 let d="",count=0;
 const arc=`a${fix(r)} ${fix(r)} 0 1 0 ${fix(2*r)} 0a${fix(r)} ${fix(r)} 0 1 0 ${fix(-2*r)} 0`;
 for(const face of frame.faces)for(const pt of face.points){
  if(!pt.position||(pt.state!=="proposed"&&pt.state!=="review"))continue;
  const p=project(pt.position,vp);
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  d+=`M${fix(p.x-r)} ${fix(p.y)}${arc}`;count++;
 }
 return {d,count};
}

/** One path per group (semantic ID -> group index), so groups can be coloured and highlighted separately. */
export function overlayGroups(frame:LandmarkFrame,vp:Viewport,groupOf:ReadonlyMap<number,number>,groups:number,r:number=MARK_RADIUS):{d:string[];count:number;points:{id:number;group:number;x:number;y:number}[]}{
 const d=Array.from({length:groups},()=>""),points:{id:number;group:number;x:number;y:number}[]=[];let count=0;
 const arc=`a${fix(r)} ${fix(r)} 0 1 0 ${fix(2*r)} 0a${fix(r)} ${fix(r)} 0 1 0 ${fix(-2*r)} 0`;
 for(const face of frame.faces)for(const pt of face.points){
  if(!pt.position||(pt.state!=="proposed"&&pt.state!=="review"))continue;
  const g=groupOf.get(pt.semanticId);if(g===undefined||g<0||g>=groups)continue;
  const p=project(pt.position,vp);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
  d[g]+=`M${fix(p.x-r)} ${fix(p.y)}${arc}`;count++;points.push({id:pt.semanticId,group:g,x:p.x,y:p.y});
 }
 return {d,count,points};
}

/* ---- drag / position ---- */
export const DRAG_THRESHOLD=4;
export const MARGIN=8;
export function clamp(v:number,lo:number,hi:number):number{return hi<lo?lo:Math.min(hi,Math.max(lo,v));}
/** Keep an element of size w×h fully inside the viewport. */
export function clampPos(x:number,y:number,w:number,h:number,vw:number,vh:number,margin:number=MARGIN):{x:number;y:number}{
 return {x:clamp(x,margin,vw-w-margin),y:clamp(y,margin,vh-h-margin)};
}

/** Distinguishes click from drag; one instance, no allocation per move. */
export class DragTracker{
 private sx=0;private sy=0;private ox=0;private oy=0;private active=false;dragging=false;
 x=0;y=0;
 begin(px:number,py:number,ox:number,oy:number):void{this.sx=px;this.sy=py;this.ox=ox;this.oy=oy;this.x=ox;this.y=oy;this.active=true;this.dragging=false;}
 move(px:number,py:number):boolean{
  if(!this.active)return false;
  const dx=px-this.sx,dy=py-this.sy;
  if(!this.dragging&&Math.hypot(dx,dy)<DRAG_THRESHOLD)return false;
  this.dragging=true;this.x=this.ox+dx;this.y=this.oy+dy;return true;
 }
 /** Returns true when the gesture was a click (no drag). */
 end():boolean{const click=this.active&&!this.dragging;this.active=false;this.dragging=false;return click;}
 get isActive():boolean{return this.active;}
}
