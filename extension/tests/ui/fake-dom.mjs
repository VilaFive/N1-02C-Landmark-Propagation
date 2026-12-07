// Minimal fake DOM for Node tests (no dependency). FAKE: counts listeners/mutations; not a browser.
export class FakeEl{
 constructor(tag,doc){this.tag=tag;this.doc=doc;this.children=[];this.attrs={};this.style={};this.listeners=new Map();this.parent=null;
  this._text="";this.hidden=false;this.disabled=false;this.className="";this.tabIndex=-1;this.type="";this.id="";this.captured=new Set();this.mutations=0;}
 set textContent(v){this._text=String(v);this.children=[];this.mutations++;} get textContent(){return this._text;}
 get selectedOptions(){return this.children.filter(c=>c.tag==='option'&&c.selected);}
 append(...n){for(const c of n){c.parent=this;this.children.push(c);}} appendChild(c){this.append(c);}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}this.removed=true;}
 setAttribute(k,v){this.attrs[k]=String(v);this.mutations++;} removeAttribute(k){delete this.attrs[k];} getAttribute(k){return this.attrs[k]??null;}
 addEventListener(t,f){if(!this.listeners.has(t))this.listeners.set(t,new Set());this.listeners.get(t).add(f);}
 removeEventListener(t,f){this.listeners.get(t)?.delete(f);}
 attachShadow(){this.shadow=new FakeEl("#shadow",this.doc);return this.shadow;}
 get ownerDocument(){return this.doc;}
 setPointerCapture(id){this.captured.add(id);} releasePointerCapture(id){this.captured.delete(id);} hasPointerCapture(id){return this.captured.has(id);}
 getBoundingClientRect(){const m=/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(this.style.transform||"");
  const open=this.attrs["data-open"]==="true";return {left:m?+m[1]:0,top:m?+m[2]:0,width:open?232:40,height:open?180:40};}
 focus(){} dispatch(t,ev){for(const f of [...(this.listeners.get(t)||[])])f(ev);}
 all(){return [this,...this.children.flatMap(c=>c.all())];}
 find(cls){return this.all().find(e=>e.className===cls||e.attrs.class===cls);}
 listenerCount(){return this.all().reduce((n,e)=>n+[...e.listeners.values()].reduce((a,s)=>a+s.size,0),0);}
}
export function makeEnv({width=1200,height=800}={}){
 const win={innerWidth:width,innerHeight:height,listeners:new Map(),rafQueue:[],rafCalls:0,nextId:1,
  addEventListener(t,f){if(!this.listeners.has(t))this.listeners.set(t,new Set());this.listeners.get(t).add(f);},
  removeEventListener(t,f){this.listeners.get(t)?.delete(f);},
  requestAnimationFrame(f){this.rafCalls++;const id=this.nextId++;this.rafQueue.push([id,f]);return id;},
  cancelAnimationFrame(id){this.rafQueue=this.rafQueue.filter(([i])=>i!==id);},
  runFrame(){const q=this.rafQueue;this.rafQueue=[];for(const [,f] of q)f(0);},
  listenerCount(){return [...this.listeners.values()].reduce((a,s)=>a+s.size,0);}};
 const doc={defaultView:win,createElement:t=>new FakeEl(t,doc),createElementNS:(ns,t)=>new FakeEl(t,doc)};
 const root=new FakeEl("main",doc);
 return {win,doc,root};
}
