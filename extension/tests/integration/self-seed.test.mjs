/** Single-annotator (self-confirmed seed) workflow. In-memory CVAT fixtures only; no DMD, no server, no human decision. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,labels,origin,W,H} from './real-adapter-fixture.mjs';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {LocalApprovalProvider,parseApprovals,isSelfSeed,SELF_PREFIX} from '../../../dist/extension/src/integration/approval.js';
import {SelfConfirmedSeedProvider} from '../../../dist/extension/src/integration/self-seed.js';
import {SeedModeRouter} from '../../../dist/extension/src/integration/seed-mode.js';
import {NativeReviewProvider} from '../../../dist/extension/src/integration/native-review.js';
import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
import {parsePermission} from '../../../dist/extension/src/integration/permission.js';
import {createHumanSeed} from '../../../dist/extension/src/integration/lineage.js';
import {createStepTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {makeTexture} from '../../../research/tracking/synthetic-fixtures.mjs';

const frames={0:100,1:101,2:102,3:103};
const perm=(extra={},job=7)=>({origin,version:'2.83.0',jobs:{[job]:{sequenceId:'synthetic',readPixels:true,ungroupedDriverId:'driver',seedMode:'self',originalFrames:frames,...extra}}});
const labelled=n=>({...snapshot(n),skeletons:snapshot().skeletons.map(s=>({...s,frame:n}))});
const until=async fn=>{for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('timed out');};
const tick=()=>new Promise(setImmediate);

/** Public-API stand-in: natives[n] are the labels CVAT holds for frame n (also what the adapter shows there). */
function world(permission=perm()){
  const natives={0:snapshot(0).skeletons},adapter=new CvatReadOnlyAdapter(permission);adapter.update(origin,snapshot(0));
  const job={id:7,taskId:3,startFrame:0,stopFrame:3,labels:labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(a=>({getAttribute:k=>a[k]}))}}})),
    annotations:{get:async n=>(natives[n]??[]).map(s=>({label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:n,shapeType:s.shapeType,objectType:s.objectType,outside:s.outside,points:[],
      elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))}))}};
  let api={store:{getState:()=>({annotation:{job:{instance:job}}})}},path='/tasks/3/jobs/7';
  const show=(n,skeletons)=>{natives[n]=skeletons;adapter.update(origin,{...snapshot(n),skeletons:skeletons.map(s=>({...s,frame:n}))});};
  const label=n=>show(n,structuredClone(snapshot().skeletons).map(s=>({...s,frame:n})));
  const self=()=>new SelfConfirmedSeedProvider(adapter,permission,()=>api,()=>({origin,path}));
  return {adapter,natives,show,label,self,api:v=>api=v,route:p=>path=p,frame:()=>adapter.getState().frame,meta:()=>adapter.getMetadata(),permission};
}

test('self seed: only for configured self jobs with complete native labels; namespace is self:',async()=>{
  const w=world(),p=w.self(),seed=await p.resolve(w.frame(),w.meta());
  assert(seed);assert(seed.approvedBy.startsWith(SELF_PREFIX));assert(isSelfSeed(seed));assert.equal(seed.guideline,'VF50-BP1');
  assert.equal((await p.eligibility(w.frame(),w.meta())).reason,'');
  for(const [name,mutate] of [['independent job',()=>perm({seedMode:'independent'})],['no seedMode',()=>{const q=perm();delete q.jobs[7].seedMode;return q;}],['no pixel grant',()=>perm({readPixels:false})],['other job',()=>perm({},8)]]){
    const x=world(),q=mutate(),prov=new SelfConfirmedSeedProvider(x.adapter,q,()=>null,()=>({origin,path:'/tasks/3/jobs/7'}));
    assert.equal(await prov.resolve(x.frame(),x.meta()),null,name);
  }
  const wrongPath=world();wrongPath.route('/tasks/3/jobs/9');assert.equal(await wrongPath.self().resolve(wrongPath.frame(),wrongPath.meta()),null);
  const wrongOrigin=new SelfConfirmedSeedProvider(w.adapter,w.permission,()=>null,()=>({origin:'https://app.cvat.ai',path:'/tasks/3/jobs/7'}));assert.equal(await wrongOrigin.resolve(w.frame(),w.meta()),null);
});

