import {MockAdapter} from "./adapter/mock.js";
import {mountUi} from "./ui/index.js";
import type {PredictionFrame} from "../../packages/qc-core/src/contracts/types.js";
const sample:PredictionFrame={key:{jobId:"synthetic",frameId:"1",revision:"1"},profile:"wflw98",source:"mock",width:960,height:540,modelVersion:"synthetic-only",mappingVersion:null,scoreMethod:null,scoreDirection:null,calibrationVersion:null,calibrationEvent:null,faces:[]};
const adapter=new MockAdapter(sample);
const root=document.getElementById("qc-root");
if(!root)throw new Error("Missing demo root");
const unmount=mountUi(root,adapter);
window.addEventListener("pagehide",()=>{unmount();adapter.dispose();},{once:true});
