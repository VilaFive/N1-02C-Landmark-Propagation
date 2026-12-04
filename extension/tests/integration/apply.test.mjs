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
test('review: Occluded IDs block Apply instead of becoming Visible',async()=>{
 const f=await setup();f.draft.faces[0].points[6].seedVisibility='occluded';assert.match(f.writer.reason(f.draft),/Occluded.*6/);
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
 const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:nativeLabels(),annotations:{get:async(n,all,filters)=>{calls.push([n,all,filters]);hook(n,calls.length);return raw.get(n)??[];},put:async states=>{mutations.push(states);for(const s of states){s.clientID=serial++;for(const p of s.elements)p.clientID=serial++;}raw.set(1,states);a.annotations.history.undo.push(['Created objects',1]);return states.map(s=>s.clientID);}}};
 const a={job:{instance:job,fetching:false},player:{frame:{number:1,fetching:false}},annotations:{initialized:true,states:[],filters:[],history:{undo:[],redo:[]}}};
 const api={store:{getState:()=>({annotation:a})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:(...args)=>{actions.push(args);return {publicRefresh:true};}},dispatch:async()=>{a.annotations.states=raw.get(1);const snap=fixtureSnapshot(1);snap.skeletons=raw.get(1).map(s=>({labelId:s.label.id,clientId:s.clientID,serverId:null,groupId:0,frame:1,shapeType:'skeleton',objectType:'shape',outside:false,elements:s.elements.map(p=>({labelId:p.label.id,clientId:p.clientID,serverId:null,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))}));f.adapter.update(origin,snap);}};
 f.adapter.update(origin,fixtureSnapshot(1));
 const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}})};
 const writer=new SyntheticApplyWriter(f.adapter,permission,g,()=>api,()=>route,()=>confirmed,pixels);
 return {...f,writer,seed,draft,raw,calls,mutations,actions,a,api,pixels,input:()=>({seed,draft,isCurrent:()=>current}),hook:fn=>hook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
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
 const edited=fixtureSnapshot(1);edited.skeletons=f.adapter.getMetadata().skeletons.map(s=>structuredClone(s));edited.skeletons[0].elements[0].points[0]+=.125;f.adapter.update(origin,edited);assert.equal(f.writer.observeNative(),null);assert.equal(f.writer.status(),'');
});
test('no grant or declined confirmation never invokes native put',async()=>{
 const f=await setup(null);await assert.rejects(f.writer.apply(f.input()),/cấp riêng/);assert.equal(f.calls.length,0);
 const c=await setup();c.confirm(false);assert.equal(await c.writer.apply(c.input()),'cancelled');assert.equal(c.mutations.length,0);
});
for(const kind of ['lost','null','edge','duplicate','visibility','seed-outside'])test('Apply rejects '+kind+' without clamping or converting to Outside',async()=>{
 const f=await setup(),before=structuredClone(f.draft),p=f.draft.faces[0].points[0];
 if(kind==='lost')p.state='lost';if(kind==='null')p.position=null;if(kind==='edge')p.position.x=f.seed.frame.width;if(kind==='duplicate')p.semanticId=1;if(kind==='visibility')p.visibility='visible';if(kind==='seed-outside')p.seedVisibility='outside';
 const input=structuredClone(f.draft);await assert.rejects(f.writer.apply(f.input()),/50 điểm/);assert.equal(f.mutations.length,0);assert.deepEqual(f.draft,input);assert.notDeepEqual(f.draft,before);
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
 const f=await setup();f.draft.humanSeed={...f.seed.ref,originalFrame:99};await assert.rejects(f.writer.apply(f.input()),/Lineage/);
 f.draft.humanSeed=f.seed.ref;let release;f.api.store.getState().annotation.job.instance.annotations.get=()=>new Promise(r=>release=r);
 const first=f.writer.apply(f.input());await assert.rejects(f.writer.apply(f.input()),/Đang Apply/);for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,1));f.stale();release([]);await assert.rejects(first);assert.equal(f.mutations.length,0);
});

test('renaming a non-fixture image cannot pass actual original-pixel proof',async()=>{
 const f=await setup();f.pixels.readFrame=async n=>{const rgba=fixtureRgba(n);rgba[100]^=1;return {cvatFrame:n,originalFrame:n,pixels:{width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba}};};
 await assert.rejects(f.writer.apply(f.input()),/Pixel không khớp/);assert.equal(f.mutations.length,0);assert.equal(f.calls.length,0);
});
test('real Occluded seed IDs stay Occluded and cannot be hidden by a forged draft visibility',async()=>{
 const f=await setup(grant,[6,31]);assert.match(f.writer.reason(f.draft),/Occluded.*6, 31/);
 await assert.rejects(f.writer.apply(f.input()),/Occluded/);assert.equal(f.mutations.length,0);
 f.draft.faces[0].points.filter(p=>[6,31].includes(p.semanticId)).forEach(p=>p.seedVisibility='visible');
 await assert.rejects(f.writer.apply(f.input()),/Seed visibility/);assert.equal(f.mutations.length,0);
 assert.deepEqual(f.seed.frame.faces[0].points.filter(p=>p.visibility==='occluded').map(p=>p.semanticId),[6,31]);
});
test('Apply identity follows semantic IDs and exact coordinates, independent of point/property order',async()=>{
 const f=await setup();f.draft.faces[0].points.reverse();f.draft.faces[0].points.forEach(p=>p.position={y:p.position.y,x:p.position.x});
 await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');assert.match(f.writer.status(),/Đã Apply/);
});

test('exact native Undo preserves Apply identity; deleting all shapes is a correction',async()=>{
 const f=await setup();await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');
 const created=f.a.annotations.history.undo.pop();f.a.annotations.history.redo.push(created);f.a.annotations.states=[];f.raw.set(1,[]);f.adapter.update(origin,fixtureSnapshot(1));
 assert.equal(f.writer.observeNative(),'undo');assert.match(f.writer.status(),/Undo Apply/);assert.equal(f.writer.reason(f.draft),null);
 await f.writer.apply(f.input());assert.equal(f.writer.observeNative(),'applied');
 f.a.annotations.history.redo=[];f.a.annotations.history.undo.push(['Removed objects',1]);f.adapter.update(origin,fixtureSnapshot(1));
 assert.equal(f.writer.observeNative(),null);assert.equal(f.writer.status(),'');
});
