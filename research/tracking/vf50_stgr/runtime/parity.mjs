import {readFile,writeFile} from 'node:fs/promises';
import {runModel} from './model.mjs';
const [input,output]=process.argv.slice(2);
const cases=JSON.parse(await readFile(input,'utf8'));
const results=[];
for(const c of cases){
  const result=runModel(c.asset,c.features,{timeMask:c.time_mask??null});
  let max=0;
  for(const key of Object.keys(result)){
    const a=result[key].flat(Infinity),b=c.expected[key].flat(Infinity);
    if(a.length!==b.length)throw Error('Shape differs');
    for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));
  }
  if(max>2e-5)throw Error(`${c.name} parity error ${max}`);
  results.push({name:c.name,max_abs:max});
}
await writeFile(output,JSON.stringify(results),{flag:'wx'});
console.log(JSON.stringify({cases:results.length,max_abs:Math.max(...results.map(r=>r.max_abs))}));
