/** NativeApplyWriter (VF-FINAL) safety: replaces the SyntheticApplyWriter suites (apply / claude-apply-regression /
 * claude-e2e-regression). In-memory CVAT public-API stand-in; synthetic fixture pixels only; no server, no DMD. */
import test from 'node:test';import assert from 'node:assert/strict';
import {snapshot,origin,labels} from './real-adapter-fixture.mjs';
import {bundle} from './approval-fixture.mjs';
import {createHumanSeed} from '../../../dist/extension/src/integration/lineage.js';
import {NativeApplyWriter} from '../../../dist/extension/src/integration/apply.js';
import {parseApplyGrant,parseJobApplyGrant,grantHash} from '../../../dist/extension/src/integration/apply-permission.js';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {FIXTURE_ID,FIXTURE_WIDTH,FIXTURE_HEIGHT,fixtureRgba} from '../../../dist/extension/src/integration/synthetic-fixture.js';

const SYN={origin,version:'2.83.0',kind:'synthetic',jobs:{7:{taskId:3,sequenceId:'synthetic',frames:[1,2,3],fixture:FIXTURE_ID}}};
const JOB={origin,version:'2.83.0',kind:'job',use:'test',grantedBy:'Lead test',grantedAt:'2026-12-10T10:00:00.000Z',purpose:'unit test',confirm:{localOnly:true,notGold:true,notMeasurement:true,dataUse:true},jobs:{7:{taskId:3,sequenceId:'synthetic',first:1,last:7}}};
const fixtureSnapshot=(frame=0)=>({...snapshot(frame),width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,stopFrame:7,frameNumbers:[0,1,2,3,4,5,6,7]});
const toState=s=>({label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:s.frame,shapeType:'skeleton',objectType:'shape',outside:s.outside,hidden:false,occluded:false,points:[],source:'manual',
  elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:[...p.points],outside:p.outside,occluded:p.occluded,hidden:false}))});
const nativeLabels=()=>labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(a=>({getAttribute:k=>a[k]}))}}}));

async function setup({grants={synthetic:SYN},occluded=[],lost=[],shift=null,taskName=null}={}){
  const permission=bundle().permission;permission.jobs[7].originalFrames=Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]));
  const seedSnap=fixtureSnapshot(0);for(const s of seedSnap.skeletons)for(const p of s.elements)if(occluded.includes(p.labelId-100))p.occluded=true;
  const adapter=new CvatReadOnlyAdapter(permission);adapter.update(origin,seedSnap);
  const source=structuredClone(adapter.getState().frame);source.faces.forEach(f=>f.points.forEach(p=>p.state='seed'));
  const seed=await createHumanSeed(source,{confirmed:true,approvedBy:'synthetic-fixture-only',approvedAtMs:1,cvatFrame:0,originalFrame:0});
  const draft={humanSeed:seed.ref,target:{sequenceId:'synthetic',cvatFrame:1,originalFrame:1,contentHash:'fixture-target'},hops:1,parentOriginalFrame:0,generation:1,method:'M0',algorithm:'fixture-only',configHash:'fixture',
    faces:seed.frame.faces.map(f=>({...f,points:f.points.map(p=>lost.includes(p.semanticId)?{...p,position:null,state:'lost',visibility:'unknown',seedVisibility:p.visibility,reason:null,lostAtOriginalFrame:1}
      :{...p,position:p.position?{x:p.position.x+(shift?.[p.semanticId]??0),y:p.position.y}:null,state:'proposed',visibility:'unknown',seedVisibility:p.visibility,reason:null,lostAtOriginalFrame:null})}))};
  const raw=new Map([[0,seedSnap.skeletons.map(toState)],[1,[]]]),gets=[],puts=[],actions=[],saves=[];let serial=5000,hook=()=>{},putHook=null,confirmed=true,route={origin,path:'/tasks/3/jobs/7'};
  class ObjectState{constructor(v){Object.assign(this,v);this.clientID=null;this.serverID=null;this.group={id:0};this.hidden=false;this.elements=v.elements??[];}}
  const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:nativeLabels(),
    annotations:{get:async(n,all,filters)=>{gets.push([n,all,filters]);hook(n,gets.filter(g=>g[0]===n).length);return [...(raw.get(n)??[])];},
      put:async states=>{puts.push(states);for(const s of states){s.clientID=serial++;for(const p of s.elements)p.clientID=serial++;}
        const kept=putHook?putHook(states):states;for(const s of kept)raw.set(s.frame,[...(raw.get(s.frame)??[]),s]);return states.map(s=>s.clientID);},
      save:async()=>{saves.push(1);throw Error('Save must never be called by VilaFive');}}};
  const a={job:{instance:job,fetching:false,saving:false},player:{frame:{number:1,fetching:false}},annotations:{initialized:true,states:[],filters:[],history:{undo:[],redo:[]}}};
  const api={store:{getState:()=>({annotation:a})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:(...args)=>{actions.push(args);return {publicRefresh:true};}},dispatch:async()=>{}};
  adapter.update(origin,fixtureSnapshot(1));
  const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}})};
  const fetcher=taskName===null?undefined:async(url,o)=>{const p=new URL(url).pathname;if(o?.headers?.Accept!=='application/vnd.cvat+json')return {ok:false,status:406,json:async()=>({})};
    const body=p==='/api/users/self'?{id:1,username:'annot'}:p==='/api/jobs/7'?{id:7,task_id:3,assignee:null}:p==='/api/tasks/3'?{id:3,name:taskName,owner:{id:1},assignee:null}:null;return {ok:!!body,status:body?200:404,json:async()=>body};};
  const dialogs=[],writer=new NativeApplyWriter(adapter,permission,grants,()=>api,()=>route,t=>{dialogs.push(t);return confirmed;},pixels,fetcher);
  const names=adapter.getMetadata().taxonomy.map(t=>t.name);
  let current=true;
  const write=(groups=names,extra={})=>writer.write([{seed,draft,groups}],{summary:'Apply test',isCurrent:()=>current,revalidate:async()=>true,...extra});
  return {adapter,writer,write,seed,draft,raw,gets,puts,actions,saves,dialogs,pixels,names,a,
    hook:fn=>hook=fn,putHook:fn=>putHook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
}
const elements=f=>f.puts.flat().flatMap(s=>s.elements);

