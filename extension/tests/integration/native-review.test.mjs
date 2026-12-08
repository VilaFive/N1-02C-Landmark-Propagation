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
 let actor=1,revision='2026-12-05T00:00:00Z',unsaved=false,confirmed=true,deny=false,serial=100,assignee=2;
 const issues=[],comments=[],requests=[];
 const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:labels().map(l=>({id:l.id,name:l.name,type:l.type,structure:{sublabels:l.children,svg:{querySelectorAll:kind=>(kind==='circle'?l.nodes.map(n=>({'data-node-id':n.nodeId,'data-label-id':String(n.labelId)})):l.edges.map(e=>({'data-node-from':e[0],'data-node-to':e[1]}))).map(attrs=>({getAttribute:key=>attrs[key]}))}}})),annotations:{get:async()=>native.skeletons.map(s=>({label:{id:s.labelId},clientID:s.clientId,serverID:s.serverId,group:{id:s.groupId},frame:0,shapeType:s.shapeType,objectType:s.objectType,outside:s.outside,points:[],elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:p.serverId,points:p.points,outside:p.outside,occluded:p.occluded,hidden:false}))})),hasUnsavedChanges:()=>unsaved,put:()=>{throw Error('Review cannot put annotations');}},openIssue:async(issue,message)=>{
   const row={id:serial++,job:issue.job,frame:issue.frame,owner:{id:actor}};issues.push(row);comments.push({id:serial++,issue:row.id,owner:{id:actor},message,created_date:'2026-12-05T00:01:00Z'});return row;
 }};
 const api={store:{getState:()=>({annotation:{job:{instance:job}}})},core:{classes:{Issue:class{constructor(v){Object.assign(this,v);}}}}};
 const fetcher=async(url,opts)=>{requests.push([url,opts.method]);if(deny)return new Response('{}',{status:403});const u=new URL(url),p=u.pathname;
   const data=p==='/api/users/self'?{id:actor,username:'fixture-'+actor}:p==='/api/tasks/3'?{owner:{id:1}}:p==='/api/jobs/7'?{updated_date:revision,assignee:{id:assignee,username:'fixture-reviewer'}}:p==='/api/jobs/7/annotations'?{shapes,tags:[],tracks:[]}:p==='/api/issues'?{results:issues,next:null}:p==='/api/comments'?{results:comments.filter(c=>c.issue===Number(u.searchParams.get('issue_id'))),next:null}:null;
   assert(data,'unexpected GET '+url);return Response.json(data);
 };
 const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:W,height:H,rgba:fixtureRgba(n)}})};
 const provider=()=>new NativeReviewProvider(adapter,permission,()=>api,()=>({origin,path:'/tasks/3/jobs/7'}),fetcher,pixels,()=>confirmed,{resolve:async()=>null});
 return {adapter,native,permission,api,job,issues,comments,requests,shapes,pixels,provider,frame:()=>adapter.getState().frame,meta:()=>adapter.getMetadata(),actor:n=>actor=n,assign:n=>assignee=n,revision:v=>revision=v,unsaved:v=>unsaved=v,confirm:v=>confirmed=v,deny:v=>deny=v};
}
test('server-owned grant and independent reviewer receipt transfer across provider/browser sessions',async()=>{
 const f=setup(),p=f.provider();assert.equal(await p.resolve(f.frame(),f.meta()),null);await p.createGrant(f.frame(),f.meta(),1,2,()=>true);
 assert.equal((await p.eligibility(f.frame(),f.meta())).canReview,false);f.actor(2);assert.equal((await p.eligibility(f.frame(),f.meta())).canReview,true);
 const issue=await p.review(f.frame(),f.meta(),()=>true);assert.equal(f.comments.length,2);assert.equal(f.issues[1].id,issue);
 const other=f.provider(),seed=await other.resolve(f.frame(),f.meta());assert(seed);assert.equal(seed.ref.cvatFrame,0);assert.equal(seed.guideline,'VF50-BP1');
 assert(f.requests.every(r=>r[1]==='GET'));await assert.rejects(p.review(f.frame(),f.meta(),()=>true),/đã review/);assert.equal(f.comments.length,2);
});
test('local/self-claimed actor and unauthorized server issue owner cannot approve',async()=>{
 const f=setup(),p=f.provider();await assert.rejects(p.createGrant(f.frame(),f.meta(),1,1,()=>true),/độc lập/);
 f.actor(3);await assert.rejects(p.createGrant(f.frame(),f.meta(),1,2,()=>true),/owner/);f.actor(1);await p.createGrant(f.frame(),f.meta(),1,2,()=>true);
 await assert.rejects(p.review(f.frame(),f.meta(),()=>true),/tự review/);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 f.comments[1].owner.id=3;assert.equal(await p.resolve(f.frame(),f.meta()),null);f.comments[1].owner.id=2;f.issues[0].owner.id=3;assert.equal(await p.resolve(f.frame(),f.meta()),null);
});
test('Save on another frame preserves reviewed root; actual native change needs new review',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 f.revision('2026-12-05T00:02:00Z');assert(await p.resolve(f.frame(),f.meta()));await assert.rejects(p.review(f.frame(),f.meta(),()=>true),/đã review/);
 f.revision('2026-12-05T00:00:00Z');f.native.skeletons[0].elements[0].points[0]+=.25;f.adapter.update(origin,f.native);
 assert.equal(await p.resolve(f.frame(),f.meta()),null);assert.equal((await p.eligibility(f.frame(),f.meta())).canReview,false);
});
test('unsaved annotation, cancellation, stale context, missing public API and HTTP403 fail closed',async()=>{
 for(const kind of ['unsaved','cancel','stale','api','deny']){
   const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);
   if(kind==='unsaved')f.unsaved(true);if(kind==='cancel')f.confirm(false);if(kind==='api')delete f.api.core.classes.Issue;if(kind==='deny')f.deny(true);
   await assert.rejects(p.review(f.frame(),f.meta(),()=>kind!=='stale'));assert.equal(f.comments.length,1,kind);
 }
});
test('renamed real pixels cannot create native review evidence; no fabricated identity fallback',async()=>{
 const f=setup(),p=f.provider();f.pixels.readFrame=async()=>({pixels:{width:W,height:H,rgba:new Uint8ClampedArray(W*H*4)}});
 await assert.rejects(p.createGrant(f.frame(),f.meta(),1,2,()=>true),/Pixel/);assert.equal(f.issues.length,0);
});
test('observed correction invalidates consumed evidence even after Undo; a new human review is required',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);assert(await p.resolve(f.frame(),f.meta()));
 p.invalidate(0);assert.equal(await p.resolve(f.frame(),f.meta()),null);assert.equal((await p.eligibility(f.frame(),f.meta())).canReview,true);
 await p.review(f.frame(),f.meta(),()=>true);assert(await p.resolve(f.frame(),f.meta()));
});

