import test from "node:test";
import assert from "node:assert/strict";
import {MockAdapter} from "../../../dist/extension/src/adapter/mock.js";
import {mountUi} from "../../../dist/extension/src/ui/index.js";
import {makeEnv} from "./fake-dom.mjs";

const pt=(id,x,y,state="proposed")=>({semanticId:id,position:{x,y},visibility:"visible",state});
const frame=(idx,rev="1",pts=[pt(1,10,10),pt(2,20,20)])=>({key:{sequenceId:"s",frameIndex:idx,revision:rev},source:"mock",profile:"vf50",width:100,height:100,algorithm:"synthetic-only",faces:[{faceId:"f",points:pts}]});
const VP={a:1,b:0,c:0,d:1,e:0,f:0};
const ready=(f,vp=VP)=>({status:"ready",frame:f,viewport:vp});
// FAKE controls: explicit test double, not a tracker.
function fakeControls(initial){
 let s=initial;const ls=new Set();const calls=[];
 return {simulated:true,calls,getState:()=>s,subscribe:l=>{ls.add(l);return ()=>ls.delete(l);},
  set(n){s=n;for(const l of [...ls])l();},start:()=>calls.push("start"),stop:()=>calls.push("stop"),resume:()=>calls.push("resume"),apply:()=>calls.push("apply"),count:()=>ls.size};
}
const setup=(opts,adapter=new MockAdapter(frame(0)),env)=>{
 env??=makeEnv();const unmount=mountUi(env.root,adapter,opts);
 const sh=env.root.children[0].shadow;
 return {env,adapter,unmount,sh,box:sh.find("box"),hd:sh.find("hd"),act:sh.find("act"),st:sh.find("st"),path:sh.find("ring"),ov:sh.find("ov")};
};
const ptr=(x,y,extra={})=>({button:0,pointerId:1,clientX:x,clientY:y,...extra});
test('running view offers Apply for completed target while Stop remains available; capability revocation blocks stale click',()=>{
 const c=fakeControls({phase:'running',canApply:true,reason:'fixture only'}),t=setup({controls:c});t.env.win.runFrame();
 const secondary=t.sh.all().find(e=>e.tag==='button'&&e!==t.act);
 assert.equal(t.act.textContent,'Dừng');assert.equal(secondary.hidden,false);assert.equal(secondary.disabled,false);
 secondary.dispatch('click',{});t.act.dispatch('click',{});assert.deepEqual(c.calls,['apply','stop']);
 c.set({phase:'running',canApply:false,reason:'Occluded cần xử lý: ID 6'});
 secondary.dispatch('click',{});assert.deepEqual(c.calls,['apply','stop']);t.env.win.runFrame();assert.equal(secondary.hidden,true);assert.equal(secondary.disabled,true);assert.match(t.sh.find('why').textContent,/Occluded.*6/);t.unmount();
});
test('minimal human action switches from independent review to reseed; stale capability cannot fire',()=>{
 let state={canReview:true,canReseed:false},listener;const calls=[],human={getReviewState:()=>state,subscribe:fn=>{listener=fn;return()=>listener=null;},reviewCurrent:()=>calls.push('review'),reseed:()=>calls.push('reseed')};
 const t=setup({human});const button=t.sh.all().find(e=>e.className?.split(' ').includes('review'));assert.equal(button.hidden,false);assert.equal(button.textContent,'Xác nhận review độc lập');button.dispatch('click',{});
 state={canReview:false,canReseed:true};listener();t.env.win.runFrame();assert.equal(button.textContent,'Dùng seed đã duyệt');button.dispatch('click',{});
 state={canReview:false,canReseed:false};button.dispatch('click',{});listener();t.env.win.runFrame();assert.equal(button.hidden,true);assert.deepEqual(calls,['review','reseed']);t.unmount();assert.equal(listener,null);
});

test('unverified authority notice stays visible in the ready phase while Start remains enabled for an explicit retry',()=>{
 const notice='Chưa xác minh được bằng chứng review (HTTP 500); chưa chạy tracking. Bấm Bắt đầu lại để kiểm mới';
 let h={canReview:false,canReseed:false,authority:notice},listener;const human={getReviewState:()=>h,subscribe:fn=>{listener=fn;return()=>{};}};
 const c=fakeControls({phase:'ready',canStart:true,reason:notice}),t=setup({controls:c,human});t.env.win.runFrame();
 assert.equal(t.act.disabled,false);assert.equal(t.sh.find('why').hidden,false);assert.equal(t.sh.find('why').textContent,notice);
 h={canReview:false,canReseed:false,authority:''};c.set({phase:'ready',canStart:true,reason:''});listener?.();t.env.win.runFrame();assert.equal(t.sh.find('why').hidden,true);t.unmount();
});