test('synthetic fixture: seven new skeletons in one put, 50 points, source auto, one public refresh of the frame on screen, never Save',async()=>{
  const f=await setup();const r=await f.write();
  assert.equal(f.puts.length,1);assert.equal(f.puts[0].length,7);assert.equal(elements(f).length,50);
  assert(f.puts[0].every(s=>s.source==='auto'&&s.frame===1&&!s.outside&&s.elements.every(p=>!p.outside&&!p.occluded&&p.source==='auto')));
  assert.deepEqual(r.written,[{frame:1,groups:f.names,points:50}]);assert.equal(r.failed,null);
  assert.deepEqual(f.actions,[[1,false,undefined,true]]);assert.equal(f.saves.length,0);assert.equal(f.dialogs.length,1);
  assert(f.gets.every(g=>g[1]===true&&g[2].length===0),'reads the full unfiltered collection');
  const again=await f.write();assert.equal(f.puts.length,1,'native exists: no second put, no duplicate');
  assert.equal(again.skipped.length,7);assert(again.skipped.every(s=>/native/.test(s.reason)));
});
test('synthetic grant needs generator evidence; online origin, real sequence, unordered frames and extra keys are rejected',()=>{
  assert.deepEqual(parseApplyGrant(SYN),SYN);const unproved=structuredClone(SYN);delete unproved.jobs[7].fixture;assert.throws(()=>parseApplyGrant(unproved),/synthetic/);
  for(const v of [null,{},{...SYN,origin:'https://app.cvat.ai'},{...SYN,kind:'real'},{...SYN,jobs:{7:{...SYN.jobs[7],sequenceId:'S01'}}},{...SYN,jobs:{7:{...SYN.jobs[7],frames:[2,1]}}},{...SYN,extra:true}])assert.throws(()=>parseApplyGrant(v));
});
test('synthetic: a renamed non-fixture image cannot pass the original-pixel proof; nothing is written',async()=>{
  const f=await setup();f.pixels.readFrame=async n=>{const rgba=fixtureRgba(n);rgba[100]^=1;return {cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba}};};
  await assert.rejects(f.write(),/Pixel không khớp/);assert.equal(f.puts.length,0);assert.equal(f.dialogs.length,0);
});
test('no grant, declined confirmation or another route never reach put',async()=>{
  const none=await setup({grants:{}});await assert.rejects(none.write(),/chưa được Lead cấp quyền Apply/);assert.equal(none.gets.length,0);assert.equal(none.puts.length,0);
  const no=await setup({grants:{job:JOB}});no.confirm(false);const r=await no.write();assert.equal(r.cancelled,true);assert.equal(no.puts.length,0);
  const other=await setup({grants:{job:JOB}});other.route({origin,path:'/tasks/3/jobs/8'});await assert.rejects(other.write(),/không khớp job/);assert.equal(other.puts.length,0);
});
test('job grant (non-synthetic): frame outside the Lead range is refused before any read',async()=>{
  const g=structuredClone(JOB);g.jobs[7].first=2;const f=await setup({grants:{job:g}});
  await assert.rejects(f.write(),/Frame 1 nằm ngoài phạm vi/);assert.equal(f.gets.length,0);assert.equal(f.puts.length,0);
});
test('anchor native changed while the confirmation was open: stop before put',async()=>{
  const f=await setup({grants:{job:JOB}});f.writer=f.writer;
  const orig=f.raw.get(0);f.hook((n,k)=>{if(n===0&&k===2){const moved=structuredClone(orig);moved[0].elements[0].points[0]+=1;f.raw.set(0,moved);}});
  const r=await f.write();assert.match(r.failed.reason,/Anchor frame 0 đã đổi/);assert.equal(f.puts.length,0);assert.deepEqual(r.written,[]);
});
test('target gained a native group between reads: no put, no duplicate',async()=>{
  const f=await setup({grants:{job:JOB}});const intruder=toState({...fixtureSnapshot(0).skeletons[0],frame:1,clientId:777});
  f.hook((n,k)=>{if(n===1&&k===2)f.raw.set(1,[intruder]);});
  const r=await f.write();assert.match(r.failed.reason,/vừa thay đổi/);assert.equal(f.puts.length,0);assert.equal(f.raw.get(1).length,1);
});
test('concurrent duplicate calls: exactly one reaches put',async()=>{
  const f=await setup({grants:{job:JOB}});const [a,b]=await Promise.allSettled([f.write(),f.write()]);
  assert.equal(f.puts.length,1);assert.equal(f.raw.get(1).length,7);
  assert.equal([a,b].filter(x=>x.status==='rejected'&&/Đang Apply/.test(x.reason.message)).length,1);
});
test('readback that does not show exactly the written skeletons is a failure, never reported as written',async()=>{
  const f=await setup({grants:{job:JOB}});f.putHook(states=>states.slice(1));
  const r=await f.write();assert.match(r.failed.reason,/Readback frame 1/);assert.deepEqual(r.written,[]);assert.equal(f.saves.length,0);
});
test('wrong lineage or a stale proposal fails closed',async()=>{
  const f=await setup({grants:{job:JOB}});f.draft.humanSeed={...f.draft.humanSeed,contentHash:'other'};await assert.rejects(f.write(),/Lineage/);assert.equal(f.puts.length,0);
  const s=await setup({grants:{job:JOB}});s.stale();const r=await s.write();assert.equal(s.puts.length,0);assert.equal(r.skipped.length,7);assert(r.skipped.every(x=>x.reason==='Proposal đã cũ'));
});
test('lost points never become coordinates: their group is skipped and reported, the rest is written',async()=>{
  const f=await setup({grants:{job:JOB},lost:[3]});const r=await f.write();
  assert.equal(f.puts[0].length,6);assert.equal(elements(f).length,45);assert(elements(f).every(p=>Number.isFinite(p.points[0])&&Number.isFinite(p.points[1])));
  assert.deepEqual(r.skipped.map(s=>s.group),['longmaytrai']);assert.match(r.skipped[0].reason,/ID 3: lost/);
});
test('a proposal outside the image is never written',async()=>{
  const f=await setup({grants:{job:JOB},shift:{20:10000}});const r=await f.write();
  assert.equal(f.puts[0].length,6);assert.match(r.skipped[0].reason,/ngoài biên/);
});
test('Occluded at the anchor is written Occluded; the confirmation states the exact counts',async()=>{
  const f=await setup({grants:{job:JOB},occluded:[6,31]});await f.write(undefined,{summary:'Visibility theo anchor: 48 Visible, 2 Occluded'});
  assert.equal(elements(f).filter(p=>p.occluded).length,2);assert.match(f.dialogs[0],/48 Visible, 2 Occluded/);
});
test('own write events: begin carries the pre-write signature, done the verified one; failure is announced',async()=>{
  const f=await setup({grants:{job:JOB}});const ev=[];f.writer.subscribe(e=>ev.push(e));await f.write();
  assert.deepEqual(ev.map(e=>e.phase),['begin','done']);assert.notEqual(ev[0].signature,ev[1].signature);
  assert.equal(f.writer.provenanceOf(7,1).anchorFrame,0);assert.equal(Object.keys(f.writer.provenanceOf(7,1).groups).length,7);
  const g=await setup({grants:{job:JOB}});const ge=[];g.writer.subscribe(e=>ge.push(e));g.putHook(()=>{throw Error('CVAT put failed');});
  const r=await g.write();assert.match(r.failed.reason,/CVAT put failed/);assert.deepEqual(ge.map(e=>e.phase),['begin','failed']);
});

