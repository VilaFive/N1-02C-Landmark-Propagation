import {CvatReadOnlyAdapter,type LiveMetadata,type LivePermission} from "../adapter/live.js";
import {readLabels,readSkeleton,type PublicPluginContext} from "../adapter/cvat-plugin.js";
import type {LandmarkFrame} from "../../../packages/qc-core/src/contracts/types.js";
import type {HumanSeed} from "../../../packages/qc-core/src/contracts/lineage.js";
import {SELF_PREFIX,isSelfSeed,type ApprovalProvider,type AuthorityCheck} from "./approval.js";
import {assertHumanSeedFrame,contentHash,createHumanSeed} from "./lineage.js";
import {LOCAL_ORIGINS} from "./permission.js";

const nativeSeed=(frame:LandmarkFrame):LandmarkFrame=>({...structuredClone(frame),faces:frame.faces.map(f=>({...f,points:f.points.map(p=>({...p,state:"seed" as const}))}))});
const digest=async(text:string)=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)))].map(x=>x.toString(16).padStart(2,"0")).join("");

/** Single-annotator workflow. The annotator's own native labels become the seed when Start is pressed.
 * Nothing is written anywhere (no issue, grant, receipt or storage) and a seed lives only in this
 * session's memory: reload, job change or a native change of the seed frame drop it. It is never
 * independent review evidence: approvedBy carries the "self:" namespace, checked by every consumer.
 * Per-job opt-in (permission seedMode "self") plus the existing read-pixel grant; no write authority. */
export class SelfConfirmedSeedProvider implements ApprovalProvider{
  private minted=new WeakMap<HumanSeed,{job:number;task:number}>();
  private session=crypto.randomUUID();
  private permission:LivePermission;
  constructor(private adapter:CvatReadOnlyAdapter,permission:LivePermission,private context:()=>PublicPluginContext|null,
    private route:()=>{origin:string;path:string}){this.permission=structuredClone(permission);}
  modeOf(){return "self" as const;}
  private scope(meta:LiveMetadata):boolean{
    const r=this.route(),p=this.permission.jobs[meta.jobId];
    return LOCAL_ORIGINS.some(o=>o===r.origin)&&r.origin===this.permission.origin&&meta.cvatVersion==="2.83.0"&&!!p&&p.seedMode==="self"&&p.readPixels===true&&r.path===`/tasks/${meta.taskId}/jobs/${meta.jobId}`;
  }
  private usable(frame:LandmarkFrame):string{try{assertHumanSeedFrame(nativeSeed(frame));return "";}catch(e){return e instanceof Error?e.message:"Frame chưa dùng được làm seed";}}
  async eligibility(frame:LandmarkFrame,meta:LiveMetadata):Promise<{canReview:boolean;reason:string}>{
    if(!this.scope(meta))return {canReview:false,reason:"Job này chưa được cấu hình seed tự xác nhận"};
    const bad=this.usable(frame);return {canReview:false,reason:bad?"Gán đủ 7 skeleton / 50 điểm trên frame này rồi bấm Bắt đầu":""};
  }
  private async mint(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{
    if(!this.scope(meta)||this.usable(frame))return null;
    const seed=await createHumanSeed(nativeSeed(frame),{confirmed:true,approvedBy:SELF_PREFIX+await digest(`${this.session}:${meta.jobId}`),approvedAtMs:Date.now(),
      originalFrame:meta.originalFrame,cvatFrame:meta.currentCvatFrame});
    this.minted.set(seed,{job:meta.jobId,task:meta.taskId});return seed;
  }
  /** Candidate for the frame on screen. Becomes the seed in use only when Start calls confirmSeed() . */
  async resolve(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{return this.mint(frame,meta);}
  /** Start pressed: re-read what is on screen now and bind exactly that content. */
  async confirmSeed(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{
    const now=this.adapter.getState();
    if(now.status!=="ready"||now.frame.key.frameIndex!==frame.key.frameIndex||now.frame.key.revision!==frame.key.revision||this.adapter.getMetadata()?.currentCvatFrame!==meta.currentCvatFrame)return null;
    return this.mint(now.frame,meta);
  }
  /** Local, network-free: same session, same job, native labels of the seed frame unchanged. */
  async check(seed:HumanSeed,meta:LiveMetadata):Promise<AuthorityCheck>{
    const info=this.minted.get(seed);
    if(!info||!isSelfSeed(seed))return {status:"invalid",reason:"Seed không phải self-confirmed của phiên này"};
    if(!this.scope(meta)||info.job!==meta.jobId||info.task!==meta.taskId)return {status:"invalid",reason:"Job hoặc quyền đã đổi"};
    try{
      const now=this.adapter.getState();
      let current:LandmarkFrame;
      if(seed.ref.cvatFrame===meta.currentCvatFrame){
        if(now.status!=="ready")return {status:"unverified",reason:"Chưa đọc được nhãn native"};
        current=now.frame;
      }else{
        const api=this.context(),job=api?.store.getState().annotation.job.instance;
        if(!api||job?.id!==meta.jobId||job.taskId!==meta.taskId)return {status:"unverified",reason:"Chưa đọc được nhãn native của frame seed"};
        const raw=await job.annotations.get(seed.ref.cvatFrame,true,[]),checker=new CvatReadOnlyAdapter(this.permission);
        checker.update(this.permission.origin,{version:meta.cvatVersion,jobId:meta.jobId,taskId:meta.taskId,frame:seed.ref.cvatFrame,startFrame:job.startFrame,stopFrame:job.stopFrame,
          frameNumbers:[...meta.frameNumbers],width:seed.frame.width,height:seed.frame.height,filename:"self-seed-check",loading:false,annotationsReady:true,filtersActive:false,deleted:false,
          deletedFrames:[...(meta.deletedCvatFrames??[])],labels:readLabels(job.labels),skeletons:raw.map(readSkeleton)});
        const state=checker.getState();checker.dispose();
        if(state.status!=="ready")return {status:"invalid",reason:"Nhãn native của seed không còn đủ"};
        current=state.frame;
      }
      return await contentHash(current)===seed.ref.contentHash?{status:"valid",reason:""}:{status:"invalid",reason:"Nhãn native của seed đã đổi"};
    }catch{return {status:"unverified",reason:"Không đọc được nhãn native của seed"};}
  }
}
