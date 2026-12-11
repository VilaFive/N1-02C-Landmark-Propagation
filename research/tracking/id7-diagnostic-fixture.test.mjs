import test from "node:test";
import assert from "node:assert/strict";
import {buildPyramid,estimateCoarseDisplacement,trackPointLK} from "../../dist/packages/qc-core/src/tracking/image.js";

const signal=()=>new AbortController().signal;
function weakOneAxisPatch(width=128,height=128){
  const gx=.0068, curvature=.0001771, data=new Float32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const dy=y-height/2;data[y*width+x]=.5+gx*(x-width/2)+curvature*dy*dy;}
  return {width,height,data};
}
async function makeCoarsePassLkFailFixture(){
  const width=512,height=384,cx=256,cy=192,gx=.0068,curvature=.0001771,data=new Float32Array(width*height);
  let state=1234567;for(let i=0;i<data.length;i++){state=(1664525*state+1013904223)>>>0;data[i]=.2+.6*(state/4294967296);}
  for(let y=cy-18;y<=cy+18;y++)for(let x=cx-18;x<=cx+18;x++){const dy=y-cy;data[y*width+x]=.5+gx*(x-cx)+curvature*dy*dy;}
  const shifted=new Float32Array(data.length);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const sx=x-4,sy=y-2;shifted[y*width+x]=sx>=0&&sy>=0?data[sy*width+sx]:0;}
  const source={width,height,data},target={width,height,data:shifted},abort=signal();
  const sourcePyramid=await buildPyramid(source,3,21,abort),targetPyramid=await buildPyramid(target,3,21,abort);
  const coarse=await estimateCoarseDisplacement(sourcePyramid,targetPyramid,{x:cx,y:cy},21,4,1e-5,abort);
  return {sourcePyramid,targetPyramid,coarse,point:{x:cx,y:cy},abort};
}

test("synthetic ID 7 failure shape: coarse scenario passes while level-0 LK rejects a weak gradient axis",async()=>{
  const fixture=await makeCoarsePassLkFailFixture();
  const scenario={coarseMinimumMargin:1e-5,reportedMinEigenvalue:4.600462e-6,lkMinimumEigenvalue:1e-5};
  assert.equal(fixture.coarse?.ok,true);
  assert.ok(fixture.coarse.margin>scenario.coarseMinimumMargin);
  assert.ok(scenario.reportedMinEigenvalue<scenario.lkMinimumEigenvalue);
  const defaultWindow=await trackPointLK(fixture.sourcePyramid,fixture.targetPyramid,fixture.point,21,30,.01,scenario.lkMinimumEigenvalue,fixture.abort,fixture.coarse.displacement,fixture.coarse.level,true);
  assert.equal(defaultWindow.ok,false);
  assert.equal(defaultWindow.reason,"low-texture-or-singular-gradient");
  assert.equal(defaultWindow.failedLevel,0);
  assert.ok(Math.abs(defaultWindow.minEigenvalue-scenario.reportedMinEigenvalue)<1e-8);
  assert.equal(defaultWindow.iterationsByLevel[0],0);
  assert.ok(defaultWindow.iterations>0);
  const weak=weakOneAxisPatch();
  const largerWindow=await trackPointLK([weak],[weak],{x:64,y:64},31,30,.01,scenario.lkMinimumEigenvalue,signal(),{x:0,y:0},0,false);
  assert.equal(largerWindow.ok,true);
  assert.ok(largerWindow.minEigenvalue>scenario.lkMinimumEigenvalue);
});

test("lowering the threshold only makes the weakly constrained patch numerically eligible",async()=>{
  const image=weakOneAxisPatch();
  const result=await trackPointLK([image],[image],{x:64,y:64},21,30,.01,4e-6,signal(),{x:0,y:0},0,false);
  assert.equal(result.ok,true);
  assert.deepEqual(result.position,{x:64,y:64});
  assert.ok(result.minEigenvalue<1e-5);
});
