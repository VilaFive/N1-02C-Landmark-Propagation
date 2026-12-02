# Member 3 — Hard Cases & Tracking Failure Analysis

Assignment: Lead-owned roster in PLAN.md or approved issue. Proposed tasks VF-045 → VF-050 → VF-055. Initial branch `hardcases/VF-045-case-taxonomy` only after confirmed assignment. Scope: research/hardcases/, benchmark/hardcases/; sanitized taxonomy/fixtures only, no actual clips. Check .github/scope.json.

Read VF50_GUIDELINE.md and TRACKING_RESEARCH.md case matrix. Grayscale is not proof of IR. Distinguish actual clipping/texture loss, unknown visibility and tracking failure.

## Research question
Điều kiện nào làm tracking mất tin cậy và làm sao nhận ra?

## Labeling contribution
Occlusion, sunglasses, hand/object, profile/crouch, grayscale appearance/confirmed IR, underexposed, overexposed/backlight, noise and blur; independently label difficult clips and visibility, cross-review with member 2. No real labels/images in Git. Benchmark coordinates independent QC; report actual time and case coverage.

## 21-day checkpoints
| Days | Task | Work and deliverable |
|---|---|---|
| 1–2 | VF-045 | Define taxonomy and criteria for hard conditions, label uncertainty and multi-label categories. |
| 3–4 | VF-045 | Find permitted clips, record source/clip/stride and classify conditions; coordinate with geometry to avoid accidental duplication. |
| 5–7 | VF-045 | Manually label difficult clips; flag uncertain and Outside/Occluded per guideline; cross-review. |
| 8–10 | VF-050 | Inspect dev tracker output, log first loss, duration, recovery and likely cause with evidence. |
| 11–14 | VF-050 | Re-test improved dev tracker using same seed/conditions; report failure changes and counterexamples. |
| 15–17 | VF-055 | Audit frozen held-out hard cases under Benchmark protocol; provide categories not hidden gold to developers. |
| 18–21 | VF-055 | Deliver taxonomy, case coverage, evidence and remaining limitations; demonstrate one reproducible failure. |

## Acceptance
Clear category definitions, clip identity/split, verified visibility, first loss/recovery frame or unresolved, actual counts and failure criteria, before/after same conditions; no fabricated loss labels.

## Fallback
No tracker: classify/label authorized clips, build failure checklist and reviewed visibility examples. No authorized clips: synthetic case metadata only, report access blocker. No mandatory coding. Stay within assigned scope; next VF task needs approval.

## Handoff
One issue/PR per assigned task; record checkpoint, actual evidence/test or approved artifact reference, unresolved cases and next. Data-only work may remain outside Git, use sanitized status. Explain input/output, research question and one real or clearly synthetic example. Lean/Guided per START_HERE. No claim that an unreviewed batch passed.

## Immediate Build Phase 03/12
Read BUILD_PHASE.md, DATA_PROTOCOL.md and DATA_HANDOFF.md. First batch 02/12: four independently annotated target frames (2 S01 + 2 S02) from M3 Drive folder if authorized. Classify remaining eight candidates using existing inventory; find extra hard cases only if missing, no immediate further downloads. Return labels separately and cross-review member 2. Actual counts/limits, no mandatory quota. Follow assigned branch/scope; handle/task still needs Lead confirmation.

## Kickoff thực thi VF-045 — không chỉ gán bốn ảnh
Input riêng: `03_gold_m3` (link Restricted Lead gửi), S01 gốc 3990/4019, S02 780/809. Đọc README/mapping/taxonomy/status, kiểm 4 PNG, gán Shape 7 skeleton/50 ID, export CVAT XML vào output được phép, ghi ambiguity và cross-review M2. Không cần đợi tracker.
Tiếp quản acquisition/dispatch: xin Lead inventory local của 10 candidate clips qua kênh được phép (không đòi toàn bộ archive, không đọc gold M2 nếu chưa được chỉ định reviewer). Phân loại actual conditions và unknown, provenance/source session/stride, dev vs held-out; không gọi 10 clip đã có đủ điều kiện. S01/S02 cùng session chỉ dev; archive thứ tư mới xuất hiện chưa kiểm tra, không tự download thêm. Chuẩn bị bảng điều kiện và tiêu chí lỗi độc lập: blur (Variance of Laplacian, nếu phù hợp), brightness/contrast, head-turn/profile, occlusion, lost/unknown, first loss/duration/recovery. Thử synthetic hoặc clip được phép, nêu giới hạn/ngưỡng chỉ là giả thuyết; grayscale không phải IR, blur/brightness không chứng minh visibility. Có thể làm script phân loại/fixture trong research/hardcases hoặc benchmark/hardcases; không triển khai recovery/tracker/UI. Sau khi có dev prediction, VF-050 ghi first loss/duration/recovery, đề xuất stop/reseed/robustness cho M4, so sánh trước/sau cùng input. Bàn giao 03/12: 4 annotation + review status, inventory/case matrix trong phạm vi data có quyền, tiêu chí lỗi và ví dụ synthetic/authorized; nếu thiếu inventory ghi blocker, vẫn làm taxonomy/fixtures. M4 không nhận gold, chỉ failure evidence đã được evaluator cho phép.

## Research implementation reference
Read METHODOLOGY §§2,5,6,7. VF-045: 4 independent gold + inventory/split/case matrix + ROI quality probe (brightness, contrast, clipping, Laplacian variance) and synthetic blur/exposure fixtures; explain assumptions/false positives, no claims of IR/occlusion from proxies. VF-050 after assignment: dev loss/recovery logs and controlled proposed preprocessing/stop/reseed policy, evidence on same sequence. TV4 implements M4 recovery, not TV3. VF-055 frozen audit. Deliver reproducible criteria/experiment with counts and limitations; do not wait for tracker, change runtime or disclose hidden gold.

Required study: ALGORITHM_THEORY §§7–10 (R8/R9). Explain quality proxy limitations, controlled preprocessing tests, first-loss/recovery metrics; distinguish taxonomy from tracker implementation.
