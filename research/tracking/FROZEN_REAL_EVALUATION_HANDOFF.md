# Frozen M0/M1/M2 evaluation handoff for S01–S05

## Status and purpose

This is an execution plan for a future authorized real-data evaluation. It does not contain real images, seeds, gold, or an approval file. Q6 synthetic acceptance already exercised M0/M1/M2 on synthetic sequences named S01–S05 (15 freezes, 89,250 nominal slots); that acceptance is runner evidence, not real-data evaluation. Real execution remains `BLOCKED_DATA_HANDOFF` until the Lead supplies a reviewed-seed package and an independently approved config for the exact source checkout.

Do not use this plan to access gold, tune S03/S04/S05, run DMD, or place Adaptive Reference V2 in the real-data runner. No run is authorized by this document.

## Frozen baseline identity

- Methods: M0 copy, M1 pyramidal LK, M2 pyramidal LK with forward-backward validation and the existing ambiguity rejection.
- Source: use the exact branch HEAD frozen by the Lead at approval time; record its 40-character SHA in all three approved-config files and each sequence manifest. Do not use a moving branch name as source identity.
- Effective config: obtain directly from the existing M0/M1/M2 tracker factory at that source checkout; record canonical JSON and SHA-256. Keep M1/M2 default flags and values unchanged. No V2, affine normalization, damping, motion-prior, or other research options.
- Independent approval: one approved-config file per method, schema `vf046-approved-config-v1`, `synthetic_only: false`, with the Lead's approval ID, identity and timestamp. Each file must bind method, baseline candidate ID, algorithm ID, effective-config hash, source HEAD, tracked source hashes, and compiled runtime hashes. Approval metadata must be real and supplied by the Lead; do not synthesize it.
- Input identity: each S01–S05 manifest must bind the authorized source package, original-frame mapping, dimensions, frame hashes, VF50-BP1 taxonomy, reviewed seed revision/hash and reviewer, sequence/frame range, method/config identity, and a unique new output revision.
- Evaluator separation: the tracking operator receives only the authorized `04_tracking` package. Gold stays with the independent evaluator in the restricted evaluation role. Freeze predictions before any approved aggregate evaluation handoff.

## Readiness checks before execution

The Lead and evaluator must confirm, for all five sequences:

1. Source license/permission and per-account ACL for the exact local batch; mapping and original-frame range; every input image and seed checksum.
2. Reviewed seed provenance (reviewer, status, revision, image, taxonomy), correct 50 semantic IDs, original pixel coordinates, and lost/null/unknown rules.
3. M0/M1/M2 source, runtime and effective-config hashes match the independent approved-config files and manifests.
4. Five distinct manifests, fifteen approved method/sequence pairs, fifteen new output paths, and no pre-existing freeze path. Never overwrite a prior output.
5. The evaluator confirms the locked metric definitions, eligible denominators, normalizer, aggregation, and reporting plan before predictions are created. Do not revise a gate after seeing results.

If any check fails, stop before tracking and report the exact missing handoff item. Do not infer mapping or approval from historical S01/S02 files.

## Execution commands (PowerShell, after approval)

Set paths to the authorized local package. `approved-M0.json`, `approved-M1.json`, and `approved-M2.json` must be actual independently approved files from the handoff. This loop performs the 15 intended invocations only; it does not create approval files or manifests.

```powershell
$batchRoot = 'D:\AUTHORIZED\04_tracking\R02'
$outputRoot = 'D:\AUTHORIZED\04_tracking\output\R02-VF046-frozen-r01'
$configRoot = 'D:\AUTHORIZED\00_protocol\approved-config'

foreach ($sequence in @('S01', 'S02', 'S03', 'S04', 'S05')) {
  foreach ($method in @('M0', 'M1', 'M2')) {
    $sequenceRoot = Join-Path $batchRoot $sequence
    $manifest = Join-Path $sequenceRoot 'manifest.json'
    $approved = Join-Path $configRoot "approved-$method.json"
    $out = Join-Path (Join-Path $outputRoot $sequence) $method

    node research/tracking/run-manifest-tracking.mjs `
      --manifest $manifest `
      --batch-root $sequenceRoot `
      --approved-config $approved `
      --method $method `
      --out $out
    if ($LASTEXITCODE -ne 0) { throw "Stopped at $sequence / $method; preserve prior freezes and investigate." }
  }
}
```

The runner enforces source/config/input identity, no-overwrite, staging, cancellation, provenance, and output checksums. Run `--preflight-only` for each intended method/output pair first; it validates the package and does not track or publish. Once execution begins, do not rerun a completed pair into the same output path. A failed invocation needs a separately reviewed disposition and a fresh revision path.

## Freeze inventory and evaluation handoff

Expected result: 15 freeze directories, one per S01–S05 × M0/M1/M2. Each freeze must preserve manifest/config/source/runtime hashes, input frame hashes, seed identity/revision, predictions, lineage, summary and `checksums.sha256`. Keep null/unknown lost values. Before evaluator handoff, verify each freeze checksum against its manifest and record the exact output path, source HEAD, config identity, completion status, and any failure. Transfer only the authorized prediction freeze and permitted aggregate metadata; do not copy gold into the tracking folder.

## Existing evidence and limitations

The current archived Q6 acceptance is synthetic and checksum-verified. M1/M2 exact prediction parity against the legacy path was checked on identical synthetic S01 pixels and seed. It does not establish real-data compatibility, accuracy, generalization, or annotation time. Real execution becomes ready only after the Lead and independent evaluator complete the handoff checks above.
