import {CvatReadOnlyAdapter, type CvatSnapshot, type LivePermission, type NativeSkeleton} from "./live.js";
import type {LabelInfo} from "./vf50.js";
import {readViewport,type CvatCanvas} from "./viewport.js";

/** Boundary for CVAT 2.83.0's public plugin entrypoint. No React/Redux private hooks. */
export type NativeLabel = {id: number; name: string; type: string; structure: null|{
  sublabels: {id:number; name:string; type:string}[]; svg: SVGSVGElement;
}};
export type ObjectState = {label: {id:number}; clientID:number; serverID:number|null;
  group: {id:number}|null; frame:number; shapeType:string; objectType:string;
  outside:boolean; occluded:boolean; hidden:boolean; points:number[]; elements:ObjectState[]};
export type PublicIssue={id?:number;job:number;frame:number;position?:number[]};
export type PageState = {annotation: {
  canvas?:{instance:CvatCanvas|null};
  job: {instance: null|{id:number; taskId:number; startFrame:number; stopFrame:number; labels:NativeLabel[];
    annotations:{get:(frame:number,allTracks:boolean,filters:unknown[])=>Promise<ObjectState[]>;put:(states:ObjectState[])=>Promise<number[]>;hasUnsavedChanges?:()=>boolean};
    actions?:{get:()=>Promise<{undo:[string,number|null][];redo:[string,number|null][]}>};
    openIssue?:(issue:PublicIssue,message:string)=>Promise<PublicIssue>};
    fetching:boolean; frameNumbers:number[]; meta:null|{deletedFrames:Record<number,boolean>}};
  player: {frame: {number:number; filename:string; fetching:boolean; data:null|{width:number; height:number}}};
  annotations: {initialized:boolean; states:ObjectState[]; filters:unknown[];history?:{undo:[string,number|null][];redo:[string,number|null][]}};
}};
export interface PublicPluginContext {
  store:{getState():PageState};
  core:{classes:{ObjectState:new (value:Record<string,unknown>)=>ObjectState;Issue?:new(value:Record<string,unknown>)=>PublicIssue}};
  actionCreators:{changeFrameAsync:(frame:number,fillBuffer?:boolean,step?:number,forceUpdate?:boolean)=>unknown};
  dispatch:(action:unknown)=>unknown;
}
interface PluginAPI {
  registerComponent(builder: (args:PublicPluginContext)=>{
    name:string; destructor:()=>void; globalStateDidUpdate:(state:PageState)=>void;
  }): void;
}
export type CvatWindow = Window & {cvatUI?:PluginAPI};

export function readLabels(labels: NativeLabel[]): LabelInfo[] {
  return labels.map(label => {
    const svg = label.structure?.svg;
    return {id:label.id, name:label.name, type:label.type,
      children:(label.structure?.sublabels ?? []).map(c=>({id:c.id,name:c.name,type:c.type})),
      nodes:svg ? Array.from(svg.querySelectorAll("circle")).map(n=>({nodeId:n.getAttribute("data-node-id") ?? "",
        labelId:Number(n.getAttribute("data-label-id"))})) : [],
      edges:svg ? Array.from(svg.querySelectorAll("line")).map(n=>[
        n.getAttribute("data-node-from") ?? "",n.getAttribute("data-node-to") ?? ""] as [string,string]) : []};
  });
}
export function readSkeleton(s: ObjectState): NativeSkeleton {
  return {labelId:s.label.id, clientId:s.clientID, serverId:s.serverID ?? null, groupId:s.group?.id ?? 0,
    frame:s.frame, shapeType:s.shapeType, objectType:s.objectType, outside:s.outside,
    elements:(s.elements ?? []).map(p=>({labelId:p.label.id,clientId:p.clientID,serverId:p.serverID ?? null,
      points:[...p.points],outside:p.outside,occluded:p.occluded,hidden:p.hidden}))};
}

/** Install in the page MAIN world with an explicit localhost/job allowlist.
 * Reads unsaved edits through globalStateDidUpdate. This reader never dispatches or writes;
 * its captured public context is consumed only by the separately authorized synthetic writer.
 * No private stores, cookies/tokens, or data exports.
 */
