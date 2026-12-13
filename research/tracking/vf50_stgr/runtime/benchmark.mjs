import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {runModel} from './model.mjs';
const [modelPath,inputPath,outputPath]=process.argv.slice(2);
const load=performance.now();
const model=JSON.parse(await readFile(modelPath,'utf8'));
const loadMs=performance.now()-load;
const input=JSON.parse(await readFile(inputPath,'utf8'));
const start=performance.now(),actual=runModel(model,input.features),coldMs=performance.now()-start;
let maxError=0;
for(const key of Object.keys(actual)){
  const a=actual[key].flat(Infinity),b=input.expected[key].flat(Infinity);
  if(a.length!==b.length)throw Error('Shape mismatch');
  for(let i=0;i<a.length;i++)maxError=Math.max(maxError,Math.abs(a[i]-b[i]));
}
if(maxError>2e-5)throw Error(`Export parity failed: ${maxError}`);
const times=[];
for(let i=0;i<120;i++){
  const s=performance.now();runModel(model,input.features);times.push(performance.now()-s);
}
times.sort((a,b)=>a-b);
const before=process.memoryUsage().heapUsed;
for(let i=0;i<240;i++)runModel(model,input.features);
const after=process.memoryUsage().heapUsed;
const controller=new AbortController();controller.abort();let cancelled=false;
try{runModel(model,input.features,{signal:controller.signal});}catch(e){cancelled=e.message==='cancelled';}
const result={runtime:`Node ${process.version}`,parity_max_abs:maxError,parity_pass:true,load_ms:loadMs,cold_ms:coldMs,
  warm_p50_ms:times[60],warm_p95_ms:times[114],sequence120_ms:times.reduce((a,b)=>a+b,0),
  heap_before_long_bytes:before,heap_after_long_bytes:after,heap_delta_bytes:after-before,
  peak_rss_kib:process.resourceUsage().maxRSS,cancelled,feature_extraction_included:false,
  memory_note:'Heap snapshots include garbage collection noise; not a browser leak proof'};
await writeFile(outputPath,JSON.stringify(result,null,2),{flag:'wx'});
console.log(JSON.stringify(result));
