// Dev-only visual/behaviour check of the MOCK UI in headless Edge/Chrome via CDP. Usage: node shoot.mjs <outDir> [browserExe]
import {spawn} from "node:child_process";import {mkdtempSync,writeFileSync,mkdirSync} from "node:fs";import {tmpdir} from "node:os";import {join} from "node:path";
import {serve} from "./serve.mjs";
const out=process.argv[2];mkdirSync(out,{recursive:true});
const exe=process.argv[3]||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const srv=await serve(0);const base=`http://127.0.0.1:${srv.address().port}/research/lead-ui/preview.html`;
const port=9300+Math.floor(Math.random()*500);
const br=spawn(exe,[`--headless=new`,`--remote-debugging-port=${port}`,`--user-data-dir=${mkdtempSync(join(tmpdir(),"vf-"))}`,"--no-first-run","--disable-gpu","about:blank"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let list;for(let i=0;i<50;i++){try{list=await (await fetch(`http://127.0.0.1:${port}/json`)).json();if(list.find(t=>t.type==="page"))break;}catch{}await sleep(200);}
const ws=new WebSocket(list.find(t=>t.type==="page").webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);}};
const cdp=(method,params={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,d=>d.error?rej(new Error(JSON.stringify(d.error))):res(d.result));ws.send(JSON.stringify({id:i,method,params}));});
const ev=async e=>(await cdp("Runtime.evaluate",{expression:e,returnByValue:true,awaitPromise:true})).result.value;
const shot=async n=>writeFileSync(join(out,n+".png"),Buffer.from((await cdp("Page.captureScreenshot",{format:"png"})).data,"base64"));
const view=(w,h)=>cdp("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:false});
const mouse=(type,x,y)=>cdp("Input.dispatchMouseEvent",{type,x,y,button:"left",buttons:type==="mouseReleased"?0:1,clickCount:1});
const click=async(x,y)=>{await mouse("mouseMoved",x,y);await mouse("mousePressed",x,y);await mouse("mouseReleased",x,y);await sleep(80);};
const drag=async(x,y,dx,dy)=>{await mouse("mouseMoved",x,y);await mouse("mousePressed",x,y);for(let i=1;i<=6;i++)await mouse("mouseMoved",x+dx*i/6,y+dy*i/6);await mouse("mouseReleased",x+dx,y+dy);await sleep(80);};
const sh=`document.getElementById("qc-root").firstElementChild.shadowRoot`;
const rect=sel=>ev(`(()=>{const r=${sh}.querySelector("${sel}").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
const results={};const ok=(k,v)=>{results[k]=v;console.log((v===true?"PASS ":v===false?"FAIL ":"INFO ")+k+(v===true||v===false?"":" "+JSON.stringify(v)));};
try{
 await cdp("Page.enable");await cdp("Runtime.enable");
 await cdp("Page.addScriptToEvaluateOnNewDocument",{source:`window.__raf=0;const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>{window.__raf++;return r(f)};`});
 await view(1280,720);await cdp("Page.navigate",{url:base+"?phase=ready"});await sleep(700);
 await shot("1-collapsed");
 let v=await rect(".logo");ok("V size px",[v.w,v.h]);
 await click(v.x+v.w/2,v.y+v.h/2);ok("click opens",await ev(`${sh}.querySelector(".box").dataset.open`)==="true");await shot("2-open-ready");
 const b0=await rect(".box");ok("panel inside viewport",b0.x>=0&&b0.y>=0&&b0.x+b0.w<=1280&&b0.y+b0.h<=720);
 const h=await rect(".hd");await drag(h.x+16,h.y+16,-300,200);const b1=await rect(".box");
 ok("drag moves panel",Math.abs(b1.x-b0.x)>200&&Math.abs(b1.y-b0.y)>150);ok("drag keeps open",await ev(`${sh}.querySelector(".box").dataset.open`)==="true");
 await shot("3-dragged");
 const a=await rect(".act");await click(a.x+a.w/2,a.y+a.h/2);await sleep(500);await shot("4-running");ok("running label",await ev(`${sh}.querySelector(".act").textContent`));
 await sleep(5500);await shot("5-done");ok("done status",await ev(`${sh}.querySelector(".st").textContent`));ok("done note",await ev(`${sh}.querySelector(".note").textContent`));
 const ringPt=await ev(`(()=>{const f=window.__vf.frame(0).faces[0].points[0].position,v=window.__vf.vp;return {x:v.a*f.x+v.e,y:v.d*f.y+v.f}})()`);
 ok("overlay is pointer-transparent (hit test reaches page)",await ev(`document.elementFromPoint(${ringPt.x},${ringPt.y})?.id`)==="stage");
 ok("overlay marks drawn",await ev(`(${sh}.querySelector(".ring").getAttribute("d").match(/M/g)||[]).length`));
 // stale: new frame must clear immediately
 ok("stale overlay cleared synchronously",await ev(`(()=>{const p=${sh}.querySelector(".ring");const before=p.getAttribute("d").length;window.__vf.adapter.setState({status:"ready",frame:window.__vf.frame(1),viewport:window.__vf.vp});return before>0&&p.getAttribute("d")===""})()`));
 await sleep(100);ok("new frame drawn after rAF",await ev(`${sh}.querySelector(".ring").getAttribute("d").length>0`));
 // idle CPU proxy: rAF calls over 2s with no input
 await sleep(300);const r0=await ev("window.__raf");await sleep(2000);ok("idle rAF calls in 2s",(await ev("window.__raf"))-r0);
 // small viewport + resize clamp
 await view(360,520);await sleep(300);await shot("6-small-viewport");const b2=await rect(".box");
 ok("small viewport: panel inside",b2.x>=0&&b2.y>=0&&b2.x+b2.w<=360&&b2.y+b2.h<=520);
 await view(260,300);await sleep(300);await shot("7-tiny-viewport");const b3=await rect(".box");ok("tiny viewport: panel inside",b3.x>=0&&b3.y>=0&&b3.x+b3.w<=260&&b3.y+b3.h<=300);
 // unsupported / no-seed / needs-seed texts
 for(const p of ["detecting","unsupported","no-seed","needs-seed"]){await view(1280,720);await cdp("Page.navigate",{url:base+"?phase="+p});await sleep(500);
  const l=await rect(".logo");await click(l.x+l.w/2,l.y+l.h/2);await shot("8-"+p);ok("status "+p,await ev(`${sh}.querySelector(".st").textContent+" | btn:"+${sh}.querySelector(".act").textContent+(${sh}.querySelector(".act").disabled?" (disabled: "+${sh}.querySelector(".why").textContent+")":"")`));}
 ok("heap",await ev(`performance.memory?Math.round(performance.memory.usedJSHeapSize/1024)+" KB":"n/a"`));
}catch(e){console.error("ERROR",e);process.exitCode=1;}
finally{writeFileSync(join(out,"results.json"),JSON.stringify(results,null,1));ws.close();br.kill();srv.close();}
