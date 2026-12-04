import test from 'node:test';import assert from 'node:assert/strict';
import {describeLoss} from '../../../dist/extension/src/integration/loss.js';
test('lost caption has exact IDs/reasons and separates human Outside without changing points',()=>{
 const points=[0,1,2,7].map(semanticId=>({semanticId,state:'lost',position:null,visibility:'unknown',reason:semanticId===7?'seed-outside':'edge'}));
 const input={faces:[{faceId:'driver',points}]},before=structuredClone(input),text=describeLoss(input);
 assert.match(text,/Mất dấu 3 điểm/);assert.match(text,/ID 0–2: ra biên/);assert.match(text,/ID 7: Outside từ seed/);assert.deepEqual(input,before);assert.equal(describeLoss(null),'');
});
