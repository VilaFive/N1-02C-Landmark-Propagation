/** Combined synthetic runtime: the SHIPPED entry composition (NativeReviewProvider + SyntheticApplyWriter
 * + StepControls + actual M2) on CVAT 2.83.0 with two real accounts. No approval stub is injected:
 * the reviewer confirms through the shipped V button and the annotator reseeds/tracks/Applies through
 * the shipped V. Scripted clicks are NOT a human review decision. Known numeric fixture only; no DMD/gold.
 * Lead one-time setup (createGrant) uses the packaged provider class from the same build, as before.
 * Faults: one declared HTTP500 on the provider's paged /api/issues read at Start, Resume and pre-put.
 * Args: playwright chrome package config-root fixture-job.json root-frame output-dir
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [pw,chrome,packArg,configArg,jobFile,rootArg,outArg]=process.argv.slice(2);
const {chromium}=await import(pathToFileURL(path.resolve(pw)).href),pack=path.resolve(packArg),out=path.resolve(outArg);
await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile(path.join(configArg,'.local/vf043/accounts.json'),'utf8')),job=JSON.parse(await readFile(jobFile,'utf8'));
const fixture=await import(pathToFileURL(path.join(pack,'extension/src/integration/synthetic-fixture.js')).href);
assert.equal(job.fixture,fixture.FIXTURE_ID,'combined runtime requires the known numeric fixture');
// Needs only two empty frames after the saved root; the downstream empty frame doubles as the
// neutral frame used to leave and re-observe. root+3 is only read as pixels (Resume hold).
const root=Number(rootArg),target=root+1,downstream=root+2,away=downstream,base='http://localhost:8080';
assert(Number.isInteger(root)&&root>=0&&root+3<fixture.FIXTURE_FRAMES,'root, two empty targets and one later frame');
const checks=[],writes=[],blocked=[],foreign=[],audits=[],errors=[],faults=[],reads=[],dialogs=[],contexts=[];
let saving=false,issueFaults=0,holdPixel=null;
const pass=s=>{checks.push(s);console.log('PASS',s);};
const sequenceId='synthetic-review-noise';
const permission={origin:base,version:'2.83.0',jobs:{[job.job_id]:{sequenceId,readPixels:true,ungroupedDriverId:'fixture-driver',originalFrames:Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]))}}};
const applyGrant={origin:base,version:'2.83.0',kind:'synthetic',jobs:{[job.job_id]:{taskId:job.task_id,sequenceId,frames:[target,downstream],fixture:fixture.FIXTURE_ID}}};
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const canonical=shapes=>[...shapes].sort((a,b)=>a.id-b.id).map(s=>({...s,elements:[...s.elements].sort((a,b)=>a.id-b.id)}));
let workspace=null;const ALL=Array.from({length:50},(_,i)=>i).join(',');
async function launch(role,account){
 const ctx=await chromium.launchPersistentContext(path.join(out,role+'-profile-'+Date.now()),{executablePath:chrome,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});contexts.push(ctx);
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:account.username,password:account.password}})).status(),200);
 await ctx.route('**/api/jobs/*/annotations*',async route=>{const r=route.request(),fixtureOnly=new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`;
  if(r.method()==='GET'&&fixtureOnly)return route.continue();if(saving&&role==='owner'&&fixtureOnly){writes.push({role,method:r.method()});return route.continue();}
  blocked.push({role,method:r.method(),path:new URL(r.url()).pathname});return route.abort();});
 await ctx.route('**/api/issues*',async route=>{const r=route.request(),u=new URL(r.url());
  if(r.method()==='GET'&&role==='owner'&&issueFaults>0&&u.searchParams.get('page_size')==='100'){issueFaults--;faults.push(u.pathname+u.search);return route.fulfill({status:500,contentType:'application/json',body:'{"detail":"declared synthetic fault"}'});}
  if(r.method()!=='GET')audits.push({role,method:r.method()});return route.fallback();});
 await ctx.route('**/api/jobs/*/data?*',async route=>{const u=new URL(route.request().url());if(holdPixel&&role==='owner'&&u.searchParams.get('quality')==='original'&&Number(u.searchParams.get('number'))===holdPixel.frame){const held=holdPixel;holdPixel=null;held.enter();await held.pending;}return route.fallback();});
 // Registered last, so it runs first: other jobs/tasks are aborted and recorded (scope of the claim).
 await ctx.route('**/api/**',async route=>{const r=route.request(),u=new URL(r.url()),m=/^\/api\/(jobs|tasks)\/(\d+)(\/|$)/.exec(u.pathname);
  const other=(m&&Number(m[2])!==(m[1]==='jobs'?job.job_id:job.task_id))||[['job_id',job.job_id],['task_id',job.task_id]].some(([k,id])=>u.searchParams.has(k)&&Number(u.searchParams.get(k))!==id);
  if(other){foreign.push({role,method:r.method(),path:u.pathname,search:u.search});return route.abort();}
  if(r.method()==='GET'&&role==='owner')reads.push(u.pathname);return route.fallback();});
 return ctx;
}
// Synchronous predicate: an async one returns a (truthy) pending promise and can settle early.
async function ready(page,n){await page.waitForFunction(n=>{const el=document.getElementById('vilafive-extension');if(!el)return false;
 if(window.__rEntry!==el.dataset.vfEntry){window.__rEntry=el.dataset.vfEntry;window.__r=null;import(el.dataset.vfEntry).then(m=>{window.__r=m.getRuntime;});}
 const r=window.__r?.(),m=r?.adapter.getMetadata();return r?.adapter.getState().status==='ready'&&m?.currentCvatFrame===n&&!!r.adapter.getState().viewport&&!!r.controls;},n,{timeout:60000}).catch(async e=>{
  const seen=await page.evaluate(()=>{const r=window.__r?.();return {url:location.href,status:r?.adapter.getState().status??null,reason:r?.adapter.getState().reason??null,frame:r?.adapter.getMetadata()?.currentCvatFrame??null,controls:!!r?.controls};}).catch(()=>null);
  throw new Error(`not ready on frame ${n}: ${JSON.stringify(seen)}`,{cause:e});});}
