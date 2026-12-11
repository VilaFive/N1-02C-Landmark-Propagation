# Bàn giao Tracking cuối — 11/12/2026

**Demo Day:** 13/12/2026
**Branch:** `tracking/VF-046-optical-flow`
**Trạng thái:** bàn giao research/evidence **GO**; geometry recovery tích hợp **NO_GO**; Phase 3 **NOT_RUN**; M2 mặc định giữ nguyên.

## 1. Kết quả Tracking và R02

M0–M2 tiếp tục giữ vai trò baseline/candidate hiện tại. Checkpoint 11/12 cho biết R02 evaluator đã chạy trên 60 gold, exit 0, final preflight PASS theo báo cáo Hạ/Claude. Đây là execution complete và scoring reported; Hạ nghiệm thu độc lập còn pending. Aggregate dưới đây được chép từ checkpoint hiện hành, không phải artifact private mình tự kiểm.

| Method | Split | Coverage | NME | Common NME | PCK@5 | Pixel mean / median / P95 |
|---|---|---:|---:|---:|---:|---|
| M0 | Dev S01+S02 | 1.000 | 0.187 | 0.186 | 0.108 | 17.9 / 12.0 / 53.0 px |
| M1 | Dev S01+S02 | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 px |
| M2 | Dev S01+S02 | 0.978 | 0.051 | 0.051 | 0.681 | 4.9 / 3.2 / 15.7 px |
| M0 | Locked eval S03 | 1.000 | N/A | N/A | 0.524 | 10.6 / 4.7 / 31.6 px |
| M1 | Locked eval S03 | 0.967 | N/A | N/A | 0.729 | 4.1 / 3.0 / 10.9 px |
| M2 | Locked eval S03 | 0.931 | N/A | N/A | 0.729 | 4.0 / 3.0 / 10.6 px |

NME là tỷ lệ. S03 NME/common NME N/A vì normalizer không hợp lệ. Coverage là coverage trên gold eligible, khác proposal coverage; PCK dùng điểm visible, lost là fail. S03 có 782 điểm common support và M1/M2 sai số được báo cáo bằng nhau (3.99/2.95/10.56 px mean/median/P95). M2 bỏ thêm 30 gold-occluded; không có bằng chứng M2 chính xác hơn M1. Hạ cần kiểm output/split/checksum/metric độc lập. Quyền publication ngoài aggregate được Lead cho phép cần xác nhận riêng. Không đọc gold, rerun R02, hay sửa freeze.

## 2. ID 7

Checkpoint báo cáo ID7 giữa cung lông mày phải, Visible ở bước 0→1; forward LK level 0 `low-texture-or-singular-gradient`; minimum eigenvalue `4.600462e-6` dưới `1e-5`; coarse margin `0.002709198` trên `1e-5`; backward chưa chạy, FB N/A. Source xác nhận LK tính structure-tensor eigenvalue và dừng trước iteration nếu dưới ngưỡng; coarse pass không thay điều kiện này; forward fail giải thích backward/FB N/A.

Con số chẩn đoán cụ thể vẫn chỉ là báo cáo checkpoint vì chưa có artifact gốc đúng ACL/lineage. Fixture synthetic cho thấy cửa sổ 21×21 yếu một hướng có eigenvalue tương đương và bị từ chối; 31×31 tăng eigenvalue trên fixture đó; hạ threshold chỉ cho phép solve số học. Không kết luận occlusion/drift/identity mismatch, không tune trên ID7 gold và không hạ ngưỡng production. Root-cause xác minh ảnh S01: **BLOCKED**.

## 3. Phase 2 negative results

Hậu kiểm metric chỉ đọc frozen case rows, protocol `VF046-P2-SYNTH-20261211-01`, source SHA-256 `78b1e66d5a99847b1eade7e30d59c89d63a6e45f84b430a89cd17a6fde543791`. Tiêu chuẩn: TP = eligible proposal sai số ≤5 px; FN = eligible không TP; FP-negative = proposal trên negative; TN = negative abstain; eligible proposal >5 px được tách thành recovery sai vị trí.

