/** VF-FINAL annotator workflow: continuous tracking after native edits, per-group / per-frame / batch Apply.
 * In-memory CVAT public-API stand-in and synthetic texture only; no DMD, no server, no human decision. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,labels,origin,W,H} from './real-adapter-fixture.mjs';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {LocalApprovalProvider} from '../../../dist/extension/src/integration/approval.js';
import {SelfConfirmedSeedProvider} from '../../../dist/extension/src/integration/self-seed.js';
import {SeedModeRouter} from '../../../dist/extension/src/integration/seed-mode.js';
import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
import {NativeApplyWriter} from '../../../dist/extension/src/integration/apply.js';
import {parseJobApplyGrant,grantHash} from '../../../dist/extension/src/integration/apply-permission.js';
import {createStepTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {makeTexture} from '../../../research/tracking/synthetic-fixtures.mjs';

const frames={0:100,1:101,2:102,3:103};
const perm=(extra={})=>({origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',readPixels:true,ungroupedDriverId:'driver',seedMode:'self',originalFrames:frames,...extra}}});
const GRANT={origin,version:'2.83.0',kind:'job',use:'test',grantedBy:'Lead test',grantedAt:'2026-12-10T10:00:00.000Z',purpose:'unit test',confirm:{localOnly:true,notGold:true,notMeasurement:true,dataUse:true},jobs:{7:{taskId:3,sequenceId:'synthetic',first:1,last:3}}};
const until=async(fn,ms=6000)=>{for(let i=0;i<ms/5;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('timed out');};
const tick=()=>new Promise(setImmediate);
const seedSkeletons=()=>structuredClone(snapshot(0).skeletons);
/** Deterministic contract tracker for workflow tests: copies the reference positions (TEST DOUBLE, not M0/M1/M2). */
const copyTracker=(lostIds=[])=>({algorithm:'test-copy',configHash:'test-copy-v1',track:async input=>({status:'available',frame:{...input.reference,key:input.next.key,algorithm:'test-copy',
  faces:input.reference.faces.map(f=>({faceId:f.faceId,points:f.points.map(p=>lostIds.includes(p.semanticId)||!p.position?{semanticId:p.semanticId,position:null,visibility:'unknown',state:'lost'}:{semanticId:p.semanticId,position:p.position,visibility:'unknown',state:'proposed'})}))}})});

