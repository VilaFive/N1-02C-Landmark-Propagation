import {LOCAL_ORIGINS} from "./permission.js";
import {FIXTURE_ID} from "./synthetic-fixture.js";
export const APPLY_KEY="vfSyntheticApplyV1";
export type ApplyGrant=Readonly<{origin:string;version:"2.83.0";kind:"synthetic";jobs:Readonly<Record<number,Readonly<{taskId:number;sequenceId:string;frames:readonly number[];fixture:typeof FIXTURE_ID}>>>}>;
/** Separate trusted-operator configuration. Never derived from pixel access or approval. */
export function parseApplyGrant(value:unknown):ApplyGrant{
  const bad=()=>{throw Error("Quyền Apply synthetic không hợp lệ");};
  if(!value||typeof value!=="object"||Array.isArray(value))return bad();
  const v=value as ApplyGrant;
  if(Object.keys(v).sort().join()!=="jobs,kind,origin,version"||!LOCAL_ORIGINS.includes(v.origin as typeof LOCAL_ORIGINS[number])||v.version!=="2.83.0"||v.kind!=="synthetic"||!v.jobs||typeof v.jobs!=="object"||Array.isArray(v.jobs))return bad();
  if(Object.keys(v.jobs).length>20)return bad();
  for(const [id,j] of Object.entries(v.jobs)){
    if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(Number(id))||!j||Object.keys(j).sort().join()!=="fixture,frames,sequenceId,taskId"||j.fixture!==FIXTURE_ID||!Number.isSafeInteger(j.taskId)||j.taskId<1||!/^synthetic(?:[-_][A-Za-z0-9_-]+)?$/.test(j.sequenceId)||!Array.isArray(j.frames)||!j.frames.length||j.frames.length>1000||j.frames.some((n,i)=>!Number.isSafeInteger(n)||n<0||i>0&&n<=j.frames[i-1]))return bad();
  }
  return structuredClone(v);
}

/**
 * Per-job Apply grant for real (e.g. DMD) local jobs. Issued by the Lead as operator configuration, separate from
 * the read/pixel grant and from the synthetic grant. It never contains credentials: writes use the CVAT account
 * logged in on the page and CVAT's own permission at Save. Every job lists an explicit CVAT frame range; nothing is
 * granted by default or for a whole dataset.
 *
 * `use` says what the grant is for and decides which attestations the Lead must confirm:
 *  - "test": a separate test/demo copy that is not a measured pilot task.
 *  - "assisted-pilot": the Assisted arm of the official pilot. Manual, gold, QC and R02 evaluation jobs can never be
 *    granted: the Lead attests it, the sequence id and (at write time) the CVAT task name are checked against a
 *    denylist, and the annotator must still review every applied proposal.
 */
export const JOB_APPLY_KEY="vfJobApplyV1";
export type ApplyUse="test"|"assisted-pilot";
export const APPLY_USES:readonly ApplyUse[]=["test","assisted-pilot"];
export const USE_LABEL:Readonly<Record<ApplyUse,string>>={test:"Test/demo (job test riêng)","assisted-pilot":"Assisted pilot (nhánh Assisted của pilot chính thức)"};
export type JobApplyEntry=Readonly<{taskId:number;sequenceId:string;first:number;last:number}>;
export type JobApplyGrant=Readonly<{origin:string;version:"2.83.0";kind:"job";use:ApplyUse;grantedBy:string;grantedAt:string;purpose:string;
  confirm:Readonly<Record<string,true>>;
  jobs:Readonly<Record<number,JobApplyEntry>>}>;
