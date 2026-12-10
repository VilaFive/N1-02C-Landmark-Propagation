import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parsePermission,noPermission} from '../../../dist/extension/src/integration/permission.js';
import {IntegrationControls} from '../../../dist/extension/src/integration/session.js';
import {readViewport} from '../../../dist/extension/src/adapter/viewport.js';
import {mountUi} from '../../../dist/extension/src/ui/index.js';
import {makeEnv} from '../ui/fake-dom.mjs';
const permission=()=>({origin:'http://localhost:8080',version:'2.83.0',jobs:{7:{sequenceId:'synthetic',ungroupedDriverId:'driver',originalFrames:{0:100,1:101}}}});

test('grant is explicit, copied, local, and contains only identifiers plus exact monotonic mapping',()=>{
 const input=permission(),p=parsePermission(input);input.jobs[7].originalFrames[0]=999;assert.equal(p.jobs[7].originalFrames[0],100);
 assert.deepEqual(noPermission('http://localhost:8080').jobs,{});
});
for(const [name,change] of [
 ['Online',p=>p.origin='https://app.cvat.ai'],['other port',p=>p.origin='http://localhost:8000'],
 ['version',p=>p.version='2.84.0'],['credentials',p=>p.token='secret'],['annotation payload',p=>p.jobs[7].points=[]],
 ['driver missing',p=>delete p.jobs[7].ungroupedDriverId],['mapping reversed',p=>p.jobs[7].originalFrames={0:101,1:100}],
 ['mapping missing',p=>p.jobs[7].originalFrames={}],['fractional index',p=>p.jobs[7].originalFrames={'0.5':1}],
 ['negative frame',p=>p.jobs[7].originalFrames={0:-1}],['non-number frame',p=>p.jobs[7].originalFrames={0:'1'}],
 ['prototype key',p=>p.jobs=JSON.parse('{"__proto__":{}}')],
])test('grant rejects '+name,()=>{const p=permission();change(p);assert.throws(()=>parsePermission(p));});

test('viewport composes native offset with screen CTM for scale/rotation/pan',()=>{
 const canvas={geometry:{offset:100},html:()=>({querySelector:()=>({getScreenCTM:()=>({a:0,b:2,c:-2,d:0,e:500,f:300})})})};
 assert.deepEqual(readViewport(canvas),{a:0,b:2,c:-2,d:0,e:300,f:500});
});
test('missing/singular/nonfinite viewport fails closed',()=>{
 assert.equal(readViewport(null),null);
 for(const a of [0,NaN])assert.equal(readViewport({geometry:{offset:0},html:()=>({querySelector:()=>({getScreenCTM:()=>({a,b:0,c:0,d:1,e:0,f:0})})})}),null);
});

test('checkpoint controls always disable tracking/apply and expose actual job/frame/range',()=>{
 let s={status:'unavailable',reason:'Job chưa cấp quyền'};const ls=new Set();
 const adapter={getState:()=>s,getMetadata:()=>s.status==='ready'?{jobId:7,currentCvatFrame:1,frameNumbers:[0,1,2]}:null,subscribe:l=>{ls.add(l);return()=>ls.delete(l);}};
 const c=new IntegrationControls(adapter);assert.equal(c.getState().canStart,false);assert.equal(c.getState().reason,s.reason);
 s={status:'ready',frame:{key:{sequenceId:'synthetic',frameIndex:1,revision:'a'}}};
 assert.deepEqual(c.getState().range,{first:0,last:2});assert.equal(c.getState().currentFrame,1);assert.equal(c.getState().phase,'blocked');
 assert.equal(c.getState().canStart,false);assert.equal(c.getState().canApply,false);c.start();c.resume();c.stop();assert.equal(c.getState().phase,'blocked');
 const off=c.subscribe(()=>{});assert.equal(ls.size,1);off();assert.equal(ls.size,1);c.dispose();assert.equal(ls.size,0);
});

test('native review points never appear as tracker proposals; stale explicit proposals are dropped',()=>{
 const env=makeEnv();let listener;const key={sequenceId:'synthetic',frameIndex:0,revision:'r1'};
 const frame={key,source:'live',profile:'vf50',width:100,height:100,algorithm:'native-unreviewed',faces:[{faceId:'driver',points:[{semanticId:0,position:{x:10,y:20},visibility:'visible',state:'review'}]}]};
 let s={status:'ready',frame,viewport:{a:1,b:0,c:0,d:1,e:0,f:0}};
 const adapter={mode:'live',getState:()=>s,subscribe:l=>{listener=l;return()=>{};}};
 const off=mountUi(env.root,adapter);const shadow=env.root.children[0].shadow;
 // Single overlay ring for proposals without the annotator group view (per-group rings come first).
 const ring=shadow.all().filter(e=>e.attrs?.class==='ring'&&e.attrs.stroke==='#ffffff')[0];shadow.find=(c=>c==='ring'?ring:null);assert.equal(shadow.find('ring').getAttribute('d')||'','');
 s={...s,proposals:{...frame,algorithm:'synthetic-test-proposal'}};listener(s);env.win.runFrame();assert.match(shadow.find('ring').getAttribute('d'),/^M/);
 s={...s,proposals:{...s.proposals,key:{...key,revision:'old'}}};listener(s);env.win.runFrame();assert.equal(shadow.find('ring').getAttribute('d'),'');off();
});

test('distribution manifest injects into localhost only; storage survives updates without extra server or scripts',async()=>{
 const m=JSON.parse(await readFile('dist/manifest.json','utf8'));
 assert.deepEqual(m.permissions,['storage']);assert.equal(m.host_permissions,undefined);
 for(const item of [...m.content_scripts,...m.web_accessible_resources])assert.deepEqual(item.matches,['http://localhost:8080/*','http://127.0.0.1:8080/*']);
 assert.deepEqual(m.content_scripts[0].js,['extension/src/integration/bootstrap.js']);
 assert.equal(m.action.default_popup,'extension/demo.html');
 for(const file of ['extension/src/integration/bootstrap.js','extension/demo.html','extension/src/integration/entry.js'])assert((await readFile('dist/'+file)).length>0);
 const loader=await readFile('dist/extension/src/integration/bootstrap.js','utf8');assert(!/\.storage\.local\.(set|clear|remove)/.test(loader));
});
