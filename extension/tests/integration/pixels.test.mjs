import test from 'node:test';
import assert from 'node:assert/strict';
import {CvatPixelReader} from '../../../dist/extension/src/adapter/pixels.js';
import {parsePermission} from '../../../dist/extension/src/integration/permission.js';
import {fixture,deferred,tick} from './session-fixture.mjs';
function setup(change=()=>{}){
 const f=fixture(),requests=[],decodes=[];let path='/tasks/3/jobs/7';
 const grant={origin:'http://localhost:8080',version:'2.83.0',jobs:{7:{sequenceId:'synthetic',readPixels:true,ungroupedDriverId:'driver',originalFrames:{0:10,1:11,2:12}}}};change(grant);
 const port={origin:()=>grant.origin,path:()=>path,fetch:async(url,options)=>{requests.push({url,options});return new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}});},decode:async(blob,w,h)=>{decodes.push([w,h]);return new Uint8ClampedArray(w*h*4);}};
 const reader=new CvatPixelReader(f.adapter,grant,port);return {...f,grant,port,reader,requests,decodes,path:p=>path=p};
}
test('pixel permission is explicit and backward compatible; invalid flag rejected',()=>{
 for(const flag of [undefined,false,true]){const f=setup(p=>{p.jobs[7].readPixels=flag;});assert.equal(parsePermission(f.grant).jobs[7].readPixels,flag);f.reader.dispose();}
 const f=setup(p=>p.jobs[7].readPixels='yes');assert.throws(()=>parsePermission(f.grant));f.reader.dispose();
});
test('reads previous and adjacent ORIGINAL frame at full RGBA dimensions without navigation',async()=>{
 const f=setup();const pair=await f.reader.readPair(new AbortController().signal);
 assert.equal(pair.previous.key.frameIndex,0);assert.equal(pair.next.key.frameIndex,1);assert.equal(pair.previous.rgba.length,64*12*4);
 assert.deepEqual(f.requests.map(r=>Object.fromEntries(new URL(r.url).searchParams)),[{type:'frame',quality:'original',number:'0'},{type:'frame',quality:'original',number:'1'}]);
 assert(f.requests.every(r=>r.options.credentials==='same-origin'&&r.options.redirect==='error'&&r.options.cache==='no-store'));
 assert.deepEqual(f.decodes,[[64,12],[64,12]]);assert.equal(f.adapter.getMetadata().currentCvatFrame,0);f.reader.dispose();
});
test('sequence read uses original pixels with seed revision and exact original mapping, never native navigation',async()=>{
 const f=setup(),key=f.adapter.getState().frame.key;
 const r=await f.reader.readFrame(2,new AbortController().signal);
 assert.equal(r.cvatFrame,2);assert.equal(r.originalFrame,12);assert.deepEqual(r.pixels.key,{...key,frameIndex:2});
 assert.equal(f.adapter.getMetadata().currentCvatFrame,0);assert.equal(f.requests.length,1);f.reader.dispose();
});
test('sequence read refuses an intervening source gap or unmapped target before fetch',async()=>{
 const f=setup(p=>p.jobs[7].originalFrames[2]=14);
 await assert.rejects(f.reader.readFrame(2,new AbortController().signal),/liên tiếp/);
 await assert.rejects(f.reader.readFrame(3,new AbortController().signal),/mapping/);assert.equal(f.requests.length,0);f.reader.dispose();
});

test('pinned cursor survives viewer navigation/loading but dies permanently after seed correction',async()=>{
 const f=setup(),pin=f.reader.openSequence(),seed=structuredClone(f.adapter.getState()),meta=f.adapter.getMetadata(),held=deferred();
 f.port.decode=()=>held.promise;const pending=pin.readFrame(2,new AbortController().signal);await tick();
 f.set({status:'unavailable',reason:'Đang chuyển job/frame hoặc nạp annotation'});assert.equal(pin.reason(),null);
 const target=structuredClone(seed);target.frame.key.frameIndex=1;target.frame.key.revision='target-native';target.frame.faces=[];f.set(target,{...meta,currentCvatFrame:1,originalFrame:11});
 held.resolve(new Uint8ClampedArray(64*12*4));assert.equal((await pending).cvatFrame,2);assert.equal(pin.reason(),null);
 const changed=structuredClone(seed);changed.frame.key.revision='corrected-seed';f.set(changed,meta);assert(pin.reason());
 f.set(seed,meta);await assert.rejects(pin.readFrame(1,new AbortController().signal));pin.dispose();f.reader.dispose();assert.equal(f.listeners.size,0);
});

