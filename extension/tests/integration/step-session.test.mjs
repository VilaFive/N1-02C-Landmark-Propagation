import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,snapshot,origin,W,H} from './real-adapter-fixture.mjs';
import {bundle,bytes} from './approval-fixture.mjs';
import {LocalApprovalProvider,importReviewedSeed} from '../../../dist/extension/src/integration/approval.js';
import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
import {createStepTracker,createCopyTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {makeTexture} from '../../../research/tracking/synthetic-fixtures.mjs';
const tick=()=>new Promise(setImmediate);
async function until(fn){for(let i=0;i<500;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('session timed out');}
async function setup(method='m2',wrap=t=>t){
 const f=fixture(),b=bundle(f),e=await importReviewedSeed(bytes(b.manifest),b.normalized,b.permission),approvals=new LocalApprovalProvider({origin,entries:[e]});
 const texture=makeTexture(W,H),requests=[];let route='/tasks/3/jobs/7',allowed=true;
 const pixels=new CvatPixelReader(f.adapter,b.permission,{origin:()=>allowed?origin:'https://app.cvat.ai',path:()=>route,fetch:async u=>{requests.push(u);return new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}});},decode:async()=>texture.slice()});
 const tracker=wrap(await createStepTracker(method));
 const c=new StepControls(f.adapter,{pixels,approvals,tracker,method:method.toUpperCase(),originalFrames:{7:b.permission.jobs[7].originalFrames}});
 await until(()=>c.getState().canStart);
 return {...f,c,pixels,requests,tracker,approvals,route:p=>route=p,access:a=>allowed=a,dispose:()=>{c.dispose();pixels.dispose();f.adapter.dispose();}};
}
for(const method of ['m1','m2'])test('actual '+method+' StepTracker chains 3 frames, immutable lineage and native target overlay',async()=>{
 const f=await setup(method);f.c.start();await until(()=>f.c.getState().phase==='done');assert.equal(f.c.getState().progress.done,3);
 assert.equal(f.c.getState().canApply,false);assert.equal(f.adapter.getMetadata().currentCvatFrame,0);
 f.adapter.unavailable('Đang chuyển job/frame hoặc nạp annotation');f.adapter.update(origin,snapshot(3));await tick();
 const d=f.c.getDraft();assert(d);assert.equal(d.hops,3);assert.equal(d.parentOriginalFrame,102);assert.equal(d.humanSeed.originalFrame,100);assert.equal(d.configHash,f.tracker.configHash);
 assert.equal(d.faces[0].points.length,50);assert(d.faces[0].points.every(p=>p.visibility==='unknown'));
 assert(f.adapter.getState().proposals);assert.equal(f.adapter.getState().proposals.key.revision,f.adapter.getState().frame.key.revision);
 f.access(false);assert.equal(f.c.getDraft(),null);assert.equal(f.c.getState().phase,'blocked');f.dispose();
});
test('native read is not approval, missing tracker/approval deny Start and Apply',async()=>{
 const f=fixture(),c=new StepControls(f.adapter,{pixels:{accessReason:()=>null},approvals:new LocalApprovalProvider({origin,entries:[]}),tracker:await createStepTracker('m2'),method:'M2',originalFrames:{}});
 await tick();assert.equal(c.getState().canStart,false);assert.equal(c.getState().canApply,false);c.dispose();
});
test('Stop and reseed discard a late real tracker result without fabricating approval',async()=>{
 let release,entered;const held=new Promise(r=>release=r),seen=new Promise(r=>entered=r);
 const f=await setup('m2',t=>({...t,track:async(...args)=>{entered();await held;return t.track(...args);}}));
 f.c.start();await seen;f.c.stop();release();await tick();assert.equal(f.c.getState().phase,'needs-seed');assert.equal(f.c.getState().progress.done,0);assert.equal(f.c.getDraft(),null);
 await f.c.reseed();await until(()=>f.c.getState().canStart);f.c.start();await until(()=>f.c.getState().phase==='done');assert.equal(f.c.getState().progress.done,3);f.dispose();
});
test('seed correction invalidates all descendants; unchanged Undo can match original independent review again',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');
 const edited=snapshot();edited.skeletons[0].elements[0].points[0]+=0.25;f.adapter.update(origin,edited);await tick();await tick();
 assert.equal(f.c.getState().canStart,false);f.adapter.update(origin,snapshot(1));await tick();assert.equal(f.c.getDraft(),null);
 f.adapter.update(origin,snapshot());await until(()=>f.c.getState().canStart);f.dispose();
});
test('target native correction wins and downstream drafts cannot return after Undo',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');
 const edited=snapshot(1);edited.skeletons=snapshot().skeletons.map(s=>({...s,frame:1}));f.adapter.update(origin,edited);await tick();assert.equal(f.c.getDraft(),null);assert.equal(f.adapter.getState().proposals,undefined);
 f.adapter.update(origin,snapshot(2));await tick();assert.equal(f.c.getDraft(),null);f.adapter.update(origin,snapshot(1));await tick();assert.equal(f.c.getDraft(),null);f.dispose();
});
test('job change invalidates lineage and route mismatch denies cached access before dispatch',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(1));await tick();assert(f.c.getDraft());
 f.route('/tasks/3/jobs/8');assert.equal(f.c.getDraft(),null);assert.equal(f.c.getState().phase,'blocked');
 f.adapter.update(origin,{...snapshot(1),jobId:8});assert.equal(f.c.getDraft(),null);f.dispose();
});
test('returning from a completed target to unchanged approved root permits a new batch',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');
 f.adapter.update(origin,snapshot(1));await tick();assert(f.c.getDraft());
 f.adapter.update(origin,snapshot());await until(()=>f.c.getState().canStart);assert.equal(f.c.getState().phase,'ready');
 assert.equal(f.adapter.getState().proposals,undefined);f.c.start();await until(()=>f.c.getState().phase==='done');f.dispose();
});
test('M0 existing PairwiseTracker works for one seed pair; no draft-as-seed shim',async()=>{
 const f=fixture(),t=createCopyTracker(),rgba=new Uint8ClampedArray(W*H*4),seed=f.seed();
 const previous={key:seed.key,width:W,height:H,rgba},next={...previous,key:{...seed.key,frameIndex:1}};
 const result=await t.track({previous,next,seed},new AbortController().signal);assert.equal(result.status,'available');assert.equal(result.frame.faces[0].points.length,50);
 await assert.rejects(createStepTracker('m0'),/M1 or M2/);
});
