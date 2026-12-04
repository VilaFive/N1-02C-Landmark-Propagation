import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const loader=await readFile('extension/src/integration/bootstrap.js','utf8');
function setup(){
 let resolve,change;const scripts=[],events=[];
 const document={head:{append:s=>scripts.push(s)},createElement:()=>({dataset:{},remove(){}}),dispatchEvent:e=>events.push(e)};
 const chrome={runtime:{getURL:p=>'chrome-extension://synthetic/'+p},storage:{onChanged:{addListener:fn=>change=fn},local:{get:()=>new Promise(r=>resolve=r)}}};
 vm.runInNewContext(loader,{chrome,document,crypto:{randomUUID:()=> 'test-session'},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}}});
 return {scripts,events,resolve,change};
}
const tick=()=>new Promise(setImmediate);
test('revoke during module loading is delivered after installation, never lost',async()=>{
 const t=setup();t.resolve({vfLocalPermissionV1:{jobs:{}}});await tick();assert.equal(t.scripts.length,1);
 t.change({vfLocalPermissionV1:{newValue:null}},'local');assert.equal(t.events.length,0);t.scripts[0].onload();assert.equal(t.events.length,1);
});
test('grant change during storage read aborts bootstrap',async()=>{
 const t=setup();t.change({vfLocalPermissionV1:{newValue:null}},'local');t.resolve({vfLocalPermissionV1:{jobs:{}}});await tick();assert.equal(t.scripts.length,0);
});
test('same grant or unrelated storage event does not revoke; actual removal does',async()=>{
 const t=setup(),grant={origin:'http://localhost:8080',jobs:{}};t.resolve({vfLocalPermissionV1:grant});await tick();t.scripts[0].onload();
 t.change({vfLocalPermissionV1:{newValue:grant}},'local');t.change({other:{newValue:1}},'local');t.change({vfLocalPermissionV1:{newValue:null}},'sync');assert.equal(t.events.length,0);
 t.change({vfLocalPermissionV1:{}},'local');assert.equal(t.events.length,1);
});
test('approval hash change or removal revokes the running entry; identical evidence does not',async()=>{
 const t=setup(),approvals={origin:'http://localhost:8080',entries:[]};
 t.resolve({vfLocalPermissionV1:{jobs:{}},vfSeedApprovalsV1:approvals});await tick();t.scripts[0].onload();
 assert.equal(t.scripts[0].dataset.vfApprovals,JSON.stringify(approvals));
 t.change({vfSeedApprovalsV1:{newValue:approvals}},'local');assert.equal(t.events.length,0);
 t.change({vfSeedApprovalsV1:{newValue:null}},'local');assert.equal(t.events.length,1);
});
