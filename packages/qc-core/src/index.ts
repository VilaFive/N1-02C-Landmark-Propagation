import type {FrameSnapshot,Finding,Evaluation,Suggestion} from "./contracts/types.js";
import {evaluateFace,proposeFace} from "./face/index.js";
import {evaluatePose,proposePose} from "./pose/index.js";
export * from "./contracts/types.js";
export * from "./contracts/profiles.js";
export function evaluate(s:FrameSnapshot):Evaluation {
 if(s.coverage!=="full" || s.phase!=="stable") return {status:"unavailable",key:s.key,reason:"Frame chưa đọc đủ hoặc đang chỉnh sửa"};
 if(!Number.isFinite(s.width)||!Number.isFinite(s.height)||s.width<=0||s.height<=0) return {status:"unavailable",key:s.key,reason:"Kích thước ảnh không hợp lệ"};
 switch(s.profile){
 case "vf50":case "wflw98":return evaluateFace(s);
 case "humanpose17":case "coco17":return evaluatePose(s);
 default:return {status:"unavailable",key:s.key,reason:"Schema không hỗ trợ"};
 }
}
export function propose(s:FrameSnapshot,f:Finding):Suggestion {
 const result=evaluate(s);
 if(result.status!=="checked"||!result.findings.some(x=>x.id===f.id&&x.fingerprint===f.fingerprint))return {status:"unavailable",reason:"Cảnh báo chưa được xác minh ở revision hiện tại"};
 return s.profile==="vf50"||s.profile==="wflw98"?proposeFace(s,f):proposePose(s,f);
}
