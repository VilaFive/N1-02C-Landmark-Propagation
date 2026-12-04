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