| Candidate | Split | N (eligible + negative) | TP | FN | FP-negative | TN | Sai vị trí trong eligible | False recovery tổng |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| G3 post-hoc | Dev | 200 (138+62) | 114 | 24 | 62 | 0 | 15 | 77 |
| G3 post-hoc | Holdout | 100 (69+31) | 54 | 15 | 31 | 0 | 10 | 41 |
| P2-GLOBAL-R1 | Dev | 200 (138+62) | 91 | 47 | 38 | 24 | 8 | 46 |
| P2-GLOBAL-R1 | Holdout | 100 (69+31) | 43 | 26 | 18 | 13 | 6 | 24 |

G3 nhận toàn bộ negative vì chỉ dùng hình học/consensus anchors; không gate occlusion, out-of-bounds, identity ambiguity hoặc pixel evidence. Các anchor của generator vẫn có thể đồng thuận dù nhãn case yêu cầu abstain. G3 được thêm sau khi xem kết quả đầu, nên là comparator post-hoc. “24 false recoveries” của P2-GLOBAL-R1 holdout không phải 24 sai vị trí: gồm 18 negative false accepts và 6 wrong-location trên eligible. Đây là synthetic rates, không ước lượng rủi ro DMD. Không tune lại 100 holdout đã mở; kết quả không phải kiểm thử độc lập cho candidate sửa mới.

## 4. Geometry Recovery và Phase 3

Prototype research-only thêm explicit spatial conditioning/spread, regularized local affine, consensus loại outlier, degeneracy/reflection checks, leave-one-anchor-out stability, extrapolation uncertainty và image evidence. Fixture cover anchors tập trung/thẳng hàng, outlier, phản chiếu sai, image match thiếu/mơ hồ và candidate ngoài ảnh. Thiếu ảnh evidence thì abstain. Mọi kết quả chỉ là proposal yêu cầu người review; không tích hợp M2, auto-recover, auto-Apply hoặc auto-reseed.

Phase 3 **không chạy**: Tasks 1–4 cần audit metric, fixture, report và test; không còn ngân sách đủ để đăng ký protocol mới + tối đa hai vòng dev có gate. Không mở holdout mới. Quyết định: giữ M2 mặc định; research candidate recovery `NO_GO` cho tích hợp hiện tại.

## 5. Pilot và Demo Day

Pilot hiện chưa đo. Theo checkpoint, chờ seed cùng bản QC; cùng 31 frame local 0–30; Manual task 3/job 3 trước Assisted task 4/job 4; giữ extension 0.10.2 ở cả hai lượt. Hạ QC độc lập seed và hai kết quả cuối. Lead cấp quyền read/apply chỉ đúng account/job/purpose/range cho Assisted task 4 target 1–30; Manual không Apply. Kiểm hash/canonical equality của seed import và 1–30 target trống trước khi bắt đầu. Log thời gian thao tác, chờ tool, điểm cần sửa/bổ sung, reseed và chất lượng QC; không dùng thời gian runtime tracker làm thời gian thao tác. Không dựng pilot giả. Protocol pilot có sẵn là draft 5–10 frames; checkpoint hiện hành mô tả 31 frames, vì vậy Lead/Hạ cần chốt revision của tài liệu hiện hành trước pilot; không tạo protocol cạnh tranh.

### Nội dung bảo vệ Mentor

1. M0 là baseline copy; M1 là LK; M2 thêm forward-backward/ambiguity gate. Coverage và accuracy khác nhau.
2. M2 có thể mất điểm do LK conditioning hoặc validation gate; lost/null an toàn hơn tọa độ tự bịa.
3. ID7: nêu đúng checkpoint report, source mechanism, fixture, và giới hạn xác minh độc lập.
4. Geometry Recovery chưa tích hợp vì candidate synthetic vẫn false-accept negative cases; không có bằng chứng ảnh DMD đủ để tự phục hồi.
5. False recovery nguy hiểm vì một điểm sai nhưng hợp lệ hình thức có thể truyền lineage và làm sai các frame sau.
6. Native Apply chỉ có khi permission gate đúng; người dùng xác nhận, native annotation thắng, không tự Save.
7. Hiệu quả giảm thao tác chỉ được chứng minh bằng pilot cùng task/frame/seed, thời gian người dùng, correction log và QC độc lập.
8. Giới hạn: n nhỏ, cùng session, chưa mentor-confirmed, pilot chưa đo, không có claim speedup/accuracy ngoài số liệu được báo cáo. Future Work: diagnostics được cấp phép, pixel-rendered geometry, protocol/evaluator độc lập.

