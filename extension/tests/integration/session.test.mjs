import test from 'node:test';
import assert from 'node:assert/strict';
import {IntegrationControls} from '../../../dist/extension/src/integration/session.js';
import {fixture,deferred,tick} from './session-fixture.mjs';
function setup(){
 const f=fixture();let called=0,input,signal;
 const dependencies={pixels:{reason:()=>null,readPair:async()=>f.pair()},tracker:{algorithm:'contract-fixture',track:async(i,s)=>{called++;input=i;signal=s;return f.response();}},reviewedSeed:f.seed(),simulated:true};
 const controls=new IntegrationControls(f.adapter,dependencies);
 return {...f,dependencies,controls,calls:()=>called,input:()=>input,signal:()=>signal};
}
test('pending native annotations, absent algorithm and absent pixel permission never start',async()=>{
 const f=fixture(),pixel={reason:()=> 'permission missing',readPair:()=>{throw Error('must not read');}};
 const absent=new IntegrationControls(f.adapter,{pixels:pixel,tracker:null});assert.equal(absent.getState().phase,'blocked');absent.start();absent.dispose();
 const c=new IntegrationControls(f.adapter,{pixels:{...pixel,reason:()=>null},tracker:{algorithm:'fixture',track:()=>{throw Error('must not call');}},reviewedSeed:f.adapter.getState().frame});assert.equal(c.getState().phase,'no-seed');c.start();await tick();assert.equal(c.getDraft(),null);c.dispose();
 const denied=setup();denied.dependencies.pixels.reason=()=> 'permission missing';assert.equal(denied.controls.getState().canStart,false);denied.controls.start();await tick();assert.equal(denied.calls(),0);denied.controls.dispose();
});
test('one approved pair uses unchanged PairwiseTracker, original buffers and immutable lineage/draft',async()=>{
 const f=setup();assert.equal(f.controls.getState().canStart,true);f.controls.start();f.controls.start();await tick();
 assert.equal(f.calls(),1);assert.equal(f.controls.getState().phase,'done');assert.equal(f.controls.getState().canApply,false);
 const draft=f.controls.getDraft();assert.equal(draft.frame.key.frameIndex,1);assert.equal(draft.humanSeedKey.frameIndex,0);assert.equal(draft.algorithm,'contract-fixture');
 assert.equal(f.input().previous.rgba.length,64*12*4);assert(f.input().seed.faces[0].points.every(p=>p.state==='seed'));assert(f.adapter.getState().frame.faces[0].points.every(p=>p.state==='review'));
 assert.throws(()=>draft.frame.faces[0].points[0].position.x=9);f.controls.dispose();assert.equal(f.listeners.size,0);
});
for(const action of ['stop','frame','job','edit','permission','dispose'])test('late tracker result after '+action+' is discarded',async()=>{
 const f=setup(),d=deferred();let signal;f.dependencies.tracker.track=async(i,s)=>{signal=s;return d.promise;};
 f.controls.start();await tick();const result=f.response();
 if(action==='stop')f.controls.stop();else if(action==='dispose')f.controls.dispose();else if(action==='permission')f.set({status:'unavailable',reason:'revoked'});else{const s=structuredClone(f.adapter.getState());s.frame.key.revision='b';if(action==='frame')s.frame.key.frameIndex=1;f.set(s,{...f.adapter.getMetadata(),jobId:action==='job'?8:7});}
 assert(signal.aborted);d.resolve(result);await tick();assert.equal(f.controls.getDraft(),null);assert.equal(f.controls.getState().canApply,false);f.controls.dispose();
});
test('stop before pixels return never calls tracker; resume starts a fresh generation',async()=>{
 const f=setup(),d=deferred();f.dependencies.pixels.readPair=()=>d.promise;f.controls.start();f.controls.stop();d.resolve(f.pair());await tick();assert.equal(f.calls(),0);assert.equal(f.controls.getState().canResume,true);
 f.dependencies.pixels.readPair=async()=>f.pair();f.controls.resume();await tick();assert.equal(f.controls.getState().phase,'done');assert.equal(f.calls(),1);f.controls.dispose();
});
test('edit invalidates seed and proposals; reseed must match corrected revision and coordinates',async()=>{
 const f=setup();f.controls.start();await tick();const old=f.seed(),s=structuredClone(f.adapter.getState());s.frame.key.revision='corrected';s.frame.faces[0].points[0].position.x=2;f.set(s);
 assert.equal(f.controls.getDraft(),null);assert.equal(f.controls.getState().canResume,false);assert.throws(()=>f.controls.reseed(old));
 const pending=structuredClone(s.frame);assert.throws(()=>f.controls.reseed(pending));f.controls.reseed(f.seed());assert.equal(f.controls.getState().canStart,true);
 f.controls.start();await tick();assert.equal(f.controls.getDraft().humanSeedKey.revision,'corrected');assert.equal(f.controls.getDraft().frame.faces[0].points[0].position.x,2);f.controls.dispose();
});
test('reseed during an uncancellable tracker discards its old completion',async()=>{
 const f=setup(),d=deferred();f.dependencies.tracker.track=()=>d.promise;f.controls.start();await tick();const response=f.response();f.controls.reseed(f.seed());d.resolve(response);await tick();assert.equal(f.controls.getDraft(),null);assert.equal(f.controls.getState().phase,'ready');f.controls.dispose();
});
test('viewport changes keep running work and its seed valid',async()=>{
 const f=setup(),d=deferred();f.dependencies.tracker.track=()=>d.promise;f.controls.start();await tick();f.set({...f.adapter.getState(),viewport:{a:2,b:0,c:0,d:2,e:10,f:20}});d.resolve(f.response());await tick();assert.equal(f.controls.getState().phase,'done');f.controls.dispose();
});
for(const [name,mutate] of [['wrong target',r=>r.frame.key.frameIndex=2],['wrong revision',r=>r.frame.key.revision='other'],['wrong identity',r=>r.frame.faces[0].faceId='passenger'],['duplicate ID',r=>r.frame.faces[0].points[1].semanticId=0],['fake reviewed',r=>r.frame.faces[0].points[0].state='seed'],['NaN',r=>r.frame.faces[0].points[0].position.x=NaN],['lost with coords',r=>r.frame.faces[0].points[0].state='lost'],['wrong dimensions',r=>r.frame.width=1]])test('reject invalid tracker result: '+name,async()=>{
 const f=setup();f.dependencies.tracker.track=async()=>{const r=f.response();mutate(r);return r;};f.controls.start();await tick();assert.equal(f.controls.getDraft(),null);assert.equal(f.controls.getState().phase,'needs-seed');f.controls.dispose();
});
test('partial loss remains null/unknown and is never inferred as human occluded visibility',async()=>{
 const f=setup();f.dependencies.tracker.track=async()=>{const r=f.response();Object.assign(r.frame.faces[0].points[0],{state:'lost',position:null,visibility:'unknown'});return r;};f.controls.start();await tick();const lost=f.controls.getDraft().frame.faces[0].points[0];assert.equal(lost.position,null);assert.equal(lost.visibility,'unknown');assert.equal(f.adapter.getState().frame.faces[0].points[0].visibility,'visible');f.controls.dispose();
});
test('pixel pair with a skipped target never reaches tracker',async()=>{const f=setup();f.dependencies.pixels.readPair=async()=>{const p=f.pair();p.next.key.frameIndex=2;return p;};f.controls.start();await tick();assert.equal(f.calls(),0);assert.equal(f.controls.getDraft(),null);f.controls.dispose();});
test('tracker cannot infer Occluded from tracking failure',async()=>{const f=setup();f.dependencies.tracker.track=async()=>{const r=f.response();r.frame.faces[0].points[0].visibility='occluded';return r;};f.controls.start();await tick();assert.equal(f.controls.getDraft(),null);assert.match(f.controls.getState().reason,/visibility/);f.controls.dispose();});
test('pixel pair with stale target revision or ordinary array is rejected',async()=>{for(const corrupt of [p=>p.next.key.revision='stale',p=>p.previous.rgba=Array(64*12*4).fill(0)]){const f=setup();f.dependencies.pixels.readPair=async()=>{const p=f.pair();corrupt(p);return p;};f.controls.start();await tick();assert.equal(f.calls(),0);f.controls.dispose();}});
test('cached result is hidden immediately when access fails before an adapter dispatch',async()=>{
 const f=setup();f.controls.start();await tick();assert(f.controls.getDraft());
 f.dependencies.pixels.reason=()=> 'route/permission revoked';assert.equal(f.controls.getDraft(),null);assert.equal(f.controls.getState().phase,'blocked');assert.equal(f.controls.getState().canApply,false);f.controls.dispose();
});