const COMMON={
  localOnly:"Dữ liệu và nhãn tạo ra chỉ ở CVAT local, không chia sẻ ra ngoài",
  dataUse:"Lead đã xác nhận quyền sử dụng dữ liệu cho việc tạo annotation local trên job này",
} as const;
/** Attestations the Lead must tick for each use; the parser requires exactly these keys, all true. */
export const ATTESTATIONS_BY_USE:Readonly<Record<ApplyUse,Readonly<Record<string,string>>>>={
  test:{localOnly:COMMON.localOnly,notGold:"Job này không phải gold/R02 hay dữ liệu đánh giá độc lập",notMeasurement:"Job này không phải task đang đo pilot (Manual/Assisted)",dataUse:COMMON.dataUse},
  "assisted-pilot":{localOnly:COMMON.localOnly,notGold:"Job này không phải gold, QC hay R02 evaluation",notManual:"Job này là nhánh Assisted của pilot, KHÔNG phải nhánh Manual",
    assistedPilot:"Lead cho phép Apply đề xuất tracking vào job Assisted này (proposal, chưa phải nhãn đã QC)",
    reviewRequired:"Annotator phải kiểm tra và chỉnh visibility/landmark theo VF50-BP1 trước khi hoàn thành job",dataUse:COMMON.dataUse},
};
export const attestationsFor=(use:ApplyUse)=>ATTESTATIONS_BY_USE[use];
/** Words that identify jobs that must never receive Apply (Manual arm, gold, QC, R02 evaluation). */
const FORBIDDEN=/(^|[^a-z0-9])(gold|r02|qc|manual)([^a-z0-9]|$)/i;
export const forbiddenName=(name:unknown):boolean=>typeof name==="string"&&FORBIDDEN.test(name);
const text=(x:unknown,max:number):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f]/.test(x);
export function parseJobApplyGrant(value:unknown):JobApplyGrant{
  const bad=():never=>{throw Error("Quyền Apply theo job không hợp lệ");};
  if(!value||typeof value!=="object"||Array.isArray(value))return bad();
  const v=value as Record<string,unknown>;
  if(Object.keys(v).sort().join()!=="confirm,grantedAt,grantedBy,jobs,kind,origin,purpose,use,version")return bad();
  if(!LOCAL_ORIGINS.includes(v.origin as typeof LOCAL_ORIGINS[number])||v.version!=="2.83.0"||v.kind!=="job"||!APPLY_USES.includes(v.use as ApplyUse))return bad();
  const use=v.use as ApplyUse;
  if(!text(v.grantedBy,80)||!text(v.purpose,200)||typeof v.grantedAt!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(v.grantedAt)||!Number.isFinite(Date.parse(v.grantedAt)))return bad();
  const c=v.confirm as Record<string,unknown>,want=Object.keys(attestationsFor(use));
  if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).sort().join()!==[...want].sort().join()||Object.values(c).some(x=>x!==true))return bad();
  const jobs=v.jobs as Record<string,unknown>;
  if(!jobs||typeof jobs!=="object"||Array.isArray(jobs)||!Object.keys(jobs).length||Object.keys(jobs).length>20)return bad();
  const out:Record<number,JobApplyEntry>={};
  for(const [id,raw] of Object.entries(jobs)){
    const j=raw as Record<string,unknown>;
    if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(Number(id))||!j||typeof j!=="object"||Object.keys(j).sort().join()!=="first,last,sequenceId,taskId")return bad();
    if(!Number.isSafeInteger(j.taskId)||Number(j.taskId)<1||typeof j.sequenceId!=="string"||!/^[A-Za-z0-9_-]{1,80}$/.test(j.sequenceId)||forbiddenName(j.sequenceId))return bad();
    if(!Number.isSafeInteger(j.first)||!Number.isSafeInteger(j.last)||Number(j.first)<0||Number(j.last)<Number(j.first)||Number(j.last)-Number(j.first)>100000)return bad();
    out[Number(id)]={taskId:Number(j.taskId),sequenceId:j.sequenceId,first:Number(j.first),last:Number(j.last)};
  }
  return structuredClone({origin:v.origin as string,version:"2.83.0",kind:"job",use,grantedBy:v.grantedBy.trim(),grantedAt:v.grantedAt,purpose:v.purpose.trim(),
    confirm:Object.fromEntries(want.map(k=>[k,true])),jobs:out}) as JobApplyGrant;
}
/** Stable SHA-256 of the parsed grant, shown to the Lead and annotator so both can check the same grant is loaded. */
export async function grantHash(grant:JobApplyGrant):Promise<string>{
  const g=parseJobApplyGrant(grant);
  const canonical=JSON.stringify([g.origin,g.version,g.kind,g.use,g.grantedBy,g.grantedAt,g.purpose,Object.entries(g.jobs).sort(([a],[b])=>Number(a)-Number(b)).map(([id,j])=>[Number(id),j.taskId,j.sequenceId,j.first,j.last])]);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical)))].map(x=>x.toString(16).padStart(2,"0")).join("");
}
