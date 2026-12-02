import type {TrackingControls,SessionState} from "../../../packages/qc-core/src/contracts/session.js";
import type {FrameKey,LandmarkFrame,PropagationResult} from "../../../packages/qc-core/src/contracts/types.js";
import type {PairwiseTracker} from "../../../packages/qc-core/src/contracts/tracking.js";
import type {CvatReadOnlyAdapter} from "../adapter/live.js";
import {sameFrameKey,type PairReader,type PixelPair} from "../adapter/pixels.js";

type Dependencies=Readonly<{pixels:PairReader;tracker:PairwiseTracker|null;reviewedSeed?:LandmarkFrame|null;simulated?:boolean}>;
export type PairDraft=Readonly<{frame:LandmarkFrame;humanSeedKey:FrameKey;algorithm:string;generation:number}>;
function owned<T>(value:T):T{
  const copy=structuredClone(value);
  function freeze(x:unknown):void{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}}
  freeze(copy);return copy;
}
function ids(frame:LandmarkFrame):string[]{return frame.faces.flatMap(f=>f.points.map(p=>f.faceId+":"+p.semanticId)).sort();}
function seedValid(seed:LandmarkFrame,current:LandmarkFrame):boolean{
  if(!sameFrameKey(seed.key,current.key)||seed.profile!=="vf50"||seed.source!==current.source||seed.width!==current.width||seed.height!==current.height||!seed.faces.length)return false;
  const found=ids(seed);if(new Set(found).size!==found.length||JSON.stringify(found)!==JSON.stringify(ids(current)))return false;
  return seed.faces.every(face=>face.points.length===50&&face.points.every(p=>{
    const native=current.faces.find(f=>f.faceId===face.faceId)?.points.find(n=>n.semanticId===p.semanticId);
    return Number.isInteger(p.semanticId)&&p.semanticId>=0&&p.semanticId<50&&p.state==="seed"&&native&&p.visibility===native.visibility&&JSON.stringify(p.position)===JSON.stringify(native.position);
  }));
}
function validateResult(result:PropagationResult,pair:PixelPair,seed:LandmarkFrame,algorithm:string):LandmarkFrame{
  if(result.status!=="available")throw Error(result.reason);
  const frame=result.frame;
  if(!sameFrameKey(frame.key,pair.next.key)||frame.width!==pair.next.width||frame.height!==pair.next.height||frame.profile!=="vf50"||frame.source!==seed.source||frame.algorithm!==algorithm||JSON.stringify(ids(frame))!==JSON.stringify(ids(seed))||frame.faces.length!==seed.faces.length||new Set(frame.faces.map(f=>f.faceId)).size!==frame.faces.length)throw Error("Tracker trả sai frame/danh tính");
  for(const f of frame.faces)for(const p of f.points){
    const human=seed.faces.find(x=>x.faceId===f.faceId)?.points.find(x=>x.semanticId===p.semanticId);
    if(!human||p.visibility!==human.visibility&&!(p.state==="lost"&&p.visibility==="unknown"))throw Error("Tracker không được tự suy visibility của người gán");
    if(!["proposed","lost"].includes(p.state)||!["visible","occluded","outside","unknown"].includes(p.visibility))throw Error("Tracker trả sai trạng thái proposal");
    if((p.state==="lost"||p.visibility==="outside")&&p.position!==null)throw Error("Điểm mất dấu/outside phải null");
    if(p.position&&(!Number.isFinite(p.position.x)||!Number.isFinite(p.position.y)||p.position.x<0||p.position.y<0||p.position.x>frame.width||p.position.y>frame.height))throw Error("Tracker trả tọa độ không hợp lệ");
    if(p.visibility==="visible"&&p.position===null)throw Error("Visible thiếu tọa độ");
  }
  return owned(frame);
}

/** One approved seed -> one adjacent frame using the unchanged TV4 PairwiseTracker.
 * Never propagates an unreviewed draft as a reviewed seed, applies or saves annotations.
 * Production has no tracker/review-approval provider yet, so its Start stays disabled.
 */
