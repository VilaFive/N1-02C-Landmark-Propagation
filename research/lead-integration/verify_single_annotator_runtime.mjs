/** Single-annotator (self-confirmed seed) runtime on CVAT 2.83.0: ONE account, shipped entry, actual M2.
 * No reviewer, grant, receipt, XML or seed package. Known numeric synthetic fixture only; no DMD, no human decision.
 * The only annotation write is one explicit native Save. Args: playwright chrome package config-root fixture-job.json output-dir
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [pw,chrome,packArg,configArg,jobFile,outArg]=process.argv.slice(2);
const {chromium}=await import(pathToFileURL(path.resolve(pw)).href),pack=path.resolve(packArg),out=path.resolve(outArg);
await mkdir(out,{recursive:true});
const account=JSON.parse(await readFile(path.join(configArg,'.local/vf043/accounts.json'),'utf8')).tracker,job=JSON.parse(await readFile(jobFile,'utf8'));
const fixture=await import(pathToFileURL(path.join(pack,'extension/src/integration/synthetic-fixture.js')).href);
assert.equal(job.fixture,fixture.FIXTURE_ID,'single-annotator runtime requires the known numeric fixture');
const base='http://localhost:8080',checks=[],writes=[],blocked=[],foreign=[],audits=[],errors=[],dialogs=[];let saving=false;
const pass=s=>{checks.push(s);console.log('PASS',s);};
const sequenceId='synthetic-self-noise',frames=Array.from({length:8},(_,i)=>i),ALL=Array.from({length:50},(_,i)=>i).join(',');
const permission={origin:base,version:'2.83.0',jobs:{[job.job_id]:{sequenceId,readPixels:true,seedMode:'self',ungroupedDriverId:'fixture-driver',originalFrames:Object.fromEntries(frames.map(i=>[i,i]))}}};
const applyGrant={origin:base,version:'2.83.0',kind:'synthetic',jobs:{[job.job_id]:{taskId:job.task_id,sequenceId,frames:frames.slice(1),fixture:fixture.FIXTURE_ID}}};
const digest=d=>createHash('sha256').update(JSON.stringify(d)).digest('hex');
const canonical=shapes=>[...shapes].sort((a,b)=>a.id-b.id).map(s=>({...s,elements:[...s.elements].sort((a,b)=>a.id-b.id)}));
const ctx=await chromium.launchPersistentContext(path.join(out,'profile-'+Date.now()),{executablePath:chrome,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});
try{
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:account.username,password:account.password}})).status(),200);
 await ctx.route('**/api/jobs/*/annotations*',async route=>{const r=route.request(),fixtureOnly=new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`;
  if(r.method()==='GET'&&fixtureOnly)return route.continue();if(saving&&fixtureOnly){writes.push(r.method());return route.continue();}blocked.push({method:r.method(),path:new URL(r.url()).pathname});return route.abort();});
 await ctx.route('**/api/issues*',async route=>{if(route.request().method()!=='GET')audits.push(route.request().method());return route.fallback();});
 let holdPixel=null;
 await ctx.route('**/api/jobs/*/data?*',async route=>{const u=new URL(route.request().url());if(holdPixel&&u.searchParams.get('quality')==='original'&&Number(u.searchParams.get('number'))===holdPixel.frame){const h=holdPixel;holdPixel=null;h.enter();await h.pending;}return route.fallback();});
 await ctx.route('**/api/**',async route=>{const r=route.request(),u=new URL(r.url()),m=/^\/api\/(jobs|tasks)\/(\d+)(\/|$)/.exec(u.pathname);
  const other=(m&&Number(m[2])!==(m[1]==='jobs'?job.job_id:job.task_id))||[['job_id',job.job_id],['task_id',job.task_id]].some(([k,id])=>u.searchParams.has(k)&&Number(u.searchParams.get(k))!==id);
  if(other){foreign.push(u.pathname+u.search);return route.abort();}return route.fallback();});
 const get=async route=>{assert(!/\/api\/(jobs|tasks)\/\d+/.test(route)||route.includes(`/jobs/${job.job_id}`)||route.includes(`/tasks/${job.task_id}`),'helper reads fixture only');const r=await ctx.request.get(base+route);assert.equal(r.status(),200);return r.json();};
 assert.equal((await get('/api/server/about')).version,'2.83.0');
 const initial=await get(`/api/jobs/${job.job_id}/annotations`);assert.equal(initial.shapes.filter(s=>s.frame===0).length,7);assert(!initial.shapes.some(s=>s.frame>0),'targets must be empty; never overwrite');
 const issuesBefore=(await get(`/api/issues?job_id=${job.job_id}&page_size=100`)).count,initialHash=digest(canonical(initial.shapes));
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
 const ready=async n=>page.waitForFunction(n=>{const el=document.getElementById('vilafive-extension');if(!el)return false;
  if(window.__rEntry!==el.dataset.vfEntry){window.__rEntry=el.dataset.vfEntry;window.__r=null;import(el.dataset.vfEntry).then(m=>{window.__r=m.getRuntime;});}
  const r=window.__r?.(),m=r?.adapter.getMetadata();return r?.adapter.getState().status==='ready'&&m?.currentCvatFrame===n&&!!r.adapter.getState().viewport&&!!r.controls;},n,{timeout:60000});
 const move=async n=>{const i=page.getByRole('spinbutton').first();await i.fill(String(n));await i.press('Enter');await i.blur();await ready(n);};
 const state=()=>page.evaluate(()=>window.__r().controls.getState()),review=()=>page.evaluate(()=>window.__r().controls.getReviewState()),draft=()=>page.evaluate(()=>window.__r().controls.getDraft());
 const startable=()=>page.waitForFunction(()=>window.__r().controls.getState().canStart,null,{timeout:30000});
 const done=()=>page.waitForFunction(()=>window.__r().controls.getState().phase==='done',null,{timeout:120000});
 await page.goto(base+`/tasks/${job.task_id}/jobs/${job.job_id}?frame=0`);await page.locator('#vilafive-extension').waitFor({state:'attached'});
 const extId=new URL(await page.locator('#vilafive-extension').getAttribute('data-vf-entry')).host,options=await ctx.newPage();await options.goto(`chrome-extension://${extId}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'read.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(permission))});await options.locator('#save').click();await options.locator('#status').filter({hasText:'Làm mới tab CVAT'}).waitFor();
 await options.locator('#apply-file').setInputFiles({name:'apply.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(applyGrant))});await options.locator('#apply-import').click();await options.locator('#apply-status').filter({hasText:'Đã nạp'}).waitFor();
 await page.reload();await ready(0);await page.evaluate(()=>window.cvatUI.registerComponent(api=>{window.__api=api;return {name:'Declared synthetic single-annotator probe',destructor(){},globalStateDidUpdate(){}};}));
 await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();
 // 1. seed labels are already native; Start is available with no review step at all.
 await startable();assert.equal(await page.getByRole('button',{name:'Xác nhận review độc lập',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Dùng seed đã duyệt',exact:true}).count(),0);
 let r=await review();assert.equal(r.canReview,false);assert.equal(r.canReseed,false);pass('one account, no reviewer/grant/receipt: Start is available on the saved seed and no review button exists');
 // 2. Start confirms the seed; Stop/Resume recheck locally.
 // A real original-pixel request is held so Stop is deterministic (the held step is discarded on Stop).
 let release,entered;holdPixel={frame:3,pending:new Promise(r=>release=r)};const seen=new Promise(r=>holdPixel.enter=r);
 await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();await seen;
 await page.waitForFunction(()=>window.__r().controls.getState().progress.done>=2,null,{timeout:60000});await page.getByRole('button',{name:'Dừng',exact:true}).click();release();
 await page.waitForFunction(()=>window.__r().controls.getState().canResume,null,{timeout:30000});
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();await done();assert.equal((await state()).progress.done,7);
 pass('Start confirms the on-screen seed; Stop then Resume complete 7/7 with local checks only');
 // 3. Apply with the synthetic grant, then Undo/Redo semantics are unchanged: only the put, no Save.
 await move(1);const d1=await draft();assert(d1);assert(d1.humanSeed.cvatFrame===0);
 await page.getByRole('listbox',{name:'ID hoặc nhóm visibility'}).selectOption(ALL);await page.getByRole('button',{name:'Visible',exact:true}).click();await page.waitForFunction(()=>window.__r().controls.getState().canApply);
 await page.getByRole('button',{name:'Áp dụng đề xuất',exact:true}).click();
 await page.waitForFunction(()=>window.__r().controls.getState().reason.includes('Đã Apply')&&window.__r().adapter.getMetadata().skeletons.length===7,null,{timeout:30000});
 assert.equal(digest(canonical((await get(`/api/jobs/${job.job_id}/annotations`)).shapes)),initialHash,'Apply never saves');assert.match(dialogs.at(-1),/50 Visible, 0 Occluded/);
 pass('Apply (synthetic grant, self seed) writes only the put; server unchanged before Save');
 // 4. Native correction wins; the corrected frame becomes the next seed on Start.
 const standard=async()=>{const sel=page.locator('.cvat-workspace-selector');if(!await sel.count())return;if(/standard/i.test((await sel.innerText()).trim()))return;
  await page.getByRole('button',{name:'Thu gọn VilaFive',exact:true}).click();await sel.click();await page.locator('.cvat-workspace-selector-dropdown .ant-select-item-option').filter({hasText:/^Standard$/}).click();await page.waitForTimeout(500);await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();};
 const faces=()=>page.evaluate(()=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position))));
 const drag=async()=>{await standard();const before=await faces();
  const hit=await page.evaluate(ids=>{for(const id of ids){const el=document.getElementById('cvat_canvas_shape_'+id);if(!el)continue;const q=el.getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2;if(document.elementFromPoint(x,y)===el)return {x,y};}return null;},await page.evaluate(()=>window.__r().adapter.getMetadata().skeletons.flatMap(k=>k.elements.map(e=>e.clientId))));
  assert(hit,'a native landmark must be reachable outside the V panel');
  for(let a=0;a<3;a++){await page.mouse.move(hit.x-3,hit.y-3);await page.mouse.move(hit.x,hit.y,{steps:3});await page.waitForTimeout(400);await page.mouse.down();await page.mouse.move(hit.x+9,hit.y+6,{steps:12});await page.waitForTimeout(100);await page.mouse.up();
   if(await page.waitForFunction(b=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))!==b,before,{timeout:5000}).then(()=>true,()=>false))break;}
  await page.waitForFunction(b=>JSON.stringify(window.__r().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))!==b,before,{timeout:5000});};
 await drag();await page.waitForFunction(()=>window.__r().controls.getDraft()===null);
 assert.equal(await draft(),null);assert(await page.evaluate(()=>window.__r().controls.getReferenceState()),'read-only reference stays');await startable();r=await review();assert.equal(r.canReseed,false);
 const firstGeneration=d1.generation;await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();await done();await move(2);
 const d2=await draft();assert.equal(d2.humanSeed.cvatFrame,1);assert(d2.generation>firstGeneration);
 pass('native correction drops dependent drafts; Start on the corrected frame confirms it as the new seed and tracking continues from it');
 // 5. One explicit native Save is the only write; reload keeps labels, drops every seed and draft.
 saving=true;try{const resp=page.waitForResponse(x=>x.request().method()!=='GET'&&new URL(x.url()).pathname===`/api/jobs/${job.job_id}/annotations`);await move(1);await page.getByRole('button',{name:'Save',exact:true}).click();assert((await resp).ok());}finally{saving=false;}
 const saved=await get(`/api/jobs/${job.job_id}/annotations`);assert.equal(saved.shapes.filter(s=>s.frame===1).length,7);assert.equal(writes.length,1);
 await page.reload();await ready(0);await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();assert.equal(await draft(),null);await startable();
 await move(1);assert.equal(await draft(),null,'a reloaded session restores no approval or proposal');await startable();
 pass('explicit native Save is the only write; reload restores no seed/draft and the labelled frame is again a Start candidate');
 // 6. Seed edited after tracking: the old proposals stop applying.
 await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();await done();await move(2);assert(await draft());await move(1);
 await drag();await page.waitForFunction(()=>window.__r().controls.getDraft()===null);await startable();await move(2);assert.equal(await draft(),null,'stale proposals are gone');
 pass('editing the seed frame after tracking drops proposals; the new labels need a fresh Start');
 // 7. Nothing else was written; no review evidence exists; permission removal tears the runtime down.
 assert.equal((await get(`/api/issues?job_id=${job.job_id}&page_size=100`)).count,issuesBefore,'no review issue, grant or barrier');assert.deepEqual(audits,[]);
 assert.equal(digest(canonical((await get(`/api/jobs/${job.job_id}/annotations`)).shapes)),digest(canonical(saved.shapes)),'unsaved correction never reached the server');
 assert.equal(writes.length,1);assert.deepEqual(blocked,[]);assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
 await options.locator('#revoke').click();await page.locator('#vilafive-extension').waitFor({state:'detached'});
 pass('no issue/receipt/barrier written; one Save only; 0 foreign job/task requests; revoking the read grant removes the runtime');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,job,native_save_requests:writes.length,audit_requests:audits,blocked_writes:blocked,foreign_job_requests:foreign,errors,dialogs,single_account:true,seed_mode:'self',scripted_synthetic_only:true},null,2));
}catch(e){await writeFile(path.join(out,'failure.json'),JSON.stringify({checks,job,error:String(e?.stack??e),writes,blocked,foreign,audits,errors,dialogs},null,2));throw e;}
finally{await ctx.close();}
