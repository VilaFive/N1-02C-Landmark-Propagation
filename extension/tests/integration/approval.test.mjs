import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,origin} from './real-adapter-fixture.mjs';
import {importReviewedSeed,parseApprovals,LocalApprovalProvider} from '../../../dist/extension/src/integration/approval.js';
import {bundle,bytes} from './approval-fixture.mjs';
test('reviewed handoff hash matches exact native semantic content, no coordinates retained in config',async()=>{
 const b=bundle(),e=await importReviewedSeed(bytes(b.manifest),b.normalized,b.permission);
 assert(!JSON.stringify(e).includes('position'));assert(!JSON.stringify(e).includes('synthetic-reviewer-only'));
 const provider=new LocalApprovalProvider({origin,entries:[e]}),seed=await provider.resolve(b.f.adapter.getState().frame,b.meta);
 assert(seed);assert.equal(seed.ref.originalFrame,100);assert(seed.frame.faces[0].points.every(p=>p.state==='seed'));
 const changed=structuredClone(b.f.adapter.getState().frame);changed.faces[0].points[0].position.x+=0.00000001;
 assert.equal(await provider.resolve(changed,b.meta),null);assert.equal(await provider.resolve(seed.frame,{...b.meta,jobId:8}),null);
 assert.equal(await provider.resolve(seed.frame,{...b.meta,taskId:4}),null);assert.equal(await provider.resolve(seed.frame,{...b.meta,originalFrame:101}),null);
});
for(const [name,mutate] of [
 ['pending',b=>b.manifest.review_status='pending_review'],['no confirmation',b=>b.manifest.seed_approved=false],
 ['self review',b=>b.manifest.reviewer=b.manifest.annotator],['not checked twice',b=>b.manifest.checked_twice=false],
 ['bad hash',b=>b.manifest.normalized_sha256='f'.repeat(64)],['wrong mapping',b=>b.manifest.original_frame=101],
 ['no pixel permission',b=>delete b.permission.jobs[7].readPixels],['wrong BP1',b=>b.manifest.guideline='V1'],
 ['wrong driver',b=>b.permission.jobs[7].ungroupedDriverId='passenger'],['missing decision',b=>delete b.manifest.review_decision_sha256],
 ['wrong image',b=>b.manifest.filename='other.png'],['invalid timestamp',b=>b.manifest.reviewed_at='invalid'],
])test('reject reviewed import: '+name,async()=>{const b=bundle();mutate(b);await assert.rejects(importReviewedSeed(bytes(b.manifest),b.normalized,b.permission));});
test('config rejects Online, duplicate, coordinates, non-hash or malformed approvals',async()=>{
 const b=bundle(),e=await importReviewedSeed(bytes(b.manifest),b.normalized,b.permission);
 for(const config of [{origin:'https://app.cvat.ai',entries:[e]},{origin,entries:[e,e]},{origin,entries:[{...e,points:[]}]},{origin,entries:[{...e,contentHash:'a'}]}])assert.throws(()=>parseApprovals(config));
 assert.equal(await new LocalApprovalProvider({origin,entries:[]}).resolve(b.frame,b.meta),null);
});
