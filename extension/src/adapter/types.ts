import type {FrameSnapshot,XY} from "../../../packages/qc-core/src/contracts/types.js";
export type AdapterState =
 | Readonly<{status:"ready"; snapshot:FrameSnapshot; viewport:Viewport|null}>
 | Readonly<{status:"unavailable"; reason:string}>;
/** Image pixel -> overlay-local CSS pixel affine transform. */
export type Viewport=Readonly<{a:number;b:number;c:number;d:number;e:number;f:number}>;
export function project(p:XY,m:Viewport):XY {return {x:m.a*p.x+m.c*p.y+m.e,y:m.b*p.x+m.d*p.y+m.f};}
export interface ReadOnlyAdapter {
 readonly mode:"mock"|"saved"|"live";
 getState():AdapterState;
 subscribe(listener:(state:AdapterState)=>void):()=>void;
 dispose():void;
}
