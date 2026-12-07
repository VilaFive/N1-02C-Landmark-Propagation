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
 return {...f,writer,seed,draft,raw,calls,mutations,actions,a,api,pixels,move,input:()=>({seed,draft,revalidate:async()=>true,isCurrent:()=>current}),hook:fn=>hook=fn,confirm:v=>confirmed=v,stale:()=>current=false,route:v=>route=v};
}

import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
const wait=async fn=>{for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('timeout');};
const settle=()=>new Promise(r=>setTimeout(r,40));
const log=(...a)=>console.log('PROBE',...a);
const stub={algorithm:'probe-copy',configHash:'probe',track:async({next,reference})=>({status:'available',frame:{...reference,key:next.key,algorithm:'probe-copy',faces:reference.faces.map(x=>({faceId:x.faceId,points:x.points.map(p=>({semanticId:p.semanticId,position:p.position,visibility:'unknown',state:'proposed'}))}))}})};
const g4={...grant,jobs:{7:{...grant.jobs[7],frames:[1,2,3,4]}}};
async function e2e(approvalsOverride){const f=await setup(g4);f.move(0);
 const pixels={accessReason:()=>null,openSequence:()=>({reason:()=>null,dispose(){},readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{key:{...f.seed.frame.key,frameIndex:n},width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}})})};
 const approvals=approvalsOverride?.(f)??{resolve:async fr=>fr.key.frameIndex===0?f.seed:null};
 const c=new StepControls(f.adapter,{pixels,approvals,tracker:stub,method:'M2',writer:f.writer,originalFrames:{7:Object.fromEntries([0,1,2,3,4,5,6,7].map(n=>[n,n]))}});
 await wait(()=>c.getState().canStart);c.start();await wait(()=>c.getState().phase==='done');return {...f,c};}
const has=(f,n)=>{f.move(n);return !!f.c.getDraft();};
for(const mode of ['throw','delayed','viewport'])test('E1 '+mode,async()=>{const f=await e2e();f.move(1);const real=f.api.dispatch;
 f.api.dispatch=async(...a)=>{if(mode==='throw')throw Error('x');if(mode==='viewport'){f.adapter.setViewport({a:2,b:0,c:0,d:2,e:0,f:0});return real(...a);}f.adapter.setViewport({a:3,b:0,c:0,d:3,e:0,f:0});};
 await apply(f);await settle();log('E1',mode,'msg:',f.c.getState().reason,'canApply',f.c.getState().canApply);
 const d2=has(f,2),a2=f.c.getState().canApply;f.api.dispatch=real;f.move(1);await settle();log('E1',mode,'draft2',d2,'canApply2',a2,'revisit1:',f.c.getState().reason,'| draft2',has(f,2),'draft4',has(f,4),'puts',f.mutations.length);assert(d2);assert(has(f,4));assert.equal(f.mutations.length,1);f.c.dispose();});
test('E2 refresh fails, user presses native Undo before revisit',async()=>{const f=await e2e();f.move(1);const real=f.api.dispatch;f.api.dispatch=async()=>{throw Error('x')};await apply(f);f.api.dispatch=real;
 f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(1,[]);f.move(1);await settle();log('E2 reason:',f.c.getState().reason,'| draft2',has(f,2),'draft4',has(f,4));f.move(1);await settle();log('E2 revisit1 after other frames:',f.c.getState().reason,'| draft2',has(f,2),'draft4',has(f,4));assert(f.c.getDraft());f.c.dispose();});
test('E3 refresh fails on 1, apply 2, revisit 1, undo 2 then 1',async()=>{const f=await e2e();f.move(1);const real=f.api.dispatch;f.api.dispatch=async()=>{throw Error('x')};await apply(f);f.api.dispatch=real;
 f.move(2);await apply(f);f.move(1);await settle();
 f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(2,[]);f.move(2);await settle();log('E3 undo2 reason:',f.c.getState().reason,'draft2',!!f.c.getDraft());
 f.a.annotations.history.redo.push(f.a.annotations.history.undo.pop());f.raw.set(1,[]);f.move(1);await settle();log('E3 undo1 reason:',f.c.getState().reason,'| draft1',!!f.c.getDraft(),'draft4',has(f,4));assert(f.c.getDraft());f.c.dispose();});
test('E4 refresh fails, then native correction while readback fails; downstream',async()=>{const f=await e2e();f.move(1);const real=f.api.dispatch;f.api.dispatch=async()=>{throw Error('x')};await apply(f);f.api.dispatch=real;
 const get=f.a.job.instance.annotations.get;let broken=true;f.a.job.instance.annotations.get=async(n,...a)=>{if(n===1&&broken)throw Error('readback');return get(n,...a)};
 f.raw.get(1)[0].elements[0].points[0]+=.25;f.a.annotations.history.undo.push(['Changed points',1]);f.move(1);await settle();log('E4 on corrected frame:',f.c.getState().reason);
 f.move(2);await settle();log('E4 downstream draft2',!!f.c.getDraft(),'canApply',f.c.getState().canApply);assert.equal(f.c.getState().canApply,false);
 broken=false;f.move(1);await settle();log('E4 revisit after readback ok:',f.c.getState().reason,'| draft2',has(f,2));
 f.move(2);const r=f.c.getState().canApply;if(r)await apply(f);log('E4 apply on stale downstream puts',f.mutations.length);assert.equal(f.mutations.length,1);assert.equal(f.c.getDraft(),null);f.c.dispose();});
test('E5 evidence revoked after adoption',async()=>{let ok=true;const f=await setup(g4);f.move(0);
 const pixels={accessReason:()=>null,openSequence:()=>({reason:()=>null,dispose(){},readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{key:{...f.seed.frame.key,frameIndex:n},width:FIXTURE_WIDTH,height:FIXTURE_HEIGHT,rgba:fixtureRgba(n)}})})};
 const approvals={resolve:async fr=>ok&&fr.key.frameIndex===0?f.seed:null,invalidate(){}};
 const c=new StepControls(f.adapter,{pixels,approvals,tracker:stub,method:'M2',writer:f.writer,originalFrames:{7:Object.fromEntries([0,1,2,3,4,5,6,7].map(n=>[n,n]))}});
 await wait(()=>c.getState().canStart);ok=false;f.move(1);f.move(0);await settle();log('E5 after revocation + revisit canStart',c.getState().canStart);
 c.start();await wait(()=>c.getState().phase==='no-seed');f.move(1);assert.equal(c.getDraft(),null);assert.equal(c.getState().canApply,false);assert.equal(f.mutations.length,0);c.dispose();});

async function apply(f){f.c.confirmVisibility(Array.from({length:50},(_,i)=>i),"visible",f.c.getVisibilityState().token);await f.c.apply();}
