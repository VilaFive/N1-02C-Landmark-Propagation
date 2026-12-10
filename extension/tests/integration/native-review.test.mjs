/** In-memory public API fixture only; these are not human decisions or CVAT-server evidence. */
import test from 'node:test';import assert from 'node:assert/strict';
import {snapshot,labels,origin} from './real-adapter-fixture.mjs';
import {CvatReadOnlyAdapter} from '../../../dist/extension/src/adapter/live.js';
import {NativeReviewProvider} from '../../../dist/extension/src/integration/native-review.js';
import {fixtureRgba,FIXTURE_WIDTH as W,FIXTURE_HEIGHT as H} from '../../../dist/extension/src/integration/synthetic-fixture.js';
import {StepControls} from '../../../dist/extension/src/integration/step-session.js';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {createStepTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {makeTexture} from '../../../research/tracking/synthetic-fixtures.mjs';
import {NativeApplyWriter} from '../../../dist/extension/src/integration/apply.js';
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
 // Declared fault/paging hooks: fault(url) may return a Response or throw (network/timeout).
 let fault=null,perPage=0,pageShape=b=>b;
 const page=(list,u)=>{if(!perPage)return pageShape({count:list.length,results:list,next:null},1);const n=Number(u.searchParams.get('page')??1),next=new URL(u.href);next.searchParams.set('page',String(n+1));
   return pageShape({count:list.length,results:list.slice((n-1)*perPage,n*perPage),next:n*perPage<list.length?next.href:null},n);};
 const fetcher=async(url,opts)=>{requests.push([url,opts.method]);if(fault){const injected=await fault(new URL(url));if(injected)return injected;}if(deny)return new Response('{}',{status:403});const u=new URL(url),p=u.pathname;
   const data=p==='/api/users/self'?{id:actor,username:'fixture-'+actor}:p==='/api/tasks/3'?{owner:{id:1}}:p==='/api/jobs/7'?{updated_date:revision,assignee:{id:assignee,username:'fixture-reviewer'}}:p==='/api/jobs/7/annotations'?{shapes,tags:[],tracks:[]}:p==='/api/issues'?page(issues,u):p==='/api/comments'?page(comments.filter(c=>c.issue===Number(u.searchParams.get('issue_id'))),u):null;
   assert(data,'unexpected GET '+url);return Response.json(data);
 };
 const pixels={readFrame:async n=>({cvatFrame:n,originalFrame:n,pixels:{width:W,height:H,rgba:fixtureRgba(n)}})};
 const provider=()=>new NativeReviewProvider(adapter,permission,()=>api,()=>({origin,path:'/tasks/3/jobs/7'}),fetcher,pixels,()=>confirmed,{resolve:async()=>null});
 return {adapter,native,permission,api,job,issues,comments,requests,shapes,pixels,provider,frame:()=>adapter.getState().frame,meta:()=>adapter.getMetadata(),actor:n=>actor=n,assign:n=>assignee=n,revision:v=>revision=v,unsaved:v=>unsaved=v,confirm:v=>confirmed=v,deny:v=>deny=v,
  fault:fn=>fault=fn,paging:(n,shape=b=>b)=>{perPage=n;pageShape=shape;},revocations:()=>comments.filter(c=>JSON.parse(c.message).schema==='vf50-review-revoke-v1')};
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

// ---- E1/E4: authority states, no barrier on unverifiable reads, complete audit paging ----
const once=(match,make)=>{let used=false;return u=>{if(used||!match(u))return;used=true;return make(u);};};
const faults={http500:()=>new Response('{}',{status:500}),timeout:()=>{throw new DOMException('declared timeout','TimeoutError');},network:()=>{throw new TypeError('declared network failure');}};
const AUTHORITY=['/api/issues','/api/comments','/api/tasks/3','/api/jobs/7','/api/jobs/7/annotations'];
async function reviewed(){const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);const seed=await p.resolve(f.frame(),f.meta());assert(seed);return {f,p,seed};}
for(const kind of Object.keys(faults))for(const path of AUTHORITY)test(`${kind} on ${path} is unverified: no barrier, proof kept, retry re-reads everything`,async()=>{
 const {f,p,seed}=await reviewed();f.fault(once(u=>u.pathname===path,faults[kind]));
 const first=await p.check(seed,f.meta());assert.equal(first.status,'unverified');assert.match(first.reason,kind==='http500'?/HTTP 500/:kind==='timeout'?/quá thời gian/:/lỗi mạng/);
 assert.equal(f.revocations().length,0);assert.equal(await p.validate(seed,f.meta()),true,'the next explicit check succeeds');
 const before=f.requests.length;assert.deepEqual(await p.check(seed,f.meta()),{status:'valid',reason:''});
 const fresh=f.requests.slice(before).map(r=>new URL(r[0]).pathname);for(const need of AUTHORITY)assert(fresh.includes(need),'retry re-reads '+need);
 assert(await f.provider().resolve(f.frame(),f.meta()),'other browsers still resolve the unchanged review');assert(f.requests.every(r=>r[1]==='GET'));
});
test('HTTP403 is invalid (fail closed) without writing a barrier; restored access validates the same proof',async()=>{
 const {f,p,seed}=await reviewed();f.deny(true);const denied=await p.check(seed,f.meta());assert.equal(denied.status,'invalid');assert.match(denied.reason,/HTTP 403/);
 f.deny(false);assert.equal(f.revocations().length,0);assert.equal((await p.check(seed,f.meta())).status,'valid');
});
test('confirmed seed change is invalid, writes exactly one barrier and is never revived by Undo or a new provider',async()=>{
 const {f,p,seed}=await reviewed();f.native.skeletons[0].elements[0].points[0]+=.25;f.adapter.update(origin,f.native);
 const changed=await p.check(seed,f.meta());assert.equal(changed.status,'invalid');assert.match(changed.reason,/Seed native đã đổi/);
 f.native.skeletons[0].elements[0].points[0]-=.25;f.adapter.update(origin,f.native);
 assert.equal((await p.check(seed,f.meta())).status,'revoked');assert.equal(f.revocations().length,1);
 const barrier=JSON.parse(f.revocations()[0].message);assert.equal(f.revocations()[0].owner.id,2);assert.equal(barrier.proofs.length,1);assert.match(barrier.proofs[0],/^issue:\d+:[a-f0-9]{64}$/);
 assert.equal(await f.provider().resolve(f.frame(),f.meta()),null);
});
test('a barrier written by another browser is reported as revoked without a duplicate barrier',async()=>{
 const {f,p,seed}=await reviewed();const q=f.provider();assert(await q.resolve(f.frame(),f.meta()));q.invalidate(0);await q.resolve(f.frame(),f.meta());
 assert.equal(f.revocations().length,1);assert.equal((await p.check(seed,f.meta())).status,'revoked');assert.equal(f.revocations().length,1);
});
test('complete audit is read across every issue/comment page',async()=>{
 const {f,p,seed}=await reviewed();for(let i=0;i<4;i++)f.issues.push({id:5000+i,job:7,frame:0,owner:{id:3}});f.paging(1);
 assert.equal((await p.check(seed,f.meta())).status,'valid');assert(f.requests.some(r=>new URL(r[0]).pathname==='/api/issues'&&new URL(r[0]).searchParams.get('page')==='6'));
});
const foreign=b=>{if(!b.next)return b;const u=new URL(b.next);u.host='evil.example';return {...b,next:u.href};};
for(const [name,shape] of [['missing page',(b,n)=>n===2?{...b,next:null}:b],['foreign next page',foreign],['shifted duplicate',(b,n)=>n===2?{...b,results:[{id:100,job:7,frame:0,owner:{id:1}}]}:b],['filter dropped',(b)=>b.next?{...b,next:b.next.replace('job_id=7','job_id=8')}:b]])
 test(`incomplete audit (${name}) is unverified, hides no barrier and writes none`,async()=>{
  const {f,p,seed}=await reviewed();const q=f.provider();assert(await q.resolve(f.frame(),f.meta()));q.invalidate(0);await q.resolve(f.frame(),f.meta());
  assert.equal(f.revocations().length,1);f.paging(1,shape);
  const partial=await p.check(seed,f.meta());assert.equal(partial.status,'unverified',name);assert.equal(f.revocations().length,1);
  f.paging(0);assert.equal((await p.check(seed,f.meta())).status,'revoked','complete read sees the barrier that the partial page hid');
 });
