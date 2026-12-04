import {CvatReadOnlyAdapter,type LiveMetadata,type LivePermission,type CvatSnapshot} from "../adapter/live.js";
import {readLabels,type ObjectState,type PublicPluginContext} from "../adapter/cvat-plugin.js";
import type {LandmarkFrame} from "../../../packages/qc-core/src/contracts/types.js";
import type {HumanSeed} from "../../../packages/qc-core/src/contracts/lineage.js";
import type {ApprovalProvider} from "./approval.js";
import {assertHumanSeedFrame,contentHash,createHumanSeed} from "./lineage.js";
import {FIXTURE_ID,FIXTURE_WIDTH,FIXTURE_HEIGHT,FIXTURE_FRAMES,verifyFixturePixels} from "./synthetic-fixture.js";
import type {CvatPixelReader} from "../adapter/pixels.js";
import {LOCAL_ORIGINS} from "./permission.js";

type User={id:number;username:string};
type Binding={job:number;task:number;frame:number;originalFrame:number;sequence:string;guideline:"VF50-BP1";
  contentHash:string;frameHash:string;revision:string;adapterRevision:string;fixture:typeof FIXTURE_ID};
type Grant=Binding&{schema:"vf50-review-grant-v1";annotator:number;reviewer:number};
type Decision=Binding&{schema:"vf50-review-decision-v1";annotator:number;reviewer:number;grantIssue:number;grantHash:string;decision:"reviewed"};
type RecordEntry={id:number;owner:number;created:string;hash:string;value:Grant|Decision};
type Json=Record<string,any>;
const need=(ok:unknown,message:string):void=>{if(!ok)throw Error(message);};
const stable=(value:any):any=>Array.isArray(value)?value.map(stable):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
export async function reviewHash(value:unknown):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(stable(value)))))].map(x=>x.toString(16).padStart(2,"0")).join("");}
const sameBinding=(a:Binding,b:Binding)=>["job","task","frame","originalFrame","sequence","guideline","contentHash","frameHash","revision","fixture"].every(k=>a[k as keyof Binding]===b[k as keyof Binding]);
const nativeSeed=(frame:LandmarkFrame):LandmarkFrame=>({...structuredClone(frame),faces:frame.faces.map(f=>({...f,points:f.points.map(p=>({...p,state:"seed" as const}))}))});

/** Synthetic-only review audit. Server-owned native issues carry identity across accounts.
 * Storage/imported JSON can supply pointers, never a trusted actor or an approval by itself.
 * Task owner is the grant authority in this PoC; delegated Lead authority is not inferred.
 */
