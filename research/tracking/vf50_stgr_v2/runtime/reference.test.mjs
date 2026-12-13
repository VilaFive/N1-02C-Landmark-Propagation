import test from 'node:test';
import assert from 'node:assert/strict';
import {BrowserRecoveryV2} from './pipeline.mjs';

test('recent missing slots never shadow the immutable human reference',()=>{
  let random=33;
  const gray=Float64Array.from({length:120*90},()=>{random=(1664525*random+1013904223)>>>0;return random/4294967296;});
  const seed=Array.from({length:50},(_,i)=>[20+i%10*8,20+Math.floor(i/10)*10]);
  const identity=['synthetic','driver',1,'seed','r1'];
  const config={matching:{min_ncc:.82,min_margin:.035,min_texture:.012,reciprocal_px:2,max_radius:16},memory:{max_machine_age:12}};
  const session=new BrowserRecoveryV2({seedGray:gray,seed,width:120,height:90,identity,config});
  for(let frame=0;frame<33;frame++){
    const m2=seed.map(p=>p.slice());if(frame)m2[7]=null;
    const result=session.step(gray,m2,identity,frame);
    if(frame){
      const proposal=result.proposals.find(p=>p.semanticId===7);
      assert.ok(proposal,`human reference shadowed at ${frame}`);
      assert.equal(proposal.referenceFrame,0);
      assert.ok(Math.hypot(...result.prediction[7].map((v,k)=>v-seed[7][k]))<1e-9);
    }
    assert.ok(session.references.length<=4);
  }
});
