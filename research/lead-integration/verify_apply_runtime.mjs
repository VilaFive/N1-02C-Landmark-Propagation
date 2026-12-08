/** Actual packaged classes + CVAT 2.83.0, five consecutive Apply operations.
 * node verify_apply_runtime.mjs <playwright> <chrome> <dist> <config-root> [--prepare-synthetic]
 * Numeric fixture confirmation is explicitly NOT a human review/approval or DMD metric.
 * Actual TV4 M2 is only deferred at step 6 to exercise concurrent Apply; no algorithm is replaced.
 */
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';import path from 'node:path';import {createHash} from 'node:crypto';import {deflateSync} from 'node:zlib';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const pack=path.resolve(process.argv[4]),config=path.resolve(process.argv[5]),out=path.resolve(process.argv.find(a=>a.startsWith('--output-dir='))?.slice('--output-dir='.length)??'.local/post51-apply-recovery/browser');await mkdir(out,{recursive:true});
const fixture=await import(pathToFileURL(path.join(pack,'extension/src/integration/synthetic-fixture.js')).href);
const accounts=JSON.parse(await readFile(path.join(config,'.local/vf043/accounts.json'),'utf8')),oldJobs=JSON.parse(await readFile(path.join(config,'data/build_phase/cvat_jobs.json'),'utf8'));
const base='http://localhost:8080',checks=[],errors=[],writes=[],blocked=[],foreign=[];let saveAllowed=false,failPixel=false;
let holdPixel=null;
const pass=s=>{checks.push(s);console.log('PASS',s);};
// CVAT may reorder records after Save. Compare every field, with stable server IDs as keys.
const canonicalShapes=shapes=>[...shapes].sort((a,b)=>a.id-b.id).map(s=>({...s,elements:[...(s.elements??[])].sort((a,b)=>a.id-b.id)}));
// Minimal PNG encoder for already defined generated QA pixels. No model or dataset input.
function png(rgba){
 const chunk=(name,data)=>{const bytes=Buffer.concat([Buffer.from(name),data]);let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let b=0;b<8;b++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}const head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);return Buffer.concat([head,bytes,tail]);};
 const w=fixture.FIXTURE_WIDTH,h=fixture.FIXTURE_HEIGHT,ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
 const rows=[];for(let y=0;y<h;y++)rows.push(Buffer.from([0]),Buffer.from(rgba.subarray(y*w*4,(y+1)*w*4)));
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))]);
}
const ctx=await chromium.launchPersistentContext(path.join(out,'profile-'+Date.now()),{executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});
let job;
try{
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}})).status(),200);
 assert.equal((await (await ctx.request.get(base+'/api/server/about')).json()).version,'2.83.0');
 const server=async id=>{assert.equal(id,job?.job_id,'annotation reads are fixture-only');const r=await ctx.request.get(base+`/api/jobs/${id}/annotations`);assert.equal(r.status(),200);const body=await r.body();return {hash:createHash('sha256').update(body).digest('hex'),data:JSON.parse(body)};};
 try{job=JSON.parse(await readFile(path.join(out,'fixture-job.json'),'utf8'));}catch{
  assert(process.argv.includes('--prepare-synthetic'),'No known-pixel fixture: explicit --prepare-synthetic required');
  const headers={Authorization:'Token '+accounts.tracker.key},labels=JSON.parse(await readFile('scripts/vf50_bp1_labels.json','utf8'));
  const created=await ctx.request.post(base+'/api/tasks',{headers,data:{name:'VilaFive GENERATED fixture multi-frame Apply',labels,segment_size:20}});assert.equal(created.status(),201);const task=await created.json();
  await writeFile(path.join(out,'fixture-task-created.json'),JSON.stringify({task_id:task.id,fixture:fixture.FIXTURE_ID}));
  const multipart={image_quality:'100',sorting_method:'lexicographical',use_zip_chunks:'true'};
  for(let i=0;i<fixture.FIXTURE_FRAMES;i++)multipart[`client_files[${i}]`]={name:`fixture_${String(i).padStart(6,'0')}.png`,mimeType:'image/png',buffer:png(fixture.fixtureRgba(i))};
  assert((await ctx.request.post(base+`/api/tasks/${task.id}/data`,{headers,multipart})).ok());
  for(let i=0;i<60;i++){const list=await (await ctx.request.get(base+`/api/jobs?task_id=${task.id}`)).json();if(list.results.length){job={task_id:task.id,job_id:list.results[0].id};break;}await new Promise(r=>setTimeout(r,1000));}assert(job);
  await writeFile(path.join(out,'fixture-job.json'),JSON.stringify({...job,fixture:fixture.FIXTURE_ID}));
 }
 assert(!Object.values(oldJobs).some(old=>old.job_id===job.job_id),'never use an existing DMD or protected job as the writable fixture');
 const numbers=Array.from({length:fixture.FIXTURE_FRAMES},(_,i)=>i),mapping=Object.fromEntries(numbers.map(n=>[n,n]));
 const grant={origin:base,version:'2.83.0',jobs:{[job.job_id]:{sequenceId:'synthetic-apply-noise',readPixels:true,ungroupedDriverId:'fixture-driver',originalFrames:mapping}}};
 const applyGrant={origin:base,version:'2.83.0',kind:'synthetic',jobs:{[job.job_id]:{taskId:job.task_id,sequenceId:'synthetic-apply-noise',frames:numbers.slice(1),fixture:fixture.FIXTURE_ID}}};
 await ctx.route('**/api/jobs/*/annotations*',async route=>{const r=route.request(),fixtureOnly=new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`;if(r.method()==='GET'&&fixtureOnly)return route.continue();const allowed=saveAllowed&&fixtureOnly&&r.method()!=='GET',item={method:r.method(),path:new URL(r.url()).pathname,nativeSave:allowed};if(allowed){writes.push(item);await route.continue();}else{blocked.push(item);await route.abort();}});
 await ctx.route('**/api/jobs/*/data?*',async route=>{const u=new URL(route.request().url()),isOriginal=u.pathname===`/api/jobs/${job.job_id}/data`&&u.searchParams.get('quality')==='original';if(holdPixel&&isOriginal){const held=holdPixel;holdPixel=null;held.enter();await held.pending;await route.continue().catch(()=>{});}else if(failPixel&&isOriginal){failPixel=false;await route.fulfill({status:503,body:'declared synthetic network-fault probe'});}else await route.continue();});
 // Registered last, so it runs first: any browser request naming another job/task (path or
 // job_id/task_id filter) is aborted and recorded. This is the scope of the "fixture-only" claim.
 await ctx.route('**/api/**',async route=>{const r=route.request(),u=new URL(r.url()),m=/^\/api\/(jobs|tasks)\/(\d+)(\/|$)/.exec(u.pathname);
  const other=(m&&Number(m[2])!==(m[1]==='jobs'?job.job_id:job.task_id))||[['job_id',job.job_id],['task_id',job.task_id]].some(([k,id])=>u.searchParams.has(k)&&Number(u.searchParams.get(k))!==id);
  if(other){foreign.push({method:r.method(),path:u.pathname,search:u.search});return route.abort();}return route.fallback();});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const runtime=()=>page.evaluate(async()=>{const root=document.getElementById('vilafive-extension');if(!root)return null;window.__runtime=(await import(root.dataset.vfEntry)).getRuntime;const r=window.__runtime();return r?{state:r.adapter.getState(),meta:r.adapter.getMetadata(),session:window.__qa?.c.getState()??r.controls?.getState()??null}:null;});
 const ready=async n=>{for(let i=0;i<600;i++){const r=await runtime();if(r?.state.status==='ready'&&r.meta.currentCvatFrame===n&&r.state.viewport&&r.session)return r;await page.waitForTimeout(100);}throw Error('Native frame not ready');};
 const chooseVisible=async()=>{if(!await page.evaluate(()=>!!window.__qa?.c.getDraft()))return;
  const select=page.getByRole('listbox',{name:'ID hoặc nhóm visibility'});await select.selectOption(Array.from({length:50},(_,i)=>i).join(','));await page.getByRole('button',{name:'Visible',exact:true}).click();};
 const change=async n=>{const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');await input.blur();await ready(n);await chooseVisible();return ready(n);};
 const saveNative=async()=>{saveAllowed=true;try{const response=page.waitForResponse(r=>r.request().method()!=='GET'&&new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`);await page.getByRole('button',{name:'Save',exact:true}).click();assert((await response).ok());await page.waitForTimeout(500);}finally{saveAllowed=false;}};
 await page.goto(base+`/tasks/${job.task_id}/jobs/${job.job_id}`);await page.locator('#vilafive-extension').waitFor({state:'attached'});
 const extId=new URL(await page.locator('#vilafive-extension').getAttribute('data-vf-entry')).host,options=await ctx.newPage();await options.goto(`chrome-extension://${extId}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'fixture-read.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(grant))});await options.locator('#save').click();await options.locator('#status').filter({hasText:'Làm mới tab CVAT để dùng quyền này'}).waitFor();
 await options.locator('#apply-file').setInputFiles({name:'known-fixture-apply.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(applyGrant))});await options.locator('#apply-import').click();await options.locator('#apply-status').filter({hasText:'Đã nạp'}).waitFor();
 await page.reload();await ready(0);await page.evaluate(()=>window.cvatUI.registerComponent(args=>{window.__publicApply=args;return {name:'Declared synthetic QA port',destructor(){},globalStateDidUpdate(){}};}));
 const existing=await server(job.job_id);assert(!existing.data.tags.length&&!existing.data.tracks.length&&existing.data.shapes.every(s=>s.frame===0),'Never reset saved targets; prepare a new fixture if previous test completed');
 if(!existing.data.shapes.length){await page.evaluate(async()=>{const {store,core,dispatch,actionCreators}=window.__publicApply,j=store.getState().annotation.job.instance;
  const make=v=>new core.classes.ObjectState({objectType:'shape',frame:0,attributes:{},zOrder:0,occluded:false,outside:false,source:'manual',...v});
  await j.annotations.put(j.labels.map(label=>make({label,shapeType:'skeleton',points:[],elements:label.structure.sublabels.map(p=>{const id=Number(p.name);return make({label:p,shapeType:'points',points:[70+id%10*18,70+Math.floor(id/10)*20]});})})));await dispatch(actionCreators.changeFrameAsync(0,false,undefined,true));});await ready(0);await saveNative();}
 const baseline=await server(job.job_id),setupWrites=writes.length;await writeFile(path.join(out,'baseline.json'),JSON.stringify(baseline));assert.equal((await runtime()).session.canStart,false);assert.equal((await runtime()).session.canApply,false);
 pass('shipped production entry remains unapproved; separate generated fixture uses numeric setup and native Save');
 // Compose shipped classes with an explicitly declared synthetic confirmation fixture only.
 await page.evaluate(async({grant,applyGrant})=>{const el=document.getElementById('vilafive-extension'),e=el.dataset.vfEntry,r=window.__runtime();
  const {createHumanSeed,contentHash}=await import(new URL('lineage.js',e)),{SyntheticApplyWriter}=await import(new URL('apply.js',e)),{StepControls}=await import(new URL('step-session.js',e)),{mountUi}=await import(new URL('../ui/index.js',e)),{createStepTracker}=await import(new URL('../../../packages/qc-core/src/tracking/index.js',e));
  const f=structuredClone(r.adapter.getState().frame);f.faces.forEach(f=>f.points.forEach(p=>p.state='seed'));
  const seed=await createHumanSeed(f,{confirmed:true,approvedBy:'DECLARED-SYNTHETIC-CONFIRMATION-NOT-HUMAN-REVIEW',approvedAtMs:0,cvatFrame:0,originalFrame:0});
  const real=await createStepTracker('m2'),calls=[];let release;const hold=new Promise(resolve=>release=resolve);
  const tracker={...real,track:async(i,s)=>{calls.push(i.next.key.frameIndex);if(i.next.key.frameIndex===6)await hold;return real.track(i,s);}};
  // Explicit fault injection at the public refresh boundary only. put/collection/M2 remain real.
  const publicApi={...window.__publicApply,dispatch:async action=>{const mode=window.__qa?.refreshMode;if(mode){window.__qa.refreshMode=null;if(mode==='throw')throw Error('DECLARED synthetic refresh fault');if(mode==='held')await new Promise(resolve=>window.__qa.releaseRefresh=resolve);return;}return window.__publicApply.dispatch(action);}};
  const writer=new SyntheticApplyWriter(r.adapter,grant,applyGrant,()=>publicApi,()=>({origin:location.origin,path:location.pathname}),text=>confirm(text),r.pixels);
  r.controls.dispose();el.style.display='none';const root=document.createElement('div');root.id='vf-declared-synthetic-session';document.body.append(root);
  const approvals={resolve:async(frame,meta)=>meta.currentCvatFrame===0&&await contentHash(frame)===seed.ref.contentHash?seed:null};
  const c=new StepControls(r.adapter,{pixels:r.pixels,approvals,tracker,method:'M2',originalFrames:Object.fromEntries(Object.entries(grant.jobs).map(([j,g])=>[j,g.originalFrames])),writer});Object.defineProperty(c,'simulated',{value:true});
  const unmount=mountUi(root,r.adapter,{controls:c,human:c});window.__qa={c,writer,seed,calls,release,unmount,root,drafts:{},applied:{}};
 },{grant,applyGrant});
 await page.waitForFunction(()=>window.__qa.c.getState().canStart);await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();
 await page.waitForFunction(()=>window.__qa.c.getState().progress.done===5,{},{timeout:90000});assert.equal((await runtime()).session.phase,'running');
 const applyCurrent=async()=>{page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('Đã Apply')&&window.__runtime().adapter.getMetadata().skeletons.length===7);};
 for(let n=1;n<=5;n++){
  await change(n);assert.equal((await runtime()).session.canApply,true);const d=await page.evaluate(()=>{const q=window.__qa,d=q.c.getDraft();q.drafts[d.target.cvatFrame]=d;return d;});assert.equal(d.faces[0].points.filter(p=>p.state==='lost').length,0);
  if(n===1){await page.getByRole('listbox',{name:'ID hoặc nhóm visibility'}).selectOption('6');await page.getByRole('button',{name:'Occluded',exact:true}).click();pass('per-ID/group visibility starts unconfirmed and records explicit Visible/Occluded');}
  if(n===3){failPixel=true;await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('Lỗi Apply:'));const why=page.locator('#vf-declared-synthetic-session .why');await why.filter({hasText:'Lỗi Apply:'}).waitFor();assert.match(await why.innerText(),/Lỗi Apply:.*503/);assert.equal((await runtime()).meta.skeletons.length,0);assert.equal((await server(job.job_id)).hash,baseline.hash);pass('original-image HTTP fault is visible as Apply error, retry enabled and downstream retained');}
  if(n===2||n===4){
   const mode=n===2?'throw':'delayed';await page.evaluate(mode=>window.__qa.refreshMode=mode,mode);page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();
   await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('chờ đồng bộ')&&!window.__qa.c.getState().canApply);
   const ids=await page.evaluate(async n=>(await window.__publicApply.store.getState().annotation.job.instance.annotations.get(n,true,[])).map(s=>s.clientID),n);assert.equal(ids.length,7);
   await page.evaluate(()=>window.__qa.c.apply());assert.deepEqual(await page.evaluate(async n=>(await window.__publicApply.store.getState().annotation.job.instance.annotations.get(n,true,[])).map(s=>s.clientID),n),ids);
   if(n===2){const undoDestination=await page.evaluate(()=>window.__publicApply.store.getState().annotation.annotations.history.undo.at(-1)[1]);
    await page.getByRole('spinbutton').first().blur();await page.keyboard.press('Control+z');
    // Failed refresh leaves CVAT's UI history stale: native Undo may navigate to frame 1
    // while undoing the actual frame-2 collection. Check the collection, then revisit 2.
    await page.waitForFunction(async n=>(await window.__publicApply.store.getState().annotation.job.instance.annotations.get(n,true,[])).length===0,n);
    await ready(undoDestination);
    await change(n);assert.match((await runtime()).session.reason,/Undo Apply/);
    await change(n+1);assert.equal(await page.evaluate(()=>window.__qa.c.getDraft()!==null),true);await change(n);
    await page.keyboard.press('Control+Shift+z');await page.waitForFunction(()=>window.__runtime().adapter.getMetadata().skeletons.length===7);
    pass('native Undo immediately after failed refresh preserves downstream before adapter displayed the put; Redo restores exact IDs');}
   await change(n+1);const downstream=await page.evaluate(()=>{window.__qa.downstream=window.__qa.c.getDraft();return window.__qa.downstream;});assert(downstream);assert.equal(downstream.generation,d.generation);
   await change(n);await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('Đã Apply'));await change(n+1);assert.equal(await page.evaluate(()=>window.__qa.c.getDraft()===window.__qa.downstream),true);await change(n);
   assert.equal((await server(job.job_id)).hash,baseline.hash);pass(`committed put + ${mode} refresh preserves downstream, blocks duplicate and recovers on native revisit`);
  }else await applyCurrent();
  if(n===1)assert.equal((await runtime()).state.frame.faces[0].points.find(p=>p.semanticId===6).visibility,'occluded');
  const state=await runtime();assert.equal(state.session.phase,'running');assert.equal(state.session.progress.done,5);assert.equal(state.session.canApply,false);
  await page.evaluate(n=>{window.__qa.applied[n]=structuredClone(window.__runtime().adapter.getState().frame.faces);},n);
  assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);
  pass(`frame ${n}: exact Apply keeps running tracker/generation/downstream; server unchanged`);
  await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).waitFor({state:'hidden'});
 }
 assert.deepEqual(await page.evaluate(()=>window.__qa.calls),[1,2,3,4,5,6]);
 const undo=async n=>{await page.getByRole('spinbutton').first().blur();await page.keyboard.press('Control+z');await ready(n);await page.waitForFunction(()=>window.__runtime().adapter.getMetadata().skeletons.length===0);await chooseVisible();const r=await runtime();assert.equal(r.session.phase,'running');assert.equal(r.session.canApply,true);assert.match(r.session.reason,/Undo Apply/);assert.equal(await page.evaluate(n=>window.__qa.c.getDraft()===window.__qa.drafts[n],n),true);};
 for(let n=5;n>=1;n--)await undo(n);
 assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);
 pass('five consecutive native Undo preserve every immutable draft, downstream and generation');
 for(let n=1;n<=5;n++){await page.keyboard.press('Control+Shift+z');await ready(n);await page.waitForFunction(()=>window.__runtime().adapter.getMetadata().skeletons.length===7);assert.match((await runtime()).session.reason,/Đã Apply/);assert.equal((await runtime()).session.progress.done,5);}
 pass('five native Redo restore exact Apply identities without tracking replay');
 await undo(5);await undo(4);for(const n of [4,5]){await change(n);
  if(n===4){await page.evaluate(()=>window.__qa.refreshMode='held');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();await page.waitForFunction(()=>!!window.__qa.releaseRefresh);
   await page.locator('.cvat-canvas-container').hover();await page.mouse.wheel(0,-250);await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>window.__qa.writer.observeNative()),'pending');assert.equal((await runtime()).session.canApply,false);assert.equal((await server(job.job_id)).hash,baseline.hash);
   await page.evaluate(()=>window.__qa.releaseRefresh());await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('chờ đồng bộ'));await change(6);await change(4);await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('Đã Apply'));pass('re-Apply with stale UI history and zoom during held refresh stays pending until collection verification');
  }else await applyCurrent();
 }
 pass('Undo multiple frames then re-Apply retains downstream; duplicate stays blocked');
 // Real original-image requests are held; navigation/Stop must prevent a put.
 await change(5);await undo(5);const draftBefore=await page.evaluate(()=>window.__qa.c.getDraft());
 const holdNextPixel=()=>{let release,enter;const pending=new Promise(r=>release=r),seen=new Promise(r=>enter=r);holdPixel={pending,enter};return {release,seen};};
 const stalePixel=holdNextPixel();await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();await stalePixel.seen;
 await change(4);stalePixel.release();await page.waitForFunction(()=>!window.__qa.c.getState().reason.includes('Đang kiểm tra'));
 await change(5);await page.waitForFunction(()=>window.__qa.c.getState().canApply&&window.__qa.c.getState().reason.includes('Lỗi Apply:'));
 assert.equal((await runtime()).meta.skeletons.length,0);assert.equal((await server(job.job_id)).hash,baseline.hash);
 pass('changing viewer during Apply preflight rejects stale target without a put; frozen draft survives');
 const stopPixel=holdNextPixel();
 await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).click();await stopPixel.seen;
 await page.getByRole('button',{name:'Áp dụng frame này',exact:true}).waitFor({state:'hidden'});await page.evaluate(()=>window.__qa.c.apply());
 await page.getByRole('button',{name:'Dừng',exact:true}).click();stopPixel.release();
 await page.waitForFunction(()=>window.__qa.c.getState().reason.includes('Đã hủy kiểm tra Apply do Dừng')&&window.__qa.c.getState().canApply);
 const cancellation=page.locator('#vf-declared-synthetic-session .why').filter({hasText:'Đã hủy kiểm tra Apply do Dừng'});await cancellation.waitFor();assert.match(await cancellation.innerText(),/Đã hủy kiểm tra Apply do Dừng.*chưa ghi annotation/);
 assert.equal((await runtime()).meta.skeletons.length,0);assert.deepEqual(await page.evaluate(()=>window.__qa.c.getDraft()),draftBefore);assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);
 pass('Stop aborts in-flight Apply pixel preflight with an explicit cancellation, no put or server write');
 // Resume runs the unchanged real suffix. The old held step must be released but discarded.
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();await page.evaluate(()=>window.__qa.release());
 await page.waitForFunction(()=>window.__qa.c.getState().progress.done===7,{},{timeout:90000});
 // Phase is done: the main Apply action is the only visible Apply control.
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Áp dụng đề xuất',exact:true}).click();await page.waitForFunction(()=>window.__runtime().adapter.getMetadata().skeletons.length===7);
 await change(1);assert.match((await runtime()).session.reason,/Đã Apply/);assert.equal((await runtime()).session.phase,'done');
 await change(7);
 assert.equal(await page.evaluate(()=>window.__qa.c.getDraft().humanSeed.contentHash===window.__qa.seed.ref.contentHash),true);assert.deepEqual(await page.evaluate(()=>window.__qa.calls),[1,2,3,4,5,6,6,7]);
 pass('Stop/Resume discards held step then finishes suffix with unchanged HumanSeed/generation');
 await change(2);const beforeEdit=await runtime(),point=beforeEdit.meta.skeletons.at(-1).elements[0],node=page.locator('#cvat_canvas_shape_'+point.clientId);
 const coordinates=JSON.stringify(beforeEdit.state.frame.faces.map(f=>f.points.map(p=>p.position))),box=await node.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 // Move the real pointer first: CVAT activates the skeleton's handles on hover. A wrapping
 // rectangle may receive the initial hit; either point or skeleton movement is a native edit.
 await page.mouse.move(x,y);await page.waitForTimeout(150);await page.mouse.down();await page.mouse.move(x+9,y+6,{steps:10});await page.mouse.up();
 await page.waitForFunction(before=>JSON.stringify(window.__runtime().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))!==before,coordinates);
 assert.match((await runtime()).session.reason,/nhãn native/);await page.keyboard.press('Control+z');
 await page.waitForFunction(before=>JSON.stringify(window.__runtime().adapter.getState().frame.faces.map(f=>f.points.map(p=>p.position)))===before,coordinates);await change(6);
 assert.equal(await page.evaluate(()=>window.__qa.c.getDraft()),null);assert.equal((await runtime()).session.canApply,false);assert.equal((await runtime()).session.canResume,false);
 pass('real native correction invalidates dependent drafts; native Undo of correction never resurrects them');
 assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);await saveNative();const saved=await server(job.job_id);assert.notEqual(saved.hash,baseline.hash);assert.equal(saved.data.shapes.length,42);assert.deepEqual(canonicalShapes(saved.data.shapes.filter(s=>s.frame===0)),canonicalShapes(baseline.data.shapes));
 const applied=await page.evaluate(()=>window.__qa.applied);await writeFile(path.join(out,'saved-checkpoint.json'),JSON.stringify({job,checks,baseline_hash:baseline.hash,saved_hash:saved.hash,writes,setupWrites},null,2));
 await page.reload();await ready(0);for(let n=1;n<=5;n++){await change(n);const f=(await runtime()).state.frame.faces;assert.deepEqual(f.map(f=>f.points.map(p=>[p.semanticId,p.position,p.visibility])),applied[n].map(f=>f.points.map(p=>[p.semanticId,p.position,p.visibility])));}
 assert.equal((await server(job.job_id)).hash,saved.hash);assert.equal(writes.length-setupWrites,1);
 pass('five saved native frames survive reload exactly; one cycle PATCH, only from native Save');
 assert.deepEqual(blocked,[]);assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
 pass('browser /api requests confined to the fixture job/task (no other job annotations, frames or metadata); API helper reads fixture annotations only; no unexpected writes or browser errors');
 await options.locator('#apply-revoke').click();await page.locator('#vilafive-extension').waitFor({state:'detached'});pass('separate Apply grant revocation tears down shipped runtime');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,job,fixture:fixture.FIXTURE_ID,consecutive_applied_frames:5,real_tracker:'M2',synthetic_confirmation_only:true,production_approval_injected:false,baseline_hash:baseline.hash,saved_hash:saved.hash,cycle_native_save_requests:writes.length-setupWrites,setup_native_save_requests:setupWrites,writes,blocked,foreign_job_requests:foreign,request_guard_scope:'browser context /api/**; other job/task path or job_id/task_id filter aborted and recorded',errors},null,2));
}catch(e){const p=ctx.pages().find(p=>p.url().includes('/jobs/'));if(p)await writeFile(path.join(out,'failure-state.json'),JSON.stringify(await p.evaluate(async()=>({session:window.__qa?.c.getState(),metadata:window.__runtime?.()?.adapter.getMetadata(),uiHistory:window.__publicApply?.store.getState().annotation.annotations.history,coreHistory:await window.__publicApply?.store.getState().annotation.job.instance.actions.get()}))));await writeFile(path.join(out,'failure.json'),JSON.stringify({checks,job,error:String(e),writes,blocked,foreign,errors},null,2));throw e;}finally{await ctx.close();}