for(const action of ['job','deleted','dimensions','route','dispose'])test('pinned sequence rejects '+action+' and late decode',async()=>{
 const f=setup(),pin=f.reader.openSequence(),held=deferred();f.port.decode=()=>held.promise;
 const pending=pin.readFrame(2,new AbortController().signal),rejected=assert.rejects(pending);await tick();
 const s=structuredClone(f.adapter.getState()),m=f.adapter.getMetadata();
 if(action==='job')f.set(s,{...m,jobId:8});if(action==='deleted')f.set(s,{...m,deletedCvatFrames:[2]});if(action==='dimensions'){s.frame.width++;f.set(s,m);}if(action==='route')f.path('/tasks/3/jobs/8');if(action==='dispose')f.reader.dispose();
 held.resolve(new Uint8ClampedArray(64*12*4));await rejected;pin.dispose();f.reader.dispose();assert.equal(f.listeners.size,0);
});
test('sequence late decode after seed navigation is discarded',async()=>{
 const f=setup(),held=deferred();f.port.decode=()=>held.promise;
 const pending=f.reader.readFrame(2,new AbortController().signal);await tick();
 const s=structuredClone(f.adapter.getState());s.frame.key.revision='edited';f.set(s);held.resolve(new Uint8ClampedArray(64*12*4));
 await assert.rejects(pending,{name:'AbortError'});f.reader.dispose();
});
for(const [name,mutate] of [['metadata-only',p=>delete p.jobs[7].readPixels],['denied pixels',p=>p.jobs[7].readPixels=false],['gold not granted',p=>delete p.jobs[7]],['original stride gap',p=>p.jobs[7].originalFrames[1]=12]])test('no fetch for '+name,async()=>{
 const f=setup(mutate);await assert.rejects(f.reader.readPair(new AbortController().signal));assert.equal(f.requests.length,0);f.reader.dispose();
});
test('route switched before CVAT dispatch, wrong origin and deleted/unavailable frame fail before fetch',async()=>{
 const f=setup();f.path('/tasks/9/jobs/99');await assert.rejects(f.reader.readPair(new AbortController().signal));
 f.path('/tasks/3/jobs/7');f.port.origin=()=> 'https://app.cvat.ai';await assert.rejects(f.reader.readPair(new AbortController().signal));
 f.set({status:'unavailable',reason:'deleted'});await assert.rejects(f.reader.readPair(new AbortController().signal));assert.equal(f.requests.length,0);f.reader.dispose();
});
test('last frame, nonadjacent native range and corrupt decoded buffer fail closed',async()=>{
 const f=setup();let s=structuredClone(f.adapter.getState());s.frame.key.frameIndex=2;f.set(s,{...f.adapter.getMetadata(),currentCvatFrame:2});await assert.rejects(f.reader.readPair(new AbortController().signal));assert.equal(f.requests.length,0);
 s.frame.key.frameIndex=0;f.set(s,{...f.adapter.getMetadata(),currentCvatFrame:0,frameNumbers:[0,2]});await assert.rejects(f.reader.readPair(new AbortController().signal));assert.equal(f.requests.length,0);
 f.set(s,{...f.adapter.getMetadata(),frameNumbers:[0,1,2]});f.port.decode=async()=>new Uint8ClampedArray(1);await assert.rejects(f.reader.readPair(new AbortController().signal),/Buffer/);f.reader.dispose();
});
test('cached-display access checks route/permission even at the final frame without an adjacent pair',()=>{
 const f=setup(),s=structuredClone(f.adapter.getState());s.frame.key.frameIndex=2;f.set(s,{...f.adapter.getMetadata(),currentCvatFrame:2});
 assert.match(f.reader.reason(),/liền kề/);assert.equal(f.reader.accessReason(),null);
 f.path('/tasks/9/jobs/99');assert.match(f.reader.accessReason(),/CVAT/);assert.equal(f.requests.length,0);f.reader.dispose();
 const denied=setup(p=>p.jobs[7].readPixels=false);assert.match(denied.reader.accessReason(),/quyền/);denied.reader.dispose();
});
for(const code of [403,404])test('HTTP '+code+' never retries compressed/other job',async()=>{
 const f=setup();let calls=0;f.port.fetch=async()=>{calls++;return new Response('',{status:code});};await assert.rejects(f.reader.readPair(new AbortController().signal),new RegExp(String(code)));assert.equal(calls,1);assert.equal(f.decodes.length,0);f.reader.dispose();
});
test('HTML/login response is not decoded as a frame',async()=>{const f=setup();f.port.fetch=async()=>new Response('login',{headers:{'content-type':'text/html'}});await assert.rejects(f.reader.readPair(new AbortController().signal));assert.equal(f.decodes.length,0);f.reader.dispose();});
test('a deleted adjacent frame is rejected before fetch rather than silently skipped',async()=>{const f=setup();f.set(f.adapter.getState(),{...f.adapter.getMetadata(),deletedCvatFrames:[1]});await assert.rejects(f.reader.readPair(new AbortController().signal),/xóa/);assert.equal(f.requests.length,0);f.reader.dispose();});
for(const action of ['abort','revision','route','dispose'])test('in-flight '+action+' discards late pixel response without next fetch',async()=>{
 const f=setup(),d=deferred(),c=new AbortController();let calls=0;f.port.fetch=()=>{calls++;return d.promise;};
 const promise=f.reader.readPair(c.signal);const rejected=assert.rejects(promise);
 if(action==='abort')c.abort();else if(action==='dispose')f.reader.dispose();else if(action==='route')f.path('/tasks/9/jobs/99');else{const s=structuredClone(f.adapter.getState());s.frame.key.revision='new';f.set(s);}
 d.resolve(new Response('',{headers:{'content-type':'image/png'}}));await rejected;assert.equal(calls,1);assert.equal(f.decodes.length,0);f.reader.dispose();assert.equal(f.listeners.size,0);
});
test('abort during decoder drops output and viewport-only notification keeps request valid',async()=>{
 const f=setup(),d=deferred(),c=new AbortController();f.port.decode=()=>d.promise;
 const promise=f.reader.readPair(c.signal);await tick();f.set({...f.adapter.getState(),viewport:{a:2,b:0,c:0,d:2,e:10,f:20}});assert.equal(f.requests[0].options.signal.aborted,false);
 c.abort();const rejected=assert.rejects(promise);d.resolve(new Uint8ClampedArray(64*12*4));await rejected;assert.equal(f.requests.length,1);f.reader.dispose();
});