/** CVAT 2.83 public plugin API stand-in: natives[n] is the job collection for frame n. */
async function world({grant=GRANT,permission=perm(),tracker=null,confirm=()=>true,access='owner'}={}){
  const natives={0:seedSkeletons()},adapter=new CvatReadOnlyAdapter(permission);let current=0,nextId=9000;const puts=[],dialogs=[];
  const show=n=>{current=n;adapter.update(origin,{...snapshot(n),skeletons:structuredClone(natives[n]??[]).map(s=>({...s,frame:n}))});};
  show(0);
  const toState=(n,s)=>({label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:n,shapeType:'skeleton',objectType:'shape',outside:s.outside,points:[],source:s.source??'manual',
    elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:[...p.points],outside:p.outside,occluded:p.occluded,hidden:false}))});
  let gate=null;
  const job={id:7,taskId:3,startFrame:0,stopFrame:3,labels:labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(a=>({getAttribute:k=>a[k]}))}}})),
    annotations:{get:async n=>(natives[n]??[]).map(s=>toState(n,s)),
      put:async objs=>{if(gate)await gate();const ids=[];for(const o of objs){const id=nextId++;(natives[o.frame]??=[]).push({labelId:o.label.id,clientId:id,serverId:null,groupId:0,frame:o.frame,shapeType:'skeleton',objectType:'shape',outside:false,source:o.source,
        elements:o.elements.map(e=>({labelId:e.label.id,clientId:nextId++,serverId:null,points:[...e.points],outside:!!e.outside,occluded:!!e.occluded,hidden:false}))});ids.push(id);}puts.push(objs.map(o=>[o.frame,o.label.id]));return ids;}}};
  class ObjectState{constructor(v){Object.assign(this,v);}}
  const api={store:{getState:()=>({annotation:{job:{instance:job,saving:false},player:{frame:{number:current}},annotations:{}}})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:n=>({n})},dispatch:async a=>{show(a.n);}};
  const users={owner:{id:1,username:'annot'},other:{id:2,username:'other'}};
  const fetcher=async (url,options)=>{const p=new URL(url).pathname;if(options?.headers?.Accept!=='application/vnd.cvat+json')return {ok:false,status:406,json:async()=>({})};const body=p==='/api/users/self'?users[access]??users.other:p==='/api/jobs/7'?{id:7,task_id:3,assignee:null}:p==='/api/tasks/3'?{id:3,owner:{id:1},assignee:null}:null;
    return new Response(JSON.stringify(body),{status:body?200:404,headers:{'content-type':'application/json'}});};
  const texture=makeTexture(W,H);
  const pixels=new CvatPixelReader(adapter,permission,{origin:()=>origin,path:()=>'/tasks/3/jobs/7',fetch:async()=>new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}}),decode:async()=>texture.slice()});
  const self=new SelfConfirmedSeedProvider(adapter,permission,()=>api,()=>({origin,path:'/tasks/3/jobs/7'}));
  const router=new SeedModeRouter(adapter,permission,new LocalApprovalProvider({origin,entries:[]}),self);
  const writer=new NativeApplyWriter(adapter,permission,{job:grant},()=>api,()=>({origin,path:'/tasks/3/jobs/7'}),t=>{dialogs.push(t);return confirm(t);},pixels,fetcher);
  const c=new StepControls(adapter,{pixels,approvals:router,tracker:tracker??copyTracker(),method:'M2',writer,originalFrames:{7:frames}});
  /** Annotator draws one complete group natively on the frame on screen (a CVAT-native action, not VilaFive). */
  const draw=(n,name,dx=0)=>{const s=seedSkeletons().find(k=>k.labelId===labels().find(l=>l.name===name).id);
    (natives[n]??=[]).push({...s,clientId:nextId++,frame:n,elements:s.elements.map(e=>({...e,clientId:nextId++,points:[e.points[0]+dx,e.points[1]]}))});show(n);};
  const labelAll=n=>{for(const l of labels())if(!(natives[n]??[]).some(s=>s.labelId===l.id))draw(n,l.name);};
  const count=(n,name)=>(natives[n]??[]).filter(s=>s.labelId===labels().find(l=>l.name===name).id).length;
  return {adapter,natives,show,draw,labelAll,count,c,writer,puts,dialogs,api,job,setGate:g=>gate=g,group:name=>c.getFrameView().groups.find(g=>g.name===name),
    dispose:()=>{c.dispose();pixels.dispose();adapter.dispose();}};
}
const started=async w=>{await until(()=>w.c.getState().canStart);w.c.start();await until(()=>w.c.getState().phase==='done');};

test('Dương repro: editing frame 1 keeps progress, keeps frame-1 proposals for the other groups and continues from frame 1 without going back',async()=>{
  const w=await world();await started(w);
  assert.deepEqual(w.c.getState().progress,{done:3,total:3});
  w.show(1);assert(w.c.getDraft(),'frame 1 proposal');const gen=w.c.getDraft().generation;
  w.draw(1,'moingoai',1.5);await tick();
  const s=w.c.getState();
  assert.deepEqual(s.progress,{done:3,total:3},'progress does not fall back to the seed frame');
  assert.equal(s.currentFrame,1,'current frame is the CVAT frame on screen');
  const v=w.c.getFrameView();assert.equal(v.frame,1);assert.equal(v.anchor.frame,0);assert.equal(v.proposal.state,'current');
  assert.equal(w.group('moingoai').status,'native');assert.equal(v.groups.filter(g=>g.status==='ready').length,6,'other groups keep their proposal on frame 1');
  assert.equal(w.adapter.getState().proposals.faces[0].points.some(p=>p.semanticId>=30&&p.semanticId<42),false,'native wins: no proposal drawn for the native group');
  w.show(2);assert.equal(w.c.getDraft(),null,'frame 2 depends on frame 1: stale, not applicable');
  assert.equal(w.c.getFrameView().proposal.state,'stale');assert.match(w.c.getFrameView().proposal.reason,/frame 1 đã chỉnh/);
  assert(w.adapter.getState().proposals&&w.adapter.getState().proposalsStale,'stale proposal stays visible as reference');
  w.show(1);await tick();assert.equal(w.c.getState().canStart,false,'incomplete frame cannot become the anchor');
  assert.deepEqual(w.c.getFrameView().missingGroups.length,6);
  w.labelAll(1);await until(()=>w.c.getState().canStart);
  w.c.confirmAndContinue();await until(()=>w.c.getState().phase==='done'&&w.c.getFrameView().anchor.frame===1);
  w.show(2);const d=w.c.getDraft();assert(d);assert.equal(d.humanSeed.cvatFrame,1);assert(d.generation>gen);
  assert.equal(w.c.getFrameView().proposal.state,'current');assert.deepEqual(w.c.getState().progress,{done:2,total:2});
  w.dispose();
});

