// Creates independent synthetic-only manifests; never claims DMD or human-reviewed evidence.
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {join, resolve} from "node:path";
import {encodePngRgb} from "../lead-handoff/prototype/png.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export async function createSyntheticManifestFixture(batchRoot,{sequenceId="S03",firstOriginal=700,frameCount=3,seed=46031,width=128,height=96}={}) {
  const root=resolve(batchRoot); await mkdir(join(root,"frames"),{recursive:true});
  let seedPoints=null; const frames=[];
  for(let index=0;index<frameCount;index++) {
    const fixture=makeValidationPair({name:`manifest-${sequenceId}-${index}`,group:"synthetic-translation",width,height,texture:"face-proxy",points:"face-proxy",
      transform:{dx:index*0.12,dy:index*0.07,angle:index*0.0002}},seed);
    if(index===0) seedPoints=fixture.input.seed.faces[0].points.map(point=>({semantic_id:point.semanticId,x:point.position?.x??null,y:point.position?.y??null,visibility:point.visibility}));
    const image=encodePngRgb(fixture.input.next.rgba,width,height),path=`frames/${sequenceId}-${index}.png`;
    await writeFile(join(root,path),image,{flag:"wx"});
    frames.push({frame_id:`${sequenceId}-frame-${index}`,frame_index:index,original_frame:firstOriginal+index,path,width,height,sha256:hash(image)});
  }
  const seedValue={schema:"vf50",sequence_id:sequenceId,original_frame:firstOriginal,frame_index:firstOriginal,image_id:`${sequenceId}-0.png`,object_id:`synthetic-${sequenceId}`,
    width,height,points:seedPoints,review_status:"synthetic_fixture",guideline:"VF50-BP1",revision:`synthetic-${sequenceId}-r1`};
  // Manifest frame paths use their basename as image_id by contract.
  seedValue.image_id=`${sequenceId}-0.png`;
  const seedBytes=Buffer.from(`${JSON.stringify(seedValue,null,2)}\n`);
  await writeFile(join(root,"seed.json"),seedBytes,{flag:"wx"});
  const manifest={schema:"vf046-tracking-manifest-v1",schema_version:1,round_id:"R02-synthetic",sequence_id:sequenceId,evidence_class:"synthetic-fixture",frame_count:frameCount,
    frames,reviewed_seed:{path:"seed.json",revision:seedValue.revision,sha256:hash(seedBytes),status:"synthetic_fixture",reviewer:""},taxonomy:{guideline:"VF50-BP1",revision:"VF50-BP1-r1"},
    algorithm:{candidate_id:"baseline-placeholder",method:"M1",algorithm_id:"placeholder",effective_config:{},config_sha256:"0".repeat(64),source_head:"0".repeat(40),runtime_sha256:{tracker:"0".repeat(64)}},output_revision:"r01"};
  await writeFile(join(root,"manifest.json"),`${JSON.stringify(manifest,null,2)}\n`,{flag:"wx"});
  return {root,manifest,seedValue};
}
