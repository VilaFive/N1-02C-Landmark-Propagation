import test from 'node:test';
import assert from 'node:assert/strict';
import {installCvatPlugin} from '../../../dist/extension/src/adapter/cvat-plugin.js';
import {VF50} from '../../../dist/extension/src/adapter/vf50.js';
const permission={origin:'http://localhost:8080',version:'2.83.0',jobs:{1:{sequenceId:'synthetic',originalFrames:{0:0},ungroupedDriverId:'driver'}}};
function state(){
 const labels=VF50.map(([name,start,count,closed],i)=>({id:1000+i,name,type:'skeleton',structure:{
 sublabels:Array.from({length:count},(_,j)=>({id:100+start+j,name:String(start+j),type:'points'})),
 svg:{querySelectorAll(tag){return tag==='circle'?Array.from({length:count},(_,j)=>({getAttribute(k){return k==='data-node-id'?String(j):String(100+start+j);}})):
 Array.from({length:closed?count:count-1},(_,j)=>({getAttribute(k){return String(k==='data-node-from'?j:(j+1)%count);}}));}},
 }}));
 return {annotation:{job:{instance:{id:1,taskId:2,startFrame:0,stopFrame:0,labels},fetching:false,frameNumbers:[0],meta:{deletedFrames:{}}},player:{frame:{number:0,filename:'synthetic.png',fetching:false,data:{width:1280,height:720}}},annotations:{initialized:true,states:[],filters:[]}}};
}
function port(){
 const win=new EventTarget();win.document=new EventTarget();win.location={origin:permission.origin,pathname:'/tasks/2/jobs/1'};
 win.fetch=async()=>({ok:true,json:async()=>({version:'2.83.0'})});
 const result={win,registered:0,callback:null};
 win.cvatUI={registerComponent(builder){result.registered++;result.callback=builder({store:{getState:state}});}};
 return result;
}
test('public plugin initializes with existing entrypoint and receives native global state updates',async()=>{
 const p=port(),live=installCvatPlugin(p.win,permission);await live.ready;assert.equal(p.registered,1);assert.equal(live.adapter.getState().status,'ready');
 const s=state();s.annotation.player.frame.fetching=true;p.callback.globalStateDidUpdate(s);assert.equal(live.adapter.getState().status,'unavailable');
 p.callback.globalStateDidUpdate(state());assert.equal(live.adapter.getState().status,'ready');
 p.win.document.dispatchEvent(new Event('plugins.ready'));assert.equal(p.registered,1);live.dispose();
});
test('entrypoint appearing after version check is installed without reload',async()=>{
 const p=port(),api=p.win.cvatUI;delete p.win.cvatUI;const live=installCvatPlugin(p.win,permission);await live.ready;assert.equal(p.registered,0);
 p.win.cvatUI=api;p.win.document.dispatchEvent(new Event('plugins.ready'));assert.equal(p.registered,1);assert.equal(live.adapter.getState().status,'ready');live.dispose();
});
test('unapproved/gold route denied before accessing annotation state; SPA return recovers',async()=>{
 const p=port(),live=installCvatPlugin(p.win,permission);await live.ready;p.win.location.pathname='/tasks/9/jobs/99';
 p.callback.globalStateDidUpdate({get annotation(){throw Error('must never read gold');}});assert.match(live.adapter.getState().reason,/Job/);assert.equal(live.adapter.getMetadata(),null);
 p.win.location.pathname='/tasks/2/jobs/1';p.callback.globalStateDidUpdate(state());assert.equal(live.adapter.getState().status,'ready');live.dispose();
});
test('disposal during async version request never registers or revives adapter',async()=>{
 const p=port();let resolve;p.win.fetch=()=>new Promise(r=>resolve=r);const live=installCvatPlugin(p.win,permission);live.dispose();resolve({ok:true,json:async()=>({version:'2.83.0'})});await live.ready;assert.equal(p.registered,0);assert.equal(live.adapter.getState().status,'unavailable');
 p.win.document.dispatchEvent(new Event('plugins.ready'));assert.equal(p.registered,0);
});
test('unsupported origin never fetches or registers',async()=>{
 const p=port();p.win.location.origin='https://other.invalid';p.win.fetch=()=>{throw Error('must not fetch');};const live=installCvatPlugin(p.win,permission);await live.ready;assert.equal(p.registered,0);assert.equal(live.adapter.getState().status,'unavailable');live.dispose();
});
test('unsupported version fails closed',async()=>{
 const p=port();p.win.fetch=async()=>({ok:true,json:async()=>({version:'2.84.0'})});const live=installCvatPlugin(p.win,permission);await live.ready;assert.equal(p.registered,0);assert.match(live.adapter.getState().reason,/Phiên bản/);live.dispose();
});
test('native plugin destructor stops callbacks and pagehide disposes',async()=>{
 const p=port(),live=installCvatPlugin(p.win,permission);await live.ready;p.win.dispatchEvent(new Event('pagehide'));p.callback.globalStateDidUpdate(state());assert.equal(live.adapter.getState().status,'unavailable');p.callback.destructor();
});
test('canvas viewport events coalesce, keep revision stable and detach on job switch/dispose',async()=>{
 const p=port(),queue=new Map();let nextId=0,disconnected=0,matrix={a:1,b:0,c:0,d:1,e:0,f:0};
 p.win.requestAnimationFrame=fn=>{queue.set(++nextId,fn);return nextId;};p.win.cancelAnimationFrame=id=>queue.delete(id);
 p.win.ResizeObserver=class{observe(){}disconnect(){disconnected++;}};
 const root=new EventTarget(),listeners=new Map();const add=root.addEventListener.bind(root),remove=root.removeEventListener.bind(root);
 root.addEventListener=(type,fn)=>{if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);add(type,fn);};
 root.removeEventListener=(type,fn)=>{listeners.get(type)?.delete(fn);remove(type,fn);};
 root.querySelector=()=>({getScreenCTM:()=>matrix});const canvas={html:()=>root,geometry:{offset:10}};
 const live=installCvatPlugin(p.win,permission);await live.ready;const s=state();s.annotation.canvas={instance:canvas};p.callback.globalStateDidUpdate(s);
 const revision=live.adapter.getState().frame.key.revision;
 for(const [id,fn] of [...queue]){queue.delete(id);fn();}assert.equal(live.adapter.getState().viewport.e,10);
 matrix={a:2,b:0,c:0,d:2,e:50,f:40};for(let i=0;i<3;i++)root.dispatchEvent(new Event('canvas.zoom'));assert.equal(queue.size,1);
 for(const [id,fn] of [...queue]){queue.delete(id);fn();}assert.equal(live.adapter.getState().viewport.e,70);assert.equal(live.adapter.getState().frame.key.revision,revision);
 root.dispatchEvent(new Event('canvas.moved'));assert.equal(queue.size,1);p.win.location.pathname='/tasks/9/jobs/99';p.callback.globalStateDidUpdate({});
 assert.equal(queue.size,0);assert([...listeners.values()].every(s=>s.size===0));assert.equal(disconnected,1);
 p.win.location.pathname='/tasks/2/jobs/1';p.callback.globalStateDidUpdate(s);root.dispatchEvent(new Event('canvas.zoom'));live.dispose();assert.equal(queue.size,0);assert([...listeners.values()].every(s=>s.size===0));assert.equal(disconnected,2);
});