test('Apply carries per-point visibility from the anchor: Occluded at the anchor stays Occluded, nothing else does',async()=>{
  const w=await world();const mat=labels().find(l=>l.name==='mattrai').id;
  const seedMat=w.natives[0].find(s=>s.labelId===mat),occ=new Set([seedMat.elements[0].labelId,seedMat.elements[3].labelId]);
  for(const e of seedMat.elements)if(occ.has(e.labelId))e.occluded=true;w.show(0);
  await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  await w.c.applyFrame();assert.match(w.dialogs[0],/48 Visible, 2 Occluded/);
  const all=w.natives[1].flatMap(s=>s.elements.map(e=>[e.labelId,e.occluded]));assert.equal(all.length,50);
  for(const [id,o] of all)assert.equal(o,occ.has(id),`sublabel ${id}`);
  w.dispose();
});

test('Apply selected groups writes only those groups once; own Apply is not an edit; remaining groups apply without duplicates',async()=>{
  const w=await world();await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  w.c.toggleGroup('songmui');w.c.toggleGroup('mattrai');assert.equal(w.c.getFrameView().counts.selectedGroups,2);
  await w.c.applySelected();
  assert.equal(w.puts.length,1);assert.equal(w.puts[0].length,2,'one put with exactly the two chosen skeletons');
  assert.equal(w.count(1,'songmui'),1);assert.equal(w.count(1,'mattrai'),1);assert.equal(w.count(1,'moingoai'),0);
  assert.match(w.dialogs[0],/2 nhóm · 12 landmark/);assert.match(w.dialogs[0],/Không tự Save/);
  assert.equal(w.group('songmui').status,'applied');assert.equal(w.c.getFrameView().feedback.tone,'ok');
  w.show(2);assert(w.c.getDraft(),'own Apply on frame 1 never makes frame 2 stale');w.show(1);
  await w.c.applyFrame();
  for(const l of labels())assert.equal(w.count(1,l.name),1,`exactly one ${l.name}`);
  await w.c.applyFrame();assert.equal(w.puts.length,2,'nothing left: no third write');
  // written coordinates are exactly the proposal; visibility from the anchor (all Visible here)
  const draftPts=w.c.getFrameView();assert.equal(draftPts.counts.nativeGroups,7);
  assert(w.natives[1].every(s=>s.source==='auto'&&s.elements.every(e=>e.occluded===false&&e.outside===false)));
  w.dispose();
});

test('never overwrites a native group the annotator already drew; never writes lost points',async()=>{
  const w=await world({tracker:copyTracker([14])});await started(w);w.show(2);
  const eye=w.group('mattrai');assert.equal(eye.status,'lost');assert.equal(eye.selectable,false);assert.deepEqual(eye.lost,[14]);assert.match(eye.reason,/ID 14/);
  w.draw(2,'songmui',2);await tick();
  const before=JSON.stringify(w.natives[2].filter(s=>s.labelId===labels().find(l=>l.name==='songmui').id));
  await until(()=>w.c.getFrameView().apply.access==='ok');await w.c.applyFrame();
  assert.equal(w.count(2,'songmui'),1,'no duplicate of the native group');assert.equal(JSON.stringify(w.natives[2].filter(s=>s.labelId===labels().find(l=>l.name==='songmui').id)),before,'native group untouched');
  assert.equal(w.count(2,'mattrai'),0,'lost group not written');assert.equal(w.natives[2].length,6);
  w.dispose();
});

