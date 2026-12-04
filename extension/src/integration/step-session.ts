import type {TrackingControls,SessionState} from "../../../packages/qc-core/src/contracts/session.js";
import type {HumanSeed,StepTracker,DraftFrame} from "../../../packages/qc-core/src/contracts/lineage.js";
import type {FrameKey} from "../../../packages/qc-core/src/contracts/types.js";
import type {CvatReadOnlyAdapter} from "../adapter/live.js";
import type {CvatPixelReader,SequenceReader} from "../adapter/pixels.js";
import {sameFrameKey} from "../adapter/pixels.js";
import {SessionDraftStore,propagate} from "./lineage.js";
import type {ApprovalProvider} from "./approval.js";
import {describeLoss} from "./loss.js";
import type {SyntheticApplyWriter} from "./apply.js";

type Dependencies=Readonly<{pixels:Pick<CvatPixelReader,"accessReason"|"openSequence">;approvals:ApprovalProvider;tracker:StepTracker|null;method:"M1"|"M2";originalFrames:Readonly<Record<number,Readonly<Record<number,number>>>>;writer?:SyntheticApplyWriter}>;
/** Viewer position is independent of tracking. Optional separately authorized native writer. */
export class StepControls implements TrackingControls{
  private off:()=>void;private listeners=new Set<()=>void>();
  private store=new SessionDraftStore();private seed:HumanSeed|null=null;private pin:SequenceReader|null=null;
  private key:FrameKey|null=null;private job:number|undefined;private controller:AbortController|null=null;
  private epoch=0;private observation=0;private disposed=false;private projecting=false;
  private nativeKeys=new Map<number,string>();private barriers=new Set<number>();
  private message="";private paused=false;private restartReady=false;private requiresRestart=false;private total=0;
  private frames:readonly {cvatFrame:number;originalFrame:number}[]=[];
  private config="";
  constructor(private adapter:CvatReadOnlyAdapter,private deps:Dependencies){this.off=adapter.subscribe(()=>this.observe());this.observe();}
  private get done(){return this.store.latest()?.hops??0;}
  private emit(){for(const fn of [...this.listeners])try{fn();}catch{/* isolated consumer */}}
  private cancel(){this.epoch++;this.controller?.abort();this.controller=null;}
  private clear(){this.cancel();this.pin?.dispose();this.pin=null;this.seed=null;this.store=new SessionDraftStore();this.nativeKeys.clear();this.total=0;this.paused=false;this.restartReady=false;this.requiresRestart=false;}
  private access(){return this.pin?this.pin.reason():this.deps.pixels.accessReason();}
  private observe():void{
    if(this.disposed||this.projecting)return;
    const s=this.adapter.getState(),m=this.adapter.getMetadata();
    if(s.status!=="ready"||!m){
      this.observation++;
      const loading=s.status==="unavailable"&&["Đang chuyển job/frame hoặc nạp annotation","Đang chuyển job"].includes(s.reason);
      if(!loading||this.pin?.reason()){this.clear();this.barriers.clear();}
      this.key=null;this.emit();return;
    }
    if(this.job!==undefined&&m.jobId!==this.job){this.clear();this.barriers.clear();}
    const changed=!this.key||!sameFrameKey(this.key,s.frame.key);this.job=m.jobId;this.key=s.frame.key;
    if(changed){
      const observation=++this.observation;
      if(this.seed&&(s.frame.key.sequenceId!==this.seed.ref.sequenceId||m.currentCvatFrame===this.seed.ref.cvatFrame&&!sameFrameKey(s.frame.key,this.seed.frame.key))){
        this.clear();this.message="Seed đã đổi; cần bằng chứng review khớp revision";
      }
      const previous=this.nativeKeys.get(m.currentCvatFrame);
      if(this.seed&&m.currentCvatFrame!==this.seed.ref.cvatFrame&&(s.frame.faces.length||previous!==undefined&&previous!==s.frame.key.revision)){
        this.cancel();this.store.onFrameEdited(m.currentCvatFrame);this.paused=true;this.requiresRestart=true;
        if(s.frame.faces.length)this.barriers.add(m.currentCvatFrame);else this.barriers.delete(m.currentCvatFrame);
        this.message=this.deps.writer?.matchesApplied()?"Đã Apply proposal chưa duyệt; kiểm bằng CVAT, Undo/Save native":`Frame ${m.currentCvatFrame} có nhãn native thay đổi; draft phụ thuộc bị loại`;
      }
      this.nativeKeys.set(m.currentCvatFrame,s.frame.key.revision);
      if(this.seed&&m.currentCvatFrame===this.seed.ref.cvatFrame&&this.done===this.total&&!this.paused)this.restartReady=true;
      if(!this.seed&&s.frame.faces.length)void this.deps.approvals.resolve(s.frame,m).then(seed=>{
        const now=this.adapter.getState();
        if(this.disposed||observation!==this.observation||now.status!=="ready"||!sameFrameKey(now.frame.key,s.frame.key)||this.deps.pixels.accessReason())return;
        if(seed){this.seed=seed;this.store.begin(seed);this.total=m.frameNumbers.length-s.frame.key.frameIndex-1;this.message="";
          this.frames=m.frameNumbers.slice(s.frame.key.frameIndex).map(cvatFrame=>({cvatFrame,originalFrame:this.deps.originalFrames[m.jobId]?.[cvatFrame]}));
          for(const n of this.barriers)if(n<=m.currentCvatFrame)this.barriers.delete(n);
        }
        this.display();this.emit();
      }).catch(error=>{if(observation===this.observation&&!this.disposed){this.clear();this.message=error instanceof Error?error.message:"Seed cần QC";this.display();this.emit();}});
    }
    if(this.pin?.reason()){this.cancel();this.paused=true;this.message=this.pin.reason()??"Quyền pixel không còn phù hợp";}
    this.display();this.emit();
  }
  getDraft():DraftFrame|null{
    const s=this.adapter.getState(),m=this.adapter.getMetadata();
    if(this.disposed||!this.seed||s.status!=="ready"||!m||m.jobId!==this.job||this.access())return null;
    return this.store.show(s.frame.key.sequenceId,m.currentCvatFrame,s.frame.faces.length);
  }
  private display(){
    if(this.projecting)return;const s=this.adapter.getState();if(s.status!=="ready")return;
    const draft=this.getDraft();this.projecting=true;
    try{this.adapter.setProposals(draft?{...draft.originalPrediction,key:s.frame.key,faces:draft.faces.map(f=>({faceId:f.faceId,points:f.points.map(p=>({semanticId:p.semanticId,position:p.position,visibility:p.visibility,state:p.state}))}))}:null);}finally{this.projecting=false;}
  }
  getState():SessionState{
    const s=this.adapter.getState(),m=this.adapter.getMetadata(),disabled={canStart:false,canResume:false,canApply:false};
    const progress={done:this.done,total:this.total};
    if(this.controller&&!this.access())return {phase:"running",reason:describeLoss(this.getDraft()),progress,...(s.status==="ready"?{key:s.frame.key}:{}),jobId:this.job,currentFrame:m?.currentCvatFrame,...disabled};
    if(this.disposed||s.status!=="ready"||!m)return {phase:"unsupported",reason:this.disposed?"Phiên đã đóng":s.status==="unavailable"?s.reason:"Chưa xác minh job",...disabled};
    const context={key:s.frame.key,jobId:m.jobId,currentFrame:m.currentCvatFrame,range:{first:m.frameNumbers[0],last:m.frameNumbers[m.frameNumbers.length-1]},progress};
    const access=this.access();if(access||!this.deps.tracker)return {phase:"blocked",reason:access??"Chưa có StepTracker",...context,...disabled};
    const barrier=[...this.barriers].filter(n=>this.seed&&n>this.seed.ref.cvatFrame).sort((a,b)=>a-b)[0];
    const configChanged=this.pin&&this.config!==this.deps.tracker.algorithm+":"+this.deps.tracker.configHash;
    const ready=!!this.seed&&this.total>0&&sameFrameKey(s.frame.key,this.seed.frame.key)&&(!this.done||this.restartReady)&&!this.paused&&barrier===undefined;
    const resume=!!this.seed&&!!this.pin&&this.paused&&this.done<this.total&&barrier===undefined&&!configChanged&&!this.requiresRestart;
    const phase=!this.seed?"no-seed":this.paused?"needs-seed":ready?"ready":this.done>=this.total?"done":"needs-seed";
    const message=this.requiresRestart&&this.message?this.message:barrier!==undefined?`Frame ${barrier} có nhãn native; cần seed được duyệt tại đó`:configChanged?"Tracker/config đã đổi; cần bắt đầu phiên mới":this.message||(!this.seed?"Chưa có seed reviewed khớp nội dung":"Apply chưa được cấp quyền");
    const draft=this.getDraft(),applyReason=this.deps.writer?.reason(draft)??"Apply chưa được cấp quyền";
    const canApply=!!this.deps.writer&&!!draft&&this.deps.writer.reason(draft)===null&&!this.requiresRestart&&!configChanged&&this.done>=this.total;
    return {phase:canApply?"done":phase,reason:[describeLoss(draft),canApply?"":draft?applyReason:message].filter(Boolean).join(" · "),...context,...disabled,canStart:ready,canResume:resume,canApply};
  }
  subscribe(fn:()=>void){this.listeners.add(fn);return()=>{this.listeners.delete(fn);};}
  start(){if(this.getState().canStart)void this.run(false);}
  resume(){if(this.getState().canResume)void this.run(true);}
  stop(){if(this.disposed)return;this.cancel();this.paused=true;this.message="Đã tạm dừng; Tiếp tục từ draft cuối";this.display();this.emit();}
  async apply(){
    const seed=this.seed,draft=this.getDraft(),writer=this.deps.writer;
    if(!seed||!draft||!writer||!this.getState().canApply)return;
    const epoch=this.epoch,generation=this.store.generation;
    const config=this.config;
    try{await writer.apply({seed,draft,isCurrent:()=>!this.disposed&&this.epoch===epoch&&this.seed===seed&&this.store.generation===generation&&this.getDraft()===draft&&this.config===config&&this.config===this.deps.tracker?.algorithm+":"+this.deps.tracker?.configHash});}
    catch(error){this.message=error instanceof Error?error.message:"Apply bị chặn";}
    this.display();this.emit();
  }
  async reseed(){if(this.disposed)return;this.clear();this.key=null;this.message="Cần seed reviewed khớp nội dung";this.observe();}
  private async run(resume:boolean){
    if(!this.seed||!this.deps.tracker)return;
    const seed=this.seed,tracker=this.deps.tracker;
    try{
      if(!resume){this.pin?.dispose();this.pin=this.deps.pixels.openSequence();this.store.begin(seed);this.config=tracker.algorithm+":"+tracker.configHash;}
      const pin=this.pin;if(!pin)return;this.cancel();const epoch=this.epoch,controller=new AbortController();this.controller=controller;
      const resumeFrom=resume?this.store.latest():null,generation=this.store.generation;
      this.paused=false;this.restartReady=false;this.message="";this.display();this.emit();
      const current=()=>!this.disposed&&!controller.signal.aborted&&epoch===this.epoch&&this.seed===seed&&!pin.reason();
      try{
        for await(const draft of propagate({seed,tracker,method:this.deps.method,generation,frames:this.frames,signal:controller.signal,isCurrent:current,resumeFrom,readFrame:(n,signal)=>pin.readFrame(n,signal)})){
          if(!current())return;this.store.put(draft);this.display();this.emit();
        }
        if(current())this.message="Đề xuất chưa duyệt; Apply chưa được cấp quyền";
      }catch(error){if(current()){this.paused=true;this.message=error instanceof Error?error.message:"Không tạo được proposal";}}
      finally{if(epoch===this.epoch){this.controller=null;this.display();this.emit();}}
    }catch(error){this.cancel();this.paused=true;this.message=error instanceof Error?error.message:"Không mở được chuỗi pixel";this.emit();}
  }
  dispose(){if(this.disposed)return;this.disposed=true;this.observation++;this.clear();this.display();this.off();this.listeners.clear();}
}
