import type {LandmarkFrame,FrameKey} from "../../../packages/qc-core/src/contracts/types.js";
import type {FramePixels} from "../../../packages/qc-core/src/contracts/tracking.js";
import type {HumanSeed,DraftFrame,DraftPoint,DraftStore,StepTracker,LossReason,FrameRef} from "../../../packages/qc-core/src/contracts/lineage.js";
import {sameFrameKey} from "../adapter/pixels.js";
import {validateResult} from "./session.js";

function owned<T>(value:T):T{
  const copy=structuredClone(value);
  const freeze=(x:unknown):void=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}};
  freeze(copy);return copy;
}
function requireValue(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message);}
const nonnegative=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const sameRef=(a:FrameRef,b:FrameRef)=>a.sequenceId===b.sequenceId&&a.cvatFrame===b.cvatFrame&&a.originalFrame===b.originalFrame&&a.contentHash===b.contentHash;

/** Original human coordinates are validated, never clamped, lost, or silently reclassified. */
export function assertHumanSeedFrame(frame:LandmarkFrame):void{
  requireValue(frame.profile==="vf50"&&["live","offline","mock"].includes(frame.source)&&frame.key.sequenceId&&frame.key.revision&&nonnegative(frame.key.frameIndex),"Seed identity không hợp lệ");
  requireValue(Number.isSafeInteger(frame.width)&&frame.width>0&&Number.isSafeInteger(frame.height)&&frame.height>0&&frame.faces.length>0,"Seed dimensions/driver không hợp lệ");
  const faces=new Set<string>();
  for(const f of frame.faces){
    requireValue(f.faceId&&!faces.has(f.faceId)&&f.points.length===50,"Seed face/50 ID không hợp lệ");faces.add(f.faceId);
    const ids=new Set<number>();
    for(const p of f.points){
      requireValue(nonnegative(p.semanticId)&&p.semanticId<50&&!ids.has(p.semanticId)&&["seed","corrected"].includes(p.state)&&["visible","occluded","outside","unknown"].includes(p.visibility),"HumanSeed cần xác nhận người duyệt; draft không phải seed");ids.add(p.semanticId);
      const xy=p.position;
      requireValue(xy===null?p.visibility!=="visible"&&p.visibility!=="occluded":p.visibility!=="outside"&&Number.isFinite(xy.x)&&Number.isFinite(xy.y)&&xy.x>=0&&xy.x<frame.width&&xy.y>=0&&xy.y<frame.height,"Seed cần QC tọa độ gốc [0,width) x [0,height); không tự sửa");
    }
  }
}

/** Exact semantic content, no rounding and no session/native client IDs in the digest. */
export async function contentHash(frame:LandmarkFrame):Promise<string>{
  const faces=[...frame.faces].sort((a,b)=>a.faceId<b.faceId?-1:a.faceId>b.faceId?1:0).map(f=>[f.faceId,
    [...f.points].sort((a,b)=>a.semanticId-b.semanticId).map(p=>[p.semanticId,p.position?.x??null,p.position?.y??null,p.visibility])]);
  const bytes=new TextEncoder().encode(JSON.stringify([frame.profile,frame.width,frame.height,faces]));
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(x=>x.toString(16).padStart(2,"0")).join("");
}

/** Called only by an authorized, explicit human confirmation flow. No native observer calls it. */
export async function createHumanSeed(frame:LandmarkFrame,approval:Readonly<{confirmed:true;approvedBy:string;approvedAtMs:number;originalFrame:number;cvatFrame:number}>):Promise<HumanSeed>{
  approval=owned(approval);
  requireValue(approval.confirmed===true&&approval.approvedBy.trim()&&Number.isFinite(approval.approvedAtMs)&&approval.approvedAtMs>=0&&nonnegative(approval.originalFrame)&&nonnegative(approval.cvatFrame),"Thiếu xác nhận con người/mapping seed");
  assertHumanSeedFrame(frame);
  const snapshot=owned(frame),hash=await contentHash(snapshot);
  return owned({frame:snapshot,guideline:"VF50-BP1",ref:{sequenceId:snapshot.key.sequenceId,originalFrame:approval.originalFrame,cvatFrame:approval.cvatFrame,contentHash:hash},approvedBy:approval.approvedBy,approvedAtMs:approval.approvedAtMs});
}

