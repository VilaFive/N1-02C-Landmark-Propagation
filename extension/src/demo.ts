import {MockAdapter} from "./adapter/mock.js";
import {mountUi} from "./ui/index.js";
import type {FrameSnapshot} from "../../packages/qc-core/src/contracts/types.js";
const sample:FrameSnapshot={key:{jobId:"synthetic",frameId:"1",revision:"1"},profile:"humanpose17",source:"mock",coverage:"full",phase:"stable",width:960,height:540,objects:[]};
const adapter=new MockAdapter(sample);
const root=document.getElementById("qc-root");
if(!root)throw new Error("Missing demo root");
const unmount=mountUi(root,adapter);
window.addEventListener("pagehide",()=>{unmount();adapter.dispose();},{once:true});
