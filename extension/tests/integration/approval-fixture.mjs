import {createHash} from 'node:crypto';
import {fixture,origin} from './real-adapter-fixture.mjs';
export const bytes=x=>new TextEncoder().encode(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
/** Synthetic review evidence for parser tests only. Never a human decision or live approval. */
export function bundle(f=fixture()){
 const frame=f.seed(),meta=f.adapter.getMetadata();
 const normalized=bytes([{schema:'vf50',sequence_id:'synthetic',frame_index:0,image_id:'synthetic0.png',object_id:'driver',width:frame.width,height:frame.height,points:frame.faces[0].points.map(p=>({x:p.position?.x??null,y:p.position?.y??null,visibility:p.visibility}))}]);
 const manifest={guideline:'VF50-BP1',sequence_id:'synthetic',adapter_sequence_id:'synthetic',task_id:3,job_id:7,cvat_frame_index:0,tracking_frame_index:0,original_frame:100,filename:'synthetic0.png',width:frame.width,height:frame.height,review_status:'reviewed',seed_approved:true,checked_twice:true,reviewer:'synthetic-reviewer-only',annotator:'synthetic-author-only',reviewed_at:'2026-12-03T12:00:00+07:00',normalized_sha256:hash(normalized),review_decision_sha256:'a'.repeat(64),native_annotation_sha256:'b'.repeat(64)};
 const permission={origin,version:'2.83.0',jobs:{7:{sequenceId:'synthetic',ungroupedDriverId:'driver',readPixels:true,originalFrames:{0:100,1:101,2:102,3:103}}}};
 return {f,frame,meta,manifest,normalized,permission};
}