/** Structural/semantic checks shared by every draft store: proposals only, exact identity, lost=null. */
function checkDraft(seed:HumanSeed,draft:DraftFrame):void{
  requireValue(nonnegative(draft.hops)&&draft.hops>0&&draft.hops===draft.target.originalFrame-draft.humanSeed.originalFrame&&draft.parentOriginalFrame===draft.target.originalFrame-1,"Draft lineage không hợp lệ");
  requireValue(draft.faces.length===seed.frame.faces.length&&new Set(draft.faces.map(f=>f.faceId)).size===draft.faces.length,"Draft face identity không hợp lệ");
  for(const face of draft.faces){
    const human=seed.frame.faces.find(f=>f.faceId===face.faceId);
    requireValue(human&&face.points.length===50&&new Set(face.points.map(p=>p.semanticId)).size===50,"Draft semantic identity không hợp lệ");
    for(const point of face.points){
      const seedPoint=human.points.find(p=>p.semanticId===point.semanticId),xy=point.position;
      requireValue(seedPoint&&point.seedVisibility===seedPoint.visibility&&point.visibility==="unknown"&&["proposed","lost"].includes(point.state),"Draft không phải nhãn đã duyệt");
      requireValue(point.state==="lost"?xy===null&&point.reason!==null:xy!==null&&Number.isFinite(xy.x)&&Number.isFinite(xy.y)&&xy.x>=0&&xy.y>=0&&xy.x<seed.frame.width&&xy.y<seed.frame.height&&point.reason===null&&point.lostAtOriginalFrame===null,"Draft coordinate/loss không hợp lệ");
    }
  }
}

/** Why a proposal shown on a frame may no longer be applied. null = current. */
export type Staleness=Readonly<{kind:"edited"|"superseded";frame:number}>|null;
export type BookEntry=Readonly<{draft:DraftFrame;seed:HumanSeed;stale:Staleness}>;
type Segment={seed:HumanSeed;generation:number;drafts:Map<number,DraftFrame>;since:number};

/**
 * VF-FINAL multi-anchor lineage. Each confirmed anchor (human seed) starts a segment; earlier segments
 * keep their drafts for frames before the newer anchor, so navigating back never loses them.
 * A proposal for frame t from anchor a is CURRENT unless, after it was started, the annotator changed
 * native labels at some frame k with a <= k < t (kind "edited"), or a newer anchor a' with a < a' <= t
 * exists (kind "superseded"). Stale proposals stay readable for reference but are never applicable.
 * Native writes made by VilaFive Apply are not annotator edits and must not be reported here.
 */
