import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeVF50Recovery,DEFAULT_RECOVERY_CONFIG} from '../../../../dist/packages/qc-core/src/tracking/vf50-stgr/index.js';

function fixture(){
  const context={sequenceId:'synthetic',faceId:'driver',frameIndex:1,revision:'r1',generation:1,humanSeedHash:'a'.repeat(64),configHash:'config1'};
  const points=Array.from({length:50},(_,semanticId)=>({semanticId,state:semanticId===7?'lost':'proposed',visibility:'unknown',
    position:semanticId===7?null:{x:80+semanticId,y:90}}));
  const baseline={key:{sequenceId:'synthetic',frameIndex:1,revision:'r1'},width:256,height:192,profile:'vf50',source:'mock',faces:[{faceId:'driver',points}]};
  const slots=points.map(p=>({semanticId:p.semanticId,base:{x:87,y:90},anchorVisibility:'visible',
    imageEvidence:{available:true,ncc:.9,margin:.2,texture:.1}}));
  const input={baseline,context,scale:70,slots,features:new Float32Array(4*50*74),shape:[4,50,74],nativeSemanticIds:new Set()};
  const model={version:'test-trained-interface',configHash:'config1',predict:async()=>points.map(p=>({semanticId:p.semanticId,residual:{x:.01,y:-.01},sigmaPx:1,acceptScore:.99}))};
  const config={...DEFAULT_RECOVERY_CONFIG,vf50StgrEnabled:true,minAcceptScore:.95,maxSigmaPx:2};
  return {input,model,config,current:()=>context,signal:new AbortController().signal};
}
const run=f=>proposeVF50Recovery(f.input,f.model,f.current,f.signal,f.config);

test('STGR disabled returns exact baseline without calling model',async()=>{
  const f=fixture();f.model.predict=async()=>{throw Error('must not run');};
  const r=await proposeVF50Recovery(f.input,f.model,f.current,f.signal);
  assert.equal(r.status,'disabled');assert.equal(r.baseline,f.input.baseline);assert.deepEqual(r.proposals,[]);
});
test('STGR returns an isolated review proposal and preserves M2 valid/lost exactly',async()=>{
  const f=fixture(),before=structuredClone(f.input.baseline);const r=await run(f);
  assert.equal(r.status,'completed');assert.equal(r.proposals.length,1);assert.equal(r.proposals[0].semanticId,7);
  assert.equal(r.proposals[0].autoApply,false);assert.equal(r.proposals[0].humanReviewRequired,true);
  assert.equal(r.proposals[0].visibility,'unknown');assert.deepEqual(r.baseline,before);assert.equal(r.baseline.faces[0].points[7].position,null);
  assert.equal('humanSeed' in r.proposals[0],false);
});
for(const [label,mutate] of [
  ['wrong driver',f=>{f.current=()=>({...f.input.context,faceId:'other'});}],
  ['wrong generation',f=>{f.current=()=>({...f.input.context,generation:2});}],
  ['stale revision',f=>{f.current=()=>({...f.input.context,revision:'r2'});}],
  ['missing weights',f=>{f.model=null;}],
  ['missing scale',f=>{f.input.scale=null;}],
  ['duplicate semantic ID',f=>{f.input.slots[0].semanticId=7;}],
  ['nonfinite feature',f=>{f.input.features[0]=NaN;}],
  ['duplicate face identity',f=>{f.input.baseline.faces.push(structuredClone(f.input.baseline.faces[0]));}],
  ['lost with fabricated position',f=>{f.input.baseline.faces[0].points[7].position={x:87,y:90};}],
  ['nonfinite valid baseline',f=>{f.input.baseline.faces[0].points[0].position.x=NaN;}],
]) test(`STGR fail closed: ${label}`,async()=>{const f=fixture();mutate(f);const r=await run(f);assert.equal(r.status,'blocked');assert.equal(r.proposals.length,0);});

for(const [label,mutate] of [
  ['missing base',f=>{f.input.slots[7].base=null;}],
  ['Outside anchor',f=>{f.input.slots[7].anchorVisibility='outside';}],
  ['negative image evidence',f=>{f.input.slots[7].imageEvidence.ncc=-.5;}],
  ['ambiguous patch',f=>{f.input.slots[7].imageEvidence.margin=0;}],
  ['native precedence',f=>{f.input.nativeSemanticIds.add(7);}],
  ['out of bounds base',f=>{f.input.slots[7].base={x:300,y:90};}],
]) test(`STGR abstains: ${label}`,async()=>{const f=fixture();mutate(f);const r=await run(f);assert.equal(r.proposals.length,0);});

test('STGR checks cancellation and reseed after awaiting inference',async()=>{
  for(const mode of ['stop','reseed']){
    const f=fixture(),controller=new AbortController();f.signal=controller.signal;let context=f.input.context;f.current=()=>context;
    const original=f.model.predict;f.model.predict=async(...args)=>{if(mode==='stop')controller.abort();else context={...context,generation:2};return original(...args);};
    const r=await run(f);assert.equal(r.status,'blocked');assert.deepEqual(r.proposals,[]);
  }
});
test('STGR rejects wrong output IDs and never accepts nonfinite residuals',async()=>{
  const f=fixture(),original=f.model.predict;
  f.model.predict=async()=>{const rows=await original();rows[7].semanticId=6;return rows;};
  assert.equal((await run(f)).status,'blocked');
  f.model.predict=async()=>{const rows=await original();rows[7].residual.x=Infinity;return rows;};
  assert.equal((await run(f)).proposals.length,0);
});
