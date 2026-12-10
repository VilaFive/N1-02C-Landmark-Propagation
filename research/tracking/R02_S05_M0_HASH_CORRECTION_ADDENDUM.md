# R02 S05/M0 hash correction addendum

**Date:** 2026-12-09  
**Purpose:** Correct the S05/M0 freeze checksum recorded in handoff reporting. This addendum records the supplied verification evidence and does not modify any frozen artifact.

## Correct checksum

The correct SHA-256 for `S05/M0/checksums.sha256` is:

```text
96acddf0daba2ae226cc9f1a7c969b79373dd9e2e60a5b38a546b12afa11e2f4
```

Quang reports that he ran PowerShell `Get-FileHash` on the machine containing the R02 artifact and that this value matches `freeze_checksum_sha256` in `R02_FREEZE_INVENTORY.csv` exactly. This supersedes the discrepant S05/M0 checksum previously transcribed in handoff reporting. The discrepant value is intentionally not repeated here.

## Evidence boundary

The S05/M0 run summary supplied by Quang is: 119 target frames, 5,950 nominal slots, 5,950 proposed, 0 lost, 100.0000% proposal coverage, runtime 0.008924 seconds, status `PASS`. The associated manifest SHA-256 supplied is:

```text
e5ee77300749171be1f3e1f58171ba10bd3dfdc3a57a91abce54b0d74ddaae30
```

Quang performed the direct file-hash verification. Codex did not access the artifact, rerun tracking, or independently recompute either hash; Codex recorded the evidence as provided and checked the repository documentation for consistency. This is not an accuracy evaluation: no gold was read and no NME/PCK result is asserted.

## Preservation and pending decisions

This documentation correction does not alter the 15 prediction freezes, ZIP, manifest, configuration, seed, or any other frozen artifact. It does not authorize upload or public release of private data. The Lead still needs to confirm the S05 provenance classification against the R02 manifest and the `pilot-overlap` label in handoff reporting, and designate the authorized upload folder. The prediction ZIP remains private and has not been uploaded or transferred to an evaluator.
