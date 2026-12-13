// Offline research IO only. Kernel is browser-safe and never receives targets.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PersistentRecovery,grayRGBA,LandmarkMemory} from './kernel.mjs';
const [requestPath,outputPath]=process.argv.slice(2);
const input=JSON.parse(await readFile(requestPath,'utf8'));
if(input.schema==='vf50-stgr-v21-temporal-parity'){
 const memory=new LandmarkMemory(input.config);
 for(const operation of input.operations){if(operation.kind==='fail')memory.fail(operation.id,operation.frame);
  else memory.observe(operation.id,operation.xy,operation.frame,operation.options);}
 await writeFile(outputPath,JSON.stringify({points:memory.points,forecasts:input.queries.map(q=>memory.forecast(q.id,q.frame))}),{flag:'wx'});
 process.exit(0);
}
if(input.schema!=='vf50-stgr-v21-session-input')throw Error('Input schema');
const raw=await readFile(input.pixels),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
if(hash(raw)!==input.pixels_sha256)throw Error('Pixels checksum');
let asset=null;if(input.asset){const bytes=await readFile(input.asset);if(hash(bytes)!==input.asset_sha256)throw Error('Weights checksum');asset=JSON.parse(bytes);}
const {width:w,height:h,frames}=input;
if(raw.length!==w*h*4*frames||input.m2.length!==frames)throw Error('Frame count/dimensions');
const pixel=t=>new Uint8ClampedArray(raw.buffer,raw.byteOffset+t*w*h*4,w*h*4);
const session=new PersistentRecovery({gray:grayRGBA(pixel(0),w,h),seed:input.seed,width:w,height:h,
 identity:input.identity,config:input.config,asset,policy:input.policy??{},ablation:input.ablation??{}});
const rows=[],before=process.memoryUsage().heapUsed;let peakReferences=0;
for(let t=0;t<frames;t++){
 const grayStart=performance.now(),gray=grayRGBA(pixel(t),w,h),grayscale_ms=performance.now()-grayStart;
 const result=session.step(gray,input.m2[t],input.identity,t,{collect:input.collect!==false,seedOutside:new Set(input.seedOutside??[])});
 peakReferences=Math.max(peakReferences,result.reference_bytes??0);
 const state_digest=hash(JSON.stringify({state:session.memory.points,bank:session.bank.frames.map(r=>({frame:r.frame,kind:r.kind,metadata:r.metadata}))}));
 rows.push({...result,state:undefined,bank:result.bank?.map(r=>({frame:r.frame,kind:r.kind})),state_digest,grayscale_ms});
}
const result={schema:'vf50-stgr-v21-session-output',rows,config_hash:input.policy?.config_hash??null,
 memory:{reference_peak_bytes:peakReferences,heap_before:before,heap_after:process.memoryUsage().heapUsed,peak_rss_kib:process.resourceUsage().maxRSS},
 implementation:'canonical JavaScript kernel, shared by Python controller and browser; no independent Python geometry port'};
await writeFile(outputPath,JSON.stringify(result),{flag:'wx'});
