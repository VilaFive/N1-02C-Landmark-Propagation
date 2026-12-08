/** In-memory public API fixture only; these are not human decisions or CVAT-server evidence. */
import test from 'node:test';import assert from 'node:assert/strict';
import {snapshot,labels,origin} from './real-adapter-fixture.mjs';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {NativeReviewProvider} from '../../../dist/extension/src/integration/native-review.js';
import {fixtureRgba,FIXTURE_WIDTH as W,FIXTURE_HEIGHT as H} from '../../../dist/extension/src/integration/synthetic-fixture.js';
function setup(){
 const permission={origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',readPixels:true,ungroupedDriverId:'driver',originalFrames:Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]))}}};
 const native={...snapshot(),width:W,height:H,stopFrame:7,frameNumbers:[0,1,2,3,4,5,6,7]},adapter=new CvatReadOnlyAdapter(permission);adapter.update(origin,native);
 const shapes=native.skeletons.map(s=>({id:s.clientId,label_id:s.labelId,frame:0,type:'skeleton',group:0,outside:false,occluded:false,points:[],elements:s.elements.map(p=>({id:p.clientId,label_id:p.labelId,frame:0,type:'points',outside:p.outside,occluded:p.occluded,points:p.points}))}));
 let actor=1,revision='2026-12-05T00:00:00Z',unsaved=false,confirmed=true,deny=false,serial=100;
 const issues=[],comments=[],requests=[];
 const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(attrs=>({getAttribute:key=>attrs[key]}))}}})),annotations:{hasUnsavedChanges:()=>unsaved,put:()=>{throw Error('Review cannot put annotations');}},openIssue:async(issue,message)=>{
   const row={id:serial++,job:issue.job,frame:issue.frame,owner:{id:actor}};issues.push(row);comments.push({id:serial++,issue:row.id,owner:{id:actor},message,created_date:'2026-12-05T00:01:00Z'});return row;
 }};
 const api={store:{getState:()=>({annotation:{job:{instance:job}}})},core:{classes:{Issue:class{constructor(v){Object.assign(this,v);}}}}};
 const fetcher=async(url,opts)=>{requests.push([url,opts.method]);if(deny)return new Response('{}',{status:403});const u=new URL(url),p=u.pathname;
   const data=p==='/api/users/self'?{id:actor,username:'fixture-'+actor}:p==='/api/tasks/3'?{owner:{id:1}}:p==='/api/jobs/7'?{updated_date:revision,assignee:{id:2,username:'fixture-reviewer'}}:p==='/api/jobs/7/annotations'?{shapes,tags:[],tracks:[]}:p==='/api/issues'?{count:issues.length,results:issues,next:null}:p==='/api/comments'?(r=>({count:r.length,results:r,next:null}))(comments.filter(c=>c.issue===Number(u.searchParams.get('issue_id')))):null;
   assert(data,'unexpected GET '+url);return Response.json(data);
 };
 const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:W,height:H,rgba:fixtureRgba(n)}})};
 const provider=()=>new NativeReviewProvider(adapter,permission,()=>api,()=>({origin,path:'/tasks/3/jobs/7'}),fetcher,pixels,()=>confirmed,{resolve:async()=>null});
 return {adapter,native,permission,api,job,issues,comments,requests,shapes,pixels,provider,frame:()=>adapter.getState().frame,meta:()=>adapter.getMetadata(),actor:n=>actor=n,revision:v=>revision=v,unsaved:v=>unsaved=v,confirm:v=>confirmed=v,deny:v=>deny=v};
}

