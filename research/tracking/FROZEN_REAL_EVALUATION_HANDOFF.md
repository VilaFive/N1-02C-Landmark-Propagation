# Frozen M0/M1/M2 evaluation handoff for S01–S05

## Status update — 2026-12-09

R02 execution has completed under Lead approval. Detailed reports and prediction freezes remain private; no upload/recipient has been designated, the evaluator has not received the package, and Lead acceptance is pending. Publication permission for R02 aggregates is not confirmed, so this repository does not publish per-sequence/method results, coverage, runtime, or checksums. Gold was not opened, the locked evaluation split was not tuned, defaults were not changed, and no run was repeated. See `VF046_R02_REAL_DATA_REPORT.md` for the publication boundary; the full report is held in the private handoff area.

## Status and purpose

This is an execution plan for a future authorized real-data evaluation. It does not contain real images, seeds, gold, or an approval file. Q6 synthetic acceptance already exercised M0/M1/M2 on synthetic sequences named S01–S05 (15 freezes, 89,250 nominal slots); that acceptance is runner evidence, not real-data evaluation. Real execution remains `BLOCKED_DATA_HANDOFF` until the Lead supplies a reviewed-seed package and an independently approved config for the exact source checkout.

Do not use this plan to access gold, tune S03/S04/S05, run DMD, or place Adaptive Reference V2 in the real-data runner. No run is authorized by this document.

## Frozen baseline identity

- Methods: M0 copy, M1 pyramidal LK, M2 pyramidal LK with forward-backward validation and the existing ambiguity rejection.
- Source: use the exact branch HEAD frozen by the Lead at approval time; record its 40-character SHA in all three approved-config files and all 15 method-specific manifests. Do not use a moving branch name as source identity.
- Effective config: obtain directly from the existing M0/M1/M2 tracker factory at that source checkout; record canonical JSON and SHA-256. Keep M1/M2 default flags and values unchanged. No V2, affine normalization, damping, motion-prior, or other research options.
- Independent approval: one approved-config file per method, schema `vf046-approved-config-v1`, `synthetic_only: false`, with the Lead's approval ID, identity and timestamp. Each file must bind method, baseline candidate ID, algorithm ID, effective-config hash, source HEAD, tracked source hashes, and compiled runtime hashes. Approval metadata must be real and supplied by the Lead; do not synthesize it.
- Input identity: each of the 15 S01–S05 × M0/M1/M2 manifests must bind the authorized source package, original-frame mapping, dimensions, frame hashes, VF50-BP1 taxonomy, reviewed seed revision/hash and reviewer, sequence/frame range, method/config identity, and a unique new output revision.
- Evaluator separation: the tracking operator receives only the authorized `04_tracking` package. Gold stays with the independent evaluator in the restricted evaluation role. Freeze predictions before any approved aggregate evaluation handoff.

## Readiness checks before execution

The Lead and evaluator must confirm, for all five sequences:

1. Source license/permission and per-account ACL for the exact local batch; mapping and original-frame range; every input image and seed checksum.
2. Reviewed seed provenance (reviewer, status, revision, image, taxonomy), correct 50 semantic IDs, original pixel coordinates, and lost/null/unknown rules.
3. M0/M1/M2 source, runtime and effective-config hashes match the independent approved-config files and manifests.
4. Fifteen distinct method-specific manifests, fifteen approved method/sequence pairs, fifteen new output paths, and no pre-existing freeze path. The three manifests for each sequence must retain the same authorized frame inputs and reviewed-seed identity. Never overwrite a prior output.
5. The evaluator confirms the locked metric definitions, eligible denominators, normalizer, aggregation, and reporting plan before predictions are created. Do not revise a gate after seeing results.

If any check fails, stop before tracking and report the exact missing handoff item. Do not infer mapping or approval from historical S01/S02 files.

## Method-specific manifests and execution commands (PowerShell, after approval)

Set paths to the authorized local package. `approved-M0.json`, `approved-M1.json`, and `approved-M2.json` must be actual independently approved files from the handoff. The preparation command creates method-specific manifests from each sequence's input manifest and these approved configs; it never creates approval files or alters frame/seed identity.

```powershell
$batchRoot = 'D:\AUTHORIZED\04_tracking\R02'
$revision = 'R02-VF046-frozen-r01'
$configRoot = 'D:\AUTHORIZED\00_protocol\approved-config'

# Each sequence's manifest.json binds only its authorized frame inputs and reviewed seed.
# This creates manifest-M0.json / manifest-M1.json / manifest-M2.json in each S01–S05 folder.
# It copies the same frame and seed identities and binds each to its independently approved method config.
node research/tracking/prepare-method-manifests.mjs `
  --batch-root $batchRoot `
  --config-root $configRoot
if ($LASTEXITCODE -ne 0) { throw 'Manifest preparation failed; do not run tracking.' }

# Preflight all 15 method/sequence pairs first. Each output is under that sequence's allowed output/ child.
foreach ($sequence in @('S01', 'S02', 'S03', 'S04', 'S05')) {
  foreach ($method in @('M0', 'M1', 'M2')) {
    $sequenceRoot = Join-Path $batchRoot $sequence
    $manifest = Join-Path $sequenceRoot "manifest-$method.json"
    $approved = Join-Path $configRoot "approved-$method.json"
    $out = Join-Path $sequenceRoot "output\$revision\$method"
    New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

    node research/tracking/run-manifest-tracking.mjs `
      --manifest $manifest `
      --batch-root $sequenceRoot `
      --approved-config $approved `
      --method $method `
      --out $out `
      --preflight-only
    if ($LASTEXITCODE -ne 0) { throw "Preflight stopped at $sequence / $method; preserve inputs and resolve handoff." }
  }
}

# Execute only after every preflight succeeds.
foreach ($sequence in @('S01', 'S02', 'S03', 'S04', 'S05')) {
  foreach ($method in @('M0', 'M1', 'M2')) {
    $sequenceRoot = Join-Path $batchRoot $sequence
    $manifest = Join-Path $sequenceRoot "manifest-$method.json"
    $approved = Join-Path $configRoot "approved-$method.json"
    $out = Join-Path $sequenceRoot "output\$revision\$method"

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

The preparation utility refuses to overwrite any of the 15 method manifests. For each sequence, all three files preserve the same frame mapping/hashes and reviewed-seed path/revision/hash; only the approved algorithm identity and unique output revision differ. The runner checks the requested method, algorithm, candidate and config identity against the separate approved-config file. Outputs must be in the selected sequence root's `output/` directory; the runner rejects sibling output roots. Preflight validates each package/config/output path without tracking or publishing. Once execution begins, do not rerun a completed pair into the same output path. A failed invocation needs a separately reviewed disposition and a fresh revision path.

## Freeze inventory and evaluation handoff

Expected result: 15 freeze directories, one per S01–S05 × M0/M1/M2. Each freeze must preserve manifest/config/source/runtime hashes, input frame hashes, seed identity/revision, predictions, lineage, summary and `checksums.sha256`. Keep null/unknown lost values. Before evaluator handoff, verify each freeze checksum against its manifest and record the exact output path, source HEAD, config identity, completion status, and any failure. Transfer only the authorized prediction freeze and permitted aggregate metadata; do not copy gold into the tracking folder.

## Existing evidence and limitations

The current archived Q6 acceptance is synthetic and checksum-verified. M1/M2 exact prediction parity against the legacy path was checked on identical synthetic S01 pixels and seed. It does not establish real-data compatibility, accuracy, generalization, or annotation time. Real execution becomes ready only after the Lead and independent evaluator complete the handoff checks above.