const PILOT_CONFIRM={localOnly:true,notGold:true,notManual:true,assistedPilot:true,reviewRequired:true,dataUse:true};
const PILOT={...JOB,use:'assisted-pilot',confirm:PILOT_CONFIRM,purpose:'Assisted pilot, task Assisted đã duyệt'};
test('grant use: each use needs exactly its own attestations; test and pilot confirmations are not interchangeable',async()=>{
  const p=parseJobApplyGrant(PILOT);assert.equal(p.use,'assisted-pilot');assert.deepEqual(Object.keys(p.confirm).sort(),Object.keys(PILOT_CONFIRM).sort());
  assert.equal(parseJobApplyGrant(JOB).use,'test');
  for(const bad of [{...PILOT,confirm:JOB.confirm},{...JOB,confirm:PILOT_CONFIRM},{...PILOT,confirm:{...PILOT_CONFIRM,notManual:false}},{...PILOT,confirm:{...PILOT_CONFIRM,reviewRequired:undefined}},
    {...PILOT,use:'pilot'},{...PILOT,use:undefined},(({use,...rest})=>rest)(PILOT),{...PILOT,confirm:{...PILOT_CONFIRM,extra:true}}])assert.throws(()=>parseJobApplyGrant(bad),/không hợp lệ/);
  assert.notEqual(await grantHash(parseJobApplyGrant(PILOT)),await grantHash(parseJobApplyGrant({...PILOT,use:'test',confirm:JOB.confirm})),'the hash covers the use');
});
test('grant never covers Manual, gold, QC or R02 sequences',()=>{
  for(const name of ['gold','R02','r02-eval','S01_QC','manual','pilot-Manual','QC'])for(const g of [PILOT,JOB])assert.throws(()=>parseJobApplyGrant({...g,jobs:{7:{...g.jobs[7],sequenceId:name}}}),/không hợp lệ/,name);
  for(const ok of ['S01','assisted-S01','synthetic','dmd_S02'])assert.doesNotThrow(()=>parseJobApplyGrant({...PILOT,jobs:{7:{...PILOT.jobs[7],sequenceId:ok}}}),ok);
});
test('assisted pilot grant writes exactly like a test grant, and the view says which use it is',async()=>{
  const f=await setup({grants:{job:PILOT},taskName:'Pilot Assisted - Duong'});const g=f.writer.grantFor(7);assert.equal(g.kind,'job');assert.equal(g.use,'assisted-pilot');
  const r=await f.write();assert.equal(r.failed,null);assert.equal(f.puts.length,1);assert.equal(f.puts[0].length,7);assert.equal(f.saves.length,0);
});
test('a task or job named Manual/gold/QC/R02 is refused at write time even with a valid grant; nothing is read or written',async()=>{
  for(const name of ['Pilot Manual - Duong','R02 gold','S01 QC batch','manual_arm']){
    const f=await setup({grants:{job:PILOT},taskName:name});await assert.rejects(f.write(),/Manual\/gold\/QC\/R02/,name);
    assert.equal(f.puts.length,0,name);assert.equal(f.gets.length,0,name);assert.equal(f.writer.writeAccess(7).status,'denied');
  }
});
test('the pilot grant template is deliberately not loadable until the Lead fills it in and ticks each attestation',async()=>{
  const {readFile}=await import('node:fs/promises');
  const t=JSON.parse(await readFile(new URL('../../../docs/samples/vilafive-apply.assisted-pilot.template.json',import.meta.url),'utf8'));
  assert.equal(t.use,'assisted-pilot');assert(Object.values(t.confirm).every(v=>v===false),'no attestation is pre-ticked');assert.throws(()=>parseJobApplyGrant(t),/không hợp lệ/);
  const filled=structuredClone(t);filled.confirm=Object.fromEntries(Object.keys(t.confirm).map(k=>[k,true]));assert.throws(()=>parseJobApplyGrant(filled),/không hợp lệ/,'placeholders alone still fail');
  filled.grantedBy='Lead';filled.grantedAt='2026-12-11T09:00:00.000Z';filled.purpose='x';filled.jobs={7:{taskId:3,sequenceId:'S01',first:1,last:5}};assert.equal(parseJobApplyGrant(filled).use,'assisted-pilot');
});

