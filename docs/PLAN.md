# N1-02C — five workstreams (21 relative days)

Read PRODUCT_SPEC, VF50_GUIDELINE and TRACKING_RESEARCH as applicable; five members, two main engineering streams and three data/validation streams. Each owns a research question and labels/reviews authorized video. Do not force all five to code. Member numbers are confirmed role preferences; actual handles and active tasks need assignment. No personal background/availability details in Git beyond workload protocol.

## Immediate milestone — evening 03/12/2026
Follow BUILD_PHASE.md and DATA_PROTOCOL.md for first tasks and 10-clip target (start 1–2, 1 seed + 4 gold per clip). 2/3/3/1/1 clip allocation supersedes older example for this milestone only. Member 3 owns acquisition and dispatch; member 2 gold/taxonomy, member 4 copy/LK/model comparison, Lead adapter/UI, member 5 flexible QC. No mandatory 200-video dataset, no waiting for full data. Pilot separate from sampled NME. Report actual results/blocked metrics; no claim of live integration from mock. Existing 21-day plan continues after milestone. VF-043, VF-060, VF-063 merged; PR30 merged VF-048 checkpoint 1 (INTEGRATION.md); further integration only when assigned to Codex, Claude read-only review unless separately assigned. Other roles still need confirmed handle/assignment. S01/S02 dev; no more downloads now; restricted Drive plan in DATA_HANDOFF.
 
## Assignment roster (Lead-owned)
| Member | Role | Confirmed GitHub handle | Active VF task | Assigned branch / issue | Proposed first task |
|---|---|---|---|---|---|
| 1 | lead | PHai237 | VF-048 checkpoint 1 completed | PR #30 merged | VF-048 next checkpoint after review |
| 2 | geometry | unassigned | — | — | VF-044 |
| 3 | hardcases | unassigned | — | — | VF-045 |
| 4 | tracking | unassigned | — | — | VF-046 |
| 5 | benchmark | unassigned | — | — | VF-047 |

Canonical cards in docs/roles/<role>.md. No write permission until Lead confirms task/branch. Match handle case-insensitively, conflict means read-only. Branch format role/VF-NNN-short-title. No previous-topic assignment remains active. Do not request MSSV. Identity CI/main protection still pending; roster not a security boundary.

| Member | Days 1–7 | Days 8–14 | Days 15–21 |
|---|---|---|---|
| 1 Lead | VF-043 auto job/adapter + VF-060 minimal V UI/mock + separate VF-063 compiled branch publishing | VF-048 browser worker integration, authorized apply/reseed/logging | VF-053 integrated regression, pilot, release |
| 2 Geometry | VF-044 verify VF50 job applicability, per-ID mapping/gold | VF-049 geometry consistency cases, reviewed rule evidence | VF-054 audit frozen geometry, limitations |
| 3 Hard cases | VF-045 taxonomy, label grayscale/IR, low/high light and occlusion clips | VF-050 analyze first loss/recovery and dev failures | VF-055 frozen hard-case audit/report |
| 4 Tracking | VF-046 LK vs model-only browser candidates, optional Python prototype | VF-051 drift/loss/recovery and dev comparison | VF-056 frozen algorithm audit/regression |
| 5 Benchmark | VF-047 metric protocol and small independent QC batches | VF-052 check gold/metric/timing dry run | VF-057 independent pilot audit and aggregate results |

## All members label/review
1: ordinary motion/speech/expression, tool usability. 2: turn/bow/raise head and geometry; 3: glasses, occlusion, hand/object; 4: blur, rapid motion, grayscale/IR, extreme lighting; 5: mixed held-out QC batches. Case focus is not exclusive. Labels are independent of tracker; no self-review as final gold. Tentative allocation for discussion: 5/8/6/5/3 short clips respectively, 10 manually labeled frames each as an initial planning scenario only. Start with one timed sample per person, agree actual length/stride/count with team. No artificial equal workload or quota. Test clips isolated by source sequence/subject if available. Benchmark pilot annotators cannot see corresponding gold. All real files outside Git in authorized storage.

## Asynchronous work and handoff
Member 5 receives small self-contained batches with clip ID, task type, expected artifact, review criteria and status. Other four can continue dev on independently reviewed dev clips, never wait for benchmark signoff to build; if member 5 unavailable, Lead arranges another independent reviewer and records who/when, no fabricated pass. Member 5 reviews queued batches when available. Actual final held-out/pilot claims require completed independent QC, not merely queued work. Member 2 and 3 may label and report without writing code; approved local labels and review sheets outside Git; only sanitized protocol, synthetic fixtures and non-sensitive aggregate evidence in owned paths. Use issues/PR for progress, no raw images/identities. Member 2 owns semantic/geometry rules, member 3 taxonomy/visibility failure analysis; shared dev clip IDs and cross-review, avoid duplicate labels unless planned for agreement.

