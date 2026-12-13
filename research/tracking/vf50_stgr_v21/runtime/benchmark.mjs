import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createStepTracker} from '../../../../dist/packages/qc-core/src/tracking/index.js';
import {PersistentRecovery,grayRGBA,VERSION} from './kernel.mjs';
const [requestPath,limitString,outputPath]=process.argv.slice(2),request=JSON.parse(await readFile(requestPath,'utf8'));
const stamp=performance.now(),raw=await readFile(request.pixels),assetBytes=await readFile(request.asset),hash=b=>createHash('sha256').update(b).digest('hex');
if(hash(raw)!==request.pixels_sha256||hash(assetBytes)!==request.asset_sha256)throw Error('Asset/pixel checksum');
const asset=JSON.parse(assetBytes),loadMs=performance.now()-stamp,{width:w,height:h}=request;
const key=t=>({sequenceId:request.sequenceId,frameIndex:t,revision:'synthetic-r1'});
const pixels=t=>({key:key(t),width:w,height:h,rgba:new Uint8ClampedArray(raw.buffer,raw.byteOffset+t*w*h*4,w*h*4)});
const seed=request.seed,identity=[request.sequenceId,'synthetic-driver',1,request.seed_hash,'synthetic-r1'];
const humanSeed={sequenceId:request.sequenceId,originalFrame:0,cvatFrame:0,contentHash:request.seed_hash};
let reference={key:key(0),width:w,height:h,profile:'vf50',source:'mock',faces:[{faceId:'synthetic-driver',points:seed.map(([x,y],semanticId)=>({semanticId,position:{x,y},visibility:'visible',state:'seed'}))}]};
const tracker=await createStepTracker('m2'),session=new PersistentRecovery({gray:grayRGBA(pixels(0).rgba,w,h),seed,width:w,height:h,
 identity,config:request.config,asset,policy:{threshold:.5,sigma:5,config_hash:request.config_hash}});
let previous=pixels(0),times=[],stages={grayscale:[],m2:[],geometry:[],matching:[],neural:[],qc_state:[]},peakReference=0,accepted=0;
globalThis.gc?.();const before=process.memoryUsage().heapUsed;
for(let t=0;t<Math.min(request.frames,Number(limitString));t++){
 const begin=performance.now(),next=pixels(t),gs=performance.now(),gray=grayRGBA(next.rgba,w,h),grayMs=performance.now()-gs,ms=performance.now();
 if(t){const result=await tracker.track({previous,next,reference,humanSeed},new AbortController().signal);if(result.status!=='available')throw Error(result.reason);
  const points=result.frame.faces[0].points.map(p=>p.position&&(p.position.x<0||p.position.x>=w||p.position.y<0||p.position.y>=h)?{...p,position:null,state:'lost',visibility:'unknown'}:p);
  reference={...result.frame,faces:[{...result.frame.faces[0],points}]};}
 const m2Ms=performance.now()-ms,m2=reference.faces[0].points.map(p=>p.position?[p.position.x,p.position.y]:null),result=session.step(gray,m2,identity,t,{collect:false});
 if(t){times.push(performance.now()-begin);stages.grayscale.push(grayMs);stages.m2.push(m2Ms);for(const k of ['geometry','matching','neural','qc_state'])stages[k].push(result.stages[k]);}
 peakReference=Math.max(peakReference,result.reference_bytes??0);accepted+=result.accepted.length;previous=next;
}
globalThis.gc?.();const q=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*p))];
const result={version:VERSION,runtime:process.version,frames:times.length+1,pipeline_p50_ms:q(times,.5),pipeline_p95_ms:q(times,.95),
 stages:Object.fromEntries(Object.entries(stages).map(([k,v])=>[k,{p50:q(v,.5),p95:q(v,.95)}])),sequence_ms:times.reduce((a,b)=>a+b,0),
 asset_load_ms:loadMs,peak_rss_kib:process.resourceUsage().maxRSS,heap_before:before,heap_after:process.memoryUsage().heapUsed,reference_peak_bytes:peakReference,
 accepted_proposals:accepted,tracker:{algorithm:tracker.algorithm,config_hash:tracker.configHash},model_sha256:request.asset_sha256,
 input_format:'raw RGBA; compressed image decode not measured',execution:'serial benchmark; actual M2, canonical features/model/QC/state; geometry and neural pipeline preserved',
 browser_benchmark:false,quality_acceptance:false,policy:'research threshold .5, sigma5, not approved'};
await writeFile(outputPath,JSON.stringify(result,null,2),{flag:'wx'});console.log(result);
