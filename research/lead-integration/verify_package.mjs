/** Test the actual distribution package. Reads approved local jobs, never resets data.
 * node research/lead-integration/verify_package.mjs <playwright.mjs> <chromium.exe> <package-directory> <grant.json>
 */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const packageDir=path.resolve(process.argv[4]),grantFile=path.resolve(process.argv[5]);
const accounts=JSON.parse(await readFile('.local/vf043/accounts.json','utf8'));
const jobs=JSON.parse(await readFile('data/build_phase/cvat_jobs.json','utf8'));
const grant=JSON.parse(await readFile(grantFile,'utf8'));
const base='http://localhost:8080';
const context=await chromium.launchPersistentContext(path.resolve('.local/vf048/check-'+Date.now()),{
 executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],
 args:[`--disable-extensions-except=${packageDir}`,`--load-extension=${packageDir}`],viewport:{width:1440,height:1000}});
const checks=[],pageErrors=[];const pass=name=>{checks.push(name);console.log('PASS',name);};
try{
 const login=await context.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}});assert.equal(login.status(),200);
 const p=await context.newPage();p.on('pageerror',e=>pageErrors.push(e.message));p.on('requestfailed',r=>{if(r.url().startsWith('chrome-extension://'))console.log('Extension request failed',r.failure()?.errorText);});
 const snapshot=()=>p.evaluate(async()=>{
  const root=document.getElementById('vilafive-extension');if(!root)return null;
  const getRuntime=(await import(root.dataset.vfEntry)).getRuntime;window.__vfGetRuntime=getRuntime;const r=getRuntime();return r?{state:r.adapter.getState(),meta:r.adapter.getMetadata(),session:r.controls.getState()}:null;
 });
 const ready=async()=>{const deadline=Date.now()+90000;while(Date.now()<deadline){const d=await snapshot();if(d?.state.status==='ready'&&d.meta&&d.state.viewport)return d;await p.waitForTimeout(150);}throw Error('Adapter not ready: '+JSON.stringify(await snapshot()));};
 await p.goto(jobs.synthetic.url);await p.locator('#vilafive-extension').waitFor({state:'attached'});
 await p.waitForTimeout(1000);assert.equal((await snapshot()).state.status,'unavailable');
 await p.getByRole('button',{name:'Mở VilaFive',exact:true}).click();
 assert.equal(await p.getByRole('button',{name:'Bắt đầu tracking',exact:true}).isDisabled(),true);
 pass('packaged MV3 shows V inside CVAT; no grant fails closed with disabled action');
 const entry=await p.locator('#vilafive-extension').getAttribute('data-vf-entry'),extensionId=new URL(entry).host;
 const options=await context.newPage();await options.goto(`chrome-extension://${extensionId}/extension/demo.html`);
 await options.locator('#grant').setInputFiles({name:'online.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...grant,origin:'https://app.cvat.ai'}))});
 await options.locator('#save').click();await options.getByRole('status').filter({hasText:'Tệp không hợp lệ'}).waitFor();
 pass('permission UI rejects CVAT Online');
 await options.locator('#grant').setInputFiles(grantFile);await options.locator('#save').click();await options.getByRole('status').filter({hasText:'Đã cấp quyền'}).waitFor();
 await p.reload();let data=await ready();assert.equal(data.meta.skeletons.length,7);assert.equal(data.state.frame.faces[0].points.length,50);
 await p.getByRole('button',{name:'Mở VilaFive',exact:true}).click();
 assert.equal(await p.getByRole('button',{name:'Bắt đầu tracking',exact:true}).isDisabled(),true);
 assert.match(await p.locator('#vilafive-extension .why').innerText(),/Chưa có thuật toán/);
 assert.equal(await p.locator('#vilafive-extension .tag').isVisible(),false);
 assert.equal((await p.locator('#vilafive-extension .ring').getAttribute('d'))||'','');
 pass('authorized job connects 7 skeletons/50 IDs; tracking disabled, no mock badge or duplicate native overlay');
 const header=p.getByRole('button',{name:'Thu gọn VilaFive',exact:true}),headBox=await header.boundingBox();
 await p.mouse.move(headBox.x+20,headBox.y+15);await p.mouse.down();await p.mouse.move(headBox.x-140,headBox.y+95,{steps:8});await p.mouse.up();
 const moved=await header.boundingBox();assert(moved.x<headBox.x-100);assert.equal(await header.getAttribute('aria-expanded'),'true');
 await header.click();await p.setViewportSize({width:900,height:700});await p.waitForTimeout(300);
 const compact=await p.getByRole('button',{name:'Mở VilaFive',exact:true}).boundingBox();assert(compact.x>=0&&compact.x+compact.width<=900&&compact.y>=0&&compact.y+compact.height<=700);
 await p.setViewportSize({width:1440,height:1000});await p.getByRole('button',{name:'Mở VilaFive',exact:true}).click();await p.waitForTimeout(300);
 const idleMutations=await p.locator('#vilafive-extension').evaluate(root=>new Promise(resolve=>{
  let count=0;const observer=new MutationObserver(m=>count+=m.length);observer.observe(root.firstElementChild.shadowRoot,{attributes:true,childList:true,subtree:true,characterData:true});
  setTimeout(()=>{observer.disconnect();resolve(count);},750);
 }));assert.equal(idleMutations,0);pass('V drags without toggling, collapses, stays within resized viewport and makes no idle DOM writes');
 const originalRevision=data.state.frame.key.revision;
 async function checkProjection(){
  const deadline=Date.now()+5000;let result;
  while(Date.now()<deadline){
   result=await p.evaluate(()=>{
    const r=window.__vfGetRuntime(),s=r.adapter.getState(),meta=r.adapter.getMetadata();if(s.status!=='ready'||!s.viewport||!meta)return null;
    const binding=meta.taxonomy[0].points[0],point=s.frame.faces[0].points.find(x=>x.semanticId===binding.semanticId);
    const native=meta.skeletons.flatMap(s=>s.elements).find(x=>x.labelId===binding.labelId),box=document.getElementById('cvat_canvas_shape_'+native.clientId).getBoundingClientRect();
    const m=s.viewport,x=m.a*point.position.x+m.c*point.position.y+m.e,y=m.b*point.position.x+m.d*point.position.y+m.f;
    return {m,box:{x:box.x,y:box.y,width:box.width,height:box.height},dx:x-box.x-box.width/2,dy:y-box.y-box.height/2};
   });
   if(result&&Math.abs(result.dx)<0.5&&Math.abs(result.dy)<0.5)return result;
   await p.waitForTimeout(50);
  }
  assert.fail('Native projection mismatch: '+JSON.stringify(result));
 }

 let projection=await checkProjection();pass('original-pixel viewport transform agrees with native SVG point within 0.5px');
 await p.mouse.move(projection.box.x+100,projection.box.y+100);await p.mouse.wheel(0,-250);
 await p.waitForFunction(old=>{const s=window.__vfGetRuntime().adapter.getState();return s.status==='ready'&&s.viewport&&s.viewport.a!==old;},projection.m.a,{timeout:10000});
 projection=await checkProjection();assert.equal((await snapshot()).state.frame.key.revision,originalRevision);
 pass('native wheel zoom updates viewport without changing annotation revision');
 await p.mouse.move(600,550);await p.mouse.down({button:'middle'});await p.mouse.move(650,580,{steps:10});await p.mouse.up({button:'middle'});
 await p.waitForFunction(old=>{const s=window.__vfGetRuntime().adapter.getState();return s.status==='ready'&&s.viewport&&s.viewport.e!==old;},projection.m.e,{timeout:10000});
 projection=await checkProjection();pass('native pan updates viewport and original coordinates remain aligned');
 await p.setViewportSize({width:1100,height:800});await p.waitForTimeout(300);await checkProjection();await p.setViewportSize({width:1440,height:1000});await p.waitForTimeout(300);await checkProjection();pass('browser resize keeps viewport projection aligned');
 const before=await (await context.request.get(base+`/api/jobs/${jobs.synthetic.job_id}/annotations`)).json();
 data=await snapshot();const native=data.meta.skeletons[0].elements.find(x=>x.labelId===data.meta.taxonomy[0].points[0].labelId),point=data.state.frame.faces[0].points[0];
 const node=p.locator('#cvat_canvas_shape_'+native.clientId);await node.hover();const box=await node.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+20,y+12,{steps:10});await p.mouse.up();
 await p.waitForFunction(old=>{const r=window.__vfGetRuntime();const s=r.adapter.getState();return s.status==='ready'&&s.frame.faces[0]?.points[0].position.x!==old;},point.position.x,{timeout:10000});
 const after=await (await context.request.get(base+`/api/jobs/${jobs.synthetic.job_id}/annotations`)).json();assert.deepEqual(after,before);
 await p.keyboard.press('Control+z');await p.waitForFunction(old=>window.__vfGetRuntime().adapter.getState().frame.faces[0]?.points[0].position.x===old,point.position.x);
 pass('native unsaved point edit and Undo synchronize; server annotations unchanged');
 const input=p.getByRole('spinbutton').first();await input.fill('1');await input.press('Enter');
 await p.waitForFunction(()=>window.__vfGetRuntime().adapter.getMetadata()?.currentCvatFrame===1);
 assert.equal((await snapshot()).state.frame.faces.length,0);pass('native frame navigation clears previous-frame skeletons and updates panel');
 // Follow actual CVAT SPA links to a different task/job, without a document reload.
 const marker=await p.evaluate(()=>window.__vfCheckMarker=crypto.randomUUID());
 await p.getByRole('link',{name:'Tasks',exact:true}).click();
 await p.locator(`a[href="/tasks/${jobs.S01_sequence.task_id}"]`).first().click();
 await p.locator(`a[href="/tasks/${jobs.S01_sequence.task_id}/jobs/${jobs.S01_sequence.job_id}"]`).first().click();
 data=await ready();assert.equal(await p.evaluate(()=>window.__vfCheckMarker),marker);assert.equal(data.meta.jobId,jobs.S01_sequence.job_id);assert.equal(data.meta.frameNumbers.length,120);
 assert.equal(await p.locator('#vilafive-extension').count(),1);pass('CVAT SPA job switch keeps one V, discards old job state and loads new metadata');
 for(const name of ['S01_sequence','S02_sequence']){
  await p.goto(jobs[name].url);data=await ready();assert.equal(data.meta.frameNumbers.length,120);
  assert.equal(data.meta.originalFrame,grant.jobs[jobs[name].job_id].originalFrames[data.meta.currentCvatFrame]);
 }
 pass('both approved real sequences retain 120-frame original mapping');
 for(const name of ['S01_gold','S02_gold'])for(const suffix of ['', '/annotations']){const r=await context.request.get(base+`/api/jobs/${jobs[name].job_id}`+suffix);assert.equal(r.status(),403);}
 pass('tracker still receives HTTP 403 for gold metadata and annotations');
 // Reload the actual unpacked extension. Storage grant must survive; no build/setup script.
 const extensions=await context.newPage();await extensions.goto('chrome://extensions');
 const devMode=extensions.locator('#devMode');if(!await devMode.evaluate(el=>el.checked))await devMode.click();
 await extensions.locator(`extensions-item[id="${extensionId}"]`).locator('#dev-reload-button').click();
 const reloadOptions=await context.newPage();await reloadOptions.goto(`chrome-extension://${extensionId}/extension/demo.html`);await reloadOptions.getByRole('status').filter({hasText:grant.origin}).waitFor();await p.reload();await ready();
 pass('extension Reload plus CVAT refresh preserves the one-time job grant');
 const options2=await context.newPage();await options2.goto(`chrome-extension://${extensionId}/extension/demo.html`);await options2.locator('#revoke').click();
 await p.locator('#vilafive-extension').waitFor({state:'detached'});await p.reload();await p.locator('#vilafive-extension').waitFor({state:'attached'});assert.equal((await snapshot()).state.status,'unavailable');
 pass('revocation disposes running UI/adapter and refreshed tab remains fail closed');
 assert.deepEqual(pageErrors,[]);pass('no browser JavaScript errors');
 await writeFile('data/build_phase/vf048_browser_checks.json',JSON.stringify({version:'2.83.0',checks},null,2));
}finally{await context.close();}
