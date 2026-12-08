import assert from "node:assert/strict";
import test from "node:test";
import {displacementAt,mergeSameStepFallback} from "./run-reference-strategy-v2.mjs";

test("reference V2 fixture accelerates, reverses direction, and returns to the starting range",()=>{
  const start=displacementAt(0).x,turn=displacementAt(60).x,end=displacementAt(119).x;
  assert.equal(start,0);
  assert.ok(turn>start);
  assert.ok(end<turn);
  assert.ok(Math.abs(end)<25);
});

test("same-step consecutive fallback fills only active missing IDs and never revives prior loss",()=>{
  const primary={key:{frameIndex:12},faces:[{faceId:"face",points:[
    {semanticId:1,position:null,state:"lost",visibility:"unknown"},
    {semanticId:2,position:null,state:"lost",visibility:"unknown"},
    {semanticId:3,position:{x:30,y:40},state:"proposed",visibility:"visible"},
  ]}]};
  const fallback={key:{frameIndex:12},faces:[{faceId:"face",points:[
    {semanticId:1,position:{x:11,y:12},state:"proposed",visibility:"visible"},
    {semanticId:2,position:{x:21,y:22},state:"proposed",visibility:"visible"},
    {semanticId:3,position:{x:31,y:41},state:"proposed",visibility:"visible"},
  ]}]};
  const result=mergeSameStepFallback(primary,fallback,new Set(["face:2"]));
  assert.equal(result.count,1);
  assert.deepEqual(result.frame.faces[0].points.map(point=>point.position),[{x:11,y:12},null,{x:30,y:40}]);
  assert.equal(result.frame.faces[0].points[0].state,"proposed");
  assert.equal(result.frame.faces[0].points[1].state,"lost");
});
