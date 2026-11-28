import {MockAdapter} from "./adapter/mock.js";
import {mountUi} from "./ui/index.js";
import type {LandmarkFrame} from "../../packages/qc-core/src/contracts/types.js";
const frame:LandmarkFrame={key:{sequenceId:"synthetic",frameIndex:0,revision:"1"},source:"mock",profile:"vf50",width:960,height:540,algorithm:"synthetic-only",faces:[]};
const adapter=new MockAdapter(frame);
const root=document.getElementById("qc-root");if(!root)throw new Error("Missing demo root");
const unmount=mountUi(root,adapter);
window.addEventListener("pagehide",()=>{unmount();adapter.dispose();},{once:true});
