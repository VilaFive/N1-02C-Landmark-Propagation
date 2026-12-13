import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {validateAsset,runModel} from './model.mjs';
import {patch,ncc,exactEvidence,evidencePasses,fitGlobal,BrowserRecoveryV2} from './pipeline.mjs';
const [assetPath,inputPath,outputPath]=process.argv.slice(2);
const asset=JSON.parse(await readFile(assetPath,'utf8')),input=JSON.parse(await readFile(inputPath,'utf8'));
validateAsset(asset,asset.config_hash);
let error=0;
input.x.forEach((x,i)=>{const actual=runModel(asset,x);for(const k of Object.keys(actual)){
 const a=Array.isArray(actual[k])?actual[k]:[actual[k]],b=Array.isArray(input.expected[k][i])?input.expected[k][i]:[input.expected[k][i]];
 a.forEach((v,j)=>error=Math.max(error,Math.abs(v-b[j])));
}});
assert.ok(error<2e-5,`neural parity ${error}`);
assert.throws(()=>validateAsset(null,asset.config_hash));
const broken=structuredClone(asset);broken.features.reverse();assert.throws(()=>validateAsset(broken,asset.config_hash));
const a=Array.from({length:50},(_,i)=>[25+i%10*8,25+Math.floor(i/10)*10]),b=a.map(p=>[p[0]+3,p[1]+2]);b[7]=null;
for(const kind of ['G1','G2']){const fit=fitGlobal(a,b,kind);assert.ok(fit);assert.ok(Math.hypot(...fit.project(a[7]).map((v,k)=>v-a[7][k]-[3,2][k]))<1e-6);}
let rng=33;const gray=Float64Array.from({length:120*90},()=>{rng=(1664525*rng+1013904223)>>>0;return rng/4294967296;}),identity=['seq','driver',1,'seed','r1'];
const p=[50,40],e=exactEvidence(gray,gray,120,90,p,p,identity,1,0);
const config={matching:{min_ncc:.82,min_margin:.035,min_texture:.012,reciprocal_px:2,max_radius:16},memory:{max_machine_age:12}};
assert.ok(evidencePasses(e,p,identity,1,0,config.matching));
assert.equal(evidencePasses(e,[53,40],identity,1,0,config.matching),false);
assert.equal(evidencePasses(e,p,identity,2,0,config.matching),false);
const session=new BrowserRecoveryV2({seedGray:gray,seed:a,width:120,height:90,identity,config});
session.step(gray,a,identity,0);
assert.throws(()=>session.step(gray,a,[...identity.slice(0,4),'changed'],1));
assert.equal(session.closed,true);
const out={neural_max_abs_error:error,neural_parity_pass:true,checks:12,status:'PASS',
  scope:'Candidate neural outputs and exact-image primitives; full Python/JS geometry pipelines are different capability subsets'};
await writeFile(outputPath,JSON.stringify(out,null,2),{flag:'wx'});console.log(out);