test("starts collapsed to the V, mock labelled, main action disabled with reason (no controls)", () => {
 const t=setup();
 assert.equal(t.box.attrs["data-open"],"false");
 assert.equal(t.sh.find("tag").hidden,false); // adapter.mode === mock
 assert.equal(t.act.disabled,true);
 assert.equal(t.sh.find("why").textContent,"Chưa có pipeline tracking");
 assert.equal(t.ov.attrs["aria-hidden"],"true");
});
test("click toggles open/collapsed; drag moves without toggling", () => {
 const t=setup();
 t.hd.dispatch("pointerdown",ptr(100,100));t.hd.dispatch("pointerup",ptr(101,100));
 assert.equal(t.box.attrs["data-open"],"true");assert.equal(t.hd.attrs["aria-expanded"],"true");
 const before=t.box.style.transform;
 t.hd.dispatch("pointerdown",ptr(100,100));t.hd.dispatch("pointermove",ptr(160,140));t.hd.dispatch("pointerup",ptr(160,140));
 assert.equal(t.box.attrs["data-open"],"true"); // drag did not toggle
 assert.notEqual(t.box.style.transform,before);
 assert.equal(t.hd.captured.size,0);
});
test("drag is clamped into viewport and survives window resize", () => {
 const t=setup();
 t.hd.dispatch("pointerdown",ptr(0,0));t.hd.dispatch("pointermove",ptr(5000,5000));t.hd.dispatch("pointerup",ptr(5000,5000));
 const m=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(t.box.style.transform);
 assert.ok(+m[1]<=1200-40-8&&+m[2]<=800-40-8);
 t.env.win.innerWidth=300;t.env.win.innerHeight=200;t.env.win.listeners.get("resize").forEach(f=>f());t.env.win.runFrame();
 const r=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(t.box.style.transform);
 assert.ok(+r[1]<=300-40-8&&+r[2]<=200-40-8);
});
test("keyboard: Enter/Space toggle, Escape collapses, arrows move; only handled keys stop propagation", () => {
 const t=setup();let stopped=0;
 const key=(k,target=t.hd)=>({key:k,target,preventDefault(){},stopPropagation(){stopped++;}});
 t.box.dispatch("keydown",key("Enter"));assert.equal(t.box.attrs["data-open"],"true");
 t.box.dispatch("keydown",key("Escape"));assert.equal(t.box.attrs["data-open"],"false");
 t.box.dispatch("keydown",key(" "));assert.equal(t.box.attrs["data-open"],"true");
 const b=t.box.style.transform;t.box.dispatch("keydown",key("ArrowLeft"));t.env.win.runFrame();assert.notEqual(t.box.style.transform,b);
 const n=stopped;t.box.dispatch("keydown",key("f",t.act));assert.equal(stopped,n); // CVAT shortcut untouched
});
test("overlay draws proposals once, clears immediately on frame change, never intercepts pointer", () => {
 const t=setup();
 assert.ok(t.path.attrs.d.length>0);
 t.adapter.setState(ready(frame(1,"1",[pt(3,50,50)])));
 assert.equal(t.path.attrs.d,""); // stale overlay gone synchronously, before rAF
 t.env.win.runFrame();assert.match(t.path.attrs.d,/^M46\.5 50a/);
 assert.equal(t.ov.listeners.size,0); // svg has no handlers; CSS pointer-events:none
 t.adapter.setState({status:"unavailable",reason:"x"});assert.equal(t.path.attrs.d,"");
});
test("revision change on same frame also drops old overlay; missing viewport draws nothing", () => {
 const t=setup();
 t.adapter.setState(ready(frame(0,"2",[pt(1,70,70)])));assert.equal(t.path.attrs.d,"");
 t.env.win.runFrame();assert.ok(t.path.attrs.d.length>0);
 t.adapter.setState(ready(frame(0,"2",[pt(1,70,70)]),null));t.env.win.runFrame();assert.equal(t.path.attrs.d,"");
});
test("rapid/duplicate updates coalesce into one frame and skip identical DOM writes", () => {
 const t=setup();t.env.win.runFrame();
 const s=ready(frame(5));
 const calls=t.env.win.rafCalls;
 for(let i=0;i<200;i++)t.adapter.setState(ready(frame(i)));
 assert.equal(t.env.win.rafCalls-calls,1); // one rAF for 200 notifications
 t.env.win.runFrame();
 t.adapter.setState(s);t.env.win.runFrame();
 const mut=t.st.mutations,pm=t.path.mutations;
 t.adapter.setState(s);t.env.win.runFrame(); // duplicate
 assert.equal(t.st.mutations,mut);assert.equal(t.path.mutations,pm);
 t.adapter.setState(ready(frame(6,"1",s.frame.faces[0].points)));t.env.win.runFrame();
 assert.equal(t.st.mutations,mut); // status text unchanged => untouched
});
test("idle: no rAF, no timers after settle", () => {
 const t=setup();t.env.win.runFrame();const c=t.env.win.rafCalls;
 t.env.win.runFrame();assert.equal(t.env.win.rafCalls,c);assert.equal(t.env.win.rafQueue.length,0);
});
test("controls drive the single main action; disabled never fires; fake labelled mock", () => {
 const c=fakeControls({phase:"detecting"});const t=setup({controls:c});
 t.act.dispatch("click",{});assert.deepEqual(c.calls,[]);assert.equal(t.st.textContent,"Đang nhận diện");
 c.set({phase:"ready"});t.env.win.runFrame();assert.equal(t.act.disabled,true); // canStart undefined => off
 c.set({phase:"ready",canStart:true});t.env.win.runFrame();assert.equal(t.act.disabled,false);
 t.act.dispatch("click",{});assert.deepEqual(c.calls,["start"]);
 c.set({phase:"running",progress:{done:2,total:4}});t.env.win.runFrame();
 assert.equal(t.act.textContent,"Dừng");assert.equal(t.sh.find("bar").hidden,false);
 t.act.dispatch("click",{});assert.deepEqual(c.calls,["start","stop"]);
 c.set({phase:"needs-seed"});t.env.win.runFrame();assert.equal(t.act.disabled,true);
 c.set({phase:"needs-seed",canResume:true});t.env.win.runFrame();t.act.dispatch("click",{});assert.equal(c.calls.at(-1),"resume");
 c.set({phase:"done"});t.env.win.runFrame();assert.equal(t.act.hidden,true);assert.match(t.sh.find("note").textContent,/chưa duyệt/);
 c.set({phase:"done",canApply:true});t.env.win.runFrame();assert.equal(t.act.hidden,false);
 t.act.dispatch("click",{});assert.equal(c.calls.at(-1),"apply");
});
test("adapter text is rendered via textContent only (no HTML injection)", () => {
 const a=new MockAdapter();a.setState({status:"unavailable",reason:"<img src=x onerror=alert(1)>"});
 const t=setup({},a);
 assert.equal(t.sh.find("why").textContent,"<img src=x onerror=alert(1)>");
 assert.ok(!t.sh.all().some(e=>e.tag==="img"));
});
test("cleanup removes DOM, unsubscribes everything, cancels rAF; idempotent", () => {
 const c=fakeControls({phase:"ready"});const env=makeEnv();const a=new MockAdapter(frame(0));
 const t=setup({controls:c},a,env);
 assert.equal(env.win.listenerCount(),1);assert.equal(c.count(),1);
 // 10 previous controls + one change listener for the read-only reference selector.
 const listeners=t.sh.listenerCount();assert.ok(listeners<=11,`element listeners: ${listeners}`);
 a.setState(ready(frame(1)));assert.equal(env.win.rafQueue.length,1);
 t.unmount();
 assert.equal(env.win.rafQueue.length,0);assert.equal(env.win.listenerCount(),0);assert.equal(c.count(),0);
 assert.equal(env.root.children.length,0);
 a.setState(ready(frame(2)));assert.equal(env.win.rafQueue.length,0);
 t.unmount();
});
test("apply is not offered when controls lack an apply implementation", () => {
 const c=fakeControls({phase:"done",canApply:true});delete c.apply;
 const t=setup({controls:c});assert.equal(t.act.hidden,true);
});