export class IntegrationControls implements TrackingControls {
  readonly simulated:boolean;
  private listeners=new Set<()=>void>();
  private off:()=>void;
  private disposed=false;
  private controller:AbortController|null=null;
  private generation=0;
  private seed:LandmarkFrame|null=null;
  private draft:PairDraft|null=null;
  private phase:"ready"|"running"|"needs-seed"|"done"="ready";
  private message="";
  private key:FrameKey|null=null;
  private job:number|undefined;
  constructor(private adapter:CvatReadOnlyAdapter,private dependencies?:Dependencies){
    this.simulated=dependencies?.simulated===true;
    this.seed=dependencies?.reviewedSeed?owned(dependencies.reviewedSeed):null;
    const state=adapter.getState();this.key=state.status==="ready"?state.frame.key:null;this.job=adapter.getMetadata()?.jobId;
    this.off=adapter.subscribe(()=>{
      const s=adapter.getState(),key=s.status==="ready"?s.frame.key:null,job=adapter.getMetadata()?.jobId;
      if(!key||!this.key||!sameFrameKey(key,this.key)||job!==this.job){
        this.invalidate();this.seed=null;this.phase="needs-seed";this.message="Job/frame/nhãn đã đổi; cần seed được duyệt";
      }
      this.key=key;this.job=job;this.emit();
    });
  }
  private emit():void{for(const fn of [...this.listeners]){try{fn();}catch{/* isolate consumers */}}}
  private invalidate():void{this.generation++;this.controller?.abort();this.controller=null;this.draft=null;}
  private seedReady():boolean{const s=this.adapter.getState();return s.status==="ready"&&!!this.seed&&seedValid(this.seed,s.frame);}
  getState():SessionState {
    const s=this.adapter.getState(),m=this.adapter.getMetadata();
    const disabled={canStart:false,canResume:false,canApply:false};
    if(this.disposed||s.status!=="ready"||!m)return {phase:"unsupported",reason:this.disposed?"Phiên đã đóng":s.status==="unavailable"?s.reason:"Chưa xác minh job",...disabled};
    const context={key:s.frame.key,jobId:m.jobId,currentFrame:m.currentCvatFrame,range:{first:m.frameNumbers[0],last:m.frameNumbers[m.frameNumbers.length-1]}};
    if(!this.dependencies?.tracker)return {phase:"blocked",reason:"Chưa có thuật toán tracking",...context,...disabled};
    const reason=this.dependencies.pixels.reason();if(reason)return {phase:"blocked",reason,...context,...disabled};
    if(!this.seedReady())return {phase:this.phase==="needs-seed"?"needs-seed":"no-seed",reason:"Chưa có seed được duyệt cho revision hiện tại",...context,...disabled};
    return {phase:this.phase,reason:this.message,...context,...disabled,canStart:this.phase==="ready",canResume:this.phase==="needs-seed",progress:{done:this.phase==="done"?1:0,total:1}};
  }
  subscribe(listener:()=>void):()=>void{if(this.disposed)throw Error("Session disposed");this.listeners.add(listener);return()=>{this.listeners.delete(listener);};}
  /** Called only by an explicitly approved upstream review flow; native reads never call this. */
  reseed(reviewedSeed:LandmarkFrame):void{
    const s=this.adapter.getState();if(this.disposed||s.status!=="ready"||!seedValid(reviewedSeed,s.frame))throw Error("Seed không khớp nhãn/revision hiện tại");
    this.invalidate();this.seed=owned(reviewedSeed);this.phase="ready";this.message="";this.emit();
  }
  getDraft():PairDraft|null{return this.draft;}
  start():void{if(this.getState().canStart===true)void this.run();}
  resume():void{if(this.getState().canResume===true)void this.run();}
  stop():void{
    if(this.disposed)return;this.invalidate();this.phase="needs-seed";this.message="Đã dừng; kết quả đến muộn bị loại";this.emit();
  }
  private async run():Promise<void>{
    if(!this.dependencies?.tracker||!this.seed||!this.seedReady())return;
    this.invalidate();const generation=this.generation,controller=new AbortController();this.controller=controller;
    const seed=this.seed,tracker=this.dependencies.tracker,job=this.adapter.getMetadata()?.jobId;
    const current=()=>!this.disposed&&!controller.signal.aborted&&generation===this.generation&&this.seed===seed&&this.seedReady()&&this.adapter.getMetadata()?.jobId===job;
    this.phase="running";this.message="";this.emit();
    try{
      const pair=await this.dependencies.pixels.readPair(controller.signal);
      if(!current())return;
      if(!sameFrameKey(pair.previous.key,seed.key)||pair.next.key.sequenceId!==seed.key.sequenceId||pair.next.key.revision!==seed.key.revision||pair.next.key.frameIndex!==seed.key.frameIndex+1||pair.previous.width!==seed.width||pair.previous.height!==seed.height||pair.next.width!==seed.width||pair.next.height!==seed.height||!(pair.previous.rgba instanceof Uint8ClampedArray)||!(pair.next.rgba instanceof Uint8ClampedArray)||pair.previous.rgba.length!==seed.width*seed.height*4||pair.next.rgba.length!==seed.width*seed.height*4)throw Error("Pixel pair không khớp seed/adjacency");
      const result=await tracker.track({previous:pair.previous,next:pair.next,seed},controller.signal);
      if(!current())return;
      const frame=validateResult(result,pair,seed,tracker.algorithm);
      this.draft=owned({frame,humanSeedKey:seed.key,algorithm:tracker.algorithm,generation});this.phase="done";
    }catch(e){
      if(current()){this.draft=null;this.phase="needs-seed";this.message=e instanceof Error?e.message:"Tracking không khả dụng";}
    }finally{if(generation===this.generation){this.controller=null;this.emit();}}
  }
  dispose():void{if(this.disposed)return;this.invalidate();this.seed=null;this.disposed=true;this.off();this.listeners.clear();}
}
