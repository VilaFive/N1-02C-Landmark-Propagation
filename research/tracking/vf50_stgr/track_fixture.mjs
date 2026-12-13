// Offline synthetic bridge. Imports the actual production StepTracker; no copied LK.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createStepTracker} from '../../../dist/packages/qc-core/src/tracking/index.js';
import {proposeGeometryRecovery} from '../geometry-recovery.mjs';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) throw new Error('Usage: node track_fixture.mjs input.json output.json');
const input = JSON.parse(await readFile(inputPath, 'utf8'));
if (input.schema !== 'vf50-stgr-synthetic-input-v1') throw new Error('Synthetic fixture only');
const {width, height, frames, sequenceId, anchor} = input;
if (anchor.length !== 50 || frames < 2) throw new Error('Invalid fixture');
const raw = await readFile(input.rgbaPath);
if (raw.length !== width*height*frames*4) throw new Error('Pixel byte count differs');
const hash = value => createHash('sha256').update(value).digest('hex');
const humanSeed = {sequenceId, originalFrame:0, cvatFrame:0, contentHash:hash(JSON.stringify(anchor))};
const key = frameIndex => ({sequenceId, frameIndex, revision:'synthetic-r1'});
const pixels = frameIndex => ({key:key(frameIndex), width, height,
  rgba:new Uint8ClampedArray(raw.buffer.slice(raw.byteOffset+frameIndex*width*height*4, raw.byteOffset+(frameIndex+1)*width*height*4))});
const seed = {key:key(0), width, height, profile:'vf50', source:'mock', faces:[{faceId:'synthetic-driver',
  points:anchor.map(([x,y], semanticId) => ({semanticId, position:{x,y}, visibility:'visible', state:'seed'}))}]};
const methods = {}, configs = {}, timings = {};
let m2diagnostics;
for (const method of ['m1','m2']) {
  let trace=[];
  const tracker = await createStepTracker(method, {diagnosticSink: rows => {trace=rows;}});
  configs[method] = {algorithm:tracker.algorithm, hash:tracker.configHash, config:tracker.effectiveConfig};
  let reference=seed, previous=pixels(0);
  const rows=[anchor], diagnostics=[Array.from({length:50}, () => ({}))], times=[];
  for (let t=1;t<frames;t++) {
    const next=pixels(t), start=performance.now();
    const result=await tracker.track({previous,next,reference,humanSeed}, new AbortController().signal);
    times.push(performance.now()-start);
    if (result.status !== 'available') throw new Error(`${sequenceId}/${method}/${t}: ${result.reason}`);
    // Normalization is the public lineage rule; raw out-of-bounds positions stay out of training inputs.
    const points=result.frame.faces[0].points.map(p => {
      const pos=p.position;
      return pos && (pos.x<0 || pos.x>=width || pos.y<0 || pos.y>=height)
        ? {...p,position:null,state:'lost',visibility:'unknown'} : p;
    });
    reference={...result.frame,faces:[{...result.frame.faces[0],points}]};
    rows.push(points.map(p => p.position ? [p.position.x,p.position.y] : null));
    const byId=new Map(trace.map(d=>[d.semanticId,d]));
    diagnostics.push(Array.from({length:50},(_,i)=>byId.get(i) ?? {}));
    previous=next;
  }
  methods[method]=rows;
  timings[method]=times;
  if(method==='m2') m2diagnostics=diagnostics;
}
const legacy=[anchor];
for(let t=1;t<frames;t++) {
  const current=methods.m2[t];
  legacy.push(current.map((p,id)=>{
    if(p) return p;
    const group=input.groups.find(([a,b])=>id>=a&&id<b);
    const neighbors=[];
    for(let j=group[0];j<group[1];j++) if(j!==id && current[j]) neighbors.push({semanticId:j,
      faceId:'synthetic-driver',state:'proposed',visibility:'unknown',anchor:{x:anchor[j][0],y:anchor[j][1]},
      current:{x:current[j][0],y:current[j][1]},reliability:1});
    const anchorKey={sequenceId,faceId:'synthetic-driver',frameIndex:0};
    const targetKey={...anchorKey,frameIndex:t};
    const r=proposeGeometryRecovery({method:'G3',baseline:{state:'lost',position:null},anchorKey,targetKey,
      lineage:{anchorKey,targetKey,generation:1,humanSeedHash:humanSeed.contentHash},generation:1,humanSeedHash:humanSeed.contentHash,
      targetSemanticId:id,targetAnchor:{x:anchor[id][0],y:anchor[id][1]},imageSize:{width,height},
      semanticNeighbors:neighbors.map(n=>n.semanticId),neighbors});
    return r.proposal ? [r.proposal.x,r.proposal.y] : null;
  }));
}
await writeFile(outputPath, JSON.stringify({schema:'vf50-stgr-tracker-output-v1',methods,legacy,
  diagnostics:m2diagnostics,configs,timings,rgbaSha256:hash(raw),seedHash:humanSeed.contentHash}), {flag:'wx'});
