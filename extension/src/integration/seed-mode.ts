import type {CvatReadOnlyAdapter,LiveMetadata,LivePermission} from "../adapter/live.js";
import type {LandmarkFrame} from "../../../packages/qc-core/src/contracts/types.js";
import type {HumanSeed} from "../../../packages/qc-core/src/contracts/lineage.js";
import type {ApprovalProvider,AuthorityCheck,SeedMode} from "./approval.js";

/** Chooses the seed workflow per job from operator configuration. It never falls back: a job in
 * "independent" mode only ever talks to the independent provider (a failure stays a failure), and a
 * job in "self" mode never reaches review evidence. Default is independent. */
export class SeedModeRouter implements ApprovalProvider{
  constructor(private adapter:CvatReadOnlyAdapter,private permission:LivePermission,private independent:ApprovalProvider,private self:ApprovalProvider){this.permission=structuredClone(permission);}
  modeOf(jobId:number|undefined):SeedMode{return jobId!==undefined&&this.permission.jobs[jobId]?.seedMode==="self"?"self":"independent";}
  private pick(jobId:number|undefined):ApprovalProvider{return this.modeOf(jobId)==="self"?this.self:this.independent;}
  resolve(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{return this.pick(meta.jobId).resolve(frame,meta);}
  async eligibility(frame:LandmarkFrame,meta:LiveMetadata){return await this.pick(meta.jobId).eligibility?.(frame,meta)??{canReview:false,reason:""};}
  confirmSeed(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{
    const p=this.pick(meta.jobId);return p.confirmSeed?p.confirmSeed(frame,meta):Promise.resolve(null);
  }
  async check(seed:HumanSeed,meta:LiveMetadata):Promise<AuthorityCheck>{
    const p=this.pick(meta.jobId);
    if(p.check)return p.check(seed,meta);
    const valid=p.validate?await p.validate(seed,meta):false;return valid?{status:"valid",reason:""}:{status:"invalid",reason:"bằng chứng không còn khớp"};
  }
  review(frame:LandmarkFrame,meta:LiveMetadata,isCurrent:()=>boolean):Promise<number>{
    const p=this.pick(meta.jobId);if(!p.review)return Promise.reject(new Error("Review độc lập không áp dụng cho job này"));return p.review(frame,meta,isCurrent);
  }
  invalidate(frame:number):void{this.pick(this.adapter.getMetadata()?.jobId).invalidate?.(frame);}
}
