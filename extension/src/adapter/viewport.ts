import type {Viewport} from "./types.js";
export interface CvatCanvas {html():HTMLElement; readonly geometry:{offset:number};}
/** CVAT content SVG coordinates include geometry.offset; native annotations do not. */
export function readViewport(canvas:CvatCanvas|null):Viewport|null {
  try{
    const svg=canvas?.html().querySelector<SVGSVGElement>("#cvat_canvas_content");
    const m=svg?.getScreenCTM(),o=canvas?.geometry.offset;
    if(!m||o===undefined||!Number.isFinite(o))return null;
    const {a,b,c,d}=m,e=m.e+o*(a+c),f=m.f+o*(b+d);
    if(![a,b,c,d,e,f].every(Number.isFinite)||Math.abs(a*d-b*c)<1e-12)return null;
    return {a,b,c,d,e,f};
  }catch{return null;}
}