/* ---- H2: nothing may change between the last read and put; every exit after "begin" is announced; unverified is not success ---- */
test('P0-1 proposal that turns stale during the final read is never put',async()=>{
  const f=await setup({grants:{job:JOB}});const ev=[];f.writer.subscribe(e=>ev.push(e.phase));f.hook((n,k)=>{if(n===1&&k===2)f.stale();});
  const r=await f.write();assert.equal(f.puts.length,0);assert.deepEqual(r.written,[]);assert.match(r.failed.reason,/Proposal đã cũ/);assert.deepEqual(ev,[],'nothing was started, so nothing to end');assert.deepEqual(r.unverified,[]);
});
test('P0-1 anchor edited during the final read is never put (anchor and target are read in the same turn)',async()=>{
  const f=await setup({grants:{job:JOB}});f.hook((n,k)=>{if(n===1&&k===2){const seed=structuredClone(f.raw.get(0));seed[0].elements[0].points[0]+=1;f.raw.set(0,seed);}});
  const r=await f.write();assert.equal(f.puts.length,0);assert.match(r.failed.reason,/Anchor frame 0 đã đổi/);
});
test('P0-1 target that gained a group during the final read is never duplicated',async()=>{
  const f=await setup({grants:{job:JOB}});const intruder=toState({...fixtureSnapshot(0).skeletons[0],frame:1,clientId:778});f.hook((n,k)=>{if(n===1&&k===2)f.raw.set(1,[intruder]);});
  const r=await f.write();assert.equal(f.puts.length,0);assert.match(r.failed.reason,/vừa thay đổi/);
});
test('P0-1 authority revoked part-way through a batch stops before the next put',async()=>{
  const f=await setup({grants:{job:JOB}});let calls=0;const d2={...f.draft,hops:2,target:{...f.draft.target,cvatFrame:2,originalFrame:2}};f.raw.set(2,[]);
  const r=await f.writer.write([{seed:f.seed,draft:f.draft,groups:f.names},{seed:f.seed,draft:d2,groups:f.names}],{summary:'x',isCurrent:()=>true,revalidate:async()=>++calls<=2});
  assert.equal(f.puts.length,1,'frame 1 written, frame 2 refused');assert.equal(r.written.length,1);assert.match(r.failed.reason,/Anchor không còn hợp lệ/);assert.deepEqual(r.notReached,[]);
});
test('P0-2 readback that does not confirm ends the write as failed, is reported unverified, and a retry never duplicates',async()=>{
  const f=await setup({grants:{job:JOB}});const ev=[];f.writer.subscribe(e=>ev.push(e.phase));f.putHook(states=>states.slice(1));
  const r=await f.write();assert.deepEqual(ev,['begin','failed']);assert.deepEqual(r.written,[]);assert.deepEqual(r.unverified,[1]);assert.match(r.failed.reason,/Readback/);
  assert.equal(f.puts.length,1);assert.deepEqual(f.actions,[[1,false,undefined,true]],'the frame on screen is refreshed so the real content is observed');
  f.putHook(null);const again=await f.write();
  for(const n of f.names){const labelId=f.adapter.getMetadata().taxonomy.find(t=>t.name===n).labelId;assert(f.raw.get(1).filter(s=>s.label.id===labelId).length<=1,`no duplicate ${n}`);}
  assert.equal(again.failed,null);
});
test('P0-2 a throw after put in any later step (readback read) also ends the write',async()=>{
  const f=await setup({grants:{job:JOB}});const ev=[];f.writer.subscribe(e=>ev.push(e.phase));f.hook((n,k)=>{if(n===1&&k===3)throw Error('injected readback failure');});
  const r=await f.write();assert.deepEqual(ev,['begin','failed']);assert.deepEqual(r.unverified,[1]);assert.equal(r.failed.reason,'injected readback failure');assert.equal(f.saves.length,0);
});
test('P0-2 put that throws is a plain failure: begin then failed, not unverified',async()=>{
  const f=await setup({grants:{job:JOB}});const ev=[];f.writer.subscribe(e=>ev.push(e.phase));f.putHook(()=>{throw Error('CVAT put failed');});
  const r=await f.write();assert.deepEqual(ev,['begin','failed']);assert.deepEqual(r.unverified,[]);
});
