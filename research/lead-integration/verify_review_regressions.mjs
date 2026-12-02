/** Load the validated distribution, not a rewritten/test extension. Synthetic CVAT job only.
 * node verify_review_regressions.mjs <playwright.mjs> <chromium.exe> <package-dir> <config-root>
 * Test sessions supply synthetic approval/deferred boundaries; deployed controls stay disabled.
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const config=path.resolve(process.argv[5]),pack=path.resolve(process.argv[4]),out=path.resolve('.local/review-20261203/browser');await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile(path.join(config,'.local/vf043/accounts.json'),'utf8'));
const jobs=JSON.parse(await readFile(path.join(config,'data/build_phase/cvat_jobs.json'),'utf8'));
const grantFile=JSON.parse(await readFile(path.join(config,'.local/vf048/local-grant.json'),'utf8'));
const expected=JSON.parse(await readFile(path.join(config,'.local/vf048cp2/synthetic_rgba.json'),'utf8'));
const job=jobs.synthetic,grant={origin:'http://localhost:8080',version:'2.83.0',jobs:{[job.job_id]:{...grantFile.jobs[job.job_id],readPixels:true}}};
assert.equal(grant.jobs[job.job_id].sequenceId,'synthetic');
const base=grant.origin,checks=[],errors=[],writes=[],requests=[];
const pass=name=>{checks.push(name);console.log('PASS',name);};
const ctx=await chromium.launchPersistentContext(path.join(out,'profile-'+Date.now()),{executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});
try{
 await ctx.route('**/api/jobs/*/annotations*',async route=>{if(route.request().method()!=='GET'){writes.push(route.request().method());await route.abort();}else await route.continue();});
 const login=await ctx.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}});assert.equal(login.status(),200);
 assert.equal((await (await ctx.request.get(base+'/api/server/about')).json()).version,'2.83.0');
 const server=async()=>{const r=await ctx.request.get(base+`/api/jobs/${job.job_id}/annotations`);assert.equal(r.status(),200);return createHash('sha256').update(await r.body()).digest('hex');};
 const before=await server(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const u=new URL(r.url());if(u.pathname.endsWith('/data')&&u.searchParams.get('quality')==='original')requests.push(u.pathname+u.search);});
 const runtime=async()=>page.evaluate(async()=>{const el=document.getElementById('vilafive-extension');if(!el)return null;window.__vf=(await import(el.dataset.vfEntry)).getRuntime;const r=window.__vf();return r?{state:r.adapter.getState(),meta:r.adapter.getMetadata(),session:r.controls.getState()}:null;});
 const ready=async frame=>{const end=Date.now()+60000;while(Date.now()<end){const r=await runtime();if(r?.state.status==='ready'&&r.meta.currentCvatFrame===frame&&r.state.viewport)return r;await page.waitForTimeout(100);}throw Error('CVAT adapter not ready: '+JSON.stringify(await runtime()));};
 await page.goto(job.url);await page.locator('#vilafive-extension').waitFor({state:'attached'});await runtime();assert.equal((await runtime()).state.status,'unavailable');assert.equal(requests.length,0);pass('actual packaged V is in CVAT; default grant denies reads');
 const entry=await page.locator('#vilafive-extension').getAttribute('data-vf-entry'),extId=new URL(entry).host;
 const options=await ctx.newPage();await options.goto(`chrome-extension://${extId}/extension/demo.html`);
 const configure=async value=>{await options.locator('#grant').setInputFiles({name:'synthetic-only.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});await options.locator('#save').click();await options.getByRole('status').filter({hasText:'Đã cấp quyền'}).waitFor();await page.reload();return ready(0);};
 const metadata=structuredClone(grant);delete metadata.jobs[job.job_id].readPixels;await configure(metadata);
 assert.equal(await page.evaluate(async()=>{try{await window.__vf().pixels.readPair(new AbortController().signal);return false;}catch{return true;}}),true);assert.equal(requests.length,0);pass('metadata-only permission cannot read original pixels');
 let source=await configure(grant);assert.equal(source.meta.skeletons.length,7);assert.equal(source.state.frame.faces[0].points.length,50);assert(source.state.frame.faces[0].points.every(p=>p.state==='review'));
 await page.getByRole('button',{name:'Mở VilaFive',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Bắt đầu tracking',exact:true}).isDisabled(),true);pass('7 skeletons/50 semantic IDs; deployed Start disabled, native annotations unapproved');
 const nativeRevision=source.state.frame.key.revision;
 const pixelHashes=await page.evaluate(async()=>{const pair=await window.__vf().pixels.readPair(new AbortController().signal);const result=[];for(const p of [pair.previous,pair.next]){const h=await crypto.subtle.digest('SHA-256',p.rgba);result.push([...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join(''));}return result;});
 assert.deepEqual(pixelHashes,expected.slice(0,2).map(p=>p.sha256));pass('original synthetic RGBA is unchanged and matches source PNG pixels');
 const imported=await page.evaluate(async()=>{
  const entry=document.getElementById('vilafive-extension').dataset.vfEntry;
  const {copyBaseline}=await import(new URL('../../../packages/qc-core/src/baseline.js',entry));
  const {IntegrationControls}=await import(new URL('session.js',entry));
  await import(new URL('../../../packages/qc-core/src/contracts/lineage.js',entry));
  const r=window.__vf();window.__seed=()=>{const s=structuredClone(r.adapter.getState().frame);for(const f of s.faces)for(const p of f.points)p.state='seed';return s;};
  const tracker={algorithm:'copy-baseline-v1',track:async i=>copyBaseline(i.seed,i.next.key,i.next.width,i.next.height)};
  window.__copy=tracker;window.__review=new IntegrationControls(r.adapter,{pixels:r.pixels,tracker,reviewedSeed:window.__seed(),simulated:true});window.__review.start();
  return typeof copyBaseline==='function';
 });assert(imported);await page.waitForFunction(()=>window.__review.getState().phase==='done');
 const copied=await page.evaluate(()=>({points:window.__review.getDraft().frame.faces[0].points,outside:window.__seed().faces[0].points.filter(p=>p.visibility==='outside').map(p=>p.semanticId)}));
 assert(copied.points.every(p=>p.visibility==='unknown'&&['review','lost'].includes(p.state)));
 assert.deepEqual(copied.points.filter(p=>p.state==='lost').map(p=>p.semanticId),copied.outside);
 pass('packaged MAIN world imports actual copyBaseline/core contract; its real output and seed Outside handling are accepted');
 const cachedAccess=await page.evaluate(()=>{
  const current=location.pathname;history.pushState({},'', '/tasks/999999/jobs/999999');
  const denied=window.__review.getDraft()===null&&window.__review.getState().phase==='blocked';history.replaceState({},'',current);return denied;
 });assert(cachedAccess);pass('cached draft fails closed on a route mismatch before native adapter dispatch');
 const changeFrame=async n=>{const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');return ready(n);};
 await changeFrame(1);await page.waitForFunction(()=>{const s=window.__vf().adapter.getState();return s.status==='ready'&&s.proposals&&s.proposals.key.revision===s.frame.key.revision;});
 await page.waitForFunction(()=>!!document.querySelector('#vilafive-extension').firstElementChild.shadowRoot.querySelector('.ring').getAttribute('d'));
 assert.equal(await page.evaluate(()=>window.__review.getDraft().humanSeedKey.frameIndex),0);pass('draft and original human lineage survive native target navigation and render with the strict target key');
 await changeFrame(0);assert.equal((await runtime()).state.frame.key.revision,nativeRevision);assert.equal((await runtime()).state.proposals,undefined);pass('return to unchanged source keeps its revision and hides target-only overlay');
 await page.evaluate(()=>window.__review.dispose());
 // Exercise a real native unsaved edit + Undo. Mutation API routes are blocked throughout.
 source=await ready(0);const id=source.meta.taxonomy[0].points[0].labelId,point=source.state.frame.faces[0].points.find(p=>p.semanticId===0),native=source.meta.skeletons.flatMap(s=>s.elements).find(p=>p.labelId===id);
 const node=page.locator('#cvat_canvas_shape_'+native.clientId);await node.hover();const box=await node.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.evaluate(async()=>{const {IntegrationControls}=await import(new URL('session.js',document.getElementById('vilafive-extension').dataset.vfEntry));const r=window.__vf();window.__editSession=new IntegrationControls(r.adapter,{pixels:r.pixels,tracker:window.__copy,reviewedSeed:window.__seed(),simulated:true});window.__editSession.start();});await page.waitForFunction(()=>window.__editSession.getState().phase==='done');
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+18,y+10,{steps:10});await page.mouse.up();
 await page.waitForFunction(px=>window.__vf().adapter.getState().frame.faces[0].points.find(p=>p.semanticId===0).position.x!==px,point.position.x);
 assert.equal(await page.evaluate(()=>window.__editSession.getDraft()),null);assert.equal(await server(),before);
 // Frame navigation leaves a focused numeric input. Blur it so Ctrl+Z goes to native
 // annotation Undo, rather than undoing text inside that input.
 await page.getByRole('spinbutton').first().blur();
 await page.keyboard.press('Control+z');await page.waitForFunction(px=>window.__vf().adapter.getState().frame.faces[0].points.find(p=>p.semanticId===0).position.x===px,point.position.x);pass('native correction invalidates dependent draft; native Undo restores geometry without server writes');
 await page.evaluate(()=>{window.__editSession.reseed(window.__seed());window.__editSession.start();});await page.waitForFunction(()=>window.__editSession.getState().phase==='done');pass('explicit synthetic reseed permits fresh work; Undo never automatically approves predictions');
 await page.evaluate(()=>window.__editSession.dispose());
 await page.evaluate(async()=>{const {IntegrationControls}=await import(new URL('session.js',document.getElementById('vilafive-extension').dataset.vfEntry));const r=window.__vf();window.__late=new IntegrationControls(r.adapter,{pixels:r.pixels,reviewedSeed:window.__seed(),tracker:{algorithm:window.__copy.algorithm,track:i=>{window.__lateInput=i;return new Promise(resolve=>window.__finish=()=>resolve(window.__copy.track(i)));}},simulated:true});window.__late.start();});
 await page.waitForFunction(()=>typeof window.__finish==='function');await page.evaluate(()=>{window.__late.stop();window.__finish();});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__late.getDraft()),null);pass('uncancellable late completion after Stop cannot restore draft');
 await page.evaluate(()=>window.__late.dispose());
 // The newly approved StepTracker contract is tested in-browser with a declared fixture only.
 const lineage=await page.evaluate(async()=>{
  const {createHumanSeed,propagate,SessionDraftStore}=await import(new URL('lineage.js',document.getElementById('vilafive-extension').dataset.vfEntry));const r=window.__vf(),m=r.adapter.getMetadata(),pair=await r.pixels.readPair(new AbortController().signal);
  const seed=await createHumanSeed(window.__seed(),{confirmed:true,approvedBy:'synthetic-test-confirmation',approvedAtMs:performance.now(),cvatFrame:m.currentCvatFrame,originalFrame:m.originalFrame});const store=new SessionDraftStore(),generation=store.begin(seed);
  const tracker={algorithm:'declared-contract-fixture',configHash:'synthetic-config',track:async i=>({status:'available',frame:{...structuredClone(i.reference),key:i.next.key,algorithm:'declared-contract-fixture',faces:i.reference.faces.map(f=>({...f,points:f.points.map(p=>({...p,visibility:'unknown',state:p.position?'proposed':'lost'}))}))}})};
  const results=[];for await(const d of propagate({seed,tracker,method:'M0',generation,signal:new AbortController().signal,isCurrent:()=>store.generation===generation,frames:[{cvatFrame:m.currentCvatFrame,originalFrame:m.originalFrame},{cvatFrame:m.currentCvatFrame+1,originalFrame:m.originalFrame+1}],readFrame:async n=>({cvatFrame:n,originalFrame:m.originalFrame+n-m.currentCvatFrame,pixels:n===m.currentCvatFrame?pair.previous:pair.next})})){store.put(d);results.push({root:d.humanSeed.contentHash,hops:d.hops,points:d.faces[0].points.map(p=>({id:p.semanticId,state:p.state,reason:p.reason,lostAt:p.lostAtOriginalFrame}))});}return results;
 });assert.equal(lineage.length,1);assert.equal(lineage[0].hops,1);
 assert(lineage[0].points.every(p=>p.state==='proposed'||p.state==='lost'&&p.reason==='seed-outside'&&p.lostAt===null));
 assert.deepEqual(lineage[0].points.filter(p=>p.state==='lost').map(p=>p.id),copied.outside);
 pass('packaged additive HumanSeed/StepTracker lineage preserves seed Outside separately, no draft approval');
 for(const name of ['S01_gold','S02_gold'])assert.equal((await ctx.request.get(base+`/api/jobs/${jobs[name].job_id}/annotations`)).status(),403);pass('tracker still HTTP403 on both independent gold jobs');
 await options.locator('#revoke').click();await page.locator('#vilafive-extension').waitFor({state:'detached'});pass('permission revoke disposes packaged runtime and overlay');
 assert.equal(await server(),before);assert.deepEqual(writes,[]);pass('zero annotation write requests; synthetic server annotations unchanged');
 assert.deepEqual(errors,[]);pass('no browser JavaScript errors');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,version:'2.83.0',annotation_write_requests:writes.length,server_annotations_unchanged:true,real_seed_used:false,production_tracker_available:false,copy_baseline_imported:true},null,2));
}finally{await ctx.close();}
