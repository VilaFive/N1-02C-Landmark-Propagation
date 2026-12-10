import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,snapshot,origin,W,H} from './real-adapter-fixture.mjs';
import {bundle,bytes} from './approval-fixture.mjs';
import {LocalApprovalProvider,importReviewedSeed} from '../../../dist/extension/src/integration/approval.js';
import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
import {createStepTracker,createCopyTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {makeTexture} from '../../../research/tracking/synthetic-fixtures.mjs';
import {contentHash,createHumanSeed} from '../../../dist/extension/src/integration/lineage.js';
const tick=()=>new Promise(setImmediate);
test('human review creates a candidate only; explicit reseed rechecks native hash and advances generation',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(3));const oldGeneration=f.c.getDraft().generation;
 let reviewedHash=null;const original=f.approvals.resolve.bind(f.approvals);
 f.approvals.eligibility=async()=>({canReview:true,reason:'declared fixture reviewer'});
 f.approvals.review=async frame=>{reviewedHash=await contentHash(frame);return 42;};
 f.approvals.resolve=async(frame,meta)=>meta.currentCvatFrame===1&&reviewedHash===await contentHash(frame)?createHumanSeed({...frame,faces:frame.faces.map(face=>({...face,points:face.points.map(p=>({...p,state:'seed'}))}))},{confirmed:true,approvedBy:'declared-independent-fixture',approvedAtMs:1,cvatFrame:1,originalFrame:101}):original(frame,meta);
 const native=snapshot(1);native.skeletons=snapshot().skeletons.map(s=>({...s,frame:1}));f.adapter.update(origin,native);await until(()=>f.c.getReviewState().canReview);const untouched=JSON.stringify(f.adapter.getState().frame.faces);
 await f.c.reviewCurrent();assert.equal(f.c.getReviewState().canReseed,true);assert.equal(f.c.getState().canStart,false);assert.equal(JSON.stringify(f.adapter.getState().frame.faces),untouched);
 await f.c.reseed();assert.equal(f.c.getState().canStart,true);f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(2));
 assert.equal(f.c.getDraft().humanSeed.cvatFrame,1);assert.equal(f.c.getDraft().humanSeed.originalFrame,101);assert(f.c.getDraft().generation>oldGeneration);
 native.skeletons[0].elements[0].points[0]+=.25;f.adapter.update(origin,native);await tick();assert.equal(f.c.getState().canStart,false);assert.equal(f.c.getReviewState().canReseed,false);f.dispose();
});
async function until(fn){for(let i=0;i<500;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('session timed out');}
async function setup(method='m2',wrap=t=>t,writer=undefined){
 const f=fixture(),b=bundle(f),e=await importReviewedSeed(bytes(b.manifest),b.normalized,b.permission),approvals=new LocalApprovalProvider({origin,entries:[e]});
 const texture=makeTexture(W,H),requests=[];let route='/tasks/3/jobs/7',allowed=true;
 const pixels=new CvatPixelReader(f.adapter,b.permission,{origin:()=>allowed?origin:'https://app.cvat.ai',path:()=>route,fetch:async u=>{requests.push(u);return new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}});},decode:async()=>texture.slice()});
 const tracker=wrap(await createStepTracker(method));
 const c=new StepControls(f.adapter,{pixels,approvals,tracker,method:method.toUpperCase(),writer,originalFrames:{7:b.permission.jobs[7].originalFrames}});
 await until(()=>c.getState().canStart);
 return {...f,c,pixels,requests,tracker,approvals,route:p=>route=p,access:a=>allowed=a,dispose:()=>{c.dispose();pixels.dispose();f.adapter.dispose();}};
}

