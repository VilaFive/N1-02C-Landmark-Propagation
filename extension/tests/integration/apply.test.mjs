/** Synthetic API boundary tests. No human review or CVAT server is claimed here. */
import test from 'node:test';import assert from 'node:assert/strict';
import {fixture,snapshot,origin,labels} from './real-adapter-fixture.mjs';
import {bundle} from './approval-fixture.mjs';
import {createHumanSeed} from '../../../dist/extension/src/integration/lineage.js';
import {SyntheticApplyWriter} from '../../../dist/extension/src/integration/apply.js';
import {parseApplyGrant} from '../../../dist/extension/src/integration/apply-permission.js';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {FIXTURE_ID,FIXTURE_WIDTH,FIXTURE_HEIGHT,fixtureRgba} from '../../../dist/extension/src/integration/synthetic-fixture.js';
const grant={origin,version:'2.83.0',kind:'synthetic',jobs:{7:{taskId:3,sequenceId:'synthetic',frames:[1,2,3],fixture:FIXTURE_ID}}};
test('visibility is explicit for each ID; Occluded preserves native flag without changing proposal',async()=>{
 const f=await setup(grant,[6,31]);const before=structuredClone(f.draft);
 f.writer.reset();assert.match(f.writer.reason(f.draft),/visibility.*0/);
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');
 f.writer.confirmVisibility(f.draft,[6,31],'occluded');await f.writer.apply(f.input());
 const points=f.mutations[0].flatMap(s=>s.elements);assert.equal(points.filter(p=>p.occluded).length,2);assert(points.every(p=>!p.outside));assert.deepEqual(f.draft,before);
});

