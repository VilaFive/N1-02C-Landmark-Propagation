# VilaFive — N1-02C agent entrypoint

Propagate facial landmarks from human seed frame through DMD video; annotator corrects deviations. Measure NME, points corrected/frame, time/sequence. Local authorized workflow first; no live CVAT without permission. Copy baseline and single-frame scaffold only; real tracking/video/pilot pending.

## First contact
Follow docs/START_HERE.md. Resolve GitHub handle against Lead-approved PLAN roster/issue, read full own role card, brief in Vietnamese. Unassigned: available roles and preference only, read-only. Do not list tools or other implementation.

## Work
Read START_HERE, AGENT_POLICY, own role card and relevant PLAN/DESIGN/CONTRACTS; check git status, branch, log and .github/scope.json. State task, checkpoint, allowed paths and tests. Lean by default, Guided optional. One writer/worktree. No other-role edits, shared interface changes, direct main push, force push or auto-merge.
All five label/review as feasible; members 2/3/5 may contribute using approved annotation tools and local batch templates, no mandatory coding. Member 5's independent QC is asynchronous, not a development gate.

## Privacy, quality, context
Use only permitted videos/labels; no school data, weights, credentials, raw guideline or generated results in Git or external services. No Online export/import/mutation or private hooks without authorization. Preserve semantic IDs, sequence/frame identity, original coordinates, seed and original prediction. Tracking status is not human visibility. Never fabricate missing coordinates, metric results or tracking success.
Targeted reads and tests, no repo-wide scan or auto-install. Optional tooling per AGENT_TOOLING. CHAT_HANDOFF Lead only. No new root paths, nested clones, duplicate agent prompts or cache. 
Before PR inspect diff, run applicable tests, stage intended files and run `python scripts/check_scope.py --layout`; after commit run `python scripts/check_scope.py --base origin/main --head HEAD --branch <branch>`. Actual evidence, limitations and next checkpoint in PR/issue; human review required.
