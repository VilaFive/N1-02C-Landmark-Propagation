/** Actual MV3 package, authorized local synthetic CVAT fixture only; no annotation writes.
 * node verify_pixels_session.mjs <playwright.mjs> <chromium.exe> <package-dir> <local-config-root>
 * Contract fixture below is deliberately NOT a tracking algorithm or a deployed runtime dependency.
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const configRoot=path.resolve(process.argv[5]),packageDir=path.resolve(process.argv[4]);
const accounts=JSON.parse(await readFile(path.join(configRoot,'.local/vf043/accounts.json'),'utf8'));
const jobs=JSON.parse(await readFile(path.join(configRoot,'data/build_phase/cvat_jobs.json'),'utf8'));
const existingGrant=JSON.parse(await readFile(path.join(configRoot,'.local/vf048/local-grant.json'),'utf8'));
const expected=JSON.parse(await readFile(path.join(configRoot,'.local/vf048cp2/synthetic_rgba.json'),'utf8'));
const output=path.join(configRoot,'.local/vf048cp2');await mkdir(output,{recursive:true});
const base='http://localhost:8080',job=jobs.synthetic,policy=existingGrant.jobs[job.job_id];assert(policy&&policy.sequenceId==='synthetic');
const grant={origin:base,version:'2.83.0',jobs:{[job.job_id]:{...policy,readPixels:true}}};
const ctx=await chromium.launchPersistentContext(path.join(output,'profile-'+Date.now()),{executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${packageDir}`,`--load-extension=${packageDir}`],viewport:{width:1400,height:1000}});
const checks=[],errors=[],originalRequests=[];const pass=name=>{checks.push(name);console.log('PASS',name);};
try{
 const login=await ctx.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}});assert.equal(login.status(),200);
 assert.equal((await (await ctx.request.get(base+'/api/server/about')).json()).version,'2.83.0');
 const protectedHashes={};
 for(const name of ['synthetic','S01_sequence','S02_sequence']){const response=await ctx.request.get(base+`/api/jobs/${jobs[name].job_id}/annotations`);assert.equal(response.status(),200);protectedHashes[name]=createHash('sha256').update(await response.body()).digest('hex');}
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{const u=new URL(r.url());if(u.pathname.endsWith('/data')&&u.searchParams.get('quality')==='original')originalRequests.push(u.href);});
 const runtime=async()=>p.evaluate(async()=>{const root=document.getElementById('vilafive-extension');if(!root)return null;window.__vfRuntime=(await import(root.dataset.vfEntry)).getRuntime;const r=window.__vfRuntime();return r?{status:r.adapter.getState().status,meta:r.adapter.getMetadata(),session:r.controls.getState(),reason:r.pixels.reason()}:null;});
 const ready=async()=>{const deadline=Date.now()+60000;while(Date.now()<deadline){const r=await runtime();if(r?.status==='ready'&&r.meta)return r;await p.waitForTimeout(100);}throw Error('Synthetic adapter did not become ready');};
 await p.goto(job.url);await p.locator('#vilafive-extension').waitFor({state:'attached'});await runtime();
 assert.equal(await p.evaluate(async()=>{try{await window.__vfRuntime().pixels.readPair(new AbortController().signal);return false;}catch{return true;}}),true);assert.equal(originalRequests.length,0);pass('packaged V is present; no grant denies pixel read without network');
 const entry=await p.locator('#vilafive-extension').getAttribute('data-vf-entry'),extensionId=new URL(entry).host;
 const options=await ctx.newPage();await options.goto(`chrome-extension://${extensionId}/extension/demo.html`);
 const configure=async value=>{await options.locator('#grant').setInputFiles({name:'approved-synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});await options.locator('#save').click();await options.getByRole('status').filter({hasText:'Đã cấp quyền'}).waitFor();await p.reload();return ready();};
 const metadataOnly=structuredClone(grant);delete metadataOnly.jobs[job.job_id].readPixels;await configure(metadataOnly);
 assert.match((await runtime()).reason,/quyền/);assert.equal(await p.evaluate(async()=>{try{await window.__vfRuntime().pixels.readPair(new AbortController().signal);return false;}catch{return true;}}),true);assert.equal(originalRequests.length,0);pass('old metadata-only grants do not silently gain pixel access');
 await configure(grant);await p.getByRole('button',{name:'Mở VilaFive',exact:true}).click();assert.equal(await p.getByRole('button',{name:'Bắt đầu tracking',exact:true}).isDisabled(),true);pass('explicit pixel grant connects synthetic job; deployed tracking stays disabled without algorithm');
 const hashes=async()=>p.evaluate(async()=>{
  const pair=await window.__vfRuntime().pixels.readPair(new AbortController().signal),out=[];
  for(const f of [pair.previous,pair.next]){const hash=await crypto.subtle.digest('SHA-256',f.rgba);out.push({key:f.key,width:f.width,height:f.height,bytes:f.rgba.length,sha256:[...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('')});}
  return out;
 });
 let actual=await hashes();for(let i=0;i<2;i++){assert.equal(actual[i].sha256,expected[i].sha256);assert.equal(actual[i].width,1280);assert.equal(actual[i].height,720);assert.equal(actual[i].bytes,1280*720*4);}pass('previous/adjacent original-resolution RGBA matches original synthetic PNG pixels byte-for-byte');
 assert(originalRequests.every(url=>{const u=new URL(url);return u.pathname===`/api/jobs/${job.job_id}/data`&&u.searchParams.get('type')==='frame'&&['0','1'].includes(u.searchParams.get('number'));}));pass('public API requests only the explicitly authorized adjacent pair with quality=original');
 await p.mouse.move(700,500);await p.mouse.wheel(0,-200);await p.mouse.down({button:'middle'});await p.mouse.move(740,520,{steps:6});await p.mouse.up({button:'middle'});const zoomed=await hashes();assert.deepEqual(zoomed.map(x=>x.sha256),actual.map(x=>x.sha256));pass('zoom/pan cannot contaminate original pixels with viewport/annotation rendering');
 // Hold a public API request; the real fetch AbortSignal must cancel it.
 let release,seen;const held=new Promise(r=>release=r),observed=new Promise(r=>seen=r);
 const handler=async route=>{if(new URL(route.request().url()).searchParams.get('quality')!=='original')return route.continue();seen();await held;await route.continue().catch(()=>{});};
 await p.route('**/api/jobs/*/data?*',handler);
 await p.evaluate(()=>{window.__pixelAbort=new AbortController();window.__pixelPending=window.__vfRuntime().pixels.readPair(window.__pixelAbort.signal).then(()=> 'unexpected success',e=>e.name);});
 await observed;await p.evaluate(()=>window.__pixelAbort.abort());assert.equal(await p.evaluate(()=>window.__pixelPending),'AbortError');release();await p.unroute('**/api/jobs/*/data?*',handler);pass('in-flight original HTTP read is cancellable; no late decoded buffer is returned');
 // Construct a separate contract session on the actual adapter/provider. The deployed session remains untouched.
 await p.evaluate(async()=>{
  const root=document.getElementById('vilafive-extension'),{IntegrationControls}=await import(new URL('session.js',root.dataset.vfEntry));const r=window.__vfRuntime();
  window.__testSeed=()=>{const seed=structuredClone(r.adapter.getState().frame);for(const f of seed.faces)for(const p of f.points)p.state='seed';return seed;};
  window.__testResponse=({next,seed})=>{const frame=structuredClone(seed);frame.key=next.key;frame.algorithm='contract-fixture';for(const f of frame.faces)for(const p of f.points)p.state='proposed';return {status:'available',frame};};
  window.__testSession=new IntegrationControls(r.adapter,{pixels:r.pixels,tracker:{algorithm:'contract-fixture',track:async input=>window.__testResponse(input)},reviewedSeed:r.adapter.getState().frame,simulated:true});
 });
 assert.equal(await p.evaluate(()=>window.__testSession.getState().canStart),false);assert.equal(await p.evaluate(()=>window.__testSession.getState().phase),'no-seed');pass('native synthetic annotations are not automatically promoted to reviewed seed');
 await p.evaluate(()=>{window.__testSession.reseed(window.__testSeed());window.__testSession.start();});await p.waitForFunction(()=>window.__testSession.getState().phase==='done');
 const draft=await p.evaluate(()=>{const s=window.__testSession,d=s.getDraft();return {target:d.frame.key.frameIndex,seed:d.humanSeedKey.frameIndex,algorithm:d.algorithm,points:d.frame.faces[0].points.length,apply:s.getState().canApply};});
 assert.deepEqual(draft,{target:1,seed:0,algorithm:'contract-fixture',points:50,apply:false});pass('actual packaged PairwiseTracker boundary produces an immutable unreviewed adjacent draft with seed lineage');
 // Deferred contract completions deliberately ignore AbortSignal to prove generation guards.
 await p.evaluate(async()=>{
  window.__testSession.dispose();const r=window.__vfRuntime(),root=document.getElementById('vilafive-extension'),{IntegrationControls}=await import(new URL('session.js',root.dataset.vfEntry));
  window.__deferredSession=new IntegrationControls(r.adapter,{pixels:r.pixels,tracker:{algorithm:'contract-fixture',track:(input,signal)=>{window.__trackerSignal=signal;window.__completeTracker=()=>window.__resolveTracker(window.__testResponse(input));return new Promise(resolve=>window.__resolveTracker=resolve);}},reviewedSeed:window.__testSeed(),simulated:true});window.__deferredSession.start();
 });
 await p.waitForFunction(()=>!!window.__completeTracker);await p.evaluate(()=>{window.__deferredSession.stop();window.__completeTracker();});await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>window.__deferredSession.getDraft()),null);assert.equal(await p.evaluate(()=>window.__trackerSignal.aborted),true);pass('Stop discards an uncancellable late contract result and aborts its signal');
 await p.evaluate(()=>{window.__completeTracker=null;window.__deferredSession.reseed(window.__testSeed());window.__deferredSession.start();});await p.waitForFunction(()=>!!window.__completeTracker);
 const frame=p.getByRole('spinbutton').first();await frame.fill('1');await frame.press('Enter');await p.waitForFunction(()=>window.__vfRuntime().adapter.getMetadata()?.currentCvatFrame===1);
 await p.evaluate(()=>window.__completeTracker());await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>window.__deferredSession.getDraft()),null);assert.equal(await p.evaluate(()=>window.__deferredSession.getState().canResume),false);pass('native frame change invalidates reviewed seed and drops the late result');
 await frame.fill('0');await frame.press('Enter');await p.waitForFunction(()=>window.__vfRuntime().adapter.getMetadata()?.currentCvatFrame===0);
 await p.evaluate(()=>{window.__completeTracker=null;window.__deferredSession.reseed(window.__testSeed());window.__deferredSession.start();});await p.waitForFunction(()=>!!window.__completeTracker);await p.evaluate(()=>window.__completeTracker());await p.waitForFunction(()=>window.__deferredSession.getState().phase==='done');pass('explicit synthetic reseed binds the new native revision and permits a fresh pair');
 const before=originalRequests.length;await p.evaluate(url=>history.pushState({},'',new URL(url).pathname),jobs.S01_gold.url);
 assert.equal(await p.evaluate(async()=>{try{await window.__vfRuntime().pixels.readPair(new AbortController().signal);return false;}catch{return true;}}),true);assert.equal(originalRequests.length,before);pass('route mismatch/gold destination is rejected before any pixel API request');
 await p.goto(job.url);await ready();
 for(const name of ['S01_gold','S02_gold']){const r=await ctx.request.get(base+`/api/jobs/${jobs[name].job_id}/annotations`);assert.equal(r.status(),403);}pass('non-admin tracker remains HTTP403 for both independent gold jobs');
 await options.locator('#revoke').click();await p.locator('#vilafive-extension').waitFor({state:'detached'});pass('permission revoke disposes packaged pixel reader, session and UI');
 for(const [name,hash] of Object.entries(protectedHashes)){const r=await ctx.request.get(base+`/api/jobs/${jobs[name].job_id}/annotations`);assert.equal(createHash('sha256').update(await r.body()).digest('hex'),hash);}pass('synthetic annotations and both pending BP1 seeds are unchanged on server');
 assert.deepEqual(errors,[]);pass('no browser JavaScript errors');
 await writeFile(path.join(configRoot,'data/build_phase/bp1/vf048_pixels_session_browser.json'),JSON.stringify({checks,fixture_algorithm:'contract-fixture (test only, not tracking)',production_tracker_available:false,real_seed_used:false,annotation_writes:0},null,2));
}finally{await ctx.close();}