**GO cho handoff báo cáo/demo với trạng thái thật.** Không claim nghiệm thu R02, lợi thế accuracy M2, giảm thời gian pilot, hay tích hợp geometry recovery.

## 6. Việc còn lại

- **Hạ:** nghiệm thu R02 độc lập; kiểm split, metric, checksum và QC seed/pilot.
- **Lead:** xác nhận quyền publication; grant Apply đúng mục đích; khóa protocol/phiên bản pilot; chốt claims và slide/video/demo.
- **Dương:** setup pilot hai job/31 frame theo checkpoint; không ghi số trước khi chạy/QC.
- **Tracking:** chờ diagnostic ID7 gốc được cấp ACL nếu cần xác minh nguyên nhân; không sửa M2/freeze.
- **Lead:** quyết định cách chuyển branch đang phân kỳ sau review. Branch hiện 70 ahead/17 behind `origin/main`; đề xuất tạo branch/worktree sạch từ main rồi cherry-pick/copy đúng các file được duyệt sau khi Lead chọn cách xử lý. Giữ nhánh hiện tại nguyên vẹn; không rebase/reset/merge, commit hay push trong lượt này.

## 7. Tái lập và kiểm tra

Các lệnh chỉ dùng fixture/source công khai trong repo; không chạy R02:

```powershell
node --test packages/qc-core/tests/tracking/tracker.test.mjs
node --test research/tracking/geometry-recovery.test.mjs
node --test research/tracking/id7-diagnostic-fixture.test.mjs
node --test research/tracking/phase2-recovery.test.mjs
node --test research/tracking/p3-synthetic-metrics.test.mjs
node research/tracking/audit-phase2-confusion.mjs
node --check research/tracking/geometry-recovery.mjs
node --check research/tracking/phase2-recovery.mjs
node --check research/tracking/phase2-metrics.mjs
node --check research/tracking/run-geometry-recovery-synthetic.mjs
node --check research/tracking/run-phase2-synthetic.mjs
git diff --check
python scripts/check_scope.py --layout
```

`audit-phase2-confusion.mjs` đọc frozen JSON; nếu addendum đã có, script so byte-for-byte và dừng nếu kết quả khác, không ghi đè. `run-phase2-synthetic.mjs` và geometry runner không cần để tái lập báo cáo này; muốn tạo experiment mới phải có output/protocol mới.

Kết quả cuối: tracking regression **43/43 PASS**; geometry recovery **11/11 PASS**; ID7 fixture **2/2 PASS**; Phase 2 recovery/metric audit **7/7 PASS**; synthetic metric validation **6/6 PASS** — tổng **69/69 tests PASS**. `node --check` trên source/test/runner modules PASS; confusion audit khớp frozen input SHA; `git diff --check` PASS; whitespace scan cả untracked files PASS; `python scripts/check_scope.py --layout` trả `Layout OK: Git index`. Đây đều là test/code fixture, không phải test DMD.

## 8. Diff và quyền

Thay đổi handoff gồm đúng 21 file dưới `research/tracking/`: readiness/evidence/report, Phase 2 metric audit, conditioned affine và synthetic tests, handoff/template. Không sửa production tracker, extension, M3/M4, gold, R02 freeze, dependency hay settings/CI trong commit này. Commit/push chỉ chứa 21 file đó; nhánh lịch sử vẫn phân kỳ 70 commit ahead / 17 behind `origin/main`, vì vậy Draft PR cần Lead kiểm toàn bộ branch diff trước mọi quyết định merge.
