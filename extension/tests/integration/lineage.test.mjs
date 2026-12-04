/** Contract fixtures only: no LK, image inference, real approval or production tracker. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHumanSeed,contentHash,propagate,SessionDraftStore} from '../../../dist/extension/src/integration/lineage.js';
import {fixture,W,H} from './real-adapter-fixture.mjs';
import {deferred} from './session-fixture.mjs';
const approval={confirmed:true,approvedBy:'synthetic-human-confirmation',approvedAtMs:10,originalFrame:100,cvatFrame:0};
function response(i){return {status:'available',frame:{...structuredClone(i.reference),key:{...i.next.key},algorithm:'contract-fixture-v1',faces:i.reference.faces.map(f=>({...f,points:f.points.map(p=>({...p,position:p.position?{...p.position}:null,visibility:'unknown',state:p.position?'proposed':'lost'}))}))}};}
async function setup(count=4){
 const f=fixture(),seed=await createHumanSeed(f.seed(),approval),store=new SessionDraftStore(),generation=store.begin(seed),reads=[],inputs=[];
 const tracker={algorithm:'contract-fixture-v1',configHash:'synthetic-config-v1',track:async i=>{inputs.push(structuredClone(i));return response(i);}};
 const options={seed,tracker,method:'M0',generation,signal:new AbortController().signal,isCurrent:()=>store.generation===generation,
  frames:Array.from({length:count},(_,i)=>({cvatFrame:i,originalFrame:100+i})),
  readFrame:async n=>{reads.push(n);return {cvatFrame:n,originalFrame:100+n,pixels:{key:{...seed.frame.key,frameIndex:n},width:W,height:H,rgba:new Uint8ClampedArray(W*H*4)}};}};
 return {...f,seed,store,generation,reads,inputs,tracker,options};
}
async function collect(f){const drafts=[];for await(const draft of propagate(f.options)){drafts.push(draft);f.store.put(draft);}return drafts;}

test('resume starts from last committed draft pixels/states, preserving global hops and root generation',async()=>{
 const f=await setup(5),all=f.options.frames;f.options.frames=all.slice(0,3);await collect(f);const prefix=f.store.latest();assert.equal(prefix.hops,2);
 f.reads.length=0;f.inputs.length=0;f.options.frames=all;f.options.resumeFrom=prefix;const suffix=await collect(f);
 assert.deepEqual(f.reads,[2,3,4]);assert.deepEqual(suffix.map(d=>d.hops),[3,4]);assert(f.inputs[0].reference.faces[0].points.every(p=>p.state==='proposed'));
 assert.deepEqual(suffix[1].humanSeed,prefix.humanSeed);assert.equal(suffix[1].generation,prefix.generation);
 for(const patch of [{generation:prefix.generation+1},{algorithm:'other'},{configHash:'other'},{humanSeed:{...prefix.humanSeed,contentHash:'other'}}]){
  f.options.resumeFrom={...prefix,...patch};await assert.rejects(()=>collect(f),/Resume lineage/);
 }
});

test('multi-frame calls StepTracker with actual proposed references, same human lineage, one read per frame',async()=>{
 const f=await setup(),drafts=await collect(f);assert.equal(drafts.length,3);assert.deepEqual(f.reads,[0,1,2,3]);
 assert(f.inputs[0].reference.faces[0].points.every(p=>p.state==='seed'));
 for(const input of f.inputs.slice(1))assert(input.reference.faces[0].points.every(p=>p.state==='proposed'&&p.visibility==='unknown'));
 for(const [i,draft] of drafts.entries()){
  assert.deepEqual(draft.humanSeed,f.seed.ref);assert.equal(draft.parentOriginalFrame,100+i);assert.equal(draft.hops,i+1);
  assert.equal(draft.generation,f.generation);assert.equal(draft.algorithm,f.tracker.algorithm);assert.equal(draft.configHash,f.tracker.configHash);
  assert(draft.faces[0].points.every(p=>p.state==='proposed'&&p.visibility==='unknown'&&p.seedVisibility==='visible'));
  assert.throws(()=>draft.faces[0].points[0].position.x=9);assert.equal(f.store.show('synthetic',i+1,0).hops,i+1);
 }
 assert.equal(f.store.show('synthetic',1,7),null);assert.equal(f.store.show('other-sequence',1,0),null);
});
test('exact content hash ignores visit revision/order/state but detects subpixel coordinate and visibility changes',async()=>{
 const f=fixture(),seed=f.seed(),hash=await contentHash(seed),same=structuredClone(seed);same.key.revision='another-visit';same.faces[0].points.reverse();same.faces[0].points.forEach(p=>p.state='corrected');assert.equal(await contentHash(same),hash);
 same.faces[0].points[0].position.x+=1e-8;assert.notEqual(await contentHash(same),hash);
 const visibility=structuredClone(seed);visibility.faces[0].points[0].visibility='occluded';assert.notEqual(await contentHash(visibility),hash);
});
test('no human confirmation, pending or proposed states, invalid human coordinates cannot create HumanSeed',async()=>{
 const f=fixture();await assert.rejects(()=>createHumanSeed(f.seed(),{...approval,confirmed:false}),/xác nhận/);
 for(const state of ['review','proposed','lost']){const s=f.seed();s.faces[0].points[0].state=state;await assert.rejects(()=>createHumanSeed(s,approval),/draft không phải seed/);}
 const edge=f.seed(),original=structuredClone(edge);edge.faces[0].points[0].position.x=W;await assert.rejects(()=>createHumanSeed(edge,approval),/QC/);assert.equal(edge.faces[0].points[0].position.x,W);assert.notDeepEqual(edge,original);
 const corrected=f.seed();corrected.faces[0].points[0].state='corrected';assert.equal((await createHumanSeed(corrected,approval)).frame.faces[0].points[0].state,'corrected');
});
test('partial predicted edge loss is per point and absorbing; seed Outside stays separate, raw proposal remains intact',async()=>{
 const f=await setup(),frame=structuredClone(f.seed.frame);Object.assign(frame.faces[0].points[49],{position:null,visibility:'outside'});
 f.options.seed=await createHumanSeed(frame,approval);f.store.begin(f.options.seed);f.options.generation=f.store.generation;f.options.isCurrent=()=>true;
 // Update synthetic reader identity to this same content-approved seed.
 let step=0;f.tracker.track=async i=>{f.inputs.push(structuredClone(i));const r=response(i);if(!step++){r.frame.faces[0].points[0].position.x=W;r.frame.faces[0].points[1].position.y=0;}return r;};
 const drafts=[];for await(const d of propagate(f.options))drafts.push(d);
 for(const d of drafts){const [edge,zero]=d.faces[0].points,outside=d.faces[0].points[49];assert.equal(edge.state,'lost');assert.equal(edge.position,null);assert.equal(edge.visibility,'unknown');assert.equal(edge.reason,'edge');assert.equal(edge.lostAtOriginalFrame,101);assert.equal(zero.position.y,0);assert.equal(outside.reason,'seed-outside');assert.equal(outside.lostAtOriginalFrame,null);}
 assert.equal(drafts[0].originalPrediction.faces[0].points[0].position.x,W);
 assert.equal(f.inputs[1].reference.faces[0].points[0].state,'lost');assert.equal(f.inputs[1].reference.faces[0].points[0].position,null);
});
test('correction hides dependent drafts, reseed changes generation and late old drafts cannot reappear',async()=>{
 const f=await setup(),drafts=await collect(f);f.store.onFrameEdited(2);assert(f.store.show('synthetic',1,0));assert.equal(f.store.show('synthetic',2,0),null);assert.equal(f.store.show('synthetic',3,0),null);
 f.store.put(drafts[2]);assert.equal(f.store.show('synthetic',3,0),null);
 const revised=structuredClone(f.seed.frame);revised.key.revision='human-correction';revised.faces[0].points[0].position.x+=1;revised.faces[0].points[0].state='corrected';
 const reseed=await createHumanSeed(revised,approval);assert.notEqual(reseed.ref.contentHash,f.seed.ref.contentHash);assert(f.store.begin(reseed)>f.generation);f.store.put(drafts[0]);assert.equal(f.store.show('synthetic',1,0),null);
});
test('observed seed edit invalidates all dependent lineage and increments stale generation',async()=>{
 const f=await setup();await collect(f);f.store.onSeedFrameObserved('edited-human-content');assert(f.store.generation>f.generation);assert.equal(f.store.show('synthetic',1,0),null);
});
test('store checks semantic state/identity and compares root fields independent of object key order',async()=>{
 const f=await setup(),[draft]=await collect(f),reordered=structuredClone(draft);
 const r=draft.humanSeed;reordered.humanSeed={contentHash:r.contentHash,cvatFrame:r.cvatFrame,originalFrame:r.originalFrame,sequenceId:r.sequenceId};f.store.put(reordered);assert(f.store.show('synthetic',1,0));
 for(const corrupt of [d=>d.faces[0].points[0].state='seed',d=>d.faces[0].points[1].semanticId=0,d=>d.faces[0].points[0].position.x=W]){const bad=structuredClone(draft);corrupt(bad);assert.throws(()=>f.store.put(bad));}
});
for(const change of ['abort','reseed','algorithm','config'])test('late uncancellable step after '+change+' is never yielded/stored',async()=>{
 const f=await setup(),d=deferred(),started=deferred(),abort=new AbortController();let input;f.options.signal=abort.signal;f.tracker.track=async i=>{input=i;started.resolve();return d.promise;};
 const next=propagate(f.options).next();await Promise.race([started.promise,next.then(()=>{throw Error('Step finished before the deferred tracker started');})]);assert(input);
 if(change==='abort')abort.abort();else if(change==='reseed')f.store.begin(f.seed);else if(change==='algorithm')f.tracker.algorithm='changed';else f.tracker.configHash='changed';
 d.resolve(response(input));await assert.rejects(next,{name:'AbortError'});assert.equal(f.store.show('synthetic',1,0),null);
});
for(const invalid of ['gap','buffer','mapping','permission','identity','duplicate','reviewed','NaN'])test('structural/permission failure '+invalid+' rejects the full step instead of fabricating loss',async()=>{
 const f=await setup();
 if(invalid==='gap')f.options.frames[2].originalFrame++;
 else if(['buffer','mapping','permission'].includes(invalid)){
  const read=f.options.readFrame;f.options.readFrame=async n=>{if(invalid==='permission')throw Error('permission denied');const r=await read(n);if(invalid==='buffer')r.pixels.rgba=new Uint8ClampedArray(4);else r.originalFrame++;return r;};
 }else f.tracker.track=async i=>{const r=response(i),p=r.frame.faces[0].points;if(invalid==='identity')r.frame.faces[0].faceId='passenger';if(invalid==='duplicate')p[1].semanticId=0;if(invalid==='reviewed')p[0].state='seed';if(invalid==='NaN')p[0].position.x=NaN;return r;};
 await assert.rejects(()=>collect(f));assert.equal(f.store.show('synthetic',1,0),null);
});