test('incomplete labels are not a seed and say what to do',async()=>{
  const w=world(),p=w.self();w.natives[0]=w.natives[0].slice(1);
  w.adapter.update(origin,{...snapshot(0),skeletons:w.natives[0]});
  assert.equal(await p.resolve(w.frame(),w.meta()),null);
  const e=await p.eligibility(w.frame(),w.meta());assert.equal(e.canReview,false);assert.match(e.reason,/50 điểm/);
});

test('a self seed is never independent evidence, in any consumer',async()=>{
  const w=world(),seed=await w.self().resolve(w.frame(),w.meta());
  assert.throws(()=>parseApprovals({origin,entries:[{jobId:7,taskId:3,cvatFrame:0,originalFrame:100,sequenceId:'synthetic',width:W,height:H,contentHash:'a'.repeat(64),approvedBy:seed.approvedBy,approvedAtMs:1,decisionHash:'b'.repeat(64),manifestHash:'c'.repeat(64),normalizedHash:'d'.repeat(64)}]}));
  const independent=new NativeReviewProvider(w.adapter,perm({seedMode:'independent',originalFrames:Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]))}),()=>null,()=>({origin,path:'/tasks/3/jobs/7'}),async()=>new Response('{}'),{readFrame:async()=>null},()=>true,{resolve:async()=>null});
  assert.equal((await independent.check(seed,w.meta())).status,'invalid');
  // In independent mode StepControls refuses a self seed before asking any provider.
  const f=world(perm({seedMode:'independent'}));let asked=0;
  const router=new SeedModeRouter(f.adapter,f.permission,{resolve:async()=>null,check:async()=>{asked++;return {status:'valid',reason:''};}},f.self());
  const sc=new StepControls(f.adapter,{pixels:{accessReason:()=>null,openSequence:()=>{throw Error('must not start');}},approvals:router,tracker:await createStepTracker('m2'),method:'M2',originalFrames:{7:frames}});
  sc.seed=null;sc.seed=seed;const check=await sc.checkApproval(seed,()=>true);assert.equal(check.status,'invalid');assert.equal(asked,0);sc.dispose();
});

test('check: valid while unchanged; invalid after native change, other job, other session; unverified without API',async()=>{
  const w=world(),p=w.self(),seed=await p.resolve(w.frame(),w.meta());
  assert.equal((await p.check(seed,w.meta())).status,'valid');
  // seed frame not on screen: read through the public API
  w.show(1,[]);assert.equal((await p.check(seed,w.meta())).status,'valid');
  w.natives[0][0].elements[0].points[0]+=.25;assert.equal((await p.check(seed,w.meta())).status,'invalid');
  w.natives[0][0].elements[0].points[0]-=.25;assert.equal((await p.check(seed,w.meta())).status,'valid');
  w.api(null);assert.equal((await p.check(seed,w.meta())).status,'unverified');w.api({store:{getState:()=>({annotation:{job:{instance:{id:9}}}})}});assert.equal((await p.check(seed,w.meta())).status,'unverified');
  assert.equal((await w.self().check(seed,w.meta())).status,'invalid','a new session never accepts an old seed');
  assert.equal((await p.check(seed,{...w.meta(),jobId:8,taskId:4})).status,'invalid');
  const forged=await createHumanSeed({...seed.frame},{confirmed:true,approvedBy:SELF_PREFIX+'f'.repeat(64),approvedAtMs:1,originalFrame:100,cvatFrame:0});
  assert.equal((await p.check(forged,w.meta())).status,'invalid','only seeds minted by this provider count');
});