// Review finding on #65: an HTTP200 page without the pagination envelope is not a complete read.
const envelopes={'no count, no next':b=>({results:b.results}),'no count':b=>({results:b.results,next:null}),'null count':b=>({...b,count:null}),
 'no next':b=>({count:b.count,results:b.results}),'negative count':b=>({...b,count:-1})};
async function unverifiedThenSame(f,p,seed,label){
 const partial=await p.check(seed,f.meta());assert.equal(partial.status,'unverified',label);assert.equal(f.revocations().length,0);
 f.fault(null);f.paging(0);assert.deepEqual(await p.check(seed,f.meta()),{status:'valid',reason:''});
 assert(await f.provider().resolve(f.frame(),f.meta()),'other browsers still resolve the unchanged review');
}
for(const [name,shape] of Object.entries(envelopes))for(const path of ['/api/issues','/api/comments'])
 test(`incomplete envelope (${name}) on ${path} is unverified: no barrier; the same proof validates afterwards`,async()=>{
  const {f,p,seed}=await reviewed();
  // The partial page also hides rows: grant issue only, or no comments.
  const list=path==='/api/issues'?f.issues.slice(0,1):[];
  f.fault(once(u=>u.pathname===path,()=>Response.json(shape({count:list.length,results:list,next:null}))));
  await unverifiedThenSame(f,p,seed,name);
 });