## Gates
Day ~7: each role independent deliverable; adapter authorization evidence/blocker, mock overlay, copy baseline and data protocol. Day ~14: freeze seed protocol, tracker/config, tool SHA, metric normalizer/tolerance, split and review instructions. Days 15–21: held-out audit, manual/assisted pilot when ready. No tuning on held-out, critical fix requires fresh independent validation. Actual sample counts, coverage, timing and blockers reported. Relative days, not daily attendance; new task needs Lead approval.

## Git workflow
One writer per task/worktree; read other modules, no cross-role edits without Lead approval. Own role path allowlist in .github/scope.json. Shared contracts/dependencies by Lead with affected owners. Targeted tests then applicable full CI, layout/scope and human review. Small PRs, no direct main, force push or auto-merge. Record task/checkpoint, actual evidence, known limits, next in issue/PR. Label-only tasks can hand off approved external files and non-sensitive aggregate notes without commits. No real video/labels in Git.

## Lead parallel lanes (Codex + Claude)
Historical lanes completed and merged PR25/24. Keep scopes for history; do not reopen or run both agents on shared integration files. Both assist member 1, not extra team roles.
| Agent | Task / branch | Exclusive write paths |
|---|---|---|
| Codex | VF-043 / lead/VF-043-cvat-adapter | extension/src/adapter/, extension/tests/adapter.test.mjs, extension/tests/adapter/, research/lead-adapter/ |
| Claude | VF-060 / lead/VF-060-overlay-ui | extension/src/ui/, extension/tests/ui/, research/lead-ui/ |
Codex verifies exact CVAT version/permissions and builds fail-closed adapter on approved local/mock. Claude builds V/panel/passive proposal overlay from mock/shared adapter contract; no CVAT DOM access or QC dashboard. Read UI_SPEC.md and PRODUCT_SPEC. Separate worktrees, one writer each. Shared integration checkpoint 1 completed by Codex in VF-048; exact scope and acceptance in INTEGRATION.md. Claude may review read-only if requested. Scope CI rejects cross-lane files for VF-043/060. No live permissions by default.

VF-063 complete: PR26 merged, main CI pass and extension-build source SHA verified. No edits to source in generated branch. Do not edit CI in VF-043 or VF-060. VF-048 checkpoint 1 shell/adapter/viewport/permission/contract; tracking batch pipeline/recompute/apply later after tracker and permission. No algorithm work in Lead lane. Quang reference repo is member 4's prior work according to Lead; GitHub handle-to-role assignment remains pending explicit roster confirmation. Do not infer authorization from ownership of reference repo.

## Kickoff 02/12 — parallel work, not labeling-only
M2/M3 each annotate 4 independent gold frames as first batch, then immediately pursue own research/fixtures within VF-044/VF-045 and scope (see role cards). M2 geometry criteria/synthetic valid vs invalid shape and semantic IDs; M3 data acquisition/dispatch, taxonomy, independent hard-case criteria/fixtures. No waiting for tracker; geometry module VF-049 and failure/recovery analysis VF-050 require subsequent assignment. M4 copy/LK/FB check first; MediaPipe/hybrid optional, no training requirement; owns algorithm/recovery, not adapter/UI. M5 async QC and metric protocol, no dev gate; Lead backup reviewer independent. Agent follows START_HERE section 6 and private Drive link supplied by Lead; no folder link in Git, no data/credentials in repo, no automatic grants or uploads. All assignments still require verified handle and approved task/branch; first batch is not entire 21-day workload.

## Research roadmap (02/12 update)
METHODOLOGY.md is the proposed mathematical and experimental roadmap: method M0 Copy → M1 LK → M2 FB → M3 geometry → M4 adaptive quality/recovery, optional MP comparator. These are method IDs, not member numbers; no requirement to implement every candidate. Role-specific independent deliverables in §§4–7, acceptance includes formula/assumptions, synthetic or authorized experiment, configuration, negative cases, and measured evidence. TV2 owns geometry checker after VF-049 assignment; TV3 owns data, quality probes and failure policy (not runtime recovery); TV4 owns tracking and composes approved modules; TV5 small async metric/QC batches, independent backup. Lead integrates only evidence-backed methods. No change to roster, branch scopes or next-task approval. Codex/Claude follow §8 and exclusive writer rules.