export class LineageBook{
  private segments:Segment[]=[];
  private edits:{frame:number;seq:number}[]=[];
  private seq=0;private currentGeneration=0;
  get generation():number{return this.currentGeneration;}
  /** Seed of the newest segment (the anchor tracking continues from). */
  get anchor():HumanSeed|null{return this.segments.at(-1)?.seed??null;}
  begin(seed:HumanSeed):number{
    assertHumanSeedFrame(seed.frame);
    requireValue(seed.guideline==="VF50-BP1"&&seed.approvedBy.trim()&&seed.ref.contentHash&&seed.ref.sequenceId===seed.frame.key.sequenceId,"HumanSeed confirmation không hợp lệ");
    requireValue(!this.segments.length||this.segments[0].seed.ref.sequenceId===seed.ref.sequenceId,"Anchor khác chuỗi");
    const generation=++this.currentGeneration;
    // The seed object itself is kept (already immutable): authority providers recognise their seeds by identity.
    this.segments.push({seed,generation,drafts:new Map(),since:++this.seq});
    return generation;
  }
  /** Only the newest segment accepts drafts; a late result from an older generation is dropped. */
  put(draft:DraftFrame):void{
    const s=this.segments.at(-1);
    if(!s||draft.generation!==s.generation||draft.target.sequenceId!==s.seed.ref.sequenceId||!sameRef(draft.humanSeed,s.seed.ref)||draft.target.cvatFrame<=s.seed.ref.cvatFrame)return;
    checkDraft(s.seed,draft);
    s.drafts.set(draft.target.cvatFrame,owned(draft));
  }
  /** Annotator-originated native change at a frame (never a VilaFive Apply). */
  edited(cvatFrame:number):void{requireValue(nonnegative(cvatFrame),"Correction frame không hợp lệ");this.edits.push({frame:cvatFrame,seq:++this.seq});}
  private staleness(s:Segment,frame:number):Staleness{
    const a=s.seed.ref.cvatFrame;
    const newer=this.segments.filter(x=>x.since>s.since).map(x=>x.seed.ref.cvatFrame).filter(n=>n>a&&n<=frame).sort((x,y)=>x-y)[0];
    if(newer!==undefined)return {kind:"superseded",frame:newer};
    const edit=this.edits.filter(e=>e.seq>s.since&&e.frame>=a&&e.frame<frame).sort((x,y)=>x.frame-y.frame)[0];
    return edit?{kind:"edited",frame:edit.frame}:null;
  }
  /** Proposal for the frame from the closest anchor (newest run on ties) and whether it is still current. */
  entry(cvatFrame:number):BookEntry|null{
    const best=this.segments.filter(s=>s.drafts.has(cvatFrame)).sort((x,y)=>y.seed.ref.cvatFrame-x.seed.ref.cvatFrame||y.since-x.since)[0];
    return best?{draft:best.drafts.get(cvatFrame)!,seed:best.seed,stale:this.staleness(best,cvatFrame)}:null;
  }
  /** Frames with a proposal (current or stale), ascending. */
  frames():number[]{return [...new Set(this.segments.flatMap(s=>[...s.drafts.keys()]))].sort((a,b)=>a-b);}
  /** Frames that were taken as an anchor (annotator-confirmed native; never Apply targets). */
  anchors():Set<number>{return new Set(this.segments.map(s=>s.seed.ref.cvatFrame));}
  /** Last draft of the newest segment while it is still current (Resume point). */
  latest():DraftFrame|null{
    const i=this.segments.length-1,s=this.segments[i];if(!s)return null;
    const last=[...s.drafts.values()].sort((a,b)=>b.hops-a.hops)[0];
    return last??null;
  }
  /** True when the newest segment's own anchor or a frame inside its computed range was edited. */
  activeEditedAt():number|null{
    const s=this.segments.at(-1);if(!s)return null;
    // Any edit at/after the anchor counts, also ahead of the computed frontier: resuming would only produce stale frames.
    const e=this.edits.filter(e=>e.seq>s.since&&e.frame>=s.seed.ref.cvatFrame).sort((x,y)=>x.frame-y.frame)[0];
    return e?.frame??null;
  }
  clear():void{this.segments=[];this.edits=[];this.currentGeneration++;}
}

