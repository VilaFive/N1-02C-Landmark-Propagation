# VilaFive — N1-02C agent entrypoint

Propagate facial landmarks from human seed frame through DMD video; annotator corrects deviations. Measure NME, points corrected/frame, time/sequence. CVAT-first extension; no standalone web, job transfer or mandatory server. No live CVAT without explicit permission. Copy baseline and mock popup only; real adapter/tracking/overlay/pilot pending.

## Required product context
Read docs/PRODUCT_SPEC.md at startup/resume (current product decisions, N1-02C official requirement, no QC dashboard). For any landmark/adapter/tracking/metrics task read docs/VF50_GUIDELINE.md in full. Tracking/mapping/preprocessing: also docs/TRACKING_RESEARCH.md. These are the canonical technical requirements; resolve conflicts with Lead, do not follow obsolete chat or older UI. Do not copy original school guideline/images or third-party code/weights without permission.

For current Build Phase milestone (03/12/2026), read docs/BUILD_PHASE.md and docs/DATA_PROTOCOL.md for assigned first deliverables, input/output, data and benchmark. S01/S02 approved dev; actual data under ignored data/ local only. No more downloads now. VF-043/VF-060 approved Lead lanes; UI read docs/UI_SPEC.md and use mock, no new framework or fake active controls. Do not wait for all clips; synthetic/approved local fixtures first. No data downloads/annotation uploads without permission.

## First contact
Follow docs/START_HERE.md. Resolve GitHub handle against Lead-approved PLAN roster/issue, read full own role card, brief in Vietnamese. Unassigned: available roles and preference only, read-only. Do not list tools or other implementation.

## Work
Read START_HERE, AGENT_POLICY, own role card and relevant PLAN/DESIGN/CONTRACTS; check git status, branch, log and .github/scope.json. State task, checkpoint, allowed paths and tests. Lean by default, Guided optional. One writer/worktree. Lead lanes VF-043 adapter and VF-060 overlay have exclusive paths per PLAN; no shared-file edits by lane agents. No other-role edits, shared interface changes, direct main push, force push or auto-merge.
Human-reviewed labels are authoritative; batch proposals remain unreviewed. All five label/review as feasible; members 2/3/5 may contribute using approved annotation tools and local batch templates, no mandatory coding. Member 5's independent QC is asynchronous, not a development gate.

## Privacy, quality, context
Browser-local tracking; Python research/benchmark only. Use only permitted videos/labels; no school data, weights, credentials, raw guideline or generated results in Git or external services. No Online export/import/mutation or private hooks without authorization. Preserve semantic IDs, sequence/frame identity, original coordinates, seed and original prediction. Tracking status is not human visibility. Never fabricate missing coordinates, metric results or tracking success.
Targeted reads and tests, no repo-wide scan or auto-install. Optional tooling per AGENT_TOOLING. CHAT_HANDOFF Lead only. No new root paths, nested clones, duplicate agent prompts or cache. 
Before PR inspect diff, run applicable tests, stage intended files and run `python scripts/check_scope.py --layout`; after commit run `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. Actual evidence, limitations and next checkpoint in PR/issue; human review required.
