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
 const writer=new SyntheticApplyWriter(f.adapter,permission,g,()=>api,()=>route,()=>confirmed,pixels);
 writer.confirmVisibility(draft,Array.from({length:50},(_,i)=>i),"visible");
 return {...f,writer,seed,draft,raw,calls,mutations,actions,a,api,pixels,move,input:()=>({seed,draft,revalidate:async()=>true,isCurrent:()=>current}),hook:fn=>hook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
}

const log=(k,v)=>console.log('PROBE',k,JSON.stringify(v));
const settle=()=>new Promise(r=>setTimeout(r,30));
const g5={...grant,jobs:{7:{...grant.jobs[7],frames:[1,2,3]}}};
const target=(f,n)=>{f.draft.target={...f.draft.target,cvatFrame:n,originalFrame:n};f.draft.hops=n;f.draft.parentOriginalFrame=n-1;f.move(n);f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");};
const undo=(f,n)=>{f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(n,[]);};
for(const mode of ['throw','delayed']){
 test('Q1 '+mode+': native Undo right after revisit of a failed refresh',async()=>{
  const f=await setup(g5);const real=f.api.dispatch;f.api.dispatch=async()=>{if(mode==='throw')throw Error('x')};const ev=[];f.writer.subscribe(e=>ev.push(e.kind));
  await f.writer.apply(f.input());f.move(1);log('Q1 revisit '+mode,f.writer.observeNative());undo(f,1);f.move(1);const result=await effect(f.writer);log('Q1 undo '+mode,result);assert.equal(result,'undo');await settle();log('Q1 after '+mode,[ev,f.writer.status()]);
 });
 test('Q2 '+mode+': Undo while adapter never showed the skeletons',async()=>{
  const f=await setup(g5);f.api.dispatch=async()=>{if(mode==='throw')throw Error('x')};const ev=[];f.writer.subscribe(e=>ev.push(e.kind));
  await f.writer.apply(f.input());undo(f,1);f.move(1);log('Q2 undo '+mode,f.writer.observeNative());await settle();log('Q2 after '+mode,[ev,f.writer.status()]);assert(!ev.includes('correction'));assert.match(f.writer.status(),/Undo Apply/);
 });
}
test('Q3 failed refresh on 1, Apply 2, revisit 1, undo 2 then 1',async()=>{
 const f=await setup(g5);const real=f.api.dispatch;const ev=[];f.writer.subscribe(e=>ev.push([e.kind,e.frame]));
 f.api.dispatch=async()=>{throw Error('x')};await f.writer.apply(f.input());f.api.dispatch=real;
 target(f,2);f.writer.observeNative();log('Q3 apply2',await f.writer.apply(f.input()));f.writer.observeNative();
 f.move(1);log('Q3 revisit1',f.writer.observeNative());
 undo(f,2);f.move(2);log('Q3 undo2',f.writer.observeNative());await settle();
 undo(f,1);f.move(1);const result=await effect(f.writer);log('Q3 undo1',result);assert.equal(result,'undo');await settle();log('Q3 events',ev);
});
test('Q4 verified pending, then real correction while readback fails',async()=>{
 const f=await setup(g5);const ev=[];f.writer.subscribe(e=>ev.push(e.kind));const get=f.a.job.instance.annotations.get;
 f.api.dispatch=async()=>{throw Error('x')};await f.writer.apply(f.input());
 f.a.job.instance.annotations.get=async(n,...a)=>{if(n===1)throw Error('readback fault');return get(n,...a)};
 f.raw.get(1)[0].elements[0].points[0]+=.25;f.a.annotations.history.undo.push(['Changed points',1]);f.move(1);log('Q4 correction observed as',f.writer.observeNative());await settle();
 target(f,2);log('Q4 events',ev);log('Q4 apply reason on downstream',f.writer.reason(f.draft));assert.match(f.writer.reason(f.draft),/collection/);
});
test('Q5 failed refresh then retry/duplicate, reset, retry',async()=>{
 const f=await setup(g5);f.api.dispatch=async()=>{throw Error('x')};log('Q5 result',await f.writer.apply(f.input()));
 await assert.rejects(f.writer.apply(f.input()));f.writer.reset();f.writer.confirmVisibility(f.draft,Array.from({length:50},(_,i)=>i),"visible");await assert.rejects(f.writer.apply(f.input()),/đã có annotation/);log('Q5 puts',f.mutations.length);
});

async function effect(writer){let value=writer.observeNative();for(let i=0;i<30&&value==='pending';i++){await new Promise(setImmediate);value=writer.observeNative();}return value;}