test('visibility has no default selection and passes the rendered frame token with group IDs',()=>{
 const calls=[];let listener;const v={token:'frame-A',groups:[{name:'brow',ids:[0,6]}],points:[{id:0,value:null,blocked:null},{id:6,value:null,blocked:null}]};
 const human={getReviewState:()=>({canReview:false,canReseed:false}),subscribe:fn=>{listener=fn;return()=>{};},getVisibilityState:()=>v,confirmVisibility:(...args)=>calls.push(args)};
 const t=setup({human}),select=t.sh.all().find(e=>e.tag==='select'),button=t.sh.all().find(e=>e.textContent==='Occluded');
 assert.equal(select.selectedOptions.length,0);button.dispatch('click',{});assert.deepEqual(calls,[]);
 select.children[1].selected=true;button.dispatch('click',{});assert.deepEqual(calls,[[[0,6],'occluded','frame-A']]);
 v.token='frame-B';listener();button.dispatch('click',{});assert.equal(calls.at(-1)[2],'frame-A','stale render keeps old token for guard rejection');
 t.env.win.runFrame();button.dispatch('click',{});assert.equal(calls.at(-1)[2],'frame-B');t.unmount();
});

test('seed/current Occluded IDs are listed; skipped bulk Visible is reported, not hidden',()=>{
 let listener;const v={token:'frame-A',groups:[],points:[{id:5,value:null,blocked:null,seed:'visible',guarded:false},{id:6,value:null,blocked:null,seed:'occluded',guarded:true},{id:7,value:'occluded',blocked:null,seed:'visible',guarded:true}]};
 const human={getReviewState:()=>({canReview:false,canReseed:false}),subscribe:fn=>{listener=fn;return()=>{};},getVisibilityState:()=>v,confirmVisibility:ids=>ids.filter(id=>id!==5)};
 const t=setup({human}),select=t.sh.all().find(e=>e.tag==='select'),info=t.sh.all().find(e=>e.className==='note info'&&e.parent===select.parent.parent);
 assert.match(select.children[0].textContent,/bỏ qua 2 ID Occluded/);assert.match(select.children[2].textContent,/ID 6: .*seed Occluded/);
 assert.match(info.textContent,/Seed Occluded: ID 6/);assert.match(info.textContent,/Đang Occluded: ID 7/);assert.equal(info.hidden,false);
 select.children[0].selected=true;t.sh.all().find(e=>e.textContent==='Visible').dispatch('click',{});t.env.win.runFrame();
 assert.match(info.textContent,/giữ nguyên ID 6, 7/);v.token='frame-B';listener();t.env.win.runFrame();assert.doesNotMatch(info.textContent,/giữ nguyên/);t.unmount();
});

