/** Actual dist, public CVAT API, isolated SYNTHETIC fixture only. No production approval injected.
 * node verify_apply_runtime.mjs <playwright> <chrome> <dist> <config-root> [--prepare-synthetic]
 * The explicit prepare flag creates a new task from existing generated PNGs, never DMD.
 * Annotation setup and the cycle use put + native Save only; no REST annotation mutation.
 */
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';import path from 'node:path';import {createHash} from 'node:crypto';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const pack=path.resolve(process.argv[4]),config=path.resolve(process.argv[5]),out=path.resolve('.local/apply-20261204/browser');await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile(path.join(config,'.local/vf043/accounts.json'),'utf8'));
const oldJobs=JSON.parse(await readFile(path.join(config,'data/build_phase/cvat_jobs.json'),'utf8'));
const base='http://localhost:8080',checks=[],errors=[],writes=[],blocked=[];let saveAllowed=false;
const targetFrame=Number(process.argv.find(a=>a.startsWith('--target-frame='))?.split('=')[1]??1);assert([1,2].includes(targetFrame));
const pass=s=>{checks.push(s);console.log('PASS',s);};
const ctx=await chromium.launchPersistentContext(path.join(out,'profile-'+Date.now()),{executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});
let job;
try{
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}})).status(),200);
 assert.equal((await (await ctx.request.get(base+'/api/server/about')).json()).version,'2.83.0');
 const server=async id=>{const r=await ctx.request.get(base+`/api/jobs/${id}/annotations`);assert.equal(r.status(),200);const body=await r.body();return {hash:createHash('sha256').update(body).digest('hex'),data:JSON.parse(body)};};
 const protectedBefore={};for(const key of ['synthetic','S01_sequence','S02_sequence'])protectedBefore[key]=(await server(oldJobs[key].job_id)).hash;
 try{job=JSON.parse(await readFile(path.join(out,'fixture-job.json'),'utf8'));}catch{
  assert(process.argv.includes('--prepare-synthetic'),'No fixture: pass explicit --prepare-synthetic once');
  const labels=JSON.parse(await readFile('scripts/vf50_bp1_labels.json','utf8'));
  const headers={Authorization:'Token '+accounts.tracker.key};
  const created=await ctx.request.post(base+'/api/tasks',{headers,data:{name:'VilaFive SYNTHETIC Apply API fixture 20261204',labels,segment_size:10}});assert.equal(created.status(),201);
  const task=await created.json();await writeFile(path.join(out,'fixture-task-created.json'),JSON.stringify({task_id:task.id,synthetic:true}));
  const multipart={image_quality:'100',sorting_method:'lexicographical',use_zip_chunks:'true'};
  for(let i=0;i<3;i++){const name=`frame_${String(i).padStart(6,'0')}.png`;multipart[`client_files[${i}]`]={name,mimeType:'image/png',buffer:await readFile(path.join(config,'.local/vf043/synthetic',name))};}
  const upload=await ctx.request.post(base+`/api/tasks/${task.id}/data`,{headers,multipart});assert(upload.ok());
  for(let i=0;i<60;i++){const list=await (await ctx.request.get(base+`/api/jobs?task_id=${task.id}`)).json();if(list.results.length){job={task_id:task.id,job_id:list.results[0].id};break;}await new Promise(r=>setTimeout(r,1000));}
  assert(job);await writeFile(path.join(out,'fixture-job.json'),JSON.stringify({...job,synthetic:true}));
 }
 const grant={origin:base,version:'2.83.0',jobs:{[job.job_id]:{sequenceId:'synthetic-apply',readPixels:true,ungroupedDriverId:'fixture-driver',originalFrames:{0:0,1:1,2:2}}}};
 const applyGrant={origin:base,version:'2.83.0',kind:'synthetic',jobs:{[job.job_id]:{taskId:job.task_id,sequenceId:'synthetic-apply',frames:[targetFrame]}}};
 await ctx.route('**/api/jobs/*/annotations*',async route=>{
  const r=route.request();if(r.method()==='GET')return route.continue();
  const allowed=saveAllowed&&new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`;
  const item={method:r.method(),path:new URL(r.url()).pathname,allowedNativeSave:allowed};
  if(!allowed){blocked.push(item);await route.abort();}else{writes.push(item);await route.continue();}
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const runtime=()=>page.evaluate(async()=>{const e=document.getElementById('vilafive-extension');if(!e)return null;window.__runtime=(await import(e.dataset.vfEntry)).getRuntime;const r=window.__runtime();return r?{state:r.adapter.getState(),meta:r.adapter.getMetadata(),session:r.controls.getState()}:null;});
 const ready=async frame=>{for(let i=0;i<600;i++){const r=await runtime();if(r?.state.status==='ready'&&r.meta.currentCvatFrame===frame)return r;await page.waitForTimeout(100);}throw Error('Not ready: '+JSON.stringify(await runtime()));};
 await page.goto(base+`/tasks/${job.task_id}/jobs/${job.job_id}`);await page.locator('#vilafive-extension').waitFor({state:'attached'});
 const extId=new URL(await page.locator('#vilafive-extension').getAttribute('data-vf-entry')).host,options=await ctx.newPage();await options.goto(`chrome-extension://${extId}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'synthetic-read.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(grant))});await options.locator('#save').click();
 await options.locator('#apply-file').setInputFiles({name:'synthetic-apply.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(applyGrant))});await options.locator('#apply-import').click();await options.locator('#apply-status').filter({hasText:'Đã nạp'}).waitFor();
 const publicAPI=async()=>{await ready(0);await page.evaluate(()=>window.cvatUI.registerComponent(args=>{window.__publicApply=args;return {name:'Declared synthetic Apply test port',destructor(){},globalStateDidUpdate(){}};}));};
 await page.reload();await publicAPI();
 const change=async n=>{const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');await input.blur();return ready(n);};
 const saveNative=async()=>{saveAllowed=true;try{const response=page.waitForResponse(r=>r.request().method()!=='GET'&&new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`);await page.getByRole('button',{name:'Save',exact:true}).click();assert((await response).ok());await page.waitForTimeout(600);}finally{saveAllowed=false;}};
 const existing=await server(job.job_id);assert.equal(existing.data.tracks.length,0);assert.equal(existing.data.tags.length,0);assert(existing.data.shapes.every(s=>s.frame<targetFrame),'Fixture target must be empty; never reset existing annotations');
 if(!existing.data.shapes.length){
  // Explicit numeric test geometry on generated images. Not model output or human labels.
  await page.evaluate(async()=>{const {store,core,dispatch,actionCreators}=window.__publicApply,a=store.getState().annotation,j=a.job.instance;
   const make=v=>new core.classes.ObjectState({objectType:'shape',frame:0,attributes:{},zOrder:0,occluded:false,outside:false,source:'manual',...v});
   await j.annotations.put(j.labels.map(label=>make({label,shapeType:'skeleton',points:[],elements:label.structure.sublabels.map(p=>{const id=Number(p.name);return make({label:p,shapeType:'points',points:[430+id%10*15,240+Math.floor(id/10)*30]});})})));
   await dispatch(actionCreators.changeFrameAsync(0,false,undefined,true));});
  await ready(0);await saveNative();
 }
 const baseline=await server(job.job_id),setupWrites=writes.length;
 assert.equal((await runtime()).session.canStart,false);assert.equal((await runtime()).session.canApply,false);
 pass('production entry remains unapproved; fixture setup uses public put + native Save on separate synthetic task');
 // Test-only seed/proposal data; never installed in the production approval provider or storage.
 await page.evaluate(async({grant,applyGrant,targetFrame})=>{
  const e=document.getElementById('vilafive-extension').dataset.vfEntry;
  const {createHumanSeed}=await import(new URL('lineage.js',e)),{SyntheticApplyWriter}=await import(new URL('apply.js',e));
  const r=window.__runtime(),f=structuredClone(r.adapter.getState().frame);for(const face of f.faces)for(const p of face.points)p.state='seed';
  window.__fixtureSeed=await createHumanSeed(f,{confirmed:true,approvedBy:'DECLARED-SYNTHETIC-API-FIXTURE-NOT-HUMAN-REVIEW',approvedAtMs:0,cvatFrame:0,originalFrame:0});
  const seed=window.__fixtureSeed;
  window.__fixtureDraft={humanSeed:seed.ref,target:{sequenceId:'synthetic-apply',cvatFrame:targetFrame,originalFrame:targetFrame,contentHash:'synthetic-fixture'},parentOriginalFrame:targetFrame-1,hops:targetFrame,generation:1,algorithm:'declared-api-fixture-no-tracker',configHash:'fixture',method:'M0',faces:f.faces.map(face=>({...face,points:face.points.map(p=>({...p,position:{x:p.position.x+targetFrame,y:p.position.y+targetFrame},visibility:'unknown',seedVisibility:p.visibility,state:'proposed',reason:null,lostAtOriginalFrame:null}))}))};
  window.__writer=new SyntheticApplyWriter(r.adapter,grant,applyGrant,()=>window.__publicApply,()=>({origin:location.origin,path:location.pathname}),text=>confirm(text));
  window.__fixtureCurrent=true;window.__applyFixture=()=>window.__writer.apply({seed:window.__fixtureSeed,draft:window.__fixtureDraft,isCurrent:()=>window.__fixtureCurrent});
 },{grant,applyGrant,targetFrame});
 await change(targetFrame);assert.equal(await page.evaluate(()=>window.__writer.reason(window.__fixtureDraft)),null);
 const apply=async accept=>{page.once('dialog',d=>accept?d.accept():d.dismiss());return page.evaluate(async()=>{try{await window.__applyFixture();return null;}catch(e){return String(e);}});};
 assert.equal(await apply(false),null);assert.equal((await runtime()).meta.skeletons.length,0);assert.equal((await server(job.job_id)).hash,baseline.hash);pass('declining per-Apply confirmation leaves native/server unchanged');
 await page.evaluate(()=>window.__fixtureCurrent=false);assert.match(await page.evaluate(async()=>{try{await window.__applyFixture();}catch(e){return String(e);}}),/stale/);await page.evaluate(()=>window.__fixtureCurrent=true);pass('stale fixture output rejected before confirmation/put');
 assert.equal(await apply(true),null);await page.waitForFunction(()=>window.__runtime().adapter.getMetadata()?.skeletons.length===7);
 assert.equal(await page.evaluate(()=>window.__writer.matchesApplied()),true);assert.equal(await page.evaluate(()=>window.__writer.matchesApplied()),false);
 assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);assert.equal((await runtime()).state.frame.faces[0].points.length,50);
 pass('Apply adds 7 skeletons/50 IDs locally, consumes exact Apply event once; zero server writes/hash unchanged');
 const duplicate=await page.evaluate(async()=>{try{await window.__applyFixture();}catch(e){return String(e);}});assert.match(duplicate,/nhãn native/);pass('duplicate Apply blocked; native target never overwritten');
 await page.getByRole('spinbutton').first().blur();await page.keyboard.press('Control+z');await page.waitForFunction(()=>window.__runtime().adapter.getMetadata()?.skeletons.length===0);
 assert.equal((await server(job.job_id)).hash,baseline.hash);assert.equal(writes.length,setupWrites);pass('native Undo removes whole Apply with no server write');
 assert.equal(await apply(true),null);await page.waitForFunction(()=>window.__runtime().adapter.getMetadata()?.skeletons.length===7);
 const native=await runtime(),point=native.meta.skeletons[0].elements[0],node=page.locator('#cvat_canvas_shape_'+point.clientId);await node.hover();const box=await node.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+12,y+8,{steps:10});await page.mouse.up();
 await page.waitForFunction(px=>window.__runtime().adapter.getMetadata().skeletons[0].elements[0].points[0]!==px,point.points[0]);assert.equal(await page.evaluate(()=>window.__writer.matchesApplied()),false);
 assert.equal((await server(job.job_id)).hash,baseline.hash);pass('native drag differs from expected Apply; native geometry wins without server writes');
 await page.keyboard.press('Control+z');await page.waitForFunction(px=>window.__runtime().adapter.getMetadata().skeletons[0].elements[0].points[0]===px,point.points[0]);
 const applied=(await runtime()).state.frame.faces;await saveNative();assert(writes.length>setupWrites);const saved=await server(job.job_id);assert.notEqual(saved.hash,baseline.hash);assert.equal(saved.data.shapes.filter(s=>s.frame===targetFrame).length,7);
 assert.deepEqual(saved.data.shapes.filter(s=>s.frame<targetFrame),baseline.data.shapes);
 pass('second Apply reaches server only through native Save');
 await writeFile(path.join(out,'saved-checkpoint.json'),JSON.stringify({job,checks,baseline_hash:baseline.hash,saved_hash:saved.hash,writes,setupWrites},null,2));
 await page.reload();await ready(0);await change(targetFrame);assert.deepEqual((await runtime()).state.frame.faces.map(f=>f.points.map(p=>[p.semanticId,p.position,p.visibility])),applied.map(f=>f.points.map(p=>[p.semanticId,p.position,p.visibility])));
 assert.equal((await server(job.job_id)).hash,saved.hash);pass('reload preserves saved native coordinates/visibility and server hash');
 for(const key of Object.keys(protectedBefore))assert.equal((await server(oldJobs[key].job_id)).hash,protectedBefore[key]);
 for(const key of ['S01_gold','S02_gold'])assert.equal((await ctx.request.get(base+`/api/jobs/${oldJobs[key].job_id}/annotations`)).status(),403);
 pass('old synthetic/S01/S02 server hashes unchanged; gold remains HTTP403');
 await options.locator('#apply-revoke').click();await page.locator('#vilafive-extension').waitFor({state:'detached'});pass('revoking separate Apply grant tears down packaged runtime');
 assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);pass('no annotation request outside native Save; no browser errors');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,job,target_frame:targetFrame,synthetic_fixture:true,production_approval_injected:false,baseline_hash:baseline.hash,saved_hash:saved.hash,setup_native_save_requests:setupWrites,cycle_native_save_requests:writes.length-setupWrites,writes,blocked,errors},null,2));
}catch(e){await writeFile(path.join(out,'failure.json'),JSON.stringify({checks,job,error:String(e),writes,blocked,errors},null,2));throw e;}finally{await ctx.close();}
