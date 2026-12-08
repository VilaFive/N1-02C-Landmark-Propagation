# Q6 manifest-driven runner status

## Inventory and blocker

The permitted tracking handoff currently has no reviewed-seed R02 package. The private top-level inventory recorded during this task showed reviewed_seed empty. No data outside 04_tracking was opened, and no DMD rerun was performed. R02 execution status is BLOCKED_DATA_HANDOFF pending a complete Lead handoff: source permission/ACL and license, sequence/index, original-frame mapping, dimensions/order/checksums, reviewed seed identity/revision, guideline/taxonomy, locked config and new output revision.

## Existing implementation

`run-dmd-offline.mjs` is a hardened private-batch runner for historical S01/S02, with explicit batch root and sequence flags, frame mapping/checksum validation, VF50 identity checks, seed review validation, config/runtime provenance, path containment, output no-overwrite, cancellation, exclusive locking and atomic publish. Its expected sequence names, frame counts and original starts remain hard-coded to S01/S02. It does not yet implement a general reviewed manifest interface for R02 or arbitrary frame ranges.

## Proposed versioned manifest

An authorized extension should require: schema/version; round and sequence IDs; allowed source identity; frame count and original-frame mapping; ordered unique frame IDs; dimensions and encoding; per-image checksums; reviewed seed identity/revision/hash; guideline/taxonomy revision; algorithm/candidate identity; effective config and config hash; source/runtime revision; and output revision. Validation should canonicalize paths under the authorized batch root and reject symlink/junction escape, forbidden role folders, missing/duplicate frames, bad dimensions/checksums, wrong taxonomy, changed source/config and existing output. It should preserve cancellation, exclusive lock, atomic publish and no-overwrite behavior.

No synthetic manifest is represented as a human-reviewed seed. The current runner remains unchanged in this branch. The generalized manifest validator, arbitrary-sequence execution path and new compatibility/malformed-input test matrix remain outstanding; they require a separately reviewed implementation rather than a claim of completion.