for(const kind of ['grant','decision','assignment','native-root'])test('pinned review proof is revalidated and never revived after '+kind+' changes',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const seed=await p.resolve(f.frame(),f.meta());assert(seed);assert.equal(await p.validate(seed,f.meta()),true);
 const issues=[...f.issues];
 if(kind==='grant')f.issues.splice(0,1);if(kind==='decision')f.issues.splice(1,1);if(kind==='assignment')f.assign(3);
 if(kind==='revision')f.revision('2026-12-05T00:09:00Z');if(kind==='native-root')f.native.skeletons[0].elements[0].points[0]+=.5;
 assert.equal(await p.validate(seed,f.meta()),false);
 f.issues.splice(0,f.issues.length,...issues);f.assign(2);f.revision('2026-12-05T00:00:00Z');if(kind==='native-root')f.native.skeletons[0].elements[0].points[0]-=.5;
 assert.equal(await p.validate(seed,f.meta()),false);assert.equal(await p.resolve(f.frame(),f.meta()),null);
});

test('unsaved target changes do not revoke an unchanged reviewed root; unsaved root edits do',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const seed=await p.resolve(f.frame(),f.meta());f.unsaved(true);assert.equal(await p.validate(seed,f.meta()),true);
 f.native.skeletons[0].elements[0].points[0]+=.25;assert.equal(await p.validate(seed,f.meta()),false);
});

test('Save unrelated frame preserves pinned proof across browser; changing saved root never does',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const seed=await p.resolve(f.frame(),f.meta());f.revision('2026-12-05T10:00:00Z');
 assert.equal(await p.validate(seed,f.meta()),true);assert(await f.provider().resolve(f.frame(),f.meta()));
 f.shapes[0].elements[0].points=[...f.shapes[0].elements[0].points];f.shapes[0].elements[0].points[0]+=.5;
 assert.equal(await p.validate(seed,f.meta()),false);assert.equal(await f.provider().resolve(f.frame(),f.meta()),null);
});

test('durable revocation crosses providers and blocks old proof after Undo/reload',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const q=f.provider(),seed=await p.resolve(f.frame(),f.meta()),other=await q.resolve(f.frame(),f.meta());assert(seed&&other);
 p.invalidate(0);assert.equal(await p.validate(seed,f.meta()),false);await p.resolve(f.frame(),f.meta());
 assert(f.comments.some(c=>JSON.parse(c.message).schema==='vf50-review-revoke-v1'));
 assert.equal(await q.validate(other,f.meta()),false);assert.equal(await f.provider().resolve(f.frame(),f.meta()),null);
 await p.review(f.frame(),f.meta(),()=>true);assert(await f.provider().resolve(f.frame(),f.meta()));assert.equal(await p.validate(seed,f.meta()),false);
});

test('concurrent receipts fail closed until authenticated barrier and fresh decision',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);
 await Promise.allSettled([p.review(f.frame(),f.meta(),()=>true),f.provider().review(f.frame(),f.meta(),()=>true)]);
 assert.equal(f.comments.filter(c=>JSON.parse(c.message).schema==='vf50-review-decision-v1').length,2);
 assert.equal(await p.resolve(f.frame(),f.meta()),null);p.invalidate(0);await p.resolve(f.frame(),f.meta());
 await p.review(f.frame(),f.meta(),()=>true);assert(await f.provider().resolve(f.frame(),f.meta()));
});

test('late invalidation from an old browser never revokes a new independent receipt',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const q=f.provider(),old=await q.resolve(f.frame(),f.meta());assert(old);assert(await p.resolve(f.frame(),f.meta()));p.invalidate(0);assert.equal(await p.resolve(f.frame(),f.meta()),null);
 await p.review(f.frame(),f.meta(),()=>true);const fresh=await p.resolve(f.frame(),f.meta());assert(fresh);
 assert.equal(await q.validate(old,f.meta()),false);await q.resolve(f.frame(),f.meta());
 assert.equal(await p.validate(fresh,f.meta()),true);assert(await f.provider().resolve(f.frame(),f.meta()));
});

test('unverified or forged revocation cannot grant permission or restore an invalidated proof',async()=>{
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);const seed=await p.resolve(f.frame(),f.meta());
 f.pixels.readFrame=async()=>{throw Error('declared revocation pixel failure');};p.invalidate(0);
 assert.equal(await p.validate(seed,f.meta()),false);assert.equal(await p.resolve(f.frame(),f.meta()),null);assert.equal((await p.eligibility(f.frame(),f.meta())).canReview,false);
 assert.equal(f.comments.filter(c=>JSON.parse(c.message).schema==='vf50-review-revoke-v1').length,0);
});