export function installCvatPlugin(win: CvatWindow, permission: LivePermission, options:{onRoute?:(path:string)=>void}={}): {
  adapter:CvatReadOnlyAdapter; dispose:()=>void; ready:Promise<void>; publicContext:()=>PublicPluginContext|null;
} {
  permission=structuredClone(permission);
  const adapter = new CvatReadOnlyAdapter(permission);
  let active = true;
  let registered = false;
  let version = "";
  let publicContext:PublicPluginContext|null=null;
  let canvas:CvatCanvas|null=null,canvasRoot:HTMLElement|null=null,canvasJob=0,viewportRaf=0;
  let resizeObserver:ResizeObserver|null=null;
  const events=["canvas.zoom","canvas.moved","canvas.fit","canvas.setup"];
  const refreshViewport=():void=>{
    if(viewportRaf)win.cancelAnimationFrame(viewportRaf);
    viewportRaf=0;
    if(!active||!canvas)return;
    const current=/\/jobs\/(\d+)\/?$/.exec(win.location.pathname);
    if(Number(current?.[1])!==canvasJob){adapter.unavailable("Đang chuyển job");bindCanvas(null,0);return;}
    adapter.setViewport(readViewport(canvas));
  };
  const scheduleViewport=():void=>{if(!viewportRaf&&active)viewportRaf=win.requestAnimationFrame(refreshViewport);};
  const bindCanvas=(next:CvatCanvas|null,jobId:number):void=>{
    if(next===canvas&&jobId===canvasJob)return;
    if(viewportRaf)win.cancelAnimationFrame(viewportRaf);viewportRaf=0;
    events.forEach(e=>canvasRoot?.removeEventListener(e,scheduleViewport));
    resizeObserver?.disconnect();resizeObserver=null;
    win.removeEventListener("resize",scheduleViewport);win.removeEventListener("scroll",scheduleViewport,true);
    canvas=next;canvasJob=jobId;canvasRoot=next?.html()??null;
    if(!canvasRoot)return;
    events.forEach(e=>canvasRoot!.addEventListener(e,scheduleViewport));
    const Resize=(win as Window & {ResizeObserver?:typeof ResizeObserver}).ResizeObserver;
    if(Resize){resizeObserver=new Resize(scheduleViewport);resizeObserver.observe(canvasRoot);}
    win.addEventListener("resize",scheduleViewport);win.addEventListener("scroll",scheduleViewport,true);
  };
  const update = (state:PageState): void => {
    if (!active) return;
    try {
      options.onRoute?.(win.location.pathname);
      const route = /^\/tasks\/(\d+)\/jobs\/(\d+)\/?$/.exec(win.location.pathname);
      if (!route || !permission.jobs[Number(route[2])]) {
        bindCanvas(null,0);
        adapter.unavailable("Job chưa được phép (gold không được đọc)"); return;
      }
      const a = state.annotation;
      const job = a.job.instance;
      if (!job || job.id!==Number(route[2]) || job.taskId!==Number(route[1])) {
        bindCanvas(null,0);
        adapter.unavailable("Đang chuyển job"); return;
      }
      const frame = a.player.frame;
      const snapshot:CvatSnapshot = {version,jobId:job.id,taskId:job.taskId,
        startFrame:job.startFrame,stopFrame:job.stopFrame,frame:frame.number,
        frameNumbers:[...a.job.frameNumbers],width:frame.data?.width ?? 0,height:frame.data?.height ?? 0,
        filename:frame.filename,loading:a.job.fetching || frame.fetching,
        annotationsReady:a.annotations.initialized,filtersActive:a.annotations.filters.length>0,
        deleted:Boolean(a.job.meta?.deletedFrames[frame.number]),
        deletedFrames:Object.entries(a.job.meta?.deletedFrames??{}).filter(([,deleted])=>deleted).map(([n])=>Number(n)),
        labels:readLabels(job.labels), skeletons:a.annotations.states.map(readSkeleton)};
      adapter.update(win.location.origin,snapshot);
      bindCanvas(a.canvas?.instance??null,job.id);
      // Measure after CVAT has committed layout, not in its state-dispatch callback.
      if(canvas)scheduleViewport();else adapter.setViewport(null);
    } catch {bindCanvas(null,0);adapter.unavailable("Giao diện CVAT không khớp phiên bản đã kiểm chứng");}
  };
  const register = ():void => {
    if (!active || registered || !version || !win.cvatUI) return;
    registered = true;
    win.cvatUI.registerComponent(args=>{
      publicContext=args;const {store}=args;
      update(store.getState());
      return {name:"VilaFive VF-043 read-only",destructor:()=>dispose(),globalStateDidUpdate:update};
    });
  };
  const dispose = ():void => {
    if (!active) return;
    bindCanvas(null,0);
    active=false;publicContext=null; win.document.removeEventListener("plugins.ready",register);
    win.removeEventListener("pagehide",dispose); adapter.dispose();
  };
  win.document.addEventListener("plugins.ready",register);
  win.addEventListener("pagehide",dispose);
  const ready = (async()=>{
    if (win.location.origin!==permission.origin || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(permission.origin)) {
      adapter.unavailable("CVAT origin chưa được phép"); return;
    }
    try {
      const response = await win.fetch(new URL("/api/server/about",permission.origin),{credentials:"same-origin",redirect:"error"});
      if (!active) return;
      if (!response.ok) throw new Error();
      const about = await response.json() as {version?:string};
      if (about.version!==permission.version) {adapter.unavailable("Phiên bản CVAT chưa hỗ trợ");return;}
      version=about.version; register();
      if (!registered) adapter.unavailable("Đang chờ CVAT plugin entrypoint");
    } catch {if (active) adapter.unavailable("Không xác minh được phiên bản CVAT");}
  })();
  return {adapter,dispose,ready,publicContext:()=>active?publicContext:null};
}