test('review: self-declared sequence name without generator evidence is insufficient',()=>{
 const unproved=structuredClone(grant);delete unproved.jobs[7].fixture;assert.throws(()=>parseApplyGrant(unproved),/synthetic/);
});
const fixtureSnapshot=(frame=0)=>({...snapshot(frame),width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,stopFrame:7,frameNumbers:[0,1,2,3,4,5,6,7]});
function native(s){return {label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:s.frame,shapeType:s.shapeType,objectType:s.objectType,outside:s.outside,hidden:false,occluded:false,points:[],elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:p.points,outside:p.outside,occluded:p.occluded,hidden:p.hidden}))};}
function nativeLabels(){return labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(attrs=>({getAttribute:key=>attrs[key]}))}}}));}
async function setup(g=grant,occludedIds=[]){
 const permission=bundle().permission;permission.jobs[7].originalFrames=Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]));
 const nativeSource=fixtureSnapshot();for(const s of nativeSource.skeletons)for(const p of s.elements)if(occludedIds.includes(p.labelId-100))p.occluded=true;
 const f={adapter:new CvatReadOnlyAdapter(permission)};f.adapter.update(origin,nativeSource);
 const source=structuredClone(f.adapter.getState().frame);source.faces.forEach(f=>f.points.forEach(p=>p.state='seed'));
 const seed=await createHumanSeed(source,{confirmed:true,approvedBy:'synthetic-fixture-only',approvedAtMs:1,cvatFrame:0,originalFrame:0});
 const draft={humanSeed:seed.ref,target:{sequenceId:'synthetic',cvatFrame:1,originalFrame:1,contentHash:'fixture-target'},hops:1,parentOriginalFrame:0,generation:1,method:'M0',algorithm:'fixture-only',configHash:'fixture',faces:seed.frame.faces.map(f=>({...f,points:f.points.map(p=>({...p,position:p.position?{...p.position}:null,state:'proposed',visibility:'unknown',seedVisibility:p.visibility,reason:null,lostAtOriginalFrame:null}))}))};
 const raw=new Map([[0,nativeSource.skeletons.map(native)],[1,[]]]),calls=[],mutations=[],actions=[];let hook=()=>{},confirmed=true,current=true,route={origin,path:'/tasks/3/jobs/7'},serial=2000;
 class ObjectState{constructor(v){Object.assign(this,v);this.clientID=null;this.serverID=null;this.group={id:0};this.hidden=false;this.elements=v.elements??[];}}
 const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:nativeLabels(),annotations:{get:async(n,all,filters)=>{calls.push([n,all,filters]);hook(n,calls.length);return raw.get(n)??[];},put:async states=>{mutations.push(states);for(const s of states){s.clientID=serial++;for(const p of s.elements)p.clientID=serial++;}const n=a.player.frame.number;raw.set(n,states);a.annotations.history.undo.push(['Created objects',n]);a.annotations.history.redo=[];return states.map(s=>s.clientID);}}};
 const a={job:{instance:job,fetching:false},player:{frame:{number:1,fetching:false}},annotations:{initialized:true,states:[],filters:[],history:{undo:[],redo:[]}}};
 job.actions={get:async()=>structuredClone(a.annotations.history)};
 const move=n=>{a.player.frame.number=n;a.annotations.states=raw.get(n)??[];const snap=fixtureSnapshot(n);snap.skeletons=a.annotations.states.map(s=>({labelId:s.label.id,clientId:s.clientID,serverId:null,groupId:0,frame:n,shapeType:'skeleton',objectType:'shape',outside:false,elements:s.elements.map(p=>({labelId:p.label.id,clientId:p.clientID,serverId:null,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))}));f.adapter.update(origin,snap);};
 const api={store:{getState:()=>({annotation:a})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:(...args)=>{actions.push(args);return {publicRefresh:true};}},dispatch:async()=>move(a.player.frame.number)};
 f.adapter.update(origin,fixtureSnapshot(1));
 const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}})};
 const dialogs=[],writer=new SyntheticApplyWriter(f.adapter,permission,g,()=>api,()=>route,text=>{dialogs.push(text);return confirmed;},pixels);
 writer.confirmVisibility(draft,Array.from({length:50},(_,i)=>i),"visible");
 return {...f,writer,dialogs,seed,draft,raw,calls,mutations,actions,a,api,pixels,move,input:()=>({seed,draft,revalidate:async()=>true,isCurrent:()=>current}),hook:fn=>hook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
}
test('Apply permission is separate, strict, synthetic-only; online/real sequences and malformed frames rejected',()=>{
 assert.deepEqual(parseApplyGrant(grant),grant);
 for(const v of [null,{}, {...grant,origin:'https://app.cvat.ai'},{...grant,kind:'real'},{...grant,jobs:{7:{...grant.jobs[7],sequenceId:'S01'}}},{...grant,jobs:{7:{...grant.jobs[7],frames:[2,1]}}},{...grant,extra:true}])assert.throws(()=>parseApplyGrant(v));
});
test('complete confirmed fixture uses seven new ObjectStates, one put and only public forced refresh, no save API',async()=>{
 const f=await setup();assert.equal(f.writer.reason(f.draft),null);await f.writer.apply(f.input());
 assert.equal(f.mutations.length,1);assert.equal(f.mutations[0].length,7);assert.equal(f.mutations[0].flatMap(s=>s.elements).length,50);
 assert(f.mutations[0].every(s=>s.source==='auto'&&s.frame===1&&!s.outside&&s.elements.every(p=>!p.outside&&!p.occluded&&p.source==='auto')));
 assert.deepEqual(f.actions,[[1,false,undefined,true]]);assert.equal(f.writer.observeNative(),'applied');assert.equal(f.writer.observeNative(),'applied');assert(f.calls.every(c=>c[1]===true&&c[2].length===0));
 await assert.rejects(f.writer.apply(f.input()),/nhãn native/);assert.equal(f.mutations.length,1);
 // A native correction with the same instance IDs is not classified as Apply.
 const edited=fixtureSnapshot(1);edited.skeletons=f.adapter.getMetadata().skeletons.map(s=>structuredClone(s));edited.skeletons[0].elements[0].points[0]+=.125;f.adapter.update(origin,edited);assert.equal(await effect(f.writer),null);assert.equal(f.writer.status(),'');
});
test('no grant or declined confirmation never invokes native put',async()=>{
 const f=await setup(null);await assert.rejects(f.writer.apply(f.input()),/cấp riêng/);assert.equal(f.calls.length,0);
 const c=await setup();c.confirm(false);assert.equal(await c.writer.apply(c.input()),'cancelled');assert.equal(c.mutations.length,0);
});
for(const kind of ['lost','null','edge','duplicate','visibility','seed-outside'])test('Apply rejects '+kind+' without clamping or converting to Outside',async()=>{
 const f=await setup(),before=structuredClone(f.draft),p=f.draft.faces[0].points[0];
 if(kind==='lost')p.state='lost';if(kind==='null')p.position=null;if(kind==='edge')p.position.x=f.seed.frame.width;if(kind==='duplicate')p.semanticId=1;if(kind==='visibility')p.visibility='visible';if(kind==='seed-outside')p.seedVisibility='outside';
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");const input=structuredClone(f.draft);await assert.rejects(f.writer.apply(f.input()),/50 điểm/);assert.equal(f.mutations.length,0);assert.deepEqual(f.draft,input);assert.notDeepEqual(f.draft,before);
});
for(const kind of ['stale','route','seed','target','filter','job'])test('fresh guard rejects '+kind+' changed during async reads',async()=>{
 const f=await setup();f.hook((n,count)=>{if(count!==1)return;
  if(kind==='stale')f.stale();if(kind==='route')f.route({origin,path:'/tasks/3/jobs/8'});
  if(kind==='seed')f.raw.get(0)[0].elements[0].points[0]+=.25;
  if(kind==='target')f.raw.set(1,f.raw.get(0));if(kind==='filter')f.a.annotations.filters=['active'];if(kind==='job')f.a.job.instance={...f.a.job.instance};
 });
 await assert.rejects(f.writer.apply(f.input()));assert.equal(f.mutations.length,0);assert.equal(f.actions.length,0);
});
test('mutable native seed change after digest is rejected by captured signature',async()=>{
 const f=await setup();f.hook((n,count)=>{if(count===2)f.raw.get(0)[0].elements[0].points[0]+=.25;});
 await assert.rejects(f.writer.apply(f.input()),/Seed đã đổi/);assert.equal(f.mutations.length,0);
});
test('wrong lineage and concurrent duplicate calls fail closed',async()=>{
 const f=await setup();f.draft.humanSeed={...f.seed.ref,originalFrame:99};f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');await assert.rejects(f.writer.apply(f.input()),/Lineage/);
 f.draft.humanSeed=f.seed.ref;f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");let release;f.api.store.getState().annotation.job.instance.annotations.get=()=>new Promise(r=>release=r);
 const first=f.writer.apply(f.input());await assert.rejects(f.writer.apply(f.input()),/Đang Apply/);for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,1));f.stale();release([]);await assert.rejects(first);assert.equal(f.mutations.length,0);
});