test('Start and Resume recheck approval; Stop cancels a late authority check',{timeout:10000},async()=>{
 for(const mode of ['start','resume','stop']){
  let calls=0,release,releaseTracker,entered;
  const held=new Promise(r=>releaseTracker=r),seen=new Promise(r=>entered=r);
  const f=await setup('m2',t=>({...t,track:async(...args)=>{
   const step=++calls,result=await t.track(...args);
   // Keep the second result pending until Stop, regardless of tracker or observer speed.
   if(mode==='resume'&&step===2){entered();await held;}return result;
  }}));
  try{
   if(mode==='resume'){
    f.c.start();await seen;f.c.stop();assert.equal(f.c.getState().canResume,true);
    releaseTracker();await tick();await tick();
    assert.equal(f.c.getState().progress.done,1);assert.equal(f.c.getState().canResume,true);
   }
   const before=calls;f.approvals.validate=()=>new Promise(r=>release=r);
   if(mode==='resume')f.c.resume();else f.c.start();assert(release);assert.equal(f.c.getState().canStart,false);
   if(mode==='stop')f.c.stop();release(mode==='stop');await tick();await tick();
   assert.equal(calls,before);assert.equal(f.c.getState().canApply,false);
   if(mode!=='stop')assert.match(f.c.getState().reason,/review.*thu hồi/);else assert.equal(f.c.getState().canStart,true);
  }finally{f.c.stop();release?.(false);releaseTracker();f.dispose();await tick();}
 }
});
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
test('target native correction wins per group and stale downstream drafts cannot return after Undo',async()=>{
 const f=await setup();f.c.start();await until(()=>f.c.getState().phase==='done');
 f.adapter.update(origin,snapshot(1));await tick();
 const edited=snapshot(1);edited.skeletons=snapshot().skeletons.map(s=>({...s,frame:1}));f.adapter.update(origin,edited);await tick();
 assert((f.adapter.getState().proposals?.faces??[]).every(x=>x.points.length===0),'no proposal drawn over native groups');assert(f.c.getFrameView().groups.every(g=>g.status==='native'));
 f.adapter.update(origin,snapshot(2));await tick();assert.equal(f.c.getDraft(),null);assert.equal(f.c.getFrameView().proposal.state,'stale');
 f.adapter.update(origin,snapshot(1));await tick();f.adapter.update(origin,snapshot(2));await tick();assert.equal(f.c.getDraft(),null,'Undo does not revive stale drafts');f.dispose();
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
test('view target during real tracking, Stop/Resume retain cursor/root/config/generation without replaying seed',async()=>{
 let release,entered,calls=0;const held=new Promise(r=>release=r),seen=new Promise(r=>entered=r),references=[];
 const f=await setup('m2',t=>({...t,track:async(i,s)=>{references.push(structuredClone(i.reference));if(++calls===2){entered();await held;}return t.track(i,s);}}));
 f.c.start();await seen;assert.equal(f.c.getState().progress.done,1);
 f.adapter.unavailable('Đang chuyển job/frame hoặc nạp annotation');assert.equal(f.c.getState().phase,'running');
 f.adapter.update(origin,snapshot(1));assert.equal(f.c.getState().phase,'running');assert(f.adapter.getState().proposals);
 const prefix=f.c.getDraft();f.c.stop();assert.equal(f.c.getState().progress.done,1);assert.equal(f.c.getState().canResume,true);
 release();await tick();assert.equal(f.c.getState().progress.done,1);assert.equal(f.c.getDraft(),prefix);
 const at=f.requests.length;f.c.resume();await until(()=>f.c.getState().phase==='done');assert.equal(f.c.getState().progress.done,3);
 assert.deepEqual(f.requests.slice(at).map(u=>Number(new URL(u).searchParams.get('number'))),[1,2,3]);
 f.adapter.update(origin,snapshot(3));const last=f.c.getDraft();assert.equal(last.generation,prefix.generation);assert.equal(last.configHash,prefix.configHash);assert.deepEqual(last.humanSeed,prefix.humanSeed);assert.equal(last.hops,3);
 assert(references[2].faces[0].points.every(p=>p.state==='proposed'||p.state==='lost'));assert.match(f.c.getFrameView().proposal.loss,/Mất dấu/);f.dispose();
});
test('native correction while tracking cancels work and prevents Resume across edited target',async()=>{
 let release,entered;const held=new Promise(r=>release=r),seen=new Promise(r=>entered=r);
 const f=await setup('m2',t=>({...t,track:async(...args)=>{entered();await held;return t.track(...args);}}));
 f.c.start();await seen;f.adapter.update(origin,snapshot(1));const native=snapshot(1);native.skeletons=snapshot().skeletons.map(s=>({...s,frame:1}));f.adapter.update(origin,native);
 assert.notEqual(f.c.getState().phase,'running');assert.equal(f.c.getState().canResume,false);assert.equal(f.c.getState().canApply,false);assert.match(f.c.getState().reason,/frame 1 vừa được chỉnh/);
 release();await tick();assert.equal(f.c.getState().progress.done,0);f.dispose();
});


test('authority states: unverified keeps seed/drafts for an explicit retry; invalid and revoked clear the session',async()=>{
 for(const status of ['unverified','invalid','revoked']){
  const f=await setup();let invalidated=0;f.approvals.invalidate=()=>invalidated++;
  f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(2));const draft=f.c.getDraft();assert(draft);
  f.adapter.update(origin,snapshot());await until(()=>f.c.getState().canStart);
  f.approvals.check=async()=>({status,reason:'declared '+status});f.c.start();await until(()=>f.c.getState().phase!=='running');
  if(status==='unverified'){
   assert.match(f.c.getState().reason,/Chưa xác minh được bằng chứng review \(declared unverified\).*(Bắt đầu|Xác nhận frame & tiếp tục) lại/);assert.equal(f.c.getState().canStart,true);
   f.adapter.update(origin,snapshot(2));assert.equal(f.c.getDraft(),draft,'unverified never discards drafts');
   f.approvals.check=async()=>({status:'valid',reason:''});f.adapter.update(origin,snapshot());await until(()=>f.c.getState().canStart);f.c.start();await until(()=>f.c.getState().phase==='done');
   assert.doesNotMatch(f.c.getState().reason,/Chưa xác minh/);
  }else{
   assert.match(f.c.getState().reason,/thu hồi/);assert.equal(f.c.getState().canStart,false);
   f.adapter.update(origin,snapshot(2));assert.equal(f.c.getDraft(),null,'no applicable proposal from an invalid/revoked seed');
  }
  assert.equal(invalidated,0,'session never turns a check answer into a new revocation');f.dispose();
 }
});
test('late authority answer after Stop neither runs, clears nor revokes',async()=>{
 const f=await setup();let release,invalidated=0;f.approvals.invalidate=()=>invalidated++;
 f.approvals.check=()=>new Promise(r=>release=r);f.c.start();f.c.stop();release({status:'invalid',reason:'late'});await tick();await tick();
 assert.equal(invalidated,0);assert.equal(f.c.getState().canStart,true);assert.equal(f.c.getState().progress.done,0);f.dispose();
});
test('after reseed, viewing an earlier labelled frame keeps the lineage; an observed edit there only invalidates that frame proof',async()=>{
 const f=await setup();const invalidated=[];f.approvals.invalidate=n=>invalidated.push(n);
 let reviewedHash=null;const original=f.approvals.resolve.bind(f.approvals);
 f.approvals.eligibility=async()=>({canReview:true,reason:'declared fixture reviewer'});f.approvals.review=async frame=>{reviewedHash=await contentHash(frame);return 42;};
 f.approvals.resolve=async(frame,meta)=>meta.currentCvatFrame===1&&reviewedHash===await contentHash(frame)?createHumanSeed({...frame,faces:frame.faces.map(face=>({...face,points:face.points.map(p=>({...p,state:'seed'}))}))},{confirmed:true,approvedBy:'declared-independent-fixture',approvedAtMs:1,cvatFrame:1,originalFrame:101}):original(frame,meta);
 const native=snapshot(1);native.skeletons=snapshot().skeletons.map(s=>({...s,frame:1}));f.adapter.update(origin,native);await until(()=>f.c.getReviewState().canReview);
 await f.c.reviewCurrent();await f.c.reseed();assert.equal(f.c.getState().canStart,true);f.c.start();await until(()=>f.c.getState().phase==='done');invalidated.length=0;
 f.adapter.update(origin,snapshot(2));const draft=f.c.getDraft();assert(draft);assert.equal(draft.humanSeed.cvatFrame,1);
 f.adapter.update(origin,snapshot());await tick();f.adapter.update(origin,snapshot(2));
 assert.equal(f.c.getDraft(),draft,'viewing an earlier saved frame is not a correction');assert.deepEqual(invalidated,[]);assert.doesNotMatch(f.c.getState().reason,/nhãn native/);
 const edited=snapshot();edited.skeletons[0].elements[0].points[0]+=.25;f.adapter.update(origin,snapshot());f.adapter.update(origin,edited);await tick();
 assert.deepEqual(invalidated,[0],'an observed edit before the seed invalidates only that frame proof');
 f.adapter.update(origin,snapshot(2));assert.equal(f.c.getDraft(),draft,'lineage after the seed is untouched');f.dispose();
});
test('viewing pre-existing target labels: native wins per group without revoking proofs; an observed edit revokes',async()=>{
 const f=await setup();const invalidated=[];f.approvals.invalidate=n=>invalidated.push(n);f.c.start();await until(()=>f.c.getState().phase==='done');
 const labelled=snapshot(2);labelled.skeletons=snapshot().skeletons.map(s=>({...s,frame:2}));f.adapter.update(origin,labelled);await tick();
 assert(f.c.getFrameView().groups.every(g=>g.status==='native'));assert.equal(f.c.getFrameView().apply.canFrame,false);assert.deepEqual(invalidated,[],'first view of saved labels is not an edit');
 f.adapter.update(origin,snapshot(3));await tick();assert(f.c.getDraft(),'saved labels ahead never invalidate later proposals');
 f.adapter.update(origin,snapshot(3));f.adapter.update(origin,labelled);await tick();assert.deepEqual(invalidated,[],'revisiting the same revision is not an edit');
 const edited=structuredClone(labelled);edited.skeletons[0].elements[0].points[0]+=.25;f.adapter.update(origin,edited);await tick();assert.deepEqual(invalidated,[2]);f.dispose();
});