/** In-memory display lineage. Native labels win; correction/reseed cannot resurrect old drafts. */
export class SessionDraftStore implements DraftStore {
  private drafts=new Map<number,DraftFrame>();
  private seed:HumanSeed|null=null;
  private currentGeneration=0;
  private hiddenFrom=Infinity;
  get generation():number{return this.currentGeneration;}
  latest():DraftFrame|null{return [...this.drafts.values()].sort((a,b)=>b.hops-a.hops)[0]??null;}
  begin(seed:HumanSeed):number{
    assertHumanSeedFrame(seed.frame);
    requireValue(seed.guideline==="VF50-BP1"&&seed.approvedBy.trim()&&seed.ref.contentHash&&seed.ref.sequenceId===seed.frame.key.sequenceId,"HumanSeed confirmation không hợp lệ");
    this.seed=owned(seed);this.drafts.clear();this.hiddenFrom=Infinity;return ++this.currentGeneration;
  }
  put(draft:DraftFrame):void{
    if(!this.seed||draft.generation!==this.currentGeneration||draft.target.sequenceId!==this.seed.ref.sequenceId||
      !sameRef(draft.humanSeed,this.seed.ref)||draft.target.cvatFrame>=this.hiddenFrom)return;
    checkDraft(this.seed,draft);
    this.drafts.set(draft.target.cvatFrame,owned(draft));
  }
  show(sequenceId:string,cvatFrame:number,nativeSkeletons:number):DraftFrame|null{
    if(!this.seed||sequenceId!==this.seed.ref.sequenceId||nativeSkeletons!==0||cvatFrame>=this.hiddenFrom)return null;
    return this.drafts.get(cvatFrame)??null;
  }
  onSeedFrameObserved(hash:string):void{
    if(this.seed&&hash!==this.seed.ref.contentHash){this.seed=null;this.drafts.clear();this.currentGeneration++;}
  }
  onFrameEdited(cvatFrame:number):void{
    requireValue(nonnegative(cvatFrame),"Correction frame không hợp lệ");
    this.hiddenFrom=Math.min(this.hiddenFrom,cvatFrame);
    for(const key of this.drafts.keys())if(key>=cvatFrame)this.drafts.delete(key);
  }
}

export type MappedPixels=Readonly<{cvatFrame:number;originalFrame:number;pixels:FramePixels}>;
type Run=Readonly<{
  seed:HumanSeed;tracker:StepTracker;method:DraftFrame["method"];generation:number;
  frames:readonly Readonly<{cvatFrame:number;originalFrame:number}>[];
  /** Caller authorizes this reader. No URL, permission inference or native writes here. */
  readFrame:(cvatFrame:number,signal:AbortSignal)=>Promise<MappedPixels>;
  signal:AbortSignal;isCurrent:()=>boolean;
  /** Last committed draft only; retains root/generation/states across Stop/Resume. */
  resumeFrom?:DraftFrame|null;
}>;
const abortError=()=>new DOMException("Lineage/generation không còn hiện hành","AbortError");

