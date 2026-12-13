import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {runModel as optimized} from './model.mjs';
const [referencePath,modelPath,inputPath,outputPath]=process.argv.slice(2);
const {runModel:reference}=await import(pathToFileURL(resolve(referencePath)));
const asset=JSON.parse(await readFile(modelPath,'utf8')),input=JSON.parse(await readFile(inputPath,'utf8'));
const a=reference(asset,input.features),b=optimized(asset,input.features);let max=0;
for(const key of Object.keys(a)){const x=a[key].flat(Infinity),y=b[key].flat(Infinity);for(let i=0;i<x.length;i++)max=Math.max(max,Math.abs(x[i]-y[i]));}
if(max>2e-5)throw Error(`Optimization parity failed ${max}`);
for(let i=0;i<5;i++){reference(asset,input.features);optimized(asset,input.features);}
const measurements={reference:[],optimized:[]};
for(let i=0;i<30;i++){
  for(const name of i%2?['optimized','reference']:['reference','optimized']){
    const start=performance.now();(name==='reference'?reference:optimized)(asset,input.features);measurements[name].push(performance.now()-start);
  }
}
for(const key of Object.keys(measurements))measurements[key].sort((a,b)=>a-b);
const result={reference_p50_ms:measurements.reference[15],optimized_p50_ms:measurements.optimized[15],
  reference_p95_ms:measurements.reference[28],optimized_p95_ms:measurements.optimized[28],
  speedup:measurements.reference[15]/measurements.optimized[15],max_abs_difference:max,
  protocol:'30 paired alternating-order measurements in the same Node process, 5 warmups each, 32-frame tensor; no weights/threshold change'};
await writeFile(outputPath,JSON.stringify(result,null,2),{flag:'wx'});console.log(JSON.stringify(result));