test('read-only reference draws distinct crosses for selected IDs, lists Lost without coordinates and clears on frame change',()=>{
 let ref={key:{sequenceId:'s',frameIndex:0},frame:0,generation:2,seedFrame:0,groups:[{name:'brow',ids:[1,2]}],points:[{id:1,position:{x:10,y:10},status:'proposed'},{id:2,position:null,status:'lost'},{id:3,position:null,status:'seed-outside'}]},listener;
 const human={getReviewState:()=>({canReview:false,canReseed:false}),subscribe:fn=>{listener=fn;return()=>{};},getReferenceState:()=>ref};
 const adapter=new MockAdapter(frame(0,'1',[]));const t=setup({human},adapter);t.env.win.runFrame();
 const selects=t.sh.all().filter(e=>e.tag==='select'),select=selects[1],marks=t.sh.all().filter(e=>e.tag==='path'&&e.attrs.stroke==='#ffd166')[0];
 assert.equal(select.parent.parent.hidden,false);assert.equal(select.children[0].selected,true,'all usable IDs shown by default');assert.match(select.children[0].textContent,/Tất cả 1 ID có tọa độ/);
 assert.match(marks.attrs.d,/^M5 10h10M10 5v10$/);assert.equal(t.path.attrs.d,'','reference is never drawn as a proposal ring');
 const text=select.parent.parent.all().map(e=>e.textContent).join(' ');assert.match(text,/Lost: ID 2 không có tọa độ/);assert.match(text,/Outside từ seed: ID 3/);assert.match(text,/chỉ đọc/);
 assert.match(select.children.find(o=>o.value==='2').textContent,/Lost \(không có tọa độ\)/);
 select.children[0].selected=false;select.dispatch('change',{});t.env.win.runFrame();assert.equal(marks.attrs.d,'');
 select.children[1].selected=true;select.dispatch('change',{});t.env.win.runFrame();assert.match(marks.attrs.d,/^M5 10/,'group selection draws only its usable IDs');
 adapter.setState(ready(frame(1,'1',[])));assert.equal(marks.attrs.d,'','frame change clears reference before render');
 t.env.win.runFrame();assert.equal(marks.attrs.d,'','reference bound to another frame is never redrawn');
 ref=null;listener();t.env.win.runFrame();assert.equal(select.parent.parent.hidden,true);t.unmount();
});