test('renaming a non-fixture image cannot pass actual original-pixel proof',async()=>{
 const f=await setup();f.pixels.readFrame=async n=>{const rgba=fixtureRgba(n);rgba[100]^=1;return {cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba}};};
 await assert.rejects(f.writer.apply(f.input()),/Pixel không khớp/);assert.equal(f.mutations.length,0);assert.equal(f.calls.length,0);
});
test('visibility confirmations cannot hide forged seed lineage',async()=>{
 const f=await setup(grant,[6,31]);
 f.draft.faces[0].points.filter(p=>[6,31].includes(p.semanticId)).forEach(p=>p.seedVisibility='visible');
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');
 await assert.rejects(f.writer.apply(f.input()),/Seed visibility/);assert.equal(f.mutations.length,0);
 assert.deepEqual(f.seed.frame.faces[0].points.filter(p=>p.visibility==='occluded').map(p=>p.semanticId),[6,31]);
});

test('Apply identity follows semantic IDs and exact coordinates, independent of point/property order',async()=>{
 const f=await setup();f.draft.faces[0].points.reverse();f.draft.faces[0].points.forEach(p=>p.position={y:p.position.y,x:p.position.x});
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');assert.match(f.writer.status(),/Đã Apply/);
});

test('exact native Undo preserves Apply identity; deleting all shapes is a correction',async()=>{
 const f=await setup();await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');
 const created=f.a.annotations.history.undo.pop();f.a.annotations.history.redo.push(created);f.a.annotations.states=[];f.raw.set(1,[]);f.adapter.update(origin,fixtureSnapshot(1));
 assert.equal(await effect(f.writer),'undo');assert.match(f.writer.status(),/Undo Apply/);f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');assert.equal(f.writer.reason(f.draft),null);
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');
 f.raw.set(1,[]);f.a.annotations.history.redo=[];f.a.annotations.history.undo.push(['Removed objects',1]);f.adapter.update(origin,fixtureSnapshot(1));
 assert.equal(await effect(f.writer),null);assert.equal(f.writer.status(),'');
});
test('Apply 1–5, multiple native Undo/Redo and re-Apply retain identity; correction stays strict',async()=>{
 const f=await setup({...grant,jobs:{7:{...grant.jobs[7],frames:[1,2,3,4,5]}}}),saved=new Map();
 const target=n=>{f.draft.target={...f.draft.target,cvatFrame:n,originalFrame:n};f.draft.hops=n;f.draft.parentOriginalFrame=n-1;f.move(n);f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");};
 for(let n=1;n<=5;n++){target(n);await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');saved.set(n,f.raw.get(n));}
 for(let n=5;n>=1;n--){const action=f.a.annotations.history.undo.pop();f.a.annotations.history.redo.push(action);f.raw.set(n,[]);f.move(n);assert.equal(await effect(f.writer),'undo','native Undo frame '+n);assert.match(f.writer.status(),/Undo Apply/);}
 for(let n=1;n<=5;n++){const action=f.a.annotations.history.redo.pop();f.a.annotations.history.undo.push(action);f.raw.set(n,saved.get(n));f.move(n);assert.equal(f.writer.observeNative(),'applied','native Redo frame '+n);}
 for(let n=5;n>=4;n--){const action=f.a.annotations.history.undo.pop();f.a.annotations.history.redo.push(action);f.raw.set(n,[]);f.move(n);assert.equal(await effect(f.writer),'undo');}
 for(let n=4;n<=5;n++){target(n);await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');}
 assert.equal(f.mutations.length,7);await assert.rejects(f.writer.apply(f.input()),/nhãn native/);
 f.raw.get(4)[0].elements[0].points[0]+=.125;f.a.annotations.history.undo.push(['Changed points',4]);f.move(4);
 assert.equal(await effect(f.writer),null);f.move(5);assert.equal(f.writer.observeNative(),null,'correction invalidates downstream identities');
});
test('coalesced Undo transitions preserve only proven Apply actions; visits never rewrite their history',async()=>{
 const f=await setup();await f.writer.apply(f.input());f.writer.observeNative();const original=f.raw.get(1);
 f.draft.target={...f.draft.target,cvatFrame:2,originalFrame:2};f.draft.hops=2;f.draft.parentOriginalFrame=1;f.move(2);f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');f.writer.observeNative();await f.writer.apply(f.input());f.writer.observeNative();
 f.move(1);assert.equal(f.writer.observeNative(),'applied'); // history now also contains frame 2
 for(let n=2;n>=1;n--){f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(n,[]);}
 f.move(1);assert.equal(await effect(f.writer),'undo');f.move(2);assert.equal(await effect(f.writer),'undo');
 // A different creation transaction with identical semantic geometry is never our Redo.
 f.raw.set(1,original.map(s=>({...s,clientID:s.clientID+10000})));f.a.annotations.history.redo=[];f.a.annotations.history.undo.push(['Created objects',1]);f.move(1);
 assert.equal(await effect(f.writer),null);f.move(2);assert.equal(await effect(f.writer),null);
});
test('missing public history cannot turn deletion into native Undo',async()=>{
 const f=await setup();await f.writer.apply(f.input());f.writer.observeNative();delete f.a.annotations.history;f.raw.set(1,[]);f.move(1);assert.equal(await effect(f.writer),null);
});
test('aborted Apply pixel read cannot reach native put, even if the reader resolves late',async()=>{
 const f=await setup(),controller=new AbortController();let release,seen,received;const entered=new Promise(r=>seen=r);
 f.pixels.readFrame=async(n,signal)=>{received=signal;seen();await new Promise(r=>release=r);return {cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}};};
 const applying=f.writer.apply({...f.input(),signal:controller.signal});await entered;controller.abort();assert.equal(received.aborted,true);release();await assert.rejects(applying);assert.equal(f.mutations.length,0);
});
for(const mode of ['throw','delayed'])test('committed put survives '+mode+' refresh, blocks duplicate and reconciles exact native IDs',async()=>{
 const f=await setup();f.api.dispatch=async()=>{if(mode==='throw')throw Error('synthetic refresh fault');};
 assert.equal(await f.writer.apply(f.input()),'pending');assert.equal(f.mutations.length,1);assert.equal(f.writer.observeNative(),'pending');assert.match(f.writer.status(),/chờ đồng bộ/);
 await assert.rejects(f.writer.apply(f.input()),/đồng bộ/);assert.equal(f.mutations.length,1);
 f.move(1);assert.equal(f.writer.observeNative(),'applied');assert.match(f.writer.status(),/Đã Apply/);
 f.raw.get(1)[0].elements[0].points[0]+=.25;f.move(1);assert.equal(await effect(f.writer),null);
});
test('pending refresh uses authoritative collection to detect true correction, never a blanket exemption',async()=>{
 const f=await setup();f.api.dispatch=async()=>{};await f.writer.apply(f.input());let event;f.writer.subscribe(e=>event=e);
 f.raw.set(1,[]);f.a.annotations.history.undo.push(['Removed objects',1]);f.move(1);assert.equal(f.writer.observeNative(),'pending');
 for(let i=0;i<100&&!event;i++)await new Promise(r=>setTimeout(r,1));assert.equal(event.kind,'correction');assert.equal(event.frame,1);assert.equal(f.writer.status(),'');
});
test('unknown readback keeps commit locked without repeated reads; late result after reset cannot invalidate a new session',async()=>{
 const f=await setup();f.api.dispatch=async()=>{};const get=f.a.job.instance.annotations.get;f.a.job.instance.annotations.get=async(n,...args)=>{if(n===1&&f.mutations.length)throw Error('declared readback fault');return get(n,...args);};
 assert.equal(await f.writer.apply(f.input()),'pending');const calls=f.calls.length;for(let i=0;i<10;i++)assert.equal(f.writer.observeNative(),'pending');assert.equal(f.calls.length,calls);assert.match(f.writer.reason(f.draft),/đồng bộ/);
 let release;const events=[];f.writer.subscribe(e=>events.push(e));f.a.job.instance.annotations.get=async()=>new Promise(r=>release=r);f.a.annotations.history.undo.push(['Removed objects',1]);f.writer.observeNative();
 await new Promise(setImmediate);f.writer.reset();release([]);await new Promise(setImmediate);assert.equal(f.writer.status(),'');assert.deepEqual(events,[]);assert.equal(f.mutations.length,1);
});

test('review evidence must survive confirmation and pre-put recheck; target is re-read after approval',async()=>{
 for(const kind of ['missing','revoked','target','seed']){
  const f=await setup(),input=f.input();
  if(kind==='missing')delete input.revalidate;
  if(kind==='revoked')input.revalidate=async()=>false;
  if(kind==='target')input.revalidate=async()=>{f.raw.set(1,f.raw.get(0));return true;};
  if(kind==='seed')input.revalidate=async()=>{f.raw.get(0)[0].elements[0].points[0]+=.25;return true;};
  await assert.rejects(f.writer.apply(input));assert.equal(f.mutations.length,0,kind);
 }
});

test('public collection history preserves Undo when refresh never published the creation to UI history',async()=>{
 const f=await setup();let history={undo:[],redo:[]};const job=f.a.job.instance,put=job.annotations.put;
 job.actions={get:async()=>structuredClone(history)};
 job.annotations.put=async states=>{const ids=await put(states);history=structuredClone(f.a.annotations.history);f.a.annotations.history={undo:[],redo:[]};return ids;};
 f.api.dispatch=async()=>{throw Error('declared refresh fault');};
 assert.equal(await f.writer.apply(f.input()),'pending');assert.equal(f.writer.observeNative(),'pending');
 history.redo.push(history.undo.pop());f.a.annotations.history=structuredClone(history);f.raw.set(1,[]);f.move(1);
 assert.equal(await effect(f.writer),'undo');f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');assert.equal(f.writer.reason(f.draft),null);
});

for(const mode of ['throw','held'])test('re-Apply cannot inherit stale UI Undo during '+mode+' refresh and zoom',async()=>{
 const f=await setup();await f.writer.apply(f.input());f.writer.observeNative();
 f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(1,[]);f.move(1);f.writer.observeNative();
 for(let i=0;i<30&&f.writer.observeNative()!=='undo';i++)await new Promise(setImmediate);
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');
 const stale=structuredClone(f.a.annotations.history);let core=structuredClone(stale),release,entered;
 const put=f.a.job.instance.annotations.put;f.a.job.instance.actions={get:async()=>structuredClone(core)};
 f.a.job.instance.annotations.put=async states=>{f.a.annotations.history=structuredClone(core);const ids=await put(states);core=structuredClone(f.a.annotations.history);f.a.annotations.history=structuredClone(stale);return ids;};
 const seen=new Promise(r=>entered=r);f.api.dispatch=async()=>{entered();if(mode==='throw')throw Error('declared refresh fault');await new Promise(r=>release=r);};
 const applying=f.writer.apply(f.input());await seen;
 assert.equal(f.writer.observeNative(),'pending','stale UI redo stack cannot prove native Undo');
 f.adapter.setViewport({a:2,b:0,c:0,d:2,e:11,f:7});assert.equal(f.writer.observeNative(),'pending');
 if(mode==='held')release();assert.equal(await applying,'pending');assert.equal(f.writer.observeNative(),'pending');
 assert.match(f.writer.reason(f.draft),/đồng bộ/);assert.equal(f.raw.get(1).length,7);assert.equal(f.mutations.length,2);
});

async function effect(writer){let value=writer.observeNative();for(let i=0;i<30&&value==='pending';i++){await new Promise(setImmediate);value=writer.observeNative();}return value;}

test('visibility is scoped to immutable draft, lineage and native target revision',async()=>{
 const f=await setup();assert.equal(f.writer.reason(f.draft),null);
 f.draft.generation++;assert.match(f.writer.reason(f.draft),/visibility/);
 f.writer.confirmVisibility(f.draft,[0,1,2],'occluded');assert.match(f.writer.reason(f.draft),/ID 3/);
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');
 f.adapter.setViewport({a:2,b:0,c:0,d:2,e:20,f:10});assert.equal(f.writer.reason(f.draft),null);
 let changed=false;f.input=()=>({seed:f.seed,draft:f.draft,isCurrent:()=>true,revalidate:async()=>{changed=true;f.writer.confirmVisibility(f.draft,[6],'occluded');return true;}});
 await assert.rejects(f.writer.apply(f.input()));assert(changed);assert.equal(f.mutations.length,0);
});

test('discarding native redo by re-Applying an earlier frame preserves verified Undo downstream',async()=>{
 const f=await setup({...grant,jobs:{7:{...grant.jobs[7],frames:[1,2,3,4,5]}}});
 const at=n=>{f.draft.target={...f.draft.target,cvatFrame:n,originalFrame:n};f.draft.hops=n;f.draft.parentOriginalFrame=n-1;f.move(n);};
 for(let n=1;n<=5;n++){at(n);f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');await f.writer.apply(f.input());f.writer.observeNative();}
 for(const n of [5,4]){f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(n,[]);at(n);assert.equal(await effect(f.writer),'undo');}
 f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),'visible');f.api.dispatch=async()=>{throw Error('refresh fault');};await f.writer.apply(f.input());
 at(6);at(4);assert.equal(await effect(f.writer),'applied');at(5);assert.equal(await effect(f.writer),'undo');
 // A later genuine creation/deletion on the undone target is not a historical Undo.
 f.a.annotations.history.undo.push(['Created objects',5],['Removed objects',5]);f.move(5);assert.equal(await effect(f.writer),null);
});

test('zoom cannot unlock matching adapter while post-put readback is unverified',async()=>{
 const f=await setup();let release,entered;const seen=new Promise(r=>entered=r);const real=f.api.dispatch;
 f.api.dispatch=async()=>{await real();entered();await new Promise(r=>release=r);};
 const applying=f.writer.apply(f.input());await seen;
 assert.equal(f.writer.observeNative(),'pending');f.adapter.setViewport({a:3,b:0,c:0,d:3,e:12,f:8});assert.equal(f.writer.observeNative(),'pending');
 assert.match(f.writer.reason(f.draft),/Apply/);release();assert.equal(await applying,'applied');assert.equal(f.writer.observeNative(),'applied');assert.equal(f.mutations.length,1);
});

const ALL=Array.from({length:50},(_,i)=>i);
test('bulk Visible never overwrites seed Occluded or current Occluded IDs; guarded IDs are reported',async()=>{
 const f=await setup(grant,[6,31]);f.writer.reset();
 const state=f.writer.visibilityState(f.draft),p6=state.points.find(p=>p.id===6);assert.equal(p6.seed,'occluded');assert.equal(p6.guarded,true);assert.equal(p6.value,null,'seed visibility is never copied into the target');
 assert.deepEqual(f.writer.confirmVisibility(f.draft,ALL,'visible'),[6,31]);assert.match(f.writer.reason(f.draft),/Chưa xác nhận visibility: ID 6, 31$/);
 f.writer.confirmVisibility(f.draft,[12],'occluded');assert.deepEqual(f.writer.confirmVisibility(f.draft,ALL,'visible'),[6,12,31],'current Occluded decision survives bulk Visible');
 const group=f.adapter.getMetadata().taxonomy.find(g=>g.points.some(p=>p.semanticId===6)).points.map(p=>p.semanticId);
 assert(f.writer.confirmVisibility(f.draft,group,'visible').includes(6),'group Visible also skips guarded IDs');assert.equal(f.writer.visibilityState(f.draft).points.find(p=>p.id===6).value,null);
 assert.deepEqual(f.writer.confirmVisibility(f.draft,[6,6],'visible'),[],'one unique selected ID is an individual confirmation');assert.equal(f.writer.visibilityState(f.draft).points.find(p=>p.id===6).value,'visible');
 assert.equal(f.mutations.length,0);
});
test('single-ID confirmation changes a seed Occluded ID; final dialog states exact V/O decisions',async()=>{
 const f=await setup(grant,[6,31]);f.writer.reset();f.writer.confirmVisibility(f.draft,ALL,'visible');
 assert.deepEqual(f.writer.confirmVisibility(f.draft,[6],'visible'),[]);f.writer.confirmVisibility(f.draft,[31],'occluded');f.writer.confirmVisibility(f.draft,[12],'occluded');
 assert.equal(f.writer.reason(f.draft),null);await f.writer.apply(f.input());
 const points=f.mutations[0].flatMap(s=>s.elements),occluded=points.filter(p=>p.occluded).length;assert.equal(occluded,2);
 assert.match(f.dialogs[0],/48 Visible, 2 Occluded \(ID 12, 31\)/);assert.match(f.dialogs[0],/seed Occluded được xác nhận riêng là Visible: ID 6/);
});
test('stale visibility token after frame change cannot reuse decisions; bulk Occluded remains allowed',async()=>{
 const f=await setup();f.writer.reset();assert.deepEqual(f.writer.confirmVisibility(f.draft,ALL,'occluded'),[]);assert.equal(f.writer.reason(f.draft),null);
 assert.deepEqual(f.writer.confirmVisibility(f.draft,ALL,'visible'),ALL,'all currently Occluded IDs are guarded from bulk Visible');
 const token=f.writer.visibilityState(f.draft).token;f.draft.target={...f.draft.target,cvatFrame:2,originalFrame:2};f.draft.hops=2;f.draft.parentOriginalFrame=1;f.move(2);
 assert.notEqual(f.writer.visibilityState(f.draft).token,token);assert.match(f.writer.reason(f.draft),/visibility/);
});
