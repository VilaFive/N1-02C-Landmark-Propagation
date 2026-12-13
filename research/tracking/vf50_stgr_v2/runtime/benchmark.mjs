// Full browser-subset pipeline in Node; kept separate from browser results.
import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {BrowserRecoveryV2,grayscale} from './pipeline.mjs';
import {verifiedAsset} from './model.mjs';
import {createStepTracker} from '../../../../dist/packages/qc-core/src/tracking/index.js';
const [demoRoot,sequenceIndex,limit,outputPath]=process.argv.slice(2);
const manifest=JSON.parse(await readFile(demoRoot+'/manifest.json','utf8')),info=manifest.sequences[Number(sequenceIndex)];
const record=JSON.parse(await readFile(demoRoot+'/'+info.record,'utf8')),raw=await readFile(demoRoot+'/'+info.pixels);
const asset=await verifiedAsset(await readFile(demoRoot+'/model.json','utf8'),manifest.model_sha256,manifest.config_hash);
const {width:w,height:h}=info,identity=[info.id,'synthetic-driver',1,info.seed_hash,'synthetic-r1'];
const key=t=>({sequenceId:info.id,frameIndex:t,revision:'synthetic-r1'}),pixels=t=>({key:key(t),width:w,height:h,
 rgba:new Uint8ClampedArray(raw.buffer,raw.byteOffset+t*w*h*4,w*h*4)});
const seed=record.gt[0],humanSeed={sequenceId:info.id,originalFrame:0,cvatFrame:0,contentHash:info.seed_hash};
let reference={key:key(0),width:w,height:h,profile:'vf50',source:'mock',faces:[{faceId:'synthetic-driver',points:seed.map(([x,y],semanticId)=>({semanticId,position:{x,y},visibility:'visible',state:'seed'}))}]};
const tracker=await createStepTracker('m2'),session=new BrowserRecoveryV2({seedGray:grayscale(pixels(0).rgba,w,h),seed,width:w,height:h,
 identity,config:manifest.config,asset,threshold:manifest.threshold,configHash:manifest.config_hash});
let previous=pixels(0),times=[],recovery=[],tp=0,wrong=0,lost=0,fa=0,peakReferences=0;const heapBefore=process.memoryUsage().heapUsed;
for(let t=0;t<Math.min(info.frames,Number(limit));t++){
 const stamp=performance.now(),next=pixels(t),gray=grayscale(next.rgba,w,h);
 if(t){const tracked=await tracker.track({previous,next,reference,humanSeed},new AbortController().signal);if(tracked.status!=='available')throw Error(tracked.reason);
 const points=tracked.frame.faces[0].points.map(p=>p.position&&(p.position.x<0||p.position.x>=w||p.position.y<0||p.position.y>=h)?{...p,position:null,state:'lost',visibility:'unknown'}:p);
 reference={...tracked.frame,faces:[{...tracked.frame.faces[0],points}]};}
 const baseline=reference.faces[0].points.map(p=>p.position?[p.position.x,p.position.y]:null),r=session.step(gray,baseline,identity,t);
 if(t){times.push(performance.now()-stamp);recovery.push(r.milliseconds);}
 peakReferences=Math.max(peakReferences,r.referenceBytes);
 for(let i=0;i<50;i++)if(t&&!baseline[i]){if(record.eligible[t][i])lost++;if(r.prediction[i]){
  if(!record.eligible[t][i])fa++;else if(Math.hypot(r.prediction[i][0]-record.gt[t][i][0],r.prediction[i][1]-record.gt[t][i][1])<=5)tp++;else wrong++;
 }}previous=next;
}
const q=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))];
const result={runtime:process.version,frames:times.length+1,tp,wrong_location:wrong,false_accept:fa,lost_eligible:lost,
 pipeline_p50_ms:q(times,.5),pipeline_p95_ms:q(times,.95),recovery_p50_ms:q(recovery,.5),sequence_ms:times.reduce((a,b)=>a+b,0),
 peak_rss_kib:process.resourceUsage().maxRSS,heap_before_bytes:heapBefore,heap_after_bytes:process.memoryUsage().heapUsed,
 reference_peak_bytes:peakReferences,browser_benchmark:false,capabilities:['G1','G2','TEMPORAL','KEYFRAMES'],model_sha256:manifest.model_sha256};
await writeFile(outputPath,JSON.stringify(result,null,2),{flag:'wx'});console.log(result);
