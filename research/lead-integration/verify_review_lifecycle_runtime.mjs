/** Packaged provider + public CVAT APIs, two authenticated accounts, existing numeric fixture.
 * Scripted fixture review is NOT a human acceptance decision. No ACL changes or real data.
 * Args: playwright chrome package config-root fixture-job.json root-frame empty-target-frame output
 */
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [pw,chrome,packArg,configArg,jobFile,rootArg,targetArg,outArg]=process.argv.slice(2);
const {chromium}=await import(pathToFileURL(path.resolve(pw)).href),pack=path.resolve(packArg),out=path.resolve(outArg);
await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile(path.join(configArg,'.local/vf043/accounts.json'),'utf8')),job=JSON.parse(await readFile(jobFile,'utf8'));
const fixture=await import(pathToFileURL(path.join(pack,'extension/src/integration/synthetic-fixture.js')).href);
assert.equal(job.fixture,fixture.FIXTURE_ID,'review lifecycle requires the known numeric fixture');
const rootFrame=Number(rootArg),targetFrame=Number(targetArg),base='http://localhost:8080',checks=[],writes=[],audits=[],contexts=[];
assert(Number.isInteger(rootFrame)&&rootFrame>=0&&Number.isInteger(targetFrame)&&targetFrame>rootFrame&&targetFrame<8);
let saving=false;const pass=s=>{checks.push(s);console.log('PASS',s);};
const permission={origin:base,version:'2.83.0',jobs:{[job.job_id]:{sequenceId:'synthetic-review-noise',readPixels:true,ungroupedDriverId:'fixture-driver',originalFrames:Object.fromEntries(Array.from({length:8},(_,i)=>[i,i]))}}};
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const canonical=shapes=>[...shapes].sort((a,b)=>a.id-b.id).map(s=>({...s,elements:[...s.elements].sort((a,b)=>a.id-b.id)}));
async function launch(role,account){const ctx=await chromium.launchPersistentContext(path.join(out,role+'-'+Date.now()),{executablePath:chrome,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${pack}`,`--load-extension=${pack}`],viewport:{width:1440,height:1000}});contexts.push(ctx);
 assert.equal((await ctx.request.post(base+'/api/auth/login',{data:{username:account.username,password:account.password}})).status(),200);
 await ctx.route('**/api/jobs/*/annotations*',async route=>{assert.equal(new URL(route.request().url()).pathname,`/api/jobs/${job.job_id}/annotations`,'annotation reads and writes are fixture-only');if(route.request().method()==='GET')return route.continue();assert(saving&&role==='owner','only explicit native Save on fixture');writes.push(route.request().method());return route.continue();});
 await ctx.route('**/api/issues*',async route=>{if(route.request().method()!=='GET')audits.push({role,method:route.request().method()});return route.continue();});return ctx;}
async function ready(page,n){await page.waitForFunction(async n=>{const el=document.getElementById('vilafive-extension');if(!el)return false;window.__r=(await import(el.dataset.vfEntry)).getRuntime;const r=window.__r(),m=r?.adapter.getMetadata();return r?.adapter.getState().status==='ready'&&m?.currentCvatFrame===n&&!!r.adapter.getState().viewport;},n);}
async function move(page,n){const input=page.getByRole('spinbutton').first();await input.fill(String(n));await input.press('Enter');await input.blur();await ready(page,n);}
async function open(ctx){const page=await ctx.newPage();await page.goto(base+`/tasks/${job.task_id}/jobs/${job.job_id}`);await page.locator('#vilafive-extension').waitFor({state:'attached'});const id=new URL(await page.locator('#vilafive-extension').getAttribute('data-vf-entry')).host;
 const options=await ctx.newPage();await options.goto(`chrome-extension://${id}/extension/demo.html`);await options.locator('#grant').setInputFiles({name:'fixture-read.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(permission))});await options.locator('#save').click();await page.reload();await ready(page,0);await move(page,rootFrame);
 await page.evaluate(()=>window.cvatUI.registerComponent(api=>{window.__api=api;return {name:'Declared synthetic lifecycle probe',destructor(){},globalStateDidUpdate(){}};}));
 await page.evaluate(async permission=>{const r=window.__r(),{NativeReviewProvider}=await import(new URL('native-review.js',document.getElementById('vilafive-extension').dataset.vfEntry));window.__p=new NativeReviewProvider(r.adapter,permission,()=>window.__api,()=>({origin:location.origin,path:location.pathname}),(u,o)=>fetch(u,o),r.pixels,t=>confirm(t),{resolve:async()=>null});},permission);return page;}
// A denied resolve must not replace the consumed proof: later assertions still validate it.
const resolve=page=>page.evaluate(async()=>{const r=window.__r(),seed=await window.__p.resolve(r.adapter.getState().frame,r.adapter.getMetadata());if(seed)window.__seed=seed;return !!seed;});
const valid=page=>page.evaluate(()=>{if(!window.__seed)throw Error('Missing pinned fixture proof');return window.__p.validate(window.__seed,window.__r().adapter.getMetadata());});
try{
 const owner=await launch('owner',accounts.tracker),reviewer=await launch('reviewer',accounts.seed);
 const get=async route=>{const r=await owner.request.get(base+route);assert.equal(r.status(),200);return r.json();};
 assert.equal((await get('/api/server/about')).version,'2.83.0');
 const [u,v,j,t,initial]=await Promise.all([get('/api/users/self'),(async()=>{const r=await reviewer.request.get(base+'/api/users/self');assert.equal(r.status(),200);return r.json();})(),get(`/api/jobs/${job.job_id}`),get(`/api/tasks/${job.task_id}`),get(`/api/jobs/${job.job_id}/annotations`)]);
 assert.equal(t.owner.id,u.id);assert.equal(j.assignee.id,v.id);assert.notEqual(u.id,v.id);assert.equal(j.stage,'validation');
 const reviewerTask=await reviewer.request.get(base+`/api/tasks/${job.task_id}`);assert.equal(reviewerTask.status(),200,'reviewer needs public task metadata access to verify owner; never infer or elevate that authority');
 assert.equal((await reviewerTask.json()).owner.id,u.id);pass('both accounts can verify the same task owner through authenticated public metadata');
 assert.equal(initial.shapes.filter(s=>s.frame===rootFrame).length,7);assert(!initial.shapes.some(s=>s.frame===targetFrame),'never overwrite saved target');
 const lead=await open(owner);lead.once('dialog',d=>d.accept());await lead.evaluate(({u,v})=>{const r=window.__r();return window.__p.createGrant(r.adapter.getState().frame,r.adapter.getMetadata(),u,v,()=>true);},{u:u.id,v:v.id});
 const review=await open(reviewer);review.once('dialog',d=>d.accept());await review.evaluate(()=>{const r=window.__r();return window.__p.review(r.adapter.getState().frame,r.adapter.getMetadata(),()=>true);});
 assert(await resolve(lead));assert(await resolve(review));assert(await valid(lead));assert(await valid(review));pass('two real accounts consume one exact server-authored receipt from packaged provider');
 await lead.evaluate(()=>window.__r().controls.reseed());assert.equal(await lead.evaluate(()=>window.__r().controls.getState().canStart),true);
 assert.equal(await lead.evaluate(()=>window.__r().controls.getState().progress.done),0);assert.equal(await lead.evaluate(()=>window.__r().controls.getState().canApply),false);
 pass('explicit reseed consumes independently reviewed root without starting tracking or enabling Apply');
 const rootHash=digest(canonical(initial.shapes.filter(s=>s.frame===rootFrame))),beforeRevision=(await get(`/api/jobs/${job.job_id}`)).updated_date;
 await move(lead,targetFrame);await lead.evaluate(async frame=>{const {store,core,dispatch,actionCreators}=window.__api,job=store.getState().annotation.job.instance;
  const make=v=>new core.classes.ObjectState({objectType:'shape',frame,attributes:{},zOrder:0,occluded:false,outside:false,source:'manual',...v});
  if((await job.annotations.get(frame,true,[])).length)throw Error('occupied fixture target');
  await job.annotations.put(job.labels.map(label=>make({shapeType:'skeleton',label,points:[],elements:label.structure.sublabels.map(p=>{const id=Number(p.name);return make({shapeType:'points',label:p,points:[70+id%10*18,70+Math.floor(id/10)*20]});})})));await dispatch(actionCreators.changeFrameAsync(frame,false,undefined,true));},targetFrame);
 saving=true;try{const response=lead.waitForResponse(r=>r.request().method()!=='GET'&&new URL(r.url()).pathname===`/api/jobs/${job.job_id}/annotations`);await lead.getByRole('button',{name:'Save',exact:true}).click();assert((await response).ok());}finally{saving=false;}
 await move(lead,rootFrame);const saved=await get(`/api/jobs/${job.job_id}/annotations`);assert.notEqual((await get(`/api/jobs/${job.job_id}`)).updated_date,beforeRevision);assert.equal(digest(canonical(saved.shapes.filter(s=>s.frame===rootFrame))),rootHash);
 assert.deepEqual(canonical(saved.shapes.filter(s=>s.frame!==targetFrame)),canonical(initial.shapes),'native Save preserves every previously saved fixture shape');
 assert(await valid(lead));assert(await valid(review));pass('native Save on another frame changes job revision without invalidating unchanged seed in either browser');
 // Declared local correction through public ObjectState.save (collection/history only).
 // This is not job.annotations.save / HTTP Save and is confined to numeric fixture shapes.
 const geometry=await lead.evaluate(()=>JSON.stringify(window.__r().adapter.getState().frame.faces));
 await lead.evaluate(async frame=>{const {store,dispatch,actionCreators}=window.__api,job=store.getState().annotation.job.instance,shape=(await job.annotations.get(frame,true,[])).at(-1);
  shape.elements[0].points=shape.elements[0].points.map((v,i)=>v+(i%2?6:9));await shape.save();await dispatch(actionCreators.changeFrameAsync(frame,false,undefined,true));},rootFrame);
 await lead.waitForFunction(before=>JSON.stringify(window.__r().adapter.getState().frame.faces)!==before,geometry);
 // Pinning the same receipt independently also detects the correction through the public collection.
 assert.equal(await valid(lead),false);await lead.evaluate(async()=>{await window.__p.resolve(window.__r().adapter.getState().frame,window.__r().adapter.getMetadata());});
 assert.equal(await valid(review),false);pass('native seed correction revokes pinned proof across authenticated browsers through server audit');
 await lead.keyboard.press('Control+z');await lead.waitForFunction(before=>JSON.stringify(window.__r().adapter.getState().frame.faces)===before,geometry);
 assert.equal(await resolve(lead),false);assert.equal(await resolve(review),false);assert.equal(digest(await get(`/api/jobs/${job.job_id}/annotations`)),digest(saved));pass('Undo cannot revive revoked receipt; correction and review metadata never Save annotation');
 await review.reload();await ready(review,0);await move(review,rootFrame);await review.waitForTimeout(500);assert.equal(await review.evaluate(()=>window.__r().controls.getState().canStart),false);pass('fresh browser runtime reads revocation barrier rather than resurrecting pre-correction review');
 lead.once('dialog',d=>d.accept());await lead.evaluate(({u,v})=>{const r=window.__r();return window.__p.createGrant(r.adapter.getState().frame,r.adapter.getMetadata(),u,v,()=>true);},{u:u.id,v:v.id});
 const renewedReview=await open(reviewer);renewedReview.once('dialog',d=>d.accept());await renewedReview.evaluate(()=>{const r=window.__r();return window.__p.review(r.adapter.getState().frame,r.adapter.getMetadata(),()=>true);});
 assert.equal(await valid(lead),false,'new receipt cannot revive the old pinned proof');assert(await resolve(lead));assert(await valid(lead));
 await lead.evaluate(()=>window.__r().controls.reseed());const reseeded=await lead.evaluate(()=>({state:window.__r().controls.getState(),review:window.__r().controls.getReviewState()}));
 assert.deepEqual(reseeded.state.progress,{done:0,total:7-rootFrame});assert.equal(reseeded.review.canReseed,false);
 // The deliberate Save above created a known native target. New root authority cannot bypass it.
 assert.equal(reseeded.state.canStart,false);assert.equal(reseeded.state.canResume,false);assert.equal(reseeded.state.canApply,false);
 assert.equal(reseeded.state.reason,`Frame ${targetFrame} có nhãn native; cần seed được duyệt tại đó`);
 pass('new independent review reseeds the root without reviving old proof or bypassing the known native target barrier');
 await lead.reload();await ready(lead,0);await move(lead,rootFrame);await lead.waitForFunction(()=>window.__r().controls.getState().canStart);
 assert.equal(await lead.evaluate(()=>window.__r().controls.getState().progress.done),0);assert.equal(digest(await get(`/api/jobs/${job.job_id}/annotations`)),digest(saved));
 pass('Save/reload retains exact seed annotation and renewed review without automatic tracking');
 assert.equal(writes.length,1);const rows=await get(`/api/issues?job_id=${job.job_id}&page_size=100`);let barriers=0;for(const row of rows.results){if(row.frame!==rootFrame)continue;const c=await get(`/api/comments?issue_id=${row.id}`);barriers+=c.results.filter(c=>{try{return JSON.parse(c.message).schema==='vf50-review-revoke-v1';}catch{return false;}}).length;}
 assert(barriers>=1);assert(audits.every(a=>a.method==='POST'));pass('one explicit native Save only; server-owned audit barriers retained, ACL and existing labels preserved');
 await writeFile(path.join(out,'checks.json'),JSON.stringify({checks,job,root_frame:rootFrame,target_frame:targetFrame,native_save_requests:writes.length,audit_requests:audits,revocation_barriers:barriers,root_hash:rootHash,saved_hash:digest(saved),scripted_synthetic_review_only:true},null,2));
}catch(e){await writeFile(path.join(out,'failure.json'),JSON.stringify({checks,job,error:String(e),writes,audits},null,2));throw e;}finally{await Promise.all(contexts.map(c=>c.close()));}
