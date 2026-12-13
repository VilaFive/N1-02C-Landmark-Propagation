// Development diagnostics ONLY. Execute a fingerprinted copy in memory; V2.1 is
// unchanged on disk. No target, oracle or future image is passed to the engine.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const [requestPath, outputPath] = process.argv.slice(2);
const request = JSON.parse(await readFile(requestPath, 'utf8'));
if (request.schema !== 'vf50-stgr-v3-geometry-input') throw Error('Input schema');
const hash = b => createHash('sha256').update(b).digest('hex');
const kernel = new URL('../vf50_stgr_v21/runtime/kernel.mjs', import.meta.url);
const original = await readFile(kernel, 'utf8');
if (hash(original) !== request.kernel_sha256) throw Error('Kernel checksum');
let code = original;
function replace(before, after) {
  if (code.split(before).length !== 2) throw Error('Instrumentation no longer matches kernel');
  code = code.replace(before, after);
}
replace("from '../../vf50_stgr/runtime/model.mjs'", `from '${new URL('../vf50_stgr/runtime/model.mjs', import.meta.url).href}'`);
const {shortlist, references, max_frames, search, name} = request.budget;
if (![4,16].includes(shortlist) || ![3,6].includes(references) || ![12,24].includes(search)) throw Error('Unregistered budget');
replace('for(const c of distinct.slice(0,4))', `for(const c of distinct.slice(0,${shortlist}))`);
replace('}).slice(0,4);', `}).slice(0,${shortlist});`);
if (name === 'wide') replace('const radius=Math.floor(clamp(3+c.sigma+(this.memory.age(i,frame,\'image\')??0)*.1,4,this.config.matching.max_search));', `const radius=${search};`);
const {PersistentRecovery, grayRGBA} = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const raw = await readFile(request.pixels);
if (hash(raw) !== request.pixels_sha256) throw Error('Pixel checksum');
const {width:w, height:h, frames} = request;
if (raw.length !== w*h*4*frames || request.m2.length !== frames) throw Error('Dimensions');
const pixel = t => new Uint8ClampedArray(raw.buffer,raw.byteOffset+t*w*h*4,w*h*4);
const config = structuredClone(request.config);
Object.assign(config.memory, {max_point_references:references, max_frames});
config.matching.max_search = search;
const session = new PersistentRecovery({gray:grayRGBA(pixel(0),w,h), seed:request.seed,
  width:w,height:h,identity:request.identity,config});
const rows=[];
for(let t=0;t<frames;t++) {
  const r=session.step(grayRGBA(pixel(t),w,h),request.m2[t],request.identity,t);
  rows.push({prediction:r.prediction,generated:r.generated_candidates,refined:r.candidates,
    safe:r.ranked_candidates,pose:r.pose??null,accepted:r.accepted,milliseconds:r.milliseconds,stages:r.stages});
}
await writeFile(outputPath, JSON.stringify({rows, kernel_sha256:hash(original),instrumented_sha256:hash(code),
  budget:request.budget,peak_rss_kib:process.resourceUsage().maxRSS}), {flag:'wx'});
