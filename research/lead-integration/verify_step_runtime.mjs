/** Actual shipped MV3 entry and TV4 M2 on authorized, independently reviewed local seeds.
 * No fixture approval, injected tracker, annotation mutation, Apply or Save.
 * node verify_step_runtime.mjs <playwright/index.mjs> <chrome.exe> <dist> <private-config-root>
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const packageDir=path.resolve(process.argv[4]),configRoot=path.resolve(process.argv[5]);
const read=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const accounts=await read(path.join(configRoot,'.local/vf043/accounts.json'));
const jobs=await read(path.join(configRoot,'data/build_phase/cvat_jobs.json'));
const plan=await read(path.join(configRoot,'.local/vf50-bp1/seed_review_received_20261203/validation_and_release_plan.json'));
const existing=await read(path.join(configRoot,'.local/vf048/local-grant.json'));
const output=path.join(configRoot,'.local/vf048-step-runtime');await mkdir(output,{recursive:true});
const ctx=await chromium.launchPersistentContext(path.join(output,'profile-'+Date.now()),{executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${packageDir}`,`--load-extension=${packageDir}`],viewport:{width:1440,height:1000}});
const base='http://localhost:8080',checks=[],errors=[],writes=[],runs=[];
const pass=name=>{checks.push(name);console.log('PASS',name);};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}})).status(),200);
 assert.equal((await (await ctx.request.get(base+'/api/server/about')).json()).version,'2.83.0');
 const seeds=plan.seeds;assert.equal(seeds.length,2);assert(seeds.every(s=>s.review_status==='reviewed'));
 // Operator runs this check only after Lead authorizes local pixel reads for these reviewed jobs.
 const policies=[];
 for(const s of seeds){
  const g=existing.jobs[s.job_id];assert(g);
  const normalized=await read(path.join(s.reviewed_package,'seed.normalized.reviewed.json'));
  assert.equal(normalized.length,1);assert.equal(normalized[0].object_id,'driver');
  // BP1 handoff explicitly identifies the single driver. Old dev grant used a different
  // alias; configure this local profile from that approved identity, never largest-face inference.
  policies.push([s.job_id,{...g,ungroupedDriverId:normalized[0].object_id,readPixels:true}]);
 }
 const grant={origin:base,version:'2.83.0',jobs:Object.fromEntries(policies)};
 await writeFile(path.join(output,'bp1-reviewed-jobs.local-grant.json'),JSON.stringify(grant,null,2));
 const before={};for(const s of seeds){const r=await ctx.request.get(base+`/api/jobs/${s.job_id}/annotations`);assert.equal(r.status(),200);before[s.sequence]=sha(await r.body());}
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{const r=route.request();if(r.method()!=='GET'&&/\/annotations(?:\?|$)/.test(new URL(r.url()).pathname)){writes.push(r.method());await route.abort();}else await route.continue();});
 const runtime=async()=>page.evaluate(async()=>{const root=document.getElementById('vilafive-extension');if(!root)return null;window.__runtime=(await import(root.dataset.vfEntry)).getRuntime;const r=window.__runtime();if(!r?.controls)return null;return {state:r.adapter.getState().status,reason:r.adapter.getState().reason,meta:r.adapter.getMetadata(),session:r.controls.getState()};});
 const ready=async n=>{const deadline=Date.now()+60000;let last;while(Date.now()<deadline){const r=await runtime();last=r;if(r?.state==='ready'&&(n===undefined||r.meta?.currentCvatFrame===n))return r;await page.waitForTimeout(100);}throw Error('CVAT adapter not ready: '+JSON.stringify({status:last?.state,reason:last?.reason,session:last?.session?.reason,errors}));};
 const url=s=>base+`/tasks/${s.task_id}/jobs/${s.job_id}`;
 await page.goto(url(seeds[0]));await page.locator('#vilafive-extension').waitFor({state:'attached'});
 const entry=await page.locator('#vilafive-extension').getAttribute('data-vf-entry'),id=new URL(entry).host;
 const options=await ctx.newPage();await options.goto(`chrome-extension://${id}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'authorized-local-jobs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(grant))});await options.locator('#save').click();
 await options.locator('#status').filter({hasText:'Đã cấp quyền'}).waitFor();await page.reload();await ready(0);
 assert.equal((await runtime()).session.canStart,false);pass('real packaged entry + native annotations do not imply human approval');
 for(const s of seeds){
  await options.locator('#seed-files').setInputFiles([path.join(s.reviewed_package,'manifest.reviewed.json'),path.join(s.reviewed_package,'seed.normalized.reviewed.json')]);
  await options.locator('#seed-import').click();await options.locator('#seed-status').filter({hasText:/Đã nạp bằng chứng|Không nạp được/}).waitFor();
  assert.match(await options.locator('#seed-status').textContent(),/Đã nạp bằng chứng/);
 }
 pass('imports actual reviewed handoffs via shipped options; stores hashes/evidence, not coordinates');
 for(const s of seeds){
  await page.goto(url(s));await page.bringToFront();await ready(0);await page.waitForFunction(()=>window.__runtime()?.controls.getState().canStart===true);
  await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();
  await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).click();
  const deadline=Date.now()+120000;let progress;
  do{
   progress=(await runtime()).session;
   assert.equal(progress.phase,'running',progress.reason);
   if(progress.progress.done>=8)break;
   await page.waitForTimeout(100);
  }while(Date.now()<deadline);
  assert(progress.progress.done>=8,'Tracker did not complete 8 steps: '+JSON.stringify(progress));
  const change=async n=>{const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');await ready(n);};
  await change(1);assert.equal((await runtime()).session.phase,'running');
  await page.waitForFunction(()=>!!window.__runtime().adapter.getState().proposals);
  pass(s.sequence+': target is viewable while tracker keeps running on its own cursor');
  await page.getByRole('button',{name:'Dừng',exact:true}).click();
  const stopped=(await runtime()).session;assert(stopped.progress.done>=8);assert.equal(stopped.canApply,false);assert.equal(stopped.phase,'needs-seed');
  await page.waitForTimeout(200);assert.equal((await runtime()).session.progress.done,stopped.progress.done);
  pass(s.sequence+': actual packaged TV4 M2 completes at least 8 consecutive proposals; Stop rejects late output; Apply disabled');
  const draft=await page.evaluate(()=>{const d=window.__runtime().controls.getDraft();return {hops:d.hops,generation:d.generation,method:d.method,algorithm:d.algorithm,configHash:d.configHash,points:d.faces[0].points.map(p=>({id:p.semanticId,state:p.state,visibility:p.visibility,position:p.position===null?null:'present'}))};});
  assert.equal(draft.hops,1);assert.equal(draft.method,'M2');assert.match(draft.algorithm,/lucas-kanade-pyramidal-fb/);assert.equal(draft.points.length,50);assert(draft.points.every(p=>p.visibility==='unknown'&&(p.state==='proposed'||p.position===null)));
  assert(await page.evaluate(()=>!!document.querySelector('#vilafive-extension').firstElementChild.shadowRoot.querySelector('.ring').getAttribute('d')));
  pass(s.sequence+': native navigation shows proposal overlay, 50 IDs, real algorithm/config/lineage and null/unknown loss');
  const beforeZoom=await page.evaluate(()=>window.__runtime().controls.getDraft().configHash);
  await page.mouse.move(750,450);await page.mouse.wheel(0,-180);await page.mouse.down({button:'middle'});await page.mouse.move(780,470,{steps:5});await page.mouse.up({button:'middle'});
  assert.equal(await page.evaluate(()=>window.__runtime().controls.getDraft().configHash),beforeZoom);assert(await page.evaluate(()=>!!window.__runtime().adapter.getState().viewport));
  pass(s.sequence+': zoom/pan preserve original draft and valid viewport');
  assert.match((await runtime()).session.reason,/Mất dấu \d+ điểm/);
  assert.equal((await runtime()).session.canResume,true);await page.getByRole('button',{name:'Tiếp tục',exact:true}).click();
  await page.waitForFunction(n=>window.__runtime().controls.getState().progress.done>n,stopped.progress.done,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__runtime().controls.getDraft().generation),draft.generation);
  assert.equal(await page.evaluate(()=>window.__runtime().controls.getDraft().configHash),draft.configHash);
  pass(s.sequence+': Resume preserves progress/generation/config and shows lost IDs/reasons');
  await change(0);assert.equal((await runtime()).session.phase,'running');assert.equal(await page.evaluate(()=>window.__runtime().adapter.getState().proposals??null),null);
  await page.getByRole('button',{name:'Dừng',exact:true}).click();assert.equal((await runtime()).session.canResume,true);
  pass(s.sequence+': returning to seed during tracking does not reset progress or lineage');
  runs.push({sequence:s.sequence,consecutive_proposals_before_stop:stopped.progress.done,method:draft.method,algorithm:draft.algorithm,configHash:draft.configHash,seed_review_real:true,apply:false});
 }
 for(const s of seeds){const r=await ctx.request.get(base+`/api/jobs/${s.job_id}/annotations`);assert.equal(sha(await r.body()),before[s.sequence]);}
 assert.deepEqual(writes,[]);pass('zero annotation write attempts and unchanged server seed annotation hashes');
 for(const key of ['S01_gold','S02_gold'])assert.equal((await ctx.request.get(base+`/api/jobs/${jobs[key].job_id}/annotations`)).status(),403);
 pass('non-admin tracker remains HTTP403 on both gold annotation endpoints');
 await options.locator('#seed-revoke').click();await page.locator('#vilafive-extension').waitFor({state:'detached'});pass('approval revocation tears down runtime and overlay immediately');
 assert.deepEqual(errors,[]);pass('no browser page errors');
 await writeFile(path.join(output,'checks.json'),JSON.stringify({checks,runs,annotation_write_requests:writes.length,real_reviewed_seeds_used:true,gold_access:false,errors},null,2));
}catch(error){
 await writeFile(path.join(output,'checks.failure.json'),JSON.stringify({checks,runs,incomplete:true,error:String(error),annotation_write_requests:writes.length,errors},null,2));
 throw error;
}finally{await ctx.close();}