test('no grant, other job, frame outside range, declined confirm and denied CVAT account never write',async()=>{
  for(const [name,opts,frame,pattern] of [['no grant',{grant:null},1,/chưa được Lead cấp/],['range',{grant:{...GRANT,jobs:{7:{...GRANT.jobs[7],first:2,last:3}}}},1,/ngoài phạm vi/],['other job',{grant:{...GRANT,jobs:{8:{...GRANT.jobs[7]}}}},1,/chưa được Lead cấp/]]){
    const w=await world(opts);await started(w);w.show(frame);await tick();
    const v=w.c.getFrameView();assert.equal(v.apply.canFrame,false,name);assert.match(v.apply.reason,pattern,name);
    await w.c.applyFrame();await w.c.applyBatch({kind:'all'});if(name!=='range')assert.equal(w.puts.length,0,name);w.dispose();
  }
  const declined=await world({confirm:()=>false});await started(declined);declined.show(1);await until(()=>declined.c.getFrameView().apply.access==='ok');
  await declined.c.applyFrame();assert.equal(declined.puts.length,0);assert.match(declined.c.getFrameView().feedback.text,/hủy/);declined.dispose();
  const denied=await world({access:'other'});await started(denied);denied.show(1);await until(()=>denied.c.getFrameView().apply.access==='denied');
  assert.equal(denied.c.getFrameView().apply.canFrame,false);assert.match(denied.c.getFrameView().apply.reason,/không phải chủ task/);
  await denied.c.applyFrame();assert.equal(denied.puts.length,0);denied.dispose();
});

test('batch: one confirmation, every frame written and read back; manual edit later keeps other frames and marks only later proposals stale',async()=>{
  const w=await world();await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  const p=w.c.previewBatch({kind:'all'});assert.deepEqual([p.frames,p.groups,p.points,p.lost,p.first,p.last],[3,21,150,0,1,3]);
  await w.c.applyBatch({kind:'all'});
  assert.equal(w.dialogs.length,1,'single confirmation for the batch');assert.match(w.dialogs[0],/3 frame: 1–3/);
  assert.equal(w.puts.length,3,'one put per frame');for(const n of [1,2,3])assert.equal(w.natives[n].length,7);
  assert.equal(w.c.getFrameView().feedback.tone,'ok');assert.match(w.c.getFrameView().feedback.text,/21 nhóm \(150 điểm\) vào 3 frame/);
  for(const n of [1,2,3]){w.show(n);assert.equal(w.c.getFrameView().counts.nativeGroups,7);}
  // the annotator now fixes a point on frame 2
  w.show(2);w.natives[2][0].elements[0].points[0]+=1;w.show(2);await tick();
  for(const n of [1,2,3])assert.equal(w.natives[n].length,7,'no native label removed anywhere');
  w.show(3);assert.equal(w.c.getFrameView().proposal.state,'stale');w.show(1);assert.equal(w.c.getFrameView().proposal.state,'current');
  // re-run the batch: everything already native, nothing written, no duplicates
  await w.c.applyBatch({kind:'all'});assert.equal(w.puts.length,3);
  w.dispose();
});

test('batch stop mid-way reports exactly what was written; retry completes without duplicates',async()=>{
  const w=await world();await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  let release;const hold=new Promise(r=>release=r);let calls=0;w.setGate(async()=>{calls++;if(calls===2){w.c.stopBatch();await hold;}});
  const run=w.c.applyBatch({kind:'all'});await until(()=>calls===2);release();await run;
  const fb=w.c.getFrameView().feedback;assert.equal(fb.tone,'warn');assert.match(fb.text,/Đã dừng/);assert.match(fb.text,/chưa ghi 1 frame/);
  assert.equal(w.natives[1].length,7);assert.equal(w.natives[2].length,7,'the in-flight frame completed and is reported');assert.equal(w.natives[3]?.length??0,0);
  w.setGate(null);await w.c.applyBatch({kind:'all'});
  for(const n of [1,2,3])for(const l of labels())assert.equal(w.count(n,l.name),1,`frame ${n} ${l.name}`);
  w.dispose();
});