async function move(page,n){const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');await input.blur();await ready(page,n);}
async function open(ctx,role,withApply){
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(role+': '+e.message));
 await page.goto(base+`/tasks/${job.task_id}/jobs/${job.job_id}?frame=0`);await page.locator('#vilafive-extension').waitFor({state:'attached'});const id=new URL(await page.locator('#vilafive-extension').getAttribute('data-vf-entry')).host;
 const options=await ctx.newPage();await options.goto(`chrome-extension://${id}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'fixture-read.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(permission))});await options.locator('#save').click();await options.locator('#status').filter({hasText:'Làm mới tab CVAT để dùng quyền này'}).waitFor();
 if(withApply){await options.locator('#apply-file').setInputFiles({name:'known-fixture-apply.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(applyGrant))});await options.locator('#apply-import').click();await options.locator('#apply-status').filter({hasText:'Đã nạp'}).waitFor();}
 await options.close();await page.reload();await ready(page,0);
 // Read-only public handle for collection/history checks and Lead grant setup. Never used to write annotations.
 await page.evaluate(()=>window.cvatUI.registerComponent(api=>{window.__api=api;return {name:'Declared synthetic combined probe',destructor(){},globalStateDidUpdate(){}};}));
 await page.evaluate(async permission=>{const r=window.__r(),{NativeReviewProvider}=await import(new URL('native-review.js',document.getElementById('vilafive-extension').dataset.vfEntry));
  window.__lead=new NativeReviewProvider(r.adapter,permission,()=>window.__api,()=>({origin:location.origin,path:location.pathname}),(u,o)=>fetch(u,o),r.pixels,t=>confirm(t),{resolve:async()=>null});},permission);
 await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();return page;
}
const state=page=>page.evaluate(()=>window.__r().controls.getState());
const why=page=>page.locator('#vilafive-extension .why');
const accept=page=>page.once('dialog',d=>{dialogs.push(d.message());d.accept();});
const collection=(page,n)=>page.evaluate(async n=>(await window.__api.store.getState().annotation.job.instance.annotations.get(n,true,[])).length,n);
const grant=(page,ids)=>{accept(page);return page.evaluate(({u,v})=>{const r=window.__r();return window.__lead.createGrant(r.adapter.getState().frame,r.adapter.getMetadata(),u,v,()=>true);},ids);};
// Job is in validation stage (needed for the assigned reviewer), so CVAT opens the Review
// workspace where shapes cannot be dragged. Switching the UI workspace is client-side only.
async function standard(page){const sel=page.locator('.cvat-workspace-selector');if(!await sel.count())return 'absent';const now=(await sel.innerText()).trim();if(/standard/i.test(now))return now;
 // The open V panel covers the selector: collapse it, switch, reopen (UI only).
 await page.getByRole('button',{name:'Thu gọn VilaFive',exact:true}).click();
 await sel.click();await page.locator('.cvat-workspace-selector-dropdown .ant-select-item-option').filter({hasText:/^Standard$/}).click();await page.waitForTimeout(500);
 await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();return now+' -> '+(await sel.innerText()).trim();}
async function drag(page){workspace=await standard(page);const before=await page.evaluate(()=>({meta:window.__r().adapter.getMetadata(),faces:JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))}));
 // Pick a point the pointer can actually hit: the open V panel may cover part of the canvas.
 const hit=await page.evaluate(ids=>{for(const id of ids){const el=document.getElementById('cvat_canvas_shape_'+id);if(!el)continue;const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  const top=document.elementFromPoint(x,y);if(top===el)return {x,y};}return null;},before.meta.skeletons.flatMap(k=>k.elements.map(e=>e.clientId)));
 assert(hit,'a native landmark must be reachable outside the V panel');const {x,y}=hit;
 // CVAT activates a shape on hover and only then drags it; a first gesture may just activate.
 const changed=()=>page.waitForFunction(b=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))!==b,before.faces,{timeout:5000}).then(()=>true,()=>false);
 for(let attempt=0;attempt<3;attempt++){await page.mouse.move(x-3,y-3);await page.mouse.move(x,y,{steps:3});await page.waitForTimeout(400);await page.mouse.down();await page.mouse.move(x+9,y+6,{steps:12});await page.waitForTimeout(100);await page.mouse.up();if(await changed())break;}
 await page.waitForFunction(b=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))!==b,before.faces).catch(async e=>{await page.screenshot({path:path.join(out,'drag-failure.png')});
  const seen=await page.evaluate(({x,y})=>{const t=document.elementFromPoint(x,y);return {top:t?.id||t?.tagName,cls:String(t?.className?.baseVal??t?.className??''),faces:window.__r().adapter.getState().frame.faces.length,skeletons:window.__r().adapter.getMetadata().skeletons.length};},{x,y});throw new Error('native drag not observed at '+JSON.stringify({x,y,seen,workspace}),{cause:e});});return before.faces;}
// The reviewer arrives at the frame after the grant exists, so arrival is the observation.
async function review(page,frame){if(await page.evaluate(()=>window.__r().adapter.getMetadata().currentCvatFrame)!==frame)await move(page,frame);const button=page.getByRole('button',{name:'Xác nhận review độc lập',exact:true});await button.waitFor({timeout:30000});accept(page);await button.click();
 await why(page).filter({hasText:'Đã review độc lập'}).waitFor({timeout:30000});return Number(/issue #(\d+)/.exec(await why(page).innerText())[1]);}
// A session without a seed adopts a matching receipt on observation; an existing different seed
// needs the explicit "Dùng seed đã duyệt" action. Either way Start must be bound to this frame.
async function reseed(page,frame){await move(page,away);await move(page,frame);
 await page.waitForFunction(()=>{const c=window.__r().controls;return c.getState().canStart||c.getReviewState().canReseed;},null,{timeout:30000});
 if(await page.evaluate(()=>window.__r().controls.getReviewState().canReseed)){await page.getByRole('button',{name:'Dùng seed đã duyệt',exact:true}).click();await page.waitForFunction(()=>window.__r().controls.getState().canStart,null,{timeout:30000});}
 const s=await state(page);assert.equal(s.currentFrame,frame);assert.equal(s.canStart,true);}
const providerReads=()=>reads.length;
const reread=from=>{const seen=new Set(reads.slice(from));return ['/api/issues','/api/comments',`/api/tasks/${job.task_id}`,`/api/jobs/${job.job_id}`,`/api/jobs/${job.job_id}/annotations`].every(p=>seen.has(p));};
try{
 const owner=await launch('owner',accounts.tracker),reviewer=await launch('reviewer',accounts.seed);
 const get=async route=>{assert(!/\/api\/(jobs|tasks)\/\d+/.test(route)||route.includes(`/jobs/${job.job_id}`)||route.includes(`/tasks/${job.task_id}`),'helper reads fixture only');const r=await owner.request.get(base+route);assert.equal(r.status(),200);return r.json();};
 const all=async route=>{const rows=[];let next=route,count=null;for(let page=0;next;page++){assert(page<50);const body=await get(next);if(page===0)count=body.count;rows.push(...body.results);next=body.next?(u=>u.pathname+u.search)(new URL(body.next)):null;}if(Number.isInteger(count))assert.equal(rows.length,count);return rows;};
 assert.equal((await get('/api/server/about')).version,'2.83.0');
 const [u,v,j,t,initial]=await Promise.all([get('/api/users/self'),(async()=>{const r=await reviewer.request.get(base+'/api/users/self');assert.equal(r.status(),200);return r.json();})(),get(`/api/jobs/${job.job_id}`),get(`/api/tasks/${job.task_id}`),get(`/api/jobs/${job.job_id}/annotations`)]);
 assert.equal(t.owner.id,u.id);assert.equal(j.assignee?.id,v.id);assert.notEqual(u.id,v.id);assert.equal((await reviewer.request.get(base+`/api/tasks/${job.task_id}`)).status(),200,'reviewer must read task owner; never elevated here');
 assert.equal(initial.shapes.filter(s=>s.frame===root).length,7);assert(!initial.shapes.some(s=>[target,downstream].includes(s.frame)),'targets must be empty; never overwrite');
 const issuesBefore=new Set((await all(`/api/issues?job_id=${job.job_id}&page_size=100`)).map(i=>i.id)),initialHash=digest(canonical(initial.shapes));
 pass('fixture preflight: owner/assigned reviewer distinct, saved root with 7 skeletons, empty targets, reviewer reads owner metadata');
 const lead=await open(owner,'owner',true),rev=await open(reviewer,'reviewer',false);
 await move(lead,root);await grant(lead,{u:u.id,v:v.id});await move(rev,root);const receiptRoot=await review(rev,root);
 assert.equal(digest(canonical((await get(`/api/jobs/${job.job_id}/annotations`)).shapes)),initialHash);pass('reviewer confirms through the shipped V; receipt is an issue, annotations untouched');
 await reseed(lead,root);assert.equal((await state(lead)).progress.done,0);pass('annotator session adopts the server receipt through the shipped V; no tracking/Apply yet');
 // Start: one declared HTTP500 on the provider audit read. Blocks, keeps seed, writes no barrier.
 let posts=audits.length;issueFaults=1;await lead.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();
 await why(lead).filter({hasText:'Chưa xác minh được bằng chứng review'}).waitFor({timeout:30000});
 let s=await state(lead);assert.equal(faults.length,1);assert.equal(s.canStart,true);assert.equal(s.progress.done,0);assert.match(s.reason,/HTTP 500.*Bắt đầu lại/);assert.equal(audits.length,posts,'no barrier POST');
 pass('Start: declared HTTP500 is unverified; tracking not started, seed kept, Start remains for explicit retry, no barrier');
 holdPixel={frame:root+3};let releasePixel,entered;holdPixel.pending=new Promise(r=>releasePixel=r);const seen=new Promise(r=>entered=r);holdPixel.enter=entered;
 let mark=providerReads();await lead.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();await seen;assert(reread(mark),'retry re-reads authority, seed and audit');
 await lead.waitForFunction(()=>window.__r().controls.getState().progress.done===2,null,{timeout:60000});await lead.getByRole('button',{name:'Dừng',exact:true}).click();releasePixel();
 await lead.waitForFunction(()=>window.__r().controls.getState().canResume,null,{timeout:30000});
 posts=audits.length;issueFaults=1;await lead.getByRole('button',{name:'Tiếp tục',exact:true}).click();await why(lead).filter({hasText:'Tiếp tục lại'}).waitFor({timeout:30000});
 s=await state(lead);assert.equal(faults.length,2);assert.equal(s.canResume,true);assert.equal(s.progress.done,2);assert.equal(audits.length,posts);
 pass('Resume: declared HTTP500 is unverified; paused prefix kept, Resume remains, no barrier');
 mark=providerReads();await lead.getByRole('button',{name:'Tiếp tục',exact:true}).click();await lead.waitForFunction(()=>window.__r().controls.getState().phase==='done',null,{timeout:120000});assert(reread(mark));
 s=await state(lead);assert.equal(s.progress.done,7-root);pass('explicit Resume retry re-verifies everything and completes M2 proposals; no automatic run');
 // Pre-put fault, then Apply of the target through the shipped V.
 await move(lead,target);const draft=await lead.evaluate(()=>window.__r().controls.getDraft());assert(draft);assert.equal(draft.faces[0].points.filter(p=>p.state==='lost').length,0,'fixture target has a complete proposal');
 await lead.getByRole('listbox',{name:'ID hoặc nhóm visibility'}).selectOption(ALL);await lead.getByRole('button',{name:'Visible',exact:true}).click();await lead.waitForFunction(()=>window.__r().controls.getState().canApply);
 posts=audits.length;issueFaults=1;accept(lead);await lead.getByRole('button',{name:'Áp dụng đề xuất',exact:true}).click();
 await why(lead).filter({hasText:'Lỗi Apply: Chưa xác minh được bằng chứng review'}).waitFor({timeout:30000});
 assert.equal(faults.length,3);assert.equal(await collection(lead,target),0,'no put before verified authority');assert.equal(audits.length,posts);assert.equal((await state(lead)).canApply,true);
 assert.equal(digest(canonical((await get(`/api/jobs/${job.job_id}/annotations`)).shapes)),initialHash);
 pass('pre-put: declared HTTP500 after confirmation refuses the put, keeps draft/Apply for retry, no barrier');
 mark=providerReads();accept(lead);await lead.getByRole('button',{name:'Áp dụng đề xuất',exact:true}).click();
 await lead.waitForFunction(()=>window.__r().controls.getState().reason.includes('Đã Apply')&&window.__r().adapter.getMetadata().skeletons.length===7,null,{timeout:30000});assert(reread(mark));
 assert.equal(await collection(lead,target),7);assert.match(dialogs.at(-1),/50 Visible, 0 Occluded/);assert.equal(digest(canonical((await get(`/api/jobs/${job.job_id}/annotations`)).shapes)),initialHash,'Apply never saves');
 pass('Apply retry re-verifies authority/seed/target, one put through the real writer, exact readback, server unchanged before Save');
 // Native correction: downstream draft invalidated; read-only reference remains for the annotator.
 await drag(lead);await why(lead).filter({hasText:'nhãn native'}).waitFor();
 const ref=await lead.evaluate(()=>window.__r().controls.getReferenceState());assert(ref);assert.equal(ref.frame,target);assert.equal(ref.points.filter(p=>p.position).length,50);
 await lead.getByRole('listbox',{name:'ID hoặc nhóm tham chiếu'}).waitFor();assert.notEqual(await lead.locator('#vilafive-extension path[stroke="#ffd166"]').getAttribute('d'),'','reference crosses drawn');
 await move(lead,downstream);assert.equal(await lead.evaluate(()=>window.__r().controls.getDraft()),null,'downstream draft invalidated');
 assert(await lead.evaluate(()=>window.__r().controls.getReferenceState()),'downstream read-only reference available');assert.equal((await state(lead)).canApply,false);
 assert.equal(await collection(lead,downstream),0,'reference never writes');assert.equal(writes.length,0);
 pass('native correction wins: downstream invalidated, read-only reference stays visible on corrected/downstream frames, no write');
 saving=true;try{const response=lead.waitForResponse(r=>r.request().method()!=='GET'&&new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`);await move(lead,target);await lead.getByRole('button',{name:'Save',exact:true}).click();assert((await response).ok());}finally{saving=false;}
 const saved=await get(`/api/jobs/${job.job_id}/annotations`);assert.equal(saved.shapes.filter(s=>s.frame===target).length,7);assert(!saved.shapes.some(s=>s.frame===downstream));
 assert.deepEqual(canonical(saved.shapes.filter(s=>s.frame!==target)),canonical(initial.shapes),'Save preserves every previously saved shape');
 await lead.reload();await ready(lead,0);await lead.getByRole('button',{name:'Mở VilaFive',exact:true}).click();await move(lead,target);
 assert.equal(await lead.evaluate(()=>window.__r().adapter.getMetadata().skeletons.length),7);assert.equal(await lead.evaluate(()=>window.__r().controls.getReferenceState()),null,'reload drops RAM reference');
 pass('explicit native Save (only write) persists corrected target; reload keeps it and drops the RAM-only reference');
 // Independent review of the corrected frame, then reseed and track from it.
 await lead.evaluate(async permission=>{const r=window.__r(),{NativeReviewProvider}=await import(new URL('native-review.js',document.getElementById('vilafive-extension').dataset.vfEntry));
  window.cvatUI.registerComponent(api=>{window.__api=api;return {name:'Declared synthetic combined probe',destructor(){},globalStateDidUpdate(){}};});
  window.__lead=new NativeReviewProvider(r.adapter,permission,()=>window.__api,()=>({origin:location.origin,path:location.pathname}),(u,o)=>fetch(u,o),r.pixels,t=>confirm(t),{resolve:async()=>null});},permission);
 await grant(lead,{u:u.id,v:v.id});await rev.reload();await ready(rev,0);await rev.getByRole('button',{name:'Mở VilaFive',exact:true}).click();const receiptTarget=await review(rev,target);
 await reseed(lead,target);await lead.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();await lead.waitForFunction(()=>window.__r().controls.getState().phase==='done',null,{timeout:120000});
 await move(lead,downstream);const reseeded=await lead.evaluate(()=>window.__r().controls.getDraft());assert.equal(reseeded.humanSeed.cvatFrame,target);
 pass('corrected frame: independent review through shipped V, explicit reseed, new lineage proposals downstream');
 // Confirmed seed correction: one new barrier by the owner naming exactly the consumed receipt.
 posts=audits.length;await move(lead,target);const original=await drag(lead);
 await lead.waitForFunction(()=>window.__r().controls.getState().canStart===false,null,{timeout:30000});
 for(let i=0;i<100&&audits.length===posts;i++)await lead.waitForTimeout(100);assert.equal(audits.length,posts+1,'one barrier POST');
 await lead.getByRole('spinbutton').first().blur();await lead.keyboard.press('Control+z');await lead.waitForFunction(b=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))===b,original);
 await lead.waitForTimeout(500);assert.equal((await state(lead)).canStart,false);assert.equal(await lead.evaluate(()=>window.__r().controls.getReviewState().canReseed),false);
 await rev.reload();await ready(rev,0);await move(rev,target);await rev.waitForTimeout(500);assert.equal(await rev.evaluate(()=>window.__r().controls.getReviewState().canReseed),false);
 const fresh=(await all(`/api/issues?job_id=${job.job_id}&page_size=100`)).filter(i=>!issuesBefore.has(i.id)),barriers=[];
 for(const issue of fresh)for(const c of await all(`/api/comments?issue_id=${issue.id}&page_size=100`)){let value;try{value=JSON.parse(c.message);}catch{continue;}if(value?.schema==='vf50-review-revoke-v1')barriers.push({issue:issue.id,actor:c.owner.id,frame:issue.frame,value});}
 assert.equal(barriers.length,1,'exactly one barrier in this run: transient faults wrote none');const [barrier]=barriers;
 assert.equal(barrier.actor,u.id);assert.equal(barrier.frame,target);assert.deepEqual([barrier.value.job,barrier.value.task,barrier.value.frame,barrier.value.annotator,barrier.value.reviewer],[job.job_id,job.task_id,target,u.id,v.id]);
 assert.equal(barrier.value.proofs.length,1);assert(barrier.value.proofs[0].startsWith(`issue:${receiptTarget}:`));assert(!barrier.value.proofs.some(p=>p.startsWith(`issue:${receiptRoot}:`)));
 pass('confirmed seed correction persists one owner barrier for the consumed receipt; Undo and a fresh reviewer browser cannot revive it');
 const end=await get(`/api/jobs/${job.job_id}/annotations`);assert.equal(digest(end),digest(saved),'unsaved correction/Undo never saved');
 assert.equal(writes.length,1);assert.deepEqual(blocked,[]);assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
 assert.equal(audits.filter(a=>a.method==='POST').length,audits.length);assert.equal(audits.length,2+2+1,'two grants, two decisions, one barrier');
 pass('one native Save only; browser /api requests confined to the fixture job/task; audit POSTs exactly grants+decisions+barrier; no browser errors');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,job,root_frame:root,target_frame:target,downstream_frame:downstream,receipts:{root:receiptRoot,target:receiptTarget},new_revocation_barriers:barriers,declared_faults:faults,
  native_save_requests:writes.length,audit_requests:audits,blocked_writes:blocked,foreign_job_requests:foreign,request_guard_scope:'both browser contexts /api/**; other job/task path or job_id/task_id filter aborted and recorded',
  dialogs,initial_hash:initialHash,saved_hash:digest(saved),ui_workspace_for_native_edit:workspace,shipped_entry_composition:true,approval_stub:false,scripted_synthetic_review_only:true},null,2));
}catch(e){await writeFile(path.join(out,'failure.json'),JSON.stringify({checks,job,error:String(e?.stack??e),writes,blocked,foreign,audits,faults,dialogs,errors},null,2));throw e;}
finally{await Promise.all(contexts.map(c=>c.close()));}
