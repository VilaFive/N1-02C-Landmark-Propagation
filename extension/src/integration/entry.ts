import {installCvatPlugin,type CvatWindow} from "../adapter/cvat-plugin.js";
import {mountUi} from "../ui/index.js";
import {parsePermission,noPermission} from "./permission.js";
import {IntegrationControls} from "./session.js";
import type {LivePermission} from "../adapter/live.js";
import {CvatPixelReader,decodeOriginal} from "../adapter/pixels.js";

const script=Array.from(document.querySelectorAll<HTMLScriptElement>("script[data-vf-config]"))
  .find(s=>s.src===import.meta.url);
let permission:LivePermission=noPermission(location.origin);
try{permission=parsePermission(JSON.parse(script?.dataset.vfConfig??"null"));}catch{/* no permission is the default */}
const session=script?.dataset.vfSession??"";
let handle:ReturnType<typeof installCvatPlugin>|null=null;
let controls:IntegrationControls|null=null;
let pixels:CvatPixelReader|null=null;
let unmount:(()=>void)|null=null,root:HTMLElement|null=null,revoked=false;

function stop():void{unmount?.();unmount=null;controls?.dispose();controls=null;pixels?.dispose();pixels=null;handle?.dispose();handle=null;root?.remove();root=null;}
function start():void{
  if(handle||revoked)return;
  root=document.createElement("div");root.id="vilafive-extension";root.dataset.vfEntry=import.meta.url;
  root.hidden=!/^\/tasks\/\d+\/jobs\/\d+\/?$/.test(location.pathname);document.body.append(root);
  handle=installCvatPlugin(window as CvatWindow,permission,{onRoute:path=>{if(root)root.hidden=!/^\/tasks\/\d+\/jobs\/\d+\/?$/.test(path);}});
  pixels=new CvatPixelReader(handle.adapter,permission,{origin:()=>location.origin,path:()=>location.pathname,fetch:(url,options)=>window.fetch(url,options),decode:decodeOriginal});
  controls=new IntegrationControls(handle.adapter,{pixels,tracker:null});unmount=mountUi(root,handle.adapter,{controls});
}
function revoke(event:Event):void{
  if((event as CustomEvent).detail!==session)return;
  revoked=true;stop();
}
document.addEventListener("vilafive.permission-changed",revoke);
window.addEventListener("pagehide",stop);
window.addEventListener("pageshow",start);
start();
/** Read-only integration diagnostics, also exercised by the packaged-browser checks. */
export function getRuntime(){return handle?{adapter:handle.adapter,controls,pixels}:null;}
