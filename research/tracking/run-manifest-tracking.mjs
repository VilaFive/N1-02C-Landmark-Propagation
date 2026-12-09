#!/usr/bin/env node
// General manifest-driven research execution. Real-data runs require a separately approved trust file.
import {createHash, randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile, mkdir, rename, rm, writeFile, lstat, realpath, readdir} from "node:fs/promises";
import {basename, dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";
import {contentHash} from "../../dist/extension/src/integration/lineage.js";
import {runOpenLoopSequence} from "./multiframe-runner.mjs";
import {validateTrackingManifest} from "./manifest-preflight.mjs";
import {captureProvenance, decodePngBounded, validateOutputPath} from "./run-dmd-offline.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const json = value => JSON.stringify(value);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function argsOf(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--preflight-only") { out.preflightOnly = true; continue; }
    if (token === "--help") { out.help = true; continue; }
    const key = token.startsWith("--") ? token.slice(2) : "";
    if (!["manifest", "batch-root", "approved-config", "out", "method", "abort-after-ms"].includes(key)) throw new Error(`Unknown option: ${token}`);
    if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${token}`);
    out[key] = argv[++i];
  }
  return out;
}

function normalizeSeed(seed, manifest) {
  const first = manifest.frames[0];
  if (!seed || seed.schema !== "vf50" || seed.sequence_id !== manifest.sequence_id ||
      seed.frame_index !== first.original_frame || seed.image_id !== basename(first.path) ||
      seed.guideline !== manifest.taxonomy.guideline || seed.revision !== manifest.reviewed_seed.revision ||
      seed.review_status !== manifest.reviewed_seed.status || !seed.object_id ||
      seed.width !== first.width || seed.height !== first.height || !Array.isArray(seed.points) || seed.points.length !== 50) {
    throw new Error("Seed identity, mapping, dimensions or VF50 schema is invalid");
  }
  const seen = new Set();
  const points = seed.points.map(point => {
    if (!point || !Number.isInteger(point.semantic_id) || point.semantic_id < 0 || point.semantic_id >= 50 || seen.has(point.semantic_id)) throw new Error("Seed has invalid or duplicate semantic IDs");
    seen.add(point.semantic_id);
    if (!["visible", "occluded", "outside"].includes(point.visibility)) throw new Error("Seed visibility is invalid");
    if (point.visibility === "outside") {
      if (point.x !== null || point.y !== null) throw new Error("Outside seed points must have null coordinates");
      return {semanticId: point.semantic_id, position: null, visibility: "outside", state: "seed"};
    }
    if (![point.x, point.y].every(Number.isFinite) || point.x < 0 || point.y < 0 || point.x >= first.width || point.y >= first.height) throw new Error("Seed coordinates are invalid or outside original image bounds");
    return {semanticId: point.semantic_id, position: {x: point.x, y: point.y}, visibility: point.visibility, state: "seed"};
  }).sort((a,b) => a.semanticId-b.semanticId);
  if (seen.size !== 50) throw new Error("Seed is missing semantic IDs");
  const synthetic = manifest.evidence_class === "synthetic-fixture";
  if (synthetic && (seed.review_status !== "synthetic_fixture" || seed.reviewer || seed.reviewed_at)) throw new Error("Synthetic seed cannot claim human review");
  if (!synthetic && (seed.review_status !== "reviewed" || !seed.reviewer || !seed.reviewed_at || seed.reviewer!==manifest.reviewed_seed.reviewer ||
      (manifest.reviewed_seed.reviewed_at && seed.reviewed_at!==manifest.reviewed_seed.reviewed_at))) throw new Error("Real-data seed requires matching reviewed provenance");
  const frame = {key:{sequenceId:manifest.sequence_id,frameIndex:0,revision:seed.revision},source:"offline",profile:"vf50",width:first.width,height:first.height,algorithm:"human",faces:[{faceId:seed.object_id,points}]};
  return {frame, guideline:manifest.taxonomy.guideline,
    ref:{sequenceId:manifest.sequence_id,originalFrame:first.original_frame,cvatFrame:0,contentHash:""},
    approvedBy:synthetic ? "" : seed.reviewer, approvedAtMs:synthetic ? 0 : Date.parse(seed.reviewed_at)};
}

async function approvedInputs(path, method) {
  const bytes = await readFile(path), approval = JSON.parse(bytes.toString("utf8"));
  if (approval.schema !== "vf046-approved-config-v1" || approval.method !== method ||
      !approval.candidate_id || !approval.algorithm_id || !approval.effective_config ||
      !/^[0-9a-f]{64}$/i.test(approval.config_sha256 ?? "") ||
      !/^[0-9a-f]{40}$/i.test(approval.source_head ?? "") || !approval.runtime_sha256 || !approval.source_sha256) throw new Error("Approved config is incomplete or is not for the requested method");
  for (const hashes of [approval.runtime_sha256,approval.source_sha256]) if (typeof hashes!=="object"||!Object.keys(hashes).length||Object.values(hashes).some(value=>!/^[0-9a-f]{64}$/i.test(value??""))) throw new Error("Approved source/runtime checksums are malformed");
  if (hash(Buffer.from(json(approval.effective_config))) !== approval.config_sha256.toLowerCase()) throw new Error("Approved config checksum mismatch");
  if (!approval.synthetic_only && (!approval.approval_id || !approval.approved_by || !approval.approved_at)) throw new Error("Real-data approved config lacks independent Lead approval metadata");
  if (approval.synthetic_only !== true && approval.synthetic_only !== false) throw new Error("Approved config must declare synthetic_only explicitly");
  return {approval,sha256:hash(bytes)};
}

async function checkInputSnapshot(root, manifest, manifestPath, manifestHash, approvalPath, approvalHash) {
  const frameFiles = [];
  for (const frame of manifest.frames) {
    const path = resolve(root, frame.path), bytes = await readFile(path);
    if (hash(bytes) !== frame.sha256.toLowerCase()) throw new Error(`Input changed after preflight: ${frame.frame_id}`);
    frameFiles.push({path, sha256:frame.sha256.toLowerCase()});
  }
  const seedPath = resolve(root, manifest.reviewed_seed.path), seedBytes = await readFile(seedPath);
  if (hash(seedBytes) !== manifest.reviewed_seed.sha256.toLowerCase()) throw new Error("Seed changed after preflight");
  return [...frameFiles,{path:seedPath,sha256:manifest.reviewed_seed.sha256.toLowerCase()},{path:resolve(manifestPath),sha256:manifestHash},
    {path:resolve(approvalPath),sha256:approvalHash}];
}

async function verifyInputs(snapshot) {
  for (const item of snapshot) if (hash(await readFile(item.path)) !== item.sha256) throw new Error("An input changed during execution");
}

async function execute({manifestPath,batchRoot,approvalPath,outputPath,method,signal,preflightOnly=false,hooks={}}) {
  if (!manifestPath || !batchRoot || !approvalPath || !method || !outputPath) throw new Error("--manifest, --batch-root, --approved-config, --method and --out are required");
  if (!["M0","M1","M2"].includes(method)) throw new Error("--method must be M0, M1, or M2");
  const root = await realpath(batchRoot), approvalData = await approvedInputs(approvalPath,method), approval=approvalData.approval;
  const repo = await realpath(ROOT);
  const output = await validateOutputPath(root,repo,outputPath);
  const capture = hooks.captureProvenance ?? captureProvenance;
  const initialProvenance = await capture(repo);
  const sourceHead = execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim();
  const runtimeSha256 = initialProvenance.runtimeHashes;
  const validated = await validateTrackingManifest({manifestPath,batchRoot:root,outputPath:output.canonicalOut,
    expectedSourceHead:approval.source_head,expectedRuntimeSha256:approval.runtime_sha256,
    expectedConfigSha256:approval.config_sha256,expectedAlgorithmId:approval.algorithm_id,
    expectedMethod:method,expectedCandidateId:approval.candidate_id,signal});
  const manifestBytes = await readFile(manifestPath), manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (approval.source_head !== sourceHead) throw new Error("Approved config source revision differs from the current checkout");
  if (json(initialProvenance.sourceHashes)!==json(approval.source_sha256)) throw new Error("Approved source hashes differ from the current checkout");
  if (approval.synthetic_only !== (manifest.evidence_class === "synthetic-fixture")) throw new Error("Approval evidence class does not authorize this manifest");
  if (json(approval.effective_config) !== json(manifest.algorithm.effective_config)) throw new Error("Manifest effective config differs from independent approved config");
  if (json(runtimeSha256) !== json(approval.runtime_sha256)) throw new Error("Approved config runtime hashes differ from the current compiled runtime");
  if (json(manifest.algorithm.source_sha256)!==json(approval.source_sha256)) throw new Error("Manifest source hashes differ from independent approval");
  const inputSnapshot = await checkInputSnapshot(root,manifest,manifestPath,validated.manifestSha256,approvalPath,approvalData.sha256);
  if (preflightOnly) return {status:"validated",sequenceId:validated.sequenceId,frameCount:validated.frameCount,method,configSha256:validated.configSha256,evidenceClass:validated.evidenceClass};
  await hooks.afterPreflight?.({root,manifest,output:output.canonicalOut});

  const seedBytes = await readFile(resolve(root,manifest.reviewed_seed.path));
  const humanSeed = normalizeSeed(JSON.parse(seedBytes.toString("utf8")),manifest);
  humanSeed.ref.contentHash = await contentHash(humanSeed.frame);
  const signalController = signal;
  const lockPath = join(output.parent,`.${basename(output.canonicalOut)}.vf046-lock`);
  const staging = join(output.parent,`.${basename(output.canonicalOut)}.vf046-stage-${randomUUID()}`);
  let locked = false, staged = false, published = false;
  const cleanup = async () => {
    if (staged) await rm(staging,{recursive:true,force:true});
    if (locked) await rm(lockPath,{recursive:true,force:true});
    if (published) await rm(output.canonicalOut,{recursive:true,force:true});
  };
  try {
    try { await mkdir(lockPath); locked = true; } catch (error) { if (error.code === "EEXIST") throw new Error("Another invocation owns the output lock"); throw error; }
    try { await lstat(output.canonicalOut); throw new Error("Refusing to overwrite existing output"); } catch (error) { if (error.code !== "ENOENT") throw error; }
    await mkdir(staging); staged = true;
    const frameMap = new Map(manifest.frames.map(frame => [frame.frame_index,frame]));
    const options = method === "M0" ? {} : (approval.effective_config.options ?? {});
    const run = await runOpenLoopSequence({frameCount:manifest.frame_count,
      getFramePixels:async index => {
        if (signalController.aborted) throw new DOMException("Manifest run cancelled","AbortError");
        const frame = frameMap.get(index); if (!frame) throw new Error(`No manifest frame ${index}`);
        const path = resolve(root,frame.path), bytes = await readFile(path);
        if (hash(bytes) !== frame.sha256.toLowerCase()) throw new Error(`Input changed after preflight: ${frame.frame_id}`);
        const image = decodePngBounded(bytes,frame.path);
        if (image.width !== frame.width || image.height !== frame.height) throw new Error(`Decoded dimensions differ for ${frame.frame_id}`);
        return {key:{sequenceId:manifest.sequence_id,frameIndex:index,revision:humanSeed.frame.key.revision},sourceFrameIndex:frame.original_frame,
          imageId:frame.frame_id,width:image.width,height:image.height,rgba:image.rgba,
          expectedRgbaSha256:hash(Buffer.from(image.rgba.buffer,image.rgba.byteOffset,image.rgba.byteLength))};
      },humanSeed,reviewStatus:manifest.reviewed_seed.status,method,options,signal:signalController});
    const actualApprovalIdentity = {algorithm_id:run.algorithmVersion,config_sha256:run.configHash,effective_config:run.effectiveConfig};
    if (actualApprovalIdentity.algorithm_id !== approval.algorithm_id || actualApprovalIdentity.config_sha256 !== approval.config_sha256 || json(actualApprovalIdentity.effective_config) !== json(approval.effective_config)) throw new Error("Executed tracker identity differs from approved algorithm/config");
    if (run.predictions.length !== manifest.frame_count-1) throw new Error("Prediction count does not match manifest target frames");
    const predictions = run.predictions.map(prediction => {
      const target = manifest.frames[prediction.frame.key.frameIndex];
      if (!target || target.original_frame !== prediction.frame.faces.length * 0 + prediction.frame.key.frameIndex + manifest.frames[0].original_frame) throw new Error("Prediction original-frame mapping mismatch");
      return {sequence_id:manifest.sequence_id,frame_id:target.frame_id,frame_index:prediction.frame.key.frameIndex,original_frame:target.original_frame,
        face_id:prediction.frame.faces[0].faceId,width:target.width,height:target.height,
        points:prediction.frame.faces[0].points.map(point=>({semantic_id:point.semanticId,x:point.position?.x??null,y:point.position?.y??null,visibility:point.visibility,state:point.state}))};
    });
    const lineage = run.predictions.map(prediction => ({target:prediction.frame.key,target_original_frame:manifest.frames[prediction.frame.key.frameIndex].original_frame,
      source_draft_key:prediction.sourceDraftKey,source_frame_index:prediction.sourceFrameIndex,image_id:prediction.imageId,runtime_ms:prediction.runtimeMs,lineage:prediction.lineage,loss_reasons:prediction.diagnostics}));
    const slots = predictions.flatMap(frame=>frame.points);
    if (slots.length !== (manifest.frame_count-1)*50 || predictions.some(frame=>new Set(frame.points.map(point=>point.semantic_id)).size!==50)) throw new Error("Prediction slot consistency check failed");
    if (slots.some(point=>point.state==="lost"&&(point.x!==null||point.y!==null||point.visibility!=="unknown"))) throw new Error("Lost predictions must retain null coordinates and unknown visibility");
    const summary = {schema:"vf046-manifest-run-summary-v1",status:"complete",evidence_class:manifest.evidence_class,sequence_id:manifest.sequence_id,
      frame_count:manifest.frame_count,target_steps:predictions.length,nominal_slots:slots.length,proposed:slots.filter(point=>point.state==="proposed").length,
      lost:slots.filter(point=>point.state==="lost").length,method,algorithm_id:run.algorithmVersion,config_sha256:run.configHash,output_revision:manifest.output_revision};
    const provenance = initialProvenance;
    const writeArtifact = hooks.writeArtifact ?? writeFile;
    for (const [name,value] of [[`pred_${manifest.sequence_id}_${method}.json`,predictions],[`pred_${manifest.sequence_id}_${method}.lineage.json`,lineage],
      [`run_${manifest.sequence_id}.json`,summary],["freeze.json",{schema:"vf046-manifest-freeze-v1",manifest_sha256:hash(manifestBytes),round_id:manifest.round_id,
        sequence_id:manifest.sequence_id,evidence_class:manifest.evidence_class,original_frame_range:validated.originalFrameRange,seed:{revision:humanSeed.frame.key.revision,
          review_status:manifest.reviewed_seed.status,reviewer:manifest.reviewed_seed.reviewer||null,sha256:manifest.reviewed_seed.sha256},taxonomy:manifest.taxonomy,
        algorithm:{candidate_id:approval.candidate_id,method,algorithm_id:run.algorithmVersion,effective_config:run.effectiveConfig,config_sha256:run.configHash},
        source_head:sourceHead,source_provenance:provenance.sourceHashes,runtime_provenance:provenance.runtimeHashes,approved_config_sha256:approvalData.sha256,input_frames:manifest.frames.map(frame=>({frame_id:frame.frame_id,
          frame_index:frame.frame_index,original_frame:frame.original_frame,sha256:frame.sha256})),summary_file:`run_${manifest.sequence_id}.json`,checksums_file:"checksums.sha256"}]]) {
      if (signalController.aborted) throw new DOMException("Manifest run cancelled","AbortError");
      await writeArtifact(join(staging,name),`${JSON.stringify(value,null,2)}\n`,{flag:"wx"});
    }
    await verifyInputs(inputSnapshot);
    const finalProvenance = await capture(repo);
    if (json(initialProvenance.sourceHashes) !== json(finalProvenance.sourceHashes)) throw new Error("Tracking source changed during execution");
    if (json(initialProvenance.runtimeHashes) !== json(finalProvenance.runtimeHashes)) throw new Error("Tracking runtime changed during execution");
    const files = (await readdir(staging)).sort(), checksums=[];
    for (const name of files) checksums.push(`${hash(await readFile(join(staging,name)))}  ${name}`);
    await writeArtifact(join(staging,"checksums.sha256"),`${checksums.join("\n")}\n`,{flag:"wx"});
    for (const name of files) if (hash(await readFile(join(staging,name))) !== checksums.find(line=>line.endsWith(`  ${name}`)).slice(0,64)) throw new Error(`Staged artifact checksum mismatch: ${name}`);
    await hooks.beforePublish?.({staging,output:output.canonicalOut});
    if (signalController.aborted) throw new DOMException("Manifest run cancelled","AbortError");
    const latestOutput = await validateOutputPath(root,repo,output.canonicalOut);
    if (latestOutput.canonicalOut!==output.canonicalOut || latestOutput.parent!==output.parent) throw new Error("Output destination changed during execution");
    await rename(staging,output.canonicalOut); staged=false; published=true;
    if (signalController.aborted) throw new DOMException("Manifest run cancelled","AbortError");
    const publishedChecks=(await readFile(join(output.canonicalOut,"checksums.sha256"),"utf8")).trim().split(/\r?\n/);
    for(const line of publishedChecks){const [expected,name]=line.split(/\s+/,2);if(hash(await readFile(join(output.canonicalOut,name)))!==expected)throw new Error(`Published freeze checksum mismatch: ${name}`);}
    const publishedFreeze=JSON.parse(await readFile(join(output.canonicalOut,"freeze.json"),"utf8"));
    if(publishedFreeze.manifest_sha256!==validated.manifestSha256||publishedFreeze.sequence_id!==manifest.sequence_id||publishedFreeze.evidence_class!==manifest.evidence_class)throw new Error("Published freeze identity check failed");
    published=false;
    return {...summary,output:output.canonicalOut,checksum_file:join(output.canonicalOut,"checksums.sha256")};
  } finally { await cleanup(); }
}

async function main() {
  const args=argsOf(process.argv.slice(2));
  if(args.help){console.log("node research/tracking/run-manifest-tracking.mjs --manifest PATH --batch-root PATH --approved-config PATH --method M0|M1|M2 --out PATH [--preflight-only] [--abort-after-ms N]");return;}
  if(!Number.isFinite(Number(args["abort-after-ms"]??0))||Number(args["abort-after-ms"]??0)<0) throw new Error("--abort-after-ms must be non-negative");
  const controller=new AbortController(), onSigint=()=>controller.abort(); process.once("SIGINT",onSigint);
  const timer=args["abort-after-ms"]===undefined?null:setTimeout(()=>controller.abort(),Number(args["abort-after-ms"]));
  try { console.log(JSON.stringify(await execute({manifestPath:args.manifest,batchRoot:args["batch-root"],approvalPath:args["approved-config"],
      outputPath:args.out,method:args.method,signal:controller.signal,preflightOnly:args.preflightOnly}))); }
  finally { if(timer)clearTimeout(timer); process.removeListener("SIGINT",onSigint); }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) main().catch(error=>{console.error(JSON.stringify({status:error.name==="AbortError"?"cancelled":"failed",error:error.message}));process.exitCode=error.name==="AbortError"?130:1;});

export {execute as executeManifestRun, normalizeSeed};
