/** Synthetic API boundary tests. No human review or CVAT server is claimed here. */
import test from 'node:test';import assert from 'node:assert/strict';
import {fixture,snapshot,origin,labels} from './real-adapter-fixture.mjs';
import {bundle} from './approval-fixture.mjs';
import {createHumanSeed} from '../../../dist/extension/src/integration/lineage.js';
import {SyntheticApplyWriter} from '../../../dist/extension/src/integration/apply.js';
import {parseApplyGrant} from '../../../dist/extension/src/integration/apply-permission.js';
const grant={origin,version:'2.83.0',kind:'synthetic',jobs:{7:{taskId:3,sequenceId:'synthetic',frames:[1,2,3]}}};
function native(s){return {label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:s.frame,shapeType:s.shapeType,objectType:s.objectType,outside:s.outside,hidden:false,occluded:false,points:[],elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:p.points,outside:p.outside,occluded:p.occluded,hidden:p.hidden}))};}
function nativeLabels(){return labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(attrs=>({getAttribute:key=>attrs[key]}))}}}));}
async function setup(g=grant){
 const f=fixture(),permission=bundle(f).permission,seed=await createHumanSeed(f.seed(),{confirmed:true,approvedBy:'synthetic-fixture-only',approvedAtMs:1,cvatFrame:0,originalFrame:100});
 const draft={humanSeed:seed.ref,target:{sequenceId:'synthetic',cvatFrame:1,originalFrame:101,contentHash:'fixture-target'},hops:1,parentOriginalFrame:100,generation:1,method:'M0',algorithm:'fixture-only',configHash:'fixture',faces:seed.frame.faces.map(f=>({...f,points:f.points.map(p=>({...p,position:p.position?{...p.position}:null,state:'proposed',visibility:'unknown',seedVisibility:p.visibility,reason:null,lostAtOriginalFrame:null}))}))};
 const raw=new Map([[0,snapshot().skeletons.map(native)],[1,[]]]),calls=[],mutations=[],actions=[];let hook=()=>{},confirmed=true,current=true,route={origin,path:'/tasks/3/jobs/7'},serial=2000;
 class ObjectState{constructor(v){Object.assign(this,v);this.clientID=null;this.serverID=null;this.group={id:0};this.hidden=false;this.elements=v.elements??[];}}
 const job={id:7,taskId:3,startFrame:0,stopFrame:3,labels:nativeLabels(),annotations:{get:async(n,all,filters)=>{calls.push([n,all,filters]);hook(n,calls.length);return raw.get(n)??[];},put:async states=>{mutations.push(states);for(const s of states){s.clientID=serial++;for(const p of s.elements)p.clientID=serial++;}raw.set(1,states);return states.map(s=>s.clientID);}}};
 const a={job:{instance:job,fetching:false},player:{frame:{number:1,fetching:false}},annotations:{initialized:true,states:[],filters:[]}};
 const api={store:{getState:()=>({annotation:a})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:(...args)=>{actions.push(args);return {publicRefresh:true};}},dispatch:async()=>{a.annotations.states=raw.get(1);const snap=snapshot(1);snap.skeletons=raw.get(1).map(s=>({labelId:s.label.id,clientId:s.clientID,serverId:null,groupId:0,frame:1,shapeType:'skeleton',objectType:'shape',outside:false,elements:s.elements.map(p=>({labelId:p.label.id,clientId:p.clientID,serverId:null,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))}));f.adapter.update(origin,snap);}};
 f.adapter.update(origin,snapshot(1));
 const writer=new SyntheticApplyWriter(f.adapter,permission,g,()=>api,()=>route,()=>confirmed);
 return {...f,writer,seed,draft,raw,calls,mutations,actions,a,api,input:()=>({seed,draft,isCurrent:()=>current}),hook:fn=>hook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
}
test('Apply permission is separate, strict, synthetic-only; online/real sequences and malformed frames rejected',()=>{
 assert.deepEqual(parseApplyGrant(grant),grant);
 for(const v of [null,{}, {...grant,origin:'https://app.cvat.ai'},{...grant,kind:'real'},{...grant,jobs:{7:{...grant.jobs[7],sequenceId:'S01'}}},{...grant,jobs:{7:{...grant.jobs[7],frames:[2,1]}}},{...grant,extra:true}])assert.throws(()=>parseApplyGrant(v));
});
test('complete confirmed fixture uses seven new ObjectStates, one put and only public forced refresh, no save API',async()=>{
 const f=await setup();assert.equal(f.writer.reason(f.draft),null);await f.writer.apply(f.input());
 assert.equal(f.mutations.length,1);assert.equal(f.mutations[0].length,7);assert.equal(f.mutations[0].flatMap(s=>s.elements).length,50);
 assert(f.mutations[0].every(s=>s.source==='auto'&&s.frame===1&&!s.outside&&s.elements.every(p=>!p.outside&&!p.occluded&&p.source==='auto')));
 assert.deepEqual(f.actions,[[1,false,undefined,true]]);assert(f.writer.matchesApplied());assert(f.calls.every(c=>c[1]===true&&c[2].length===0));
 await assert.rejects(f.writer.apply(f.input()),/nhãn native/);assert.equal(f.mutations.length,1);
 // A native correction with the same instance IDs is not classified as Apply.
 const edited=snapshot(1);edited.skeletons=f.adapter.getMetadata().skeletons.map(s=>structuredClone(s));edited.skeletons[0].elements[0].points[0]+=.125;f.adapter.update(origin,edited);assert.equal(f.writer.matchesApplied(),false);
});
test('no grant or declined confirmation never invokes native put',async()=>{
 const f=await setup(null);await assert.rejects(f.writer.apply(f.input()),/cấp riêng/);assert.equal(f.calls.length,0);
 const c=await setup();c.confirm(false);await c.writer.apply(c.input());assert.equal(c.calls.length,0);assert.equal(c.mutations.length,0);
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
 const first=f.writer.apply(f.input());await assert.rejects(f.writer.apply(f.input()),/Đang Apply/);f.stale();release([]);await assert.rejects(first);assert.equal(f.mutations.length,0);
});
