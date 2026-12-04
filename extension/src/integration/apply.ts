import {CvatReadOnlyAdapter,type LivePermission,type CvatSnapshot} from "../adapter/live.js";
import {readLabels,readSkeleton,type PublicPluginContext,type ObjectState} from "../adapter/cvat-plugin.js";
import type {HumanSeed,DraftFrame} from "../../../packages/qc-core/src/contracts/lineage.js";
import type {LandmarkFrame} from "../../../packages/qc-core/src/contracts/types.js";
import {contentHash} from "./lineage.js";
import type {ApplyGrant} from "./apply-permission.js";
import {parseApplyGrant} from "./apply-permission.js";

const requireValue=(ok:unknown,message:string):void=>{if(!ok)throw Error(message);};
const signature=(states:readonly ObjectState[])=>JSON.stringify(states.map(readSkeleton));
const semantic=(f:LandmarkFrame)=>JSON.stringify(f.faces.map(face=>[face.faceId,face.points.map(p=>[p.semanticId,p.position,p.visibility])]));
export type ApplyInput=Readonly<{seed:HumanSeed;draft:DraftFrame;isCurrent:()=>boolean}>;
/** The only native writer. No save API, REST mutation, raw Redux action or private hook. */
export class SyntheticApplyWriter{
  private grant:ApplyGrant|null;private busy=false;
  private expected:{frame:number;ids:readonly number[];content:string}|null=null;
  constructor(private adapter:CvatReadOnlyAdapter,private permission:LivePermission,grant:ApplyGrant|null,
    private context:()=>PublicPluginContext|null,private route:()=>{origin:string;path:string},private confirm:(text:string)=>boolean){
    this.permission=structuredClone(permission);this.grant=grant?parseApplyGrant(grant):null;
  }
  reason(draft:DraftFrame|null):string|null{
    const s=this.adapter.getState(),m=this.adapter.getMetadata(),r=this.route();
    if(this.busy)return "Đang Apply; chờ CVAT cập nhật";
    if(!m||s.status!=="ready"||!draft)return "Chưa có draft tại frame này";
    const g=this.grant?.jobs[m.jobId],p=this.permission.jobs[m.jobId];
    if(!g||this.grant?.origin!==r.origin||r.origin!==this.permission.origin||m.cvatVersion!==this.grant.version||r.path!==`/tasks/${m.taskId}/jobs/${m.jobId}`||g.taskId!==m.taskId||g.sequenceId!==s.frame.key.sequenceId||p?.sequenceId!==g.sequenceId||p.readPixels!==true||!p.ungroupedDriverId||!g.frames.includes(m.currentCvatFrame))return "Apply chỉ được cấp riêng cho frame synthetic";
    if(!this.context())return "Chưa có public CVAT writer";
    if(m.skeletons.length||s.frame.faces.length)return "Target đã có nhãn native; không ghi đè";
    if(draft.target.cvatFrame!==m.currentCvatFrame||draft.target.originalFrame!==m.originalFrame||draft.target.sequenceId!==g.sequenceId||draft.faces.length!==1||draft.faces[0].faceId!==p.ungroupedDriverId)return "Draft/mapping/driver không khớp";
    const pts=draft.faces[0].points;
    if(pts.length!==50||new Set(pts.map(p=>p.semanticId)).size!==50||pts.some(p=>!Number.isInteger(p.semanticId)||p.semanticId<0||p.semanticId>49||p.state!=="proposed"||p.visibility!=="unknown"||p.seedVisibility==="outside"||p.reason!==null||!p.position||!Number.isFinite(p.position.x)||!Number.isFinite(p.position.y)||p.position.x<0||p.position.y<0||p.position.x>=s.frame.width||p.position.y>=s.frame.height))return "Apply cần đủ 50 điểm; lost/null hoặc tọa độ lỗi bị chặn";
    return null;
  }
  /** Exact operation result only; native edits, Undo and unrelated changes never match. */
  matchesApplied():boolean{
    const s=this.adapter.getState(),m=this.adapter.getMetadata(),e=this.expected;
    const matches=!!e&&s.status==="ready"&&m?.currentCvatFrame===e.frame&&m.skeletons.length===7&&
      m.skeletons.map(s=>s.clientId).sort((a,b)=>a-b).join()===e.ids.join()&&semantic(s.frame)===e.content;
    if(matches)this.expected=null;return matches;
  }
  async apply(input:ApplyInput):Promise<void>{
    const reason=this.reason(input.draft);if(reason)throw Error(reason);
    requireValue(input.isCurrent(),"Draft stale");
    const seed=structuredClone(input.seed),draft=structuredClone(input.draft),m=this.adapter.getMetadata()!,s=this.adapter.getState();
    if(s.status!=="ready")throw Error("Target không sẵn sàng");
    requireValue(seed.guideline==="VF50-BP1"&&seed.ref.sequenceId===s.frame.key.sequenceId&&seed.frame.key.sequenceId===s.frame.key.sequenceId&&seed.frame.width===s.frame.width&&seed.frame.height===s.frame.height&&seed.ref.cvatFrame<m.currentCvatFrame,"Seed identity/dimensions không khớp target");
    const sourceIndex=m.frameNumbers.indexOf(seed.ref.cvatFrame),targetIndex=m.frameNumbers.indexOf(m.currentCvatFrame),mapping=this.permission.jobs[m.jobId].originalFrames;
    requireValue(sourceIndex>=0&&targetIndex>sourceIndex&&m.frameNumbers.slice(sourceIndex,targetIndex+1).every((n,i,ns)=>!m.deletedCvatFrames?.includes(n)&&(!i||n===ns[i-1]+1&&mapping[n]===mapping[ns[i-1]]+1)),"Mapping seed-target có gap/frame xóa");
    const targetKey=JSON.stringify(s.frame.key),generation=draft.generation;
    requireValue(draft.humanSeed.contentHash===seed.ref.contentHash&&draft.humanSeed.sequenceId===seed.ref.sequenceId&&draft.humanSeed.cvatFrame===seed.ref.cvatFrame&&draft.humanSeed.originalFrame===seed.ref.originalFrame&&draft.hops===draft.target.originalFrame-seed.ref.originalFrame&&draft.parentOriginalFrame===draft.target.originalFrame-1&&Number.isSafeInteger(generation)&&generation>0,"Lineage không khớp seed");
    if(!this.confirm(`Apply SYNTHETIC job ${m.jobId}, frame ${m.currentCvatFrame}, 50 điểm, generation ${generation}?\nSeed frame ${seed.ref.cvatFrame}, hash ${seed.ref.contentHash.slice(0,12)}; ${draft.algorithm}.\nXác nhận đã xem đủ 50 điểm và đặt Visible cho lần Apply này. Proposal vẫn chưa duyệt. Undo/Save bằng CVAT; không tự Save.`))return;
    this.busy=true;
    try{
      const api=this.context();if(!api)throw Error("Public API đã đóng");
      const job=api.store.getState().annotation.job.instance!;
      const guard=()=>{
        const now=this.adapter.getState(),a=api.store.getState().annotation,r=this.route(),g=this.grant?.jobs[m.jobId];
        requireValue(input.isCurrent()&&this.context()===api&&a.job.instance===job&&job.id===m.jobId&&job.taskId===m.taskId&&now.status==="ready"&&JSON.stringify(now.frame.key)===targetKey&&!a.job.fetching&&!a.player.frame.fetching&&a.annotations.initialized&&!a.annotations.filters.length&&a.player.frame.number===m.currentCvatFrame&&!a.annotations.states.length&&r.origin===this.grant?.origin&&r.path===`/tasks/${m.taskId}/jobs/${m.jobId}`&&g?.frames.includes(m.currentCvatFrame),"Seed/target/quyền đã đổi; hủy Apply");
      };
      guard();
      const rawSeed=await job.annotations.get(seed.ref.cvatFrame,true,[]);guard();
      const seedSignature=signature(rawSeed);
      const frameNumbers=[...m.frameNumbers],snapshot:CvatSnapshot={version:m.cvatVersion,jobId:m.jobId,taskId:m.taskId,frame:seed.ref.cvatFrame,startFrame:job.startFrame,stopFrame:job.stopFrame,frameNumbers,width:seed.frame.width,height:seed.frame.height,filename:"apply-seed-check",loading:false,annotationsReady:true,filtersActive:false,deleted:false,deletedFrames:[...(m.deletedCvatFrames??[])],labels:readLabels(job.labels),skeletons:rawSeed.map(readSkeleton)};
      const checker=new CvatReadOnlyAdapter(this.permission);checker.update(this.permission.origin,snapshot);const checked=checker.getState();checker.dispose();
      requireValue(checked.status==="ready"&&this.permission.jobs[m.jobId].originalFrames[seed.ref.cvatFrame]===seed.ref.originalFrame&&await contentHash(checked.frame)===seed.ref.contentHash,"Seed native không còn khớp review");guard();
      // Re-read both collections after the asynchronous digest. Final checks/put share a JS turn.
      const seedAgain=await job.annotations.get(seed.ref.cvatFrame,true,[]);guard();
      requireValue(signature(seedAgain)===seedSignature,"Seed đã đổi trong lúc kiểm");
      const target=await job.annotations.get(m.currentCvatFrame,true,[]);guard();requireValue(!target.length,"Target đã có annotation; không ghi đè");
      const make=(value:Record<string,unknown>)=>new api.core.classes.ObjectState({objectType:"shape",frame:m.currentCvatFrame,attributes:{},zOrder:0,occluded:false,outside:false,source:"auto",...value});
      const objects=m.taxonomy.map(binding=>{
        const label=job.labels.find(l=>l.id===binding.labelId)!;
        return make({shapeType:"skeleton",label,points:[],elements:binding.points.map(b=>{
          const p=draft.faces[0].points.find(p=>p.semanticId===b.semanticId)!;
          return make({shapeType:"points",label:label.structure!.sublabels.find(l=>l.id===b.labelId),points:[p.position!.x,p.position!.y]});
        })});
      });
      guard();this.expected=null;
      const ids=await job.annotations.put(objects);
      this.expected={frame:m.currentCvatFrame,ids:[...ids].sort((a,b)=>a-b),content:semantic({...seed.frame,faces:draft.faces.map(f=>({faceId:f.faceId,points:f.points.map(p=>({...p,visibility:"visible" as const}))}))})};
      // Refresh only the same live job/frame. A late completion must not navigate a different job.
      const a=api.store.getState().annotation,r=this.route();
      if(this.context()===api&&a.job.instance===job&&a.player.frame.number===m.currentCvatFrame&&r.path===`/tasks/${m.taskId}/jobs/${m.jobId}`)
        await api.dispatch(api.actionCreators.changeFrameAsync(m.currentCvatFrame,false,undefined,true));
    }finally{this.busy=false;}
  }
}