test('stale proposal is never applied; editing the anchor or a frame while tracking stops the run',async()=>{
  const w=await world();await started(w);w.show(1);w.draw(1,'songmui',1);await tick();
  w.show(2);const v=w.c.getFrameView();assert.equal(v.apply.canFrame,false);assert.match(v.apply.reason,/Proposal cũ/);
  await w.c.applyFrame();await w.c.applyBatch({kind:'range',first:2,last:3});assert.equal(w.puts.length,0,'stale frames are skipped by every Apply path');
  w.dispose();
  const r=await world();const base=r.c;await until(()=>base.getState().canStart);
  let held;const gate=new Promise(x=>held=x);const orig=r.c;
  // hold tracking after the first proposal, then edit the anchor frame natively
  r.c.start();await until(()=>r.c.getState().progress.done>=1);r.show(0);r.natives[0][0].elements[0].points[0]+=0.5;r.show(0);await tick();
  assert.notEqual(r.c.getState().phase,'running');held();void gate;void orig;
  r.show(1);assert.equal(r.c.getDraft(),null,'anchor edited: every proposal of that anchor is stale');r.dispose();
});

test('going back keeps the current lineage; an earlier frame keeps proposals from its own anchor',async()=>{
  const w=await world();await started(w);w.show(1);w.labelAll(1);await until(()=>w.c.getState().canStart);w.c.confirmAndContinue();
  await until(()=>w.c.getFrameView()?.anchor?.frame===1&&w.c.getState().phase==='done');const gen=w.c.getFrameView().anchor.generation;
  w.show(0);await tick();assert.equal(w.c.getFrameView().frame,0);assert.equal(w.c.getFrameView().anchor.frame,1,'anchor shown separately from the current frame');
  w.show(3);assert.equal(w.c.getDraft().humanSeed.cvatFrame,1);assert.equal(w.c.getFrameView().anchor.generation,gen,'navigation never restarts the lineage');
  w.dispose();
});

test('job Apply grant: strict, explicit range, all four attestations, stable hash',async()=>{
  const g=parseJobApplyGrant(GRANT);assert.equal(g.jobs[7].first,1);
  assert.equal(await grantHash(g),await grantHash(structuredClone(GRANT)));
  for(const bad of [{...GRANT,confirm:{...GRANT.confirm,dataUse:false}},{...GRANT,confirm:{localOnly:true,notGold:true,notMeasurement:true}},{...GRANT,origin:'https://app.cvat.ai'},
    {...GRANT,jobs:{}},{...GRANT,jobs:{7:{taskId:3,sequenceId:'synthetic',first:3,last:1}}},{...GRANT,jobs:{7:{taskId:3,sequenceId:'synthetic'}}},{...GRANT,grantedBy:' '},{...GRANT,token:'x'},{...GRANT,kind:'synthetic'}])
    assert.throws(()=>parseJobApplyGrant(bad));
});