test('total count that shifts between audit pages is unverified and writes no barrier',async()=>{
 const {f,p,seed}=await reviewed();f.paging(1,(b,n)=>n===2?{...b,count:b.count+1}:b);
 await unverifiedThenSame(f,p,seed,'shifting count');
});

// ---- Combined in-memory composition: real provider + real StepControls + actual M1 tracker ----
const until=async(fn,label='condition')=>{for(let i=0;i<2000;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('timed out: '+label);};
const nativeAt=n=>({...snapshot(n),width:W,height:H,stopFrame:7,frameNumbers:[0,1,2,3,4,5,6,7]});
/** Real NativeApplyWriter over a CVAT public-API stand-in (collection per frame); puts counted. grant=null: no Apply grant. */
function realWriter(f,grant){
 const natives={},puts=[];let current=0;
 class ObjectState{constructor(v){Object.assign(this,v);}}
 const toState=(n,s)=>({label:{id:s.labelId},clientID:s.clientId,serverID:null,group:{id:0},frame:n,shapeType:'skeleton',objectType:'shape',outside:false,points:[],source:s.source??'manual',
  elements:s.elements.map(p=>({label:{id:p.labelId},clientID:p.clientId,serverID:null,points:[...p.points],outside:p.outside,occluded:p.occluded,hidden:false}))});
 let id=9000;const job={id:7,taskId:3,startFrame:0,stopFrame:7,labels:f.job.labels,annotations:{get:async n=>(n===0?f.native.skeletons:natives[n]??[]).map(s=>toState(n,s)),
  put:async objs=>{puts.push(objs.length);const ids=[];for(const o of objs){const sid=id++;ids.push(sid);(natives[o.frame]??=[]).push({labelId:o.label.id,clientId:sid,source:o.source,elements:o.elements.map(e=>({labelId:e.label.id,clientId:id++,points:[...e.points],outside:!!e.outside,occluded:!!e.occluded}))});}return ids;}}};
 const api={store:{getState:()=>({annotation:{job:{instance:job,saving:false},player:{frame:{number:current}},annotations:{}}})},core:{classes:{ObjectState}},actionCreators:{changeFrameAsync:n=>({n})},dispatch:async()=>{}};
 const w=new NativeApplyWriter(f.adapter,f.permission,{job:grant},()=>api,()=>({origin,path:'/tasks/3/jobs/7'}),()=>true);
 return {writer:w,puts,at:n=>current=n};
}
const JOB_GRANT={origin,version:'2.83.0',kind:'job',use:'test',grantedBy:'Lead test',grantedAt:'2026-12-10T10:00:00.000Z',purpose:'unit test',confirm:{localOnly:true,notGold:true,notMeasurement:true,dataUse:true},jobs:{7:{taskId:3,sequenceId:'synthetic',first:1,last:7}}};
async function combined(grant,hold){
 const f=setup(),p=f.provider();await p.createGrant(f.frame(),f.meta(),1,2,()=>true);f.actor(2);await p.review(f.frame(),f.meta(),()=>true);
 const texture=makeTexture(W,H),real=await createStepTracker('m1');let calls=0;
 const tracker={...real,track:async(i,s)=>{if(++calls===2&&hold)await hold.promise;return real.track(i,s);}};
 const pixels=new CvatPixelReader(f.adapter,f.permission,{origin:()=>origin,path:()=>'/tasks/3/jobs/7',fetch:async()=>new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}}),decode:async()=>texture.slice()});
 const rw=realWriter(f,grant);
 const c=new StepControls(f.adapter,{pixels,approvals:p,tracker,method:'M1',writer:rw.writer,originalFrames:{7:f.permission.jobs[7].originalFrames}});
 await until(()=>c.getState().canStart,'reviewed seed adopted');return {f,p,c,pixels,rw};
}
test('combined provider+session: HTTP500 at Start, Resume and pre-put block without barrier; explicit retry re-verifies and proceeds',{timeout:120000},async()=>{
 let release;const hold={promise:new Promise(r=>release=r)};
 const {f,c,pixels,rw}=await combined(JOB_GRANT,hold);const issue500=()=>f.fault(once(u=>u.pathname==='/api/issues',faults.http500));
 try{
  issue500();c.start();await until(()=>c.getState().phase!=='running','start check');
  let s=c.getState();assert.match(s.reason,/Chưa xác minh được bằng chứng review.*HTTP 500.*Bắt đầu lại/);assert.equal(s.canStart,true);assert.equal(s.progress.done,0);assert.equal(f.revocations().length,0);
  c.start();await until(()=>c.getState().progress.done===1,'first step');c.stop();release();await until(()=>c.getState().canResume,'paused');
  issue500();c.resume();await until(()=>c.getState().phase!=='running','resume check');
  s=c.getState();assert.match(s.reason,/Chưa xác minh.*HTTP 500.*Tiếp tục lại/);assert.equal(s.canResume,true);assert.equal(s.progress.done,1);assert.equal(f.revocations().length,0);
  c.resume();await until(()=>c.getState().phase==='done','resume to done');assert.doesNotMatch(c.getState().reason,/Chưa xác minh/);
  rw.at(1);f.adapter.update(origin,nativeAt(1));const draft=c.getDraft();assert(draft);await until(()=>c.getFrameView().apply.access==='ok','access');
  const v=c.getFrameView();assert.equal(v.apply.canFrame,true,v.apply.reason??'');
  // Pre-put authority check hits HTTP 500: nothing is written, nothing revoked, the proposal stays for an explicit retry.
  issue500();await c.applyFrame();const fb=c.getFrameView().feedback;assert.equal(fb.tone,'error');assert.match(fb.text,/Anchor frame 0: chưa kiểm được.*HTTP 500.*chưa ghi annotation/);
  assert.equal(rw.puts.length,0);assert.equal(c.getDraft(),draft);assert.equal(c.getFrameView().apply.canFrame,true);assert.equal(f.revocations().length,0);
  await c.applyFrame();assert.equal(rw.puts.length,1);assert.equal(rw.puts[0],v.counts.readyGroups,'exactly the eligible groups, once');assert.equal(c.getFrameView().feedback.tone,'ok');assert.equal(f.revocations().length,0);
  f.adapter.update(origin,f.native);assert(await f.provider().resolve(f.frame(),f.meta()),'review never revoked by transient faults');
 }finally{release();c.dispose();pixels.dispose();}
});
test('combined provider+session: confirmed seed change revokes, clears proposals and Undo cannot revive',{timeout:120000},async()=>{
 const {f,c,pixels,rw}=await combined(null);
 try{
  c.start();await until(()=>c.getState().phase==='done','tracking');f.adapter.update(origin,nativeAt(2));assert(c.getDraft());
  assert.equal(c.getFrameView().apply.granted,false,'no Apply grant: nothing can be written');
  f.adapter.update(origin,f.native);await until(()=>c.getState().canStart,'back at seed');
  f.native.skeletons[0].elements[0].points[0]+=.5;f.adapter.update(origin,f.native);await until(()=>f.revocations().length===1,'barrier');
  assert.equal(c.getState().canStart,false);f.native.skeletons[0].elements[0].points[0]-=.5;f.adapter.update(origin,f.native);
  await new Promise(r=>setTimeout(r,50));assert.equal(c.getState().canStart,false);assert.equal(c.getReviewState().canReseed,false);
  f.adapter.update(origin,nativeAt(2));assert.equal(c.getDraft(),null,'no applicable proposal from the revoked seed');assert.equal(rw.puts.length,0);
 }finally{c.dispose();pixels.dispose();}
});