export class NativeReviewProvider implements ApprovalProvider{
  private accepted=new Map<string,string>();private invalidated=new Set<string>();
  invalidate(frame:number){const key=`${this.adapter.getMetadata()?.jobId}/${frame}`,proof=this.accepted.get(key);if(proof)this.invalidated.add(proof);this.accepted.delete(key);}
  constructor(private adapter:CvatReadOnlyAdapter,private permission:LivePermission,private context:()=>PublicPluginContext|null,
    private route:()=>{origin:string;path:string},private fetcher:typeof fetch,private pixels:Pick<CvatPixelReader,"readFrame">,
    private confirm:(message:string)=>boolean,private fallback:ApprovalProvider){this.permission=structuredClone(permission);}
  private scope(meta:LiveMetadata):boolean{
    const r=this.route(),p=this.permission.jobs[meta.jobId],s=this.adapter.getState();
    return LOCAL_ORIGINS.some(o=>o===r.origin)&&s.status==="ready"&&!!p&&p.readPixels===true&&r.origin===this.permission.origin&&meta.cvatVersion==="2.83.0"&&r.path===`/tasks/${meta.taskId}/jobs/${meta.jobId}`&&
      s.frame.width===FIXTURE_WIDTH&&s.frame.height===FIXTURE_HEIGHT&&meta.frameNumbers.length===FIXTURE_FRAMES&&meta.frameNumbers.every((n,i)=>n===i&&p.originalFrames[n]===i);
  }
  private async read(path:string):Promise<any>{
    need(/^\/api\/(users|tasks|jobs|issues|comments)(\/|\?)/.test(path),"API review không hợp lệ");
    const r=this.route();need(r.origin===this.permission.origin,"Origin review đã đổi");
    const response=await this.fetcher(new URL(path,r.origin).href,{method:"GET",credentials:"same-origin",redirect:"error",cache:"no-store"});
    need(response.ok,`Không xác minh được review (HTTP ${response.status})`);return response.json();
  }
  private async snapshot(frame:LandmarkFrame,meta:LiveMetadata){
    need(this.scope(meta),"Review trực tiếp chỉ được thử trên fixture synthetic; dùng gói reviewed");
    const api=this.context(),job=api?.store.getState().annotation.job.instance;
    need(api&&job?.id===meta.jobId&&job.taskId===meta.taskId&&typeof job.annotations.hasUnsavedChanges==="function"&&!job.annotations.hasUnsavedChanges(),"Cần Save native và API công khai trước khi review");
    const source=nativeSeed(frame);assertHumanSeedFrame(source);
    const [data,jobData,task]=await Promise.all([this.read(`/api/jobs/${meta.jobId}/annotations`),this.read(`/api/jobs/${meta.jobId}`),this.read(`/api/tasks/${meta.taskId}`)]);
    need(!data.tags?.length&&!data.tracks?.length&&typeof jobData.updated_date==="string"&&Number.isSafeInteger(task.owner?.id),"Không xác minh được revision/owner native");
    const shapes=(data.shapes as Json[]).filter(s=>s.frame===meta.currentCvatFrame);
    const skeletons=shapes.map(s=>({labelId:s.label_id,clientId:s.id,serverId:s.id,groupId:s.group,frame:s.frame,shapeType:s.type,objectType:"shape",outside:s.outside,
      elements:(s.elements??[]).map((p:Json)=>({labelId:p.label_id,clientId:p.id,serverId:p.id,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))}));
    const snapshot:CvatSnapshot={version:meta.cvatVersion,jobId:meta.jobId,taskId:meta.taskId,frame:meta.currentCvatFrame,startFrame:job!.startFrame,stopFrame:job!.stopFrame,frameNumbers:[...meta.frameNumbers],
      width:frame.width,height:frame.height,filename:"review-saved-check",loading:false,annotationsReady:true,filtersActive:false,deleted:false,deletedFrames:[...(meta.deletedCvatFrames??[])],labels:readLabels(job!.labels),skeletons};
    const checker=new CvatReadOnlyAdapter(this.permission);checker.update(this.permission.origin,snapshot);const saved=checker.getState();checker.dispose();
    const hash=await contentHash(source);need(saved.status==="ready"&&await contentHash(saved.frame)===hash,"Native frame chưa khớp bản Save; không review");
    const binding:Binding={job:meta.jobId,task:meta.taskId,frame:meta.currentCvatFrame,originalFrame:meta.originalFrame,sequence:frame.key.sequenceId,guideline:"VF50-BP1",fixture:FIXTURE_ID,contentHash:hash,
      frameHash:await reviewHash(shapes.map(s=>({...s,elements:[...(s.elements??[])].sort((a:Json,b:Json)=>a.id-b.id)})).sort((a:Json,b:Json)=>a.id-b.id)),revision:jobData.updated_date,adapterRevision:frame.key.revision};
    return {binding,owner:task.owner.id as number,assignee:jobData.assignee as User|null,api:api!,job:job!,source};
  }
  private async records(job:number):Promise<RecordEntry[]>{
    const list=await this.read(`/api/issues?job_id=${job}&page_size=100`);need(!list.next&&list.results?.length<=100,"Quá nhiều issue; dùng gói reviewed");
    const rows:RecordEntry[]=[];
    for(const issue of list.results){
      if(issue.job!==job||!Number.isSafeInteger(issue.owner?.id))continue;
      const comments=await this.read(`/api/comments?issue_id=${issue.id}&page_size=100`);need(!comments.next,"Không đọc đủ audit review");
      for(const comment of comments.results??[]){
        if(comment.owner?.id!==issue.owner.id||typeof comment.message!=="string"||comment.message.length>20_000)continue;
        let v;try{v=JSON.parse(comment.message);}catch{continue;}
        if(!["vf50-review-grant-v1","vf50-review-decision-v1"].includes(v?.schema)||v.job!==job||v.frame!==issue.frame||!Number.isSafeInteger(v.annotator)||!Number.isSafeInteger(v.reviewer)||v.annotator===v.reviewer)continue;
        rows.push({id:issue.id,owner:issue.owner.id,created:comment.created_date,hash:await reviewHash(v),value:v});
      }
    }
    return rows;
  }
  private grant(rows:RecordEntry[],binding:Binding,owner:number):RecordEntry|undefined{
    return rows.find(e=>e.value.schema==="vf50-review-grant-v1"&&e.owner===owner&&sameBinding(e.value,binding));
  }
  private decision(rows:RecordEntry[],grant:RecordEntry,binding:Binding):RecordEntry|undefined{
    return rows.find(e=>!this.invalidated.has(`issue:${e.id}:${e.hash}`)&&e.value.schema==="vf50-review-decision-v1"&&e.owner===grant.value.reviewer&&e.value.reviewer===e.owner&&e.value.annotator===grant.value.annotator&&
      e.value.grantIssue===grant.id&&e.value.grantHash===grant.hash&&e.value.decision==="reviewed"&&sameBinding(e.value,binding));
  }
  async eligibility(frame:LandmarkFrame,meta:LiveMetadata):Promise<{canReview:boolean;reason:string}>{
    if(!this.scope(meta))return {canReview:false,reason:"Review trực tiếp chưa được cấp cho dữ liệu này; dùng gói reviewed"};
    try{const s=await this.snapshot(frame,meta),[actor,rows]=await Promise.all([this.read("/api/users/self"),this.records(meta.jobId)]),grant=this.grant(rows,s.binding,s.owner);
      need(grant&&grant.value.reviewer===actor.id&&actor.id!==grant.value.annotator,"Cần grant owner cấp cho reviewer độc lập đang đăng nhập");
      need(s.api.core.classes.Issue&&s.job.openIssue,"Thiếu API issue công khai; dùng gói reviewed");
      need(!this.decision(rows,grant!,s.binding),"Revision này đã review; dùng seed đã duyệt");
      return {canReview:true,reason:"Review độc lập cho revision đã Save; chưa dùng làm seed"};
    }catch(e){return {canReview:false,reason:e instanceof Error?e.message:"Không xác minh được reviewer; dùng gói reviewed"};}
  }
  /** One-time Lead setup; IDs are supplied once, frame/revision/hash come from CVAT. */
  async createGrant(frame:LandmarkFrame,meta:LiveMetadata,annotator:number,reviewer:number,isCurrent:()=>boolean):Promise<number>{
    const s=await this.snapshot(frame,meta),actor:User=await this.read("/api/users/self");
    need(actor.id===s.owner&&Number.isSafeInteger(annotator)&&annotator>0&&Number.isSafeInteger(reviewer)&&reviewer>0&&reviewer!==annotator,"Chỉ owner cấp grant cho hai tài khoản độc lập");
    // Sandbox workers cannot list/read other users. Use the server-owned job assignment,
    // not user names/IDs asserted by localStorage. This PoC only grants owner-authored fixtures.
    need(annotator===actor.id&&s.assignee?.id===reviewer&&typeof s.assignee.username==="string"&&s.assignee.username,"Cần annotator owner và reviewer được CVAT gán job; không suy danh tính từ config");
    const value:Grant={...s.binding,schema:"vf50-review-grant-v1",annotator,reviewer};
    return this.publish(s,value,actor.id,isCurrent,`Cấp review SYNTHETIC job ${meta.jobId}, frame ${meta.currentCvatFrame}, annotator #${annotator}, reviewer #${reviewer}?`);
  }
  async review(frame:LandmarkFrame,meta:LiveMetadata,isCurrent:()=>boolean):Promise<number>{
    const s=await this.snapshot(frame,meta),[actor,rows]=await Promise.all([this.read("/api/users/self"),this.records(meta.jobId)]),grant=this.grant(rows,s.binding,s.owner);
    need(grant&&grant.value.reviewer===actor.id&&actor.id!==grant.value.annotator,"Reviewer không được cấp quyền hoặc đang tự review");
    need(!this.decision(rows,grant!,s.binding),"Revision này đã review; dùng seed đã duyệt");
    const value:Decision={...s.binding,schema:"vf50-review-decision-v1",annotator:grant!.value.annotator,reviewer:actor.id,grantIssue:grant!.id,grantHash:grant!.hash,decision:"reviewed"};
    return this.publish(s,value,actor.id,isCurrent,`Xác nhận đã review độc lập đủ 50 ID/visibility VF50-BP1 trên ảnh gốc SYNTHETIC, job ${meta.jobId}, frame ${meta.currentCvatFrame}?\nChỉ ghi bằng chứng review qua issue CVAT. Không ghi annotation/Save hoặc tự dùng proposal làm seed.`);
  }
  private async publish(s:Awaited<ReturnType<NativeReviewProvider["snapshot"]>>,value:Grant|Decision,actor:number,isCurrent:()=>boolean,message:string):Promise<number>{
    const guard=()=>{const now=this.adapter.getState();need(isCurrent()&&now.status==="ready"&&JSON.stringify(now.frame.key)===JSON.stringify(s.source.key)&&this.scope(this.adapter.getMetadata()!)&&this.context()===s.api&&!s.job.annotations.hasUnsavedChanges?.(),"Review stale; cần kiểm lại native frame");};
    guard();const read=await this.pixels.readFrame(value.frame,new AbortController().signal);await verifyFixturePixels(value.frame,read.pixels);guard();
    need(this.confirm(message),"Đã hủy review");guard();
    const fresh=await this.snapshot(s.source,this.adapter.getMetadata()!);guard();need(sameBinding(fresh.binding,s.binding),"Revision đã đổi; review lại");
    need(s.api.core.classes.Issue&&s.job.openIssue,"Thiếu API issue công khai; dùng gói reviewed");
    const issue=await s.job.openIssue!(new s.api.core.classes.Issue!({job:value.job,frame:value.frame,position:[0,0,FIXTURE_WIDTH-1,FIXTURE_HEIGHT-1]}),JSON.stringify(value));
    guard();const records=await this.records(value.job),stored=records.find(e=>e.id===issue.id&&e.owner===actor&&e.hash);
    need(stored&&stored.hash===await reviewHash(value),"Server không xác minh đúng tác giả/bằng chứng; không dùng làm seed");
    const after=await this.snapshot(s.source,this.adapter.getMetadata()!);guard();need(sameBinding(after.binding,s.binding),"Native revision đã đổi sau review; cần review lại");
    return issue.id!;
  }
  async resolve(frame:LandmarkFrame,meta:LiveMetadata):Promise<HumanSeed|null>{
    const key=`${meta.jobId}/${meta.currentCvatFrame}`,imported=await this.fallback.resolve(frame,meta);
    if(imported){const proof=`import:${key}:${imported.ref.contentHash}:${imported.approvedBy}:${imported.approvedAtMs}`;if(!this.invalidated.has(proof)){this.accepted.set(key,proof);return imported;}}
    if(!this.scope(meta))return null;
    try{const s=await this.snapshot(frame,meta),rows=await this.records(meta.jobId),grant=this.grant(rows,s.binding,s.owner);if(!grant)return null;
      const receipt=this.decision(rows,grant,s.binding);
      if(!receipt)return null;
      const image=await this.pixels.readFrame(meta.currentCvatFrame,new AbortController().signal);await verifyFixturePixels(meta.currentCvatFrame,image.pixels);
      this.accepted.set(key,`issue:${receipt.id}:${receipt.hash}`);
      return createHumanSeed(s.source,{confirmed:true,approvedBy:"reviewer:"+await reviewHash(receipt.owner),approvedAtMs:Date.parse(receipt.created),cvatFrame:meta.currentCvatFrame,originalFrame:meta.originalFrame});
    }catch{return null;}
  }
}
