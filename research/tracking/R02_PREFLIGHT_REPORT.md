# R02 preflight

Status: BLOCKED_DATA_HANDOFF. No R02 tracking execution was performed.

A separate synthetic-only manifest preflight prototype and S03 validation suite are now present in `manifest-preflight.mjs` and `manifest-preflight.test.mjs`. They do not make an R02 package available, do not produce a tracking freeze, and do not relax S01/S02 compatibility validation.

The tracking handoff was inspected only within the authorized 04_tracking area. At inspection, the reviewed-seed input location was empty and the required complete R02 package was not available. The runner's recognized S01/S02 frame mapping is historical and cannot be assumed to describe R02. No frame mapping, reviewed seed, ACL/license, or checksum was fabricated. No gold/evaluation path was accessed.

Before any run, Lead must provide an authorized source package with complete index and mapping, dimensions and image checksums, reviewed seed identity/revision and VF50-BP1 taxonomy, ACL/license terms, a locked algorithm/config, and a new non-overwriting output revision. The evaluator retains gold access. Until then only synthetic work is eligible.
