/** Explicit local integration test, never run automatically against an unknown instance.
 * node research/lead-adapter/verify_local.mjs <installed-playwright-index.mjs> <installed-chromium.exe>
 */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const {chromium}=await import(pathToFileURL(path.resolve(process.argv[2])).href);
const accounts=JSON.parse(await readFile('.local/vf043/accounts.json','utf8'));
const jobs=JSON.parse(await readFile('data/build_phase/cvat_jobs.json','utf8'));
const base='http://localhost:8080',ext=path.resolve('.local/vf043-extension');
const context=await chromium.launchPersistentContext(path.resolve('.local/vf043/verify-'+Date.now()),{
 executablePath:process.argv[3],headless:true,ignoreDefaultArgs:['--disable-extensions'],
 args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`],viewport:{width:1440,height:1000}});
const checks=[];
function pass(name){checks.push(name);console.log('PASS',name);}
try {
 const login=await context.request.post(base+'/api/auth/login',{data:{username:accounts.tracker.username,password:accounts.tracker.password}});assert.equal(login.status(),200);
 const syntheticTask=await (await context.request.get(base+`/api/tasks/${jobs.synthetic.task_id}`)).json();
 assert.equal(syntheticTask.name,'VF043 synthetic adapter validation');
 const syntheticMeta=await (await context.request.get(base+`/api/tasks/${jobs.synthetic.task_id}/data/meta`)).json();
 assert.deepEqual(syntheticMeta.frames.map(f=>f.name),['frame_000000.png','frame_000001.png','frame_000002.png']);
 const fixture=await (await context.request.get(base+`/api/jobs/${jobs.synthetic.job_id}/annotations`)).json();
 if(!fixture.shapes.length){
  const labels=(await (await context.request.get(base+`/api/labels?task_id=${jobs.synthetic.task_id}`)).json()).results;
  const xs=[400,650,580,400,650,500,530],ys=[220,220,300,290,290,440,470];
  const shapes=labels.map((l,i)=>({type:'skeleton',label_id:l.id,frame:0,points:[],occluded:false,outside:false,attributes:[],
   elements:l.sublabels.map(c=>({type:'points',label_id:c.id,frame:0,
    points:[xs[i]+(Number(c.name)-Math.min(...l.sublabels.map(x=>Number(x.name))))*12,ys[i]+Number(c.name)%2*10],
    occluded:c.name==='1',outside:c.name==='2',attributes:[]}))}));
  const r=await context.request.patch(base+`/api/jobs/${jobs.synthetic.job_id}/annotations?action=create`,{data:{version:fixture.version,tags:[],tracks:[],shapes}});assert.equal(r.status(),200);
 }
 const p=await context.newPage();
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const open=async(name)=>{
  await p.goto(jobs[name].url);
  await p.waitForFunction(()=>window.vilaFiveVF043?.adapter.getState().status==='ready',null,{timeout:90000});
  return p.evaluate(()=>({state:window.vilaFiveVF043.adapter.getState(),meta:window.vilaFiveVF043.adapter.getMetadata()}));
 };
 let data=await open('synthetic');assert.equal(data.meta.taxonomy.length,7);assert.equal(data.state.frame.faces[0].points.length,50);assert.equal(data.meta.skeletons.length,7);
 pass('MV3 actual localhost CVAT: 7 skeletons, all 50 semantic IDs and native runtime IDs');
 const points=data.state.frame.faces[0].points;
 const initialRevision=data.state.frame.key.revision;
 assert.equal(points[0].visibility,'visible');assert.equal(points[1].visibility,'occluded');assert.equal(points[2].visibility,'outside');assert.equal(points[2].position,null);
 pass('native Visible/Occluded/Outside mapped correctly');
 const before=await (await context.request.get(base+`/api/jobs/${jobs.synthetic.job_id}/annotations`)).json();
 const node=data.meta.skeletons.flatMap(s=>s.elements).find(e=>e.labelId===data.meta.taxonomy[0].points[0].labelId);
 const circle=p.locator('#cvat_canvas_shape_'+node.clientId);await circle.hover();const box=await circle.boundingBox();assert(box);
 const x=box.x+box.width/2,y=box.y+box.height/2;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+24,y+12,{steps:12});await p.mouse.up();
 await p.waitForFunction(old=>window.vilaFiveVF043.adapter.getState().status==='ready'&&window.vilaFiveVF043.adapter.getState().frame.faces[0]?.points[0].position.x!==old,points[0].position.x,{timeout:10000});
 data=await p.evaluate(()=>window.vilaFiveVF043.adapter.getState());assert.notEqual(data.frame.key.revision,initialRevision);
 const after=await (await context.request.get(base+`/api/jobs/${jobs.synthetic.job_id}/annotations`)).json();assert.deepEqual(after,before);
 pass('native mouse drag updates adapter before Save; server annotation remains unchanged');
 await p.keyboard.press('Control+z');
 await p.waitForFunction(old=>Math.abs(window.vilaFiveVF043.adapter.getState().frame.faces[0]?.points[0].position.x-old)<0.01,points[0].position.x,{timeout:10000});
 pass('native Undo automatically restores adapter coordinates');
 const frameInput=p.getByRole('spinbutton').first();await frameInput.fill('1');await frameInput.press('Enter');
 await p.waitForFunction(()=>window.vilaFiveVF043.adapter.getMetadata()?.currentCvatFrame===1,null,{timeout:15000});
 assert.equal((await p.evaluate(()=>window.vilaFiveVF043.adapter.getState())).frame.faces.length,0);
 pass('native frame navigation automatically updates frame and clears previous-frame annotations');
 for(const [name,original] of [['S01_sequence',3900],['S02_sequence',690]]){
  data=await open(name);assert.equal(data.meta.frameNumbers.length,120);assert.equal(data.meta.originalFrame,original);assert.equal(data.state.frame.faces.length,0);
  assert.equal(data.meta.taxonomy.flatMap(s=>s.points).length,50);pass(name+': real authorized empty job recognized, 120 frames and original-frame mapping');
 }
 // No gold pixels/labels are read. Verify server denies metadata and annotation access.
 for(const name of ['S01_gold','S02_gold']) for(const suffix of ['', '/annotations']){
  const r=await context.request.get(base+`/api/jobs/${jobs[name].job_id}`+suffix);assert.equal(r.status(),403);
 }
 pass('tracker session receives HTTP 403 for both gold jobs, metadata and annotations');
 assert.deepEqual(errors,[]);pass('no browser JavaScript errors');
 await writeFile('data/build_phase/browser_checks.json',JSON.stringify({version:'2.83.0',checks},null,2));
} finally {await context.close();}