import {reviewHash} from '../../../dist/extension/src/integration/native-review.js';
const log=(k,v)=>console.log('PROBE',k,JSON.stringify(v));
async function handPost(f,mutate){ // comments typed by a user through native CVAT, not via createGrant/review
 const p=f.provider();f.actor(1);await p.createGrant(f.frame(),f.meta(),1,2,()=>true);
 const g=JSON.parse(f.comments[0].message);f.issues.length=0;f.comments.length=0;
 return {p,g};
}
function add(f,owner,value,frame=value.frame,job=value.job){const id=900+f.issues.length;f.issues.push({id,job,frame,owner:{id:owner}});f.comments.push({id:id+500,issue:id,owner:{id:owner},message:JSON.stringify(value),created_date:'2026-12-05T00:01:00Z'});return id;}
const decisionFor=async(g,gid,reviewer)=>({...g,schema:'vf50-review-decision-v1',reviewer,grantIssue:gid,grantHash:await reviewHash(g),decision:'reviewed'});
test('P1 owner self-approval with a made-up annotator id',async()=>{
 const f=setup(),{p,g}=await handPost(f);const forged={...g,annotator:999999,reviewer:1};const gid=add(f,1,forged);add(f,1,await decisionFor(forged,gid,1));
 f.actor(1);const seed=await p.resolve(f.frame(),f.meta());log('P1 owner alone yields HumanSeed',!!seed);assert.equal(seed,null);
});
test('P2 reviewer who is not the CVAT assignee',async()=>{
 const f=setup(),{p,g}=await handPost(f);const other={...g,reviewer:55};const gid=add(f,1,other);add(f,55,await decisionFor(other,gid,55));
 const result=await p.resolve(f.frame(),f.meta());log('P2 non-assignee reviewer accepted',!!result);assert.equal(result,null);
});
test('P3 forged / replayed evidence',async()=>{
 const base=async()=>{const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);return f;};
 const run=async(name,mut)=>{const f=await base();await mut(f);const result=await f.provider().resolve(f.frame(),f.meta());log('P3 '+name,!!result);assert.equal(!!result,name==='control',name);};
 const edit=(f,i,fn)=>{const v=JSON.parse(f.comments[i].message);fn(v);f.comments[i].message=JSON.stringify(v);};
 await run('control',()=>{});
 for(const k of ['job','task','frame','originalFrame'])await run('decision wrong '+k,f=>edit(f,1,v=>v[k]+=1));
 for(const k of ['revision','contentHash','frameHash','sequence','guideline','fixture','grantHash'])await run('decision wrong '+k,f=>edit(f,1,v=>v[k]+='x'));
 await run('decision wrong grantIssue',f=>edit(f,1,v=>v.grantIssue+=7));
 await run('issue moved to other frame',f=>{f.issues[1].frame=3});
 await run('issue from other job',f=>{f.issues[1].job=8});
 await run('grant authored by non-owner',f=>{f.issues[0].owner.id=2;f.comments[0].owner.id=2});
 await run('decision replied under owner issue',f=>{f.comments[1].issue=f.comments[0].issue});
 await run('grant deleted',f=>{f.comments.splice(0,1);f.issues.splice(0,1)});
 await run('server shape changed same revision',f=>{f.shapes[0].elements[0].points=[...f.shapes[0].elements[0].points];f.shapes[0].elements[0].points[0]+=.5});
 await run('unsaved edits',f=>f.unsaved(true));
 await run('pagination overflow',f=>{for(let i=0;i<101;i++)f.issues.push({id:2000+i,job:7,frame:0,owner:{id:3}})});
});
test('P6 invalidation with two receipts (two tabs)',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);
 await Promise.allSettled([p.review(f.frame(),f.meta(),()=>true),f.provider().review(f.frame(),f.meta(),()=>true)]);
 log('P6 receipts',f.comments.length-1);assert.equal(await p.resolve(f.frame(),f.meta()),null,'concurrent receipts are ambiguous');p.invalidate(0);const revived=await p.resolve(f.frame(),f.meta());log('P6 revives after one invalidate',!!revived);assert.equal(revived,null);
});
test('P7 imported fallback on non-fixture job works with no network; invalidation persists',async()=>{
 const f=setup();const small={...snapshot()};const permission=f.permission;const a=new CvatReadOnlyAdapter(permission);a.update(origin,small);
 const seed={ref:{contentHash:'h'},approvedBy:'x',approvedAtMs:1};let n=0;
 const p=new NativeReviewProvider(a,permission,()=>null,()=>({origin,path:'/tasks/3/jobs/7'}),async()=>{n++;throw Error('no net')},{readFrame:async()=>{throw Error('no')}},()=>true,{resolve:async()=>seed});
 const s=a.getState();assert(await p.resolve(s.frame,a.getMetadata()));log('P7 eligibility',await p.eligibility(s.frame,a.getMetadata()));log('P7 requests',n);assert.equal(n,0);
 p.invalidate(0);assert.equal(await p.resolve(s.frame,a.getMetadata()),null);
});