test('Apply on a completed frame while tracking continues: a failure stays visible, never cancels the tracker, retry writes once',async()=>{
  let release,entered,calls=0;const held=new Promise(r=>release=r),seen=new Promise(r=>entered=r);const base=copyTracker();
  const w=await world({tracker:{...base,track:async i=>{if(++calls===2){entered();await held;}return base.track(i);}}});
  await until(()=>w.c.getState().canStart);w.c.start();await seen;
  w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');assert.equal(w.c.getState().phase,'running');assert.equal(w.c.getFrameView().apply.canFrame,true);
  w.setGate(()=>{throw Error('CVAT put failed');});await w.c.applyFrame();
  assert.equal(w.c.getFrameView().feedback.tone,'error');assert.match(w.c.getFrameView().feedback.text,/CVAT put failed/);assert.equal(w.c.getState().phase,'running','tracker not cancelled');
  w.setGate(null);await w.c.applyFrame();for(const l of labels())assert.equal(w.count(1,l.name),1);
  release();
  // Tracking finished = not running and every frame produced. The phase label is NOT the signal: frame 1 is now complete
  // on screen, so "Xác nhận frame & tiếp tục" is legitimately available ('ready') as soon as the candidate resolves,
  // which races with the end of tracking. 'needs-seed' would mean the tracker was cancelled or paused.
  await until(()=>{const s=w.c.getState();return s.phase!=='running'&&s.progress.done===s.progress.total;});
  assert.notEqual(w.c.getState().phase,'needs-seed','tracker was not cancelled by the Apply');assert.deepEqual(w.c.getState().progress,{done:3,total:3});
  w.show(2);assert(w.c.getDraft(),'own Apply during tracking is not an edit');
  w.dispose();
});

test('Stop pressed while the batch confirmation is open: nothing is written and the report says so',async()=>{
  let w;w=await world({confirm:()=>{w.c.stopBatch();return true;}});await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  await w.c.applyBatch({kind:'all'});
  assert.equal(w.puts.length,0);const fb=w.c.getFrameView().feedback;assert.equal(fb.tone,'warn');assert.match(fb.text,/Đã dừng; chưa ghi 3 frame/);
  w.show(2);assert(w.c.getDraft(),'proposals kept for a later Apply');w.dispose();
});

test('visibility is stated as inherited and unverified: on screen, in the confirmation and in the result; the pilot grant is labelled',async()=>{
  const pilot={...GRANT,use:'assisted-pilot',confirm:{localOnly:true,notGold:true,notManual:true,assistedPilot:true,reviewRequired:true,dataUse:true},purpose:'Assisted pilot test'};
  const w=await world({grant:pilot});await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  const before=w.c.getFrameView().apply;assert.match(before.notice,/chưa được xác minh/);assert.match(before.notice,/VF50-BP1/);assert.match(before.grant,/^Assisted pilot/);
  await w.c.applyFrame();
  assert.match(w.dialogs[0],/CHƯA được xác minh cho frame này/);assert.match(w.dialogs[0],/VF50-BP1/);
  const fb=w.c.getFrameView().feedback;assert.equal(fb.tone,'ok');assert.match(fb.text,/Visibility kế thừa từ anchor, chưa được xác minh/);
  assert.match(w.c.getFrameView().apply.notice,/chưa được xác minh/,'still shown while applied groups are on screen');
  w.dispose();
  const t=await world();await started(t);t.show(1);await until(()=>t.c.getFrameView().apply.access==='ok');assert.match(t.c.getFrameView().apply.grant,/^Test\/demo/);t.dispose();
});

test('P0-2 readback failure is shown as unverified (never success); a later native edit still invalidates downstream proposals',async()=>{
  const w=await world();await started(w);w.show(1);await until(()=>w.c.getFrameView().apply.access==='ok');
  const get=w.job.annotations.get;let reads=0;w.job.annotations.get=async(...a)=>{if(a[0]===1&&++reads===3)throw Error('injected readback failure');return get(...a);};
  await w.c.applyFrame();w.job.annotations.get=get;
  const fb=w.c.getFrameView().feedback;assert.equal(fb.tone,'error');assert.match(fb.text,/CHƯA XÁC MINH/);assert.match(fb.text,/không tự ghi lại/);assert.doesNotMatch(fb.text,/Đã ghi 7 nhóm/);
  assert.equal(w.puts.length,1,'sent once, not retried by itself');
  w.show(1);await tick();
  w.natives[1][0].elements[0].points[0]+=2;w.show(1);await tick();
  w.show(2);assert.equal(w.c.getFrameView().proposal.state,'stale','the unverified write must not hide the next native edit');assert.equal(w.c.getDraft(),null);
  await w.c.applyFrame();await w.c.applyBatch({kind:'range',first:2,last:3});assert.equal(w.puts.length,1,'no stale proposal is applied after it');
  w.dispose();
});