/** Caller-side orchestration only. The TV4 StepTracker owns every prediction; no algorithm/shim. */
export async function* propagate(run:Run):AsyncGenerator<DraftFrame>{
  const {tracker,signal}=run,seed=owned(run.seed),frames=owned(run.frames),generation=run.generation,method=run.method;
  assertHumanSeedFrame(seed.frame);
  requireValue(seed.guideline==="VF50-BP1"&&seed.approvedBy.trim()&&seed.ref.contentHash===await contentHash(seed.frame)&&seed.ref.sequenceId===seed.frame.key.sequenceId,"HumanSeed evidence/hash không hợp lệ");
  requireValue(Number.isSafeInteger(generation)&&generation>0&&["M0","M1","M2","M3","M4","MP"].includes(method)&&typeof tracker.algorithm==="string"&&tracker.algorithm.length>0&&typeof tracker.configHash==="string"&&tracker.configHash.length>0&&frames.length>=2,"Thiếu generation/algorithm/config/frames");
  requireValue(frames[0].cvatFrame===seed.ref.cvatFrame&&frames[0].originalFrame===seed.ref.originalFrame,"Seed/mapping không khớp");
  requireValue(frames.every((f,i)=>nonnegative(f.cvatFrame)&&nonnegative(f.originalFrame)&&(!i||f.cvatFrame===frames[i-1].cvatFrame+1&&f.originalFrame===frames[i-1].originalFrame+1)),"Khe frame: không tự bỏ qua mapping");
  const algorithm=tracker.algorithm,configHash=tracker.configHash;
  const guard=()=>{if(signal.aborted||!run.isCurrent()||run.generation!==generation||run.method!==method||tracker.algorithm!==algorithm||tracker.configHash!==configHash)throw abortError();};
  const read=async(i:number):Promise<FramePixels>=>{
    guard();const f=await run.readFrame(frames[i].cvatFrame,signal);guard();const p=f.pixels;
    const key:FrameKey={...seed.frame.key,frameIndex:seed.frame.key.frameIndex+i};
    requireValue(f.cvatFrame===frames[i].cvatFrame&&f.originalFrame===frames[i].originalFrame&&sameFrameKey(p.key,key)&&p.width===seed.frame.width&&p.height===seed.frame.height&&p.rgba instanceof Uint8ClampedArray&&p.rgba.length===p.width*p.height*4,"Reader mapping/identity/buffer không hợp lệ");
    return p;
  };
  let last=run.resumeFrom?owned(run.resumeFrom):null;
  if(last){
    requireValue(last.generation===generation&&sameRef(last.humanSeed,seed.ref)&&last.method===method&&last.algorithm===algorithm&&last.configHash===configHash&&last.hops>0&&last.hops<frames.length&&
      last.target.sequenceId===seed.ref.sequenceId&&last.target.cvatFrame===frames[last.hops].cvatFrame&&last.target.originalFrame===frames[last.hops].originalFrame&&last.parentOriginalFrame===last.target.originalFrame-1,"Resume lineage/config không khớp");
  }
  const start=last?.hops??0;
  let previous=await read(start),reference=last?owned({...seed.frame,key:previous.key,algorithm,faces:last.faces.map(f=>({faceId:f.faceId,points:f.points.map(p=>({semanticId:p.semanticId,position:p.position,visibility:p.visibility,state:p.state}))}))}):owned(seed.frame);
  for(let i=start+1;i<frames.length;i++){
    const next=await read(i);guard();
    // reference retains proposed/lost states after step 1. Never present a draft as reviewed.
    const result=await tracker.track({previous,next,reference,humanSeed:seed.ref},signal);guard();
    if(result.status!=="available")throw Error(result.reason);
    requireValue(result.frame.faces.every(f=>f.points.every(p=>p.visibility==="unknown"&&["proposed","lost"].includes(p.state))),"StepTracker không được tự duyệt/suy visibility");
    const normalized=validateResult(result,{previous,next},reference,algorithm);
    const faces=normalized.faces.map(face=>({faceId:face.faceId,points:face.points.map((point):DraftPoint=>{
      const human=seed.frame.faces.find(f=>f.faceId===face.faceId)!.points.find(p=>p.semanticId===point.semanticId)!;
      const parent=last?.faces.find(f=>f.faceId===face.faceId)?.points.find(p=>p.semanticId===point.semanticId);
      if(parent?.state==="lost")return parent;
      if(human.visibility==="outside")return {semanticId:point.semanticId,position:null,visibility:"unknown",seedVisibility:human.visibility,state:"lost",lostAtOriginalFrame:null,reason:"seed-outside"};
      const raw=result.frame.faces.find(f=>f.faceId===face.faceId)!.points.find(p=>p.semanticId===point.semanticId)!.position;
      const edge=raw!==null&&(raw.x<0||raw.y<0||raw.x>=normalized.width||raw.y>=normalized.height);
      const reason:LossReason|null=point.position?null:edge?"edge":result.reasons?.[face.faceId+":"+point.semanticId]??"tracker-lost";
      requireValue(reason===null||["edge","tracker-lost","fb-inconsistent","ambiguous","step-failed"].includes(reason),"Tracker reason không hợp lệ");
      return {semanticId:point.semanticId,position:point.position,visibility:"unknown",seedVisibility:human.visibility,state:point.position?"proposed":"lost",lostAtOriginalFrame:point.position?null:frames[i].originalFrame,reason};
    })}));
    const draft:DraftFrame=owned({target:{sequenceId:seed.ref.sequenceId,...frames[i]},humanSeed:seed.ref,parentOriginalFrame:frames[i-1].originalFrame,hops:i,method,algorithm,configHash,generation,faces,originalPrediction:result.frame});
    guard();yield draft;guard();
    reference=owned({...normalized,faces:faces.map(f=>({faceId:f.faceId,points:f.points.map(p=>({semanticId:p.semanticId,position:p.position,visibility:p.visibility,state:p.state}))}))});
    previous=next;last=draft;
  }
}