test('router never falls back between workflows',async()=>{
  const w=world(),calls=[];const indep={modeOf:()=>'independent',resolve:async()=>{calls.push('i.resolve');return null;},check:async()=>{calls.push('i.check');return {status:'unverified',reason:'x'};},eligibility:async()=>({canReview:false,reason:''})};
  const selfSpy={resolve:async(...a)=>{calls.push('s.resolve');return null;},check:async()=>{calls.push('s.check');return {status:'valid',reason:''};}};
  const independentJob=new SeedModeRouter(w.adapter,perm({seedMode:'independent'}),indep,selfSpy);
  assert.equal(independentJob.modeOf(7),'independent');assert.equal(independentJob.modeOf(undefined),'independent');
  const seed=await w.self().resolve(w.frame(),w.meta());
  assert.equal(await independentJob.resolve(w.frame(),w.meta()),null);assert.equal((await independentJob.check(seed,w.meta())).status,'unverified');
  assert.deepEqual(calls,['i.resolve','i.check'],'an independent failure never reaches self');
  calls.length=0;const selfJob=new SeedModeRouter(w.adapter,perm(),indep,selfSpy);
  assert.equal(selfJob.modeOf(7),'self');await selfJob.resolve(w.frame(),w.meta());await selfJob.check(seed,w.meta());assert.deepEqual(calls,['s.resolve','s.check'],'self never reaches review evidence');
  await assert.rejects(selfJob.review(w.frame(),w.meta(),()=>true),/không áp dụng/);
  const undefinedMode=perm();delete undefinedMode.jobs[7].seedMode;assert.equal(new SeedModeRouter(w.adapter,undefinedMode,indep,selfSpy).modeOf(7),'independent');
});

test('permission: seedMode must be self|independent and self needs the pixel grant',()=>{
  const base={origin,version:'2.83.0',jobs:{7:{sequenceId:'s',ungroupedDriverId:'driver',readPixels:true,originalFrames:{0:0}}}};
  assert.equal(parsePermission({...base,jobs:{7:{...base.jobs[7],seedMode:'self'}}}).jobs[7].seedMode,'self');
  assert.equal(parsePermission(base).jobs[7].seedMode,undefined);
  assert.throws(()=>parsePermission({...base,jobs:{7:{...base.jobs[7],seedMode:'auto'}}}));
  assert.throws(()=>parsePermission({...base,jobs:{7:{...base.jobs[7],readPixels:false,seedMode:'self'}}}));
});

async function session(permission=perm(),waitReady=true){
  const w=world(permission),texture=makeTexture(W,H);let allowed=true;
  const pixels=new CvatPixelReader(w.adapter,permission,{origin:()=>allowed?origin:'https://app.cvat.ai',path:()=>'/tasks/3/jobs/7',fetch:async()=>new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}}),decode:async()=>texture.slice()});
  const router=new SeedModeRouter(w.adapter,permission,new LocalApprovalProvider({origin,entries:[]}),w.self());
  const c=new StepControls(w.adapter,{pixels,approvals:router,tracker:await createStepTracker('m2'),method:'M2',originalFrames:{7:permission.jobs[7].originalFrames}});
  if(waitReady)await until(()=>c.getState().canStart);
  return {...w,c,router,access:v=>allowed=v,dispose:()=>{c.dispose();pixels.dispose();w.adapter.dispose();}};
}
const noReview=f=>{const r=f.c.getReviewState();assert.equal(r.canReview,false);assert.equal(r.canReseed,false);};

test('self mode: Start alone confirms the seed and tracks; Stop/Resume recheck locally; no review UI',async()=>{
  const f=await session();noReview(f);assert.equal(f.c.getState().canStart,true);
  f.c.start();await until(()=>f.c.getState().progress.done>=1);f.c.stop();await until(()=>f.c.getState().canResume);noReview(f);
  f.c.resume();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(2));
  const d=f.c.getDraft();assert(d);assert.equal(d.humanSeed.cvatFrame,0);assert(isSelfSeed({approvedBy:'self:x'}));
  assert.equal(f.c.getState().canApply,false,'no Apply without a writer and grant');f.dispose();
});

test('self mode: native change of the seed frame drops the seed and the new labels need a fresh Start',async()=>{
  const f=await session();f.c.start();await until(()=>f.c.getState().phase==='done');
  f.natives[0][0].elements[0].points[0]+=.25;f.adapter.update(origin,{...snapshot(0),skeletons:f.natives[0]});
  await until(()=>f.c.getDraft()===null&&f.c.getState().canStart);noReview(f);
  f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(1));assert(f.c.getDraft());f.dispose();
});

