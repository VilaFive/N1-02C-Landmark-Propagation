import assert from "node:assert/strict";
import test from "node:test";
import {makePoints,makeTexture,transformTexture} from "./synthetic-fixtures.mjs";
import {patchEvidence,selectReferencePolicy} from "./reference-v3-policy.mjs";

function frame(sequenceId,frameIndex,points){return {key:{sequenceId,frameIndex,revision:`r${frameIndex}`},faces:[{faceId:"driver",points}]};}
function pixels(sequenceId,frameIndex,rgba,width=256,height=192){return {key:{sequenceId,frameIndex,revision:`p${frameIndex}`},sourceFrameIndex:frameIndex,
  imageId:`${sequenceId}:${frameIndex}`,width,height,rgba};}

test("V3 selection is bounded to three frames and excludes stale references",()=>{
  const sequenceId="v3-test",base=makeTexture(),points=makePoints();
  const records=[];
  for(let i=0;i<=10;i++)records.push({frameIndex:i,draft:frame(sequenceId,i,points.map(point=>({...point}))),pixels:pixels(sequenceId,i,base)});
  const target=transformTexture(base,256,192,{dx:1,dy:0.35});
  const current=frame(sequenceId,11,points.map(point=>({...point,position:{x:point.position.x+1,y:point.position.y+0.35},state:"proposed"})));
  const selected=selectReferencePolicy(records,11,current,pixels(sequenceId,11,target),points.map(point=>`driver:${point.semanticId}`));
  assert.equal(selected.candidateFrameIndices.length,3);
  assert.ok(selected.candidateFrameIndices.every(index=>index>=3&&index<=10));
  assert.ok([...selected.selectedById.values()].every(value=>value&&value.age<=8));
});

test("lost IDs and low-variance/low-correlation patches are never reference candidates",()=>{
  const sequenceId="v3-lost-test",base=makeTexture(),points=makePoints();
  const lost=points.map(point=>point.semanticId===5?{...point,position:null,state:"lost",visibility:"unknown"}:{...point});
  const records=[{frameIndex:4,draft:frame(sequenceId,4,lost),pixels:pixels(sequenceId,4,base)}];
  const target=transformTexture(base,256,192,{dx:1,dy:0});
  const currentPoints=points.map(point=>point.semanticId===5?{...point,position:null,state:"lost",visibility:"unknown"}:
    {...point,position:{x:point.position.x+1,y:point.position.y},state:"proposed"});
  const selected=selectReferencePolicy(records,5,frame(sequenceId,4,currentPoints),pixels(sequenceId,5,target),points.map(point=>`driver:${point.semanticId}`));
  assert.equal(selected.selectedById.get("driver:5"),null);
  const flat=new Uint8ClampedArray(256*192*4);for(let i=3;i<flat.length;i+=4)flat[i]=255;
  assert.equal(patchEvidence(flat,flat,256,192,{x:100,y:90},{x:100,y:90})?.eligible,false);
  const unrelated=new Uint8ClampedArray(base.length);
  for(let i=0;i<base.length;i+=4){unrelated[i]=255-base[i];unrelated[i+1]=255-base[i+1];unrelated[i+2]=255-base[i+2];unrelated[i+3]=255;}
  assert.equal(patchEvidence(base,unrelated,256,192,{x:100,y:90},{x:100,y:90})?.eligible,false);
});