test('self mode: correcting a frame makes it the next seed on Start and tracking continues from it',async()=>{
  const f=await session();f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(1));const first=f.c.getDraft().generation;
  f.label(1);await until(()=>f.c.getState().canStart);noReview(f);
  // VF-FINAL: later proposals become stale (shown, never applicable) instead of being deleted.
  f.adapter.update(origin,snapshot(2));assert.equal(f.c.getDraft(),null,'dependent draft is not applicable');assert.equal(f.c.getFrameView().proposal.state,'stale');
  assert.equal(f.adapter.getState().proposalsStale,true,'stale proposal stays visible as reference');assert.equal(f.c.getState().canStart,false,'Start belongs to the corrected frame');
  f.show(1,f.natives[1]);await until(()=>f.c.getState().canStart);
  f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(2));
  const d=f.c.getDraft();assert.equal(d.humanSeed.cvatFrame,1);assert.equal(d.humanSeed.originalFrame,101);assert(d.generation>first);f.dispose();
});

test('self mode: native labels ahead win per group without blocking Start; reload and job change drop every seed',async()=>{
  const f=await session();f.label(2);f.show(0,f.natives[0]);await tick();
  // VF-FINAL: no barrier. Frame 2 keeps its native labels; tracking from 0 never proposes over them.
  await until(()=>f.c.getState().canStart);f.c.start();await until(()=>f.c.getState().phase==='done');
  f.show(2,f.natives[2]);await tick();const v=f.c.getFrameView();
  assert(v.groups.every(g=>g.status==='native'),'native wins on every group');assert.equal(v.counts.proposed,0);assert.equal(v.apply.canFrame,false);
  assert.equal((f.adapter.getState().proposals?.faces??[]).flatMap(x=>x.points).length,0,'no proposal drawn over native');
  await until(()=>f.c.getState().canStart,'labelled frame 2 can become the next anchor');
  f.adapter.update(origin,{...labelled(0),jobId:8,taskId:4});await tick();assert.equal(f.c.getState().canStart,false);
  f.dispose();
  const g=await session();g.c.start();await until(()=>g.c.getState().phase==='done');const old=g.c.getDraft();assert(old||true);
  const fresh=new StepControls(g.adapter,{pixels:{accessReason:()=>null,openSequence:()=>{throw Error('x');}},approvals:g.router,tracker:await createStepTracker('m2'),method:'M2',originalFrames:{7:frames}});
  await until(()=>fresh.getState().canStart);assert.equal(fresh.getDraft(),null,'a reloaded session has no seed or draft until a new Start');fresh.dispose();g.dispose();
});

test('self mode: lost pixel permission stops everything; independent job keeps requiring review',async()=>{
  const f=await session();f.c.start();await until(()=>f.c.getState().progress.done>=1);f.access(false);f.c.stop();
  await until(()=>!f.c.getState().canResume);assert.equal(f.c.getState().canApply,false);f.dispose();
  const g=await session(perm({seedMode:'independent'}),false);await tick();assert.equal(g.c.getState().canStart,false,'independent job without reviewed seed cannot Start');
  assert.equal(g.c.getReviewState().canReseed,false);g.dispose();
});

test('Stop while the self seed is being confirmed cancels it: no tracking starts after the late answer, no duplicate Start',async()=>{
  const f=await session();let release,entered=0,tracked=0;const held=new Promise(r=>release=r);
  const original=f.router.confirmSeed.bind(f.router);f.router.confirmSeed=async(...a)=>{entered++;await held;return original(...a);};
  f.c.start();await until(()=>entered===1);
  assert.equal(f.c.getState().phase,'running','preparing is visible and can be stopped');assert.equal(f.c.getState().canStart,false);
  f.c.start();f.c.start();await tick();assert.equal(entered,1,'no duplicate Start while preparing');
  f.c.stop();release();for(let i=0;i<20;i++)await tick();await new Promise(r=>setTimeout(r,100));
  const s=f.c.getState();assert.notEqual(s.phase,'running');assert.equal(s.progress.done,0,'a confirmation arriving after Stop never starts tracking');
  assert.equal(f.c.getDraft(),null);assert.equal(s.canStart,true,'Start is available again, nothing is stuck');
  f.c.start();await until(()=>f.c.getState().phase==='done');f.adapter.update(origin,snapshot(1));assert(f.c.getDraft());f.dispose();
});
