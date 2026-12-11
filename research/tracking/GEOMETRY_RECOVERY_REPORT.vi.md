# Prototype phục hồi hình học — VF-046

**Ngày chạy:** 11/12/2026 · **Experiment:** `VF046-GREC-SYNTH-20261211-01`
**Trạng thái:** `SYNTHETIC_ONLY`, `RESEARCH_ONLY`; không tích hợp vào M2/extension.

## Mục tiêu và ranh giới

G1–G3 tạo `RECOVERY_PROPOSAL` riêng cho slot M2 `lost + null`. Kết quả M2 luôn được giữ trong trường `baseline`; slot M2 hợp lệ trả `BASELINE_VALID`, không bị biến đổi. Prototype không sửa native annotation, visibility, seed, anchor hoặc contract chung. Proposal không thể làm lineage cho frame tiếp theo. Nhãn semantic neighbor được truyền vào từ topology VF50-BP1 đã được phê duyệt; module không tự dựng cạnh bằng khoảng cách pixel.

Điểm ID 7 thuộc đường lông mày phải người: BP1 xác định ID 5 là đầu trong, ID 9 là đuôi ngoài, nên 6–8 là các điểm cùng đường giữa hai đầu đó. Chỉ quan hệ cùng skeleton chưa đủ để khẳng định neighbor hữu ích ở mỗi frame. Cần topology/eligibility do người phụ trách guideline xác nhận trước khi dùng DMD.

## Thuật toán và guard

| Candidate | Phương pháp | Giới hạn |
|---|---|---|
| G1 | Tính độ dịch chuyển của từng semantic neighbor giữa anchor và frame đích. Gộp riêng dx/dy bằng weighted median; trọng số là reliability chia cho khoảng cách tới target tại anchor. | Rẻ, chống một vài giá trị lệch; không mô hình hóa xoay/scale, và median theo trục có thể tạo vector không đại diện cho chuyển động cục bộ. |
| G2 | Weighted Procrustes 2D dạng similarity: tâm trọng số, hệ số cosine/sine đóng dạng, translation, uniform scale, residual. | Không affine/shear; từ chối spread gần zero, scale ngoài `[0.65, 1.5]`, residual median trên 4 px. |
| G3 | Duyệt xác định các cặp neighbor làm hypothesis similarity (tối đa 64); chọn tập có nhiều inlier trong 3 px, tie-break bằng median residual; fit lại trên inlier. | Không random seed; chi phí bị chặn bởi số neighbor nhỏ; không đảm bảo chống được đa số neighbor sai hoặc face switch đồng thuận. |

Tất cả candidate từ chối stale seed hash/generation, mismatch sequence/face/frame lineage, anchor cũ hơn 30 frame, ID không nằm trong danh sách neighbor, thiếu neighbor, fit suy biến, scale bất thường, residual quá ngưỡng và tọa độ ra ngoài ảnh. Ngưỡng 30 frame là cấu hình thử nghiệm, chưa được Lead chốt. Reliability/confidence là heuristic chưa calibration.

### Image evidence và IoU

`assessImageEvidence` tìm NCC trên patch tại anchor trong vùng tìm kiếm quanh tâm geometry ở ảnh đích. ROI A là patch quanh geometry proposal; ROI B quanh đỉnh NCC. IoU chỉ so hai ROI này và không được dùng như xác nhận độc lập vì vị trí B tìm trong cửa sổ quanh A. NCC thấp, uniqueness margin thấp/đối sánh lặp, texture phẳng hoặc patch thiếu pixel dẫn tới `HUMAN_REVIEW_REQUIRED`/`INSUFFICIENT_EVIDENCE`. Bản hiện tại chỉ trả tín hiệu review; chưa ghép image gate để tự accept/từ chối G1–G3.

Focused fixture xác nhận IoU identical = 1, disjoint = 0, overlap nửa chiều rộng = 1/3; zero-area/malformed trả `null`. Một patch chuyển dịch tổng hợp được match đúng; patch phẳng bị từ chối; hai bản sao ảnh giống nhau được phân loại ambiguous. Chưa đo ablation geometry-only so với image/NCC/IoU trên chuỗi, chưa chứng minh IoU thêm thông tin.

## Protocol và kết quả

Runner: [run-geometry-recovery-synthetic.mjs](run-geometry-recovery-synthetic.mjs). Fixture/config/threshold cố định trong source trước run; seed `461211`; target đúng nếu sai số Euclidean ≤2 px. Có 7 target eligible trong dev (dịch chuyển, xoay, scale, similarity, một/hai outlier) và 4 target trong synthetic holdout; case thiếu neighbor là negative control, không tính là target đúng. Holdout không được dùng để chọn cấu hình. Accuracy là `NOT_MEASURED` trên DMD; các số sau chỉ là kết quả synthetic nhỏ.

| Candidate | Dev precision | Dev recall / coverage | False accepted | Mean / p95 / max error accepted | Holdout precision | Holdout recall / coverage | Median / p95 geometry runtime* |
|---|---:|---:|---:|---:|---:|---:|---:|
| G1 | 3/3 = 100% | 3/7 = 42.9% | 0/3 | 0.499 / 1.497 / 1.497 px | 1/1 = 100% | 1/4 = 25% | 0.0045 / 0.0072 ms/case |
| G2 | 5/5 = 100% | 5/7 = 71.4% | 0/5 | ~0 / ~0 / ~0 px | 2/2 = 100% | 2/4 = 50% | 0.0045 / 0.0074 ms/case |
| G3 | 7/7 = 100% | 7/7 = 100% | 0/7 | ~0 / ~0 / ~0 px | 4/4 = 100% | 4/4 = 100% | 0.0142 / 0.0186 ms/case |

`*` Node v22.17.1, 20 batch samples × 800 candidate calls/sample trên cùng tiến trình, dev case nhỏ, geometry-only; mean lần lượt 0.0050/0.0051/0.0152 ms/case. Không gồm đọc ảnh, LK/M2, NCC, memory, browser, CVAT hoặc startup; các số microbenchmark này dao động theo host/tải và không dự báo runtime sản phẩm. Peak RAM `NOT_MEASURED`.

PCK@2/5/10 tính trên **toàn bộ eligible targets**, rejected được tính là không có prediction. Ba ngưỡng cho ra cùng coverage trong fixture này: dev G1 3/7 (42.9%), G2 5/7 (71.4%), G3 7/7 (100%); synthetic holdout lần lượt 1/4 (25%), 2/4 (50%), 4/4 (100%). P95/max error là trên proposal accepted, nên phải đọc kèm coverage; không quy rejected thành chính xác.

Trên fixture đã dựng này, G3 có coverage cao hơn khi neighbor outlier tăng, nhưng fixture được tạo từ chính mô hình similarity nên kết quả gần như chính xác theo công thức là kỳ vọng toán học, không phải bằng chứng tổng quát. G3 chưa được chọn làm phương pháp tốt nhất cho DMD; trạng thái `PENDING_INDEPENDENT_EVALUATION`. Cả G1–G3 đều không tạo false accept trong 11 target synthetic được đánh giá, với mẫu số nhỏ; không thể suy ra tỷ lệ rủi ro thật.

## ID 7 — chẩn đoán thực

**`BLOCKED` cho kết luận nguyên nhân thực tế.** Workspace hiện không có artifact S01 diagnostics được xác minh ACL/lineage theo prompt; không mở gold, S04, R02 hoặc dữ liệu ngoài thư mục được giao. Vì vậy không báo frame đầu tiên lost, carried loss, low texture, eigenvalue, FB error hay nguyên nhân ảnh. JSON diagnostic tổng hợp không thay cho S01.

Để hoàn tất phân tích ID 7 cần artifact dev S01 được cấp riêng, gồm manifest/revision, seed lineage và mỗi bước kề frame: state/lost reason, LK forward/backward position & status, FB error, minimum eigenvalue/structure tensor hoặc patch variance, coarse-search ambiguity/uniqueness, frame/image kích thước, neighbor IDs/state/reliability và geometry residual. Giữ riêng các nhãn: `tracker-insufficient-evidence`, `occluded` chỉ khi có nhãn người được duyệt, `outside` chỉ theo vị trí/nhãn ảnh, `seed-unavailable`, `algorithm-loss` và `geometry-estimated`. Proposal hình học không phải quan sát thị giác.

## Tái lập

```powershell
node --test research/tracking/geometry-recovery.test.mjs
node research/tracking/run-geometry-recovery-synthetic.mjs research/tracking/geometry-recovery-synthetic-results-20261211.json
```

Runner từ chối ghi đè output. Checkpoint lưu tại [geometry-recovery-synthetic-results-20261211.json](geometry-recovery-synthetic-results-20261211.json), SHA-256 `FF172432D26B960B1EAFCA2E8ACB70BF0D60E337FBC48C34F462408560F55DCC`. Source tree dựa trên HEAD `d22eb6110a41ca4cac9853e124a94adfe7ce731b` với thay đổi research chưa commit; module hash `8A1728803A0AD52DFBF5F0FF2E365827F2913304C26DCCD2FF862D6136AFAAAB`, test hash `A1AE35510A47BB2FB7AC044645A8D636EF03B38344F8E9B7CB2D0821106F6834`, runner hash `127A550F8CCB30BB0DAD8C25AA19796423A256245AA7A712B3366DAA8239CFFF`. Regression focused: **11/11 PASS**, Node v22.17.1. Chỉ fixture synthetic; không chạy lại R02 hay benchmark lịch sử.

## Việc cần trước bước tiếp theo

- Lead xác nhận topology neighbor, stale-anchor window, cấu hình/residual budget và quyền artifact dev S01.
- Bổ sung fixture non-rigid/face-switch/neighbor-consensus-wrong và image distractor; không đổi threshold sau khi xem locked holdout.
- Chỉ thử affine G4 nếu G1–G3 có protocol/fixture chứng minh nhu cầu.
- Image/IoU cần ablation đăng ký trước; giữ ở review signal đến khi có bằng chứng độc lập.
- Không tích hợp, không ghi nhãn tự động, không đổi default M2, không update anchor.

---

## Phase 2 — benchmark procedural độc lập, 11/12/2026

Protocol đăng ký trước ở [PHASE2_RECOVERY_PROTOCOL_20261211.md](PHASE2_RECOVERY_PROTOCOL_20261211.md); candidate và seed holdout được khóa trước lượt chạy. Kết quả đầy đủ theo từng case: [phase2-synthetic-results-20261211.json](phase2-synthetic-results-20261211.json). Reproduction: `node --test research/tracking/phase2-recovery.test.mjs` rồi `node research/tracking/run-phase2-synthetic.mjs`.

### Candidate và cơ chế an toàn

`phase2-recovery.mjs` thêm global robust similarity (`P2-GLOBAL-R1`), semantic-group local displacement (`P2-LOCAL-R1`), global-local blend (`P2-GLOBAL-LOCAL-R1`) và deterministic topology-group graph (`P2-GRAPH-R1`). Tất cả chỉ phát review proposal hoặc abstain; không nhận/ghi native annotation, không đổi M2, visibility, seed, Save hay Reseed. Confidence và uncertainty là heuristic, không được calibration. Guard gồm anchor visible/trusted, support, residual, uncertainty, bounds, texture/correlation/ambiguity scalars, temporal/FB consistency và candidate disagreement.

Đây chưa phải toàn bộ thiết kế Global-Local yêu cầu: R1 chưa có local affine fit, explicit spatial-spread/condition-number threshold hay leave-one-anchor-out stability test. Global-local blend dùng local robust median translation; graph R1 cho kết quả giống local R1 và bị dừng. Không có feature ablation. Các phần này phải vào candidate revision mới với protocol/holdout seed riêng; không chỉnh R1 rồi coi holdout đã mở là đánh giá độc lập.

Runner so sánh G3 hiện hữu và bốn candidate mới trên cùng case, với 200 dev (138 target eligible, 62 negative), 100 locked holdout (69 eligible, 31 negative), cùng một chuỗi stress 120 frame có acceleration, reversal, occlusion/reappearance và drift (synthetic max drift `78.538 px`). Generator tạo tọa độ/anchor/nhãn procedural; texture, correlation và ambiguity hiện là scalar fixture fields, không phải pixel-rendered face benchmark. Vì vậy đây là `VERIFIED_SYNTHETIC` ở mức code/runner output, chưa xác nhận năng lực ảnh thực. Không có face-size normalizer được duyệt nên NME `N/A`.

| Candidate | Dev PCK@2 / PCK@5 | Dev precision / recall | Dev false recoveries | Holdout PCK@2 / PCK@5 | Holdout precision / recall | Holdout false recoveries |
|---|---:|---:|---:|---:|---:|---:|
| G3 (existing) | 55.8% / 82.6% | 59.7% / 82.6% | 77 (62 negative accepted) | 58.0% / 78.3% | 56.8% / 78.3% | 41 (31 negative accepted) |
| P2-GLOBAL-R1 | 39.9% / 65.9% | 66.4% / 65.9% | 46 | 36.2% / 62.3% | 64.2% / 62.3% | 24 |
| P2-LOCAL-R1 | 1.4% / 12.3% | 43.6% / 12.3% | 22 | 1.4% / 13.0% | 50.0% / 13.0% | 9 |
| P2-GLOBAL-LOCAL-R1 | 31.2% / 56.5% | 62.9% / 56.5% | 46 | 31.9% / 53.6% | 60.7% / 53.6% | 24 |
| P2-GRAPH-R1 | 1.4% / 12.3% | 43.6% / 12.3% | 22 | 1.4% / 13.0% | 50.0% / 13.0% | 9 |

Precision denominator is all accepted proposals; recall and PCK denominator is all eligible targets. False recovery is any proposal on a negative case or with error >5 px. Abstention among eligible cases: dev G3 6.5%, global 28.3%, local/graph 79.7%, global-local 37.7%; holdout respectively 7.2%, 29.0%, 78.3%, 37.7%. No method is selected: G3 has strongest recall but accepts every negative case; global has the best new-candidate precision on holdout but still false-recovers 24 cases and misses 26 eligible targets. These synthetic rates are not DMD risk estimates.

The local and graph variants produce identical predictions in this implementation, so the graph experiment did not establish added value and is dropped from further work unless the method is redesigned on dev with a new frozen experiment. Global-local did not improve on global. No threshold was changed after holdout. This is a negative/limited result, not a candidate for product integration.

Runtime on Node `v22.17.1`, warm same-process 40-case dev sample: all four new candidates combined median `0.190 ms/candidate-case`, p95 `0.216 ms/candidate-case`; geometry only, with no image processing or browser/CVAT overhead. Peak memory `NOT_MEASURED`. G3 runtime was not included. The JSON includes descriptive risk-coverage and precision-recall points ranked by heuristic uncertainty/residual, with a clear warning that the ranking is uncalibrated; do not treat the curves as calibrated risk. Feature ablations were not run, so no feature is claimed to distinguish correct from incorrect recovery.

**Post-hoc comparison note:** the preregistered Phase 2 candidate list contained the four new candidates, but did not list legacy G3 as a comparator. G3 was subsequently scored on the same frozen generated cases after the first result view, solely to satisfy the requested descriptive comparison. No candidate or threshold was changed. Treat G3 rows as exploratory, not as a preregistered independent comparison; a confirmatory G3 comparison requires a new frozen run.

Failure analyzer now handles all requested named failure stages plus `ok`/unknown, survival, first loss, carried loss, per-ID counts and opportunity count; its current benchmark output is a small synthetic diagnostic example, not an S01 diagnosis. S01 ID 7 remains `BLOCKED_DATA_OR_APPROVAL` pending a permitted diagnostic artifact with lineage/ACL. No real-data access, R02 rerun, gold access, or M2 default change occurred.

Current regression/prototype suites: tracking **43/43**, geometry **11/11**, ID7 fixture **2/2**, Phase 2 **7/7**, and metric validation **6/6**; combined **69/69 PASS**. `node --check`, `git diff --check`, whitespace scan and `python scripts/check_scope.py --layout` passed. The 21-file commit is limited to `research/tracking/`; production/backend/extension files are not included. The branch remains 70 commits ahead and 17 behind `origin/main`; review the full branch comparison before merge.

## Audit bổ sung 11/12 — phase 2 và ID 7

File summary Phase 2 trước đó dùng `falseRecoveries = accepted - correct`, nên chưa phân biệt eligible recovery sai vị trí với false accept trên negative case. Hậu kiểm chỉ đọc frozen case rows, dùng định nghĩa: eligible proposal có Euclidean error ≤5 px là TP; eligible proposal >5 px là false recovery sai vị trí; mọi proposal trên negative/ineligible case là false accept; abstain lần lượt là FN/TN. Source frozen SHA-256 `78b1e66d5a99847b1eade7e30d59c89d63a6e45f84b430a89cd17a6fde543791`; [ma trận đầy đủ](phase2-confusion-matrix-audit-20261211.json).

| Candidate | Split N (eligible + negative) | TP | FN | FP negative | TN | Eligible sai vị trí | False recoveries tổng |
|---|---:|---:|---:|---:|---:|---:|---:|
| G3 post-hoc | Dev 200 (138+62) | 114 | 24 | 62 | 0 | 15 | 77 |
| G3 post-hoc | Holdout 100 (69+31) | 54 | 15 | 31 | 0 | 10 | 41 |
| P2-GLOBAL-R1 | Dev 200 (138+62) | 91 | 47 | 38 | 24 | 8 | 46 |
| P2-GLOBAL-R1 | Holdout 100 (69+31) | 43 | 26 | 18 | 13 | 6 | 24 |

Vì vậy 24 false recoveries của P2-GLOBAL-R1 trên holdout gồm 18 false accept trong 31 negative cases và 6 proposal sai vị trí trong 69 eligible cases. G3 nhận 31/31 negative holdout gồm các nhãn partial/full occlusion, out-of-bounds, identity ambiguity. Bộ G3 chỉ kiểm consensus hình học/residual, không dùng image evidence hoặc trạng thái negative; caller truyền sẵn face identity và G3 không tự phát hiện identity mismatch. Generator vẫn cho các anchor đồng thuận trên một số negative labels, nên G3 không có lý do hình học để abstain. Đây là false-accept failure. G3 được thêm sau lần đầu xem kết quả, nên là comparator post-hoc, không phải so sánh preregister. Không chạy lại candidate, không tune/reopen holdout.

## Audit ID 7 và implementation

Checkpoint 11/12 báo cáo: ID7 giữa lông mày phải, bước 0→1 Visible, LK thuận level 0 `low-texture-or-singular-gradient`, min eigenvalue `4.600462e-6 < 1e-5`, coarse margin `0.002709198 > 1e-5`, backward chưa chạy, FB N/A. Giá trị chẩn đoán là **reported, not independently verified**; artifact gốc S01 có ACL/lineage chưa được cung cấp. Root-cause xác minh độc lập vẫn BLOCKED.

Source `image.ts` tính min eigenvalue của structure tensor trên gradient ảnh xám `[0,1]`; nếu dưới `minEigenvalue`, LK từ chối trước iteration. `pairwise.ts` chạy coarse search trước LK thuận, nhưng coarse margin chỉ chọn khởi tạo, không thay thế điều kiện gradient. Forward fail thì backward không chạy, vì vậy FB N/A phù hợp với code path. Implementation xác nhận cơ chế được báo cáo, không xác nhận các số đo từ ảnh S01.

Fixture [id7-diagnostic-fixture.test.mjs](id7-diagnostic-fixture.test.mjs) dựng ảnh 512×384 có vùng gradient yếu một hướng trên nền texture đặc trưng: coarse search thực tế pass tại level 3 với margin khoảng `0.00018935 > 1e-5`, sau đó LK từ chối tại level 0 với min eigenvalue `4.6001e-6` trên cửa sổ 21×21. Đây là reproduction synthetic, không cố tái tạo margin S01 `0.002709198`. Trên weak-patch fixture riêng, cửa sổ 31×31 tăng eigenvalue qua ngưỡng. Hạ threshold thành `4e-6` làm patch đủ điều kiện số học nhưng không thêm texture/thông tin hay chứng minh tọa độ đúng. Không đổi ngưỡng hoặc cửa sổ production.

Gradient yếu một hướng tạo conditioning kém và vị trí ít xác định theo hướng đó. Thiếu ảnh/diagnostic gốc nên không thể kết luận occlusion, drift, sai identity hoặc texture thật. Anchor geometry hữu ích chỉ khi cùng mặt, semantic ID đúng, đủ số độc lập và trải rộng không suy biến; dữ liệu hiện có không đủ để kiểm những điều kiện đó cho ID7.

## Conditioned affine research prototype

`proposeConditionedAffineRecovery` là nhánh nghiên cứu độc lập: ít nhất sáu anchor; explicit spatial spread/condition number; affine local có ridge regularization; consensus loại outlier; determinant/reflection guard; leave-one-anchor-out stability; extrapolation ratio và uncertainty heuristic; kiểm candidate trong ảnh; image evidence NCC + uniqueness margin, với bất đồng hình học thì abstain. Candidate ngoài ảnh, anchor tập trung/thẳng hàng, thiếu evidence hoặc match mơ hồ đều từ chối. Proposal được trả vẫn có `humanReviewRequired=true`, `autoApply=false`.

Tests gồm anchor tập trung, thẳng hàng, outlier, phản chiếu, candidate ngoài ảnh và evidence thiếu/mơ hồ; thêm positive translated-pixel fixture. Threshold là research fixture, confidence chưa calibration. Chưa có pixel-rendered benchmark đại diện DMD, không đo NME/peak memory/browser runtime và không dùng làm candidate tích hợp.

### Audit taxonomy của fixture Phase 2

| Yếu tố | Được fixture hiện có thể hiện | Giới hạn |
|---|---|---|
| Anchor contamination/outlier | Một anchor synthetic bị dịch mạnh và gán reliability thấp ở một số họ eye-motion/repeated-pattern | Không mô phỏng nhãn semantic/face bị tráo thực; không kiểm ACL/anchor QC thật |
| Non-rigid | Biến dạng cục bộ synthetic ở vùng target; xuất hiện trong nhiều wrong-location cases | Quy luật procedural; không có biến dạng ảnh/video thực |
| Occlusion | Negative labels partial/full occlusion; global chấp nhận 5/6 partial và 0/6 full trong holdout; G3 chấp nhận toàn bộ | Label generator, không phải kiểm tra pixel nhìn thấy/che khuất |
| Ambiguous texture | Scalar `localTexture`, `patchCorrelation`, `peakMargin` khiến P2 gate abstain ở một số ca; G3 không dùng các trường này | Không render ảnh; không chứng minh NCC/texture phân biệt đúng trên mặt |
| Numerical degeneracy | Có abstain khi thiếu anchors; geometry tests mới thêm fixture thẳng hàng/tập trung | Phase 2 anchor ring không có kiểm định degeneracy rộng |
| Extrapolation | `distanceFromTrustedAnchors` được ghi như feature; affine research test thêm extrapolation ratio gate | Phase 2 generator không có protocol riêng đo sai số theo khoảng extrapolation |
| Identity mismatch | Negative identity-ambiguity; G3/P2 caller vẫn truyền face identity cố định và không tự phát hiện nhãn identity sai | Không có face switch pixel/semantic thật; không tuyên bố đã giải quyết mismatch |
| Metric aggregation | Audit tách TP/FN/TN, false accept negative và eligible wrong-location; denominator là 138/62 dev, 69/31 holdout | Các tỷ lệ vẫn mô tả fixture synthetic; không là DMD precision/risk |

Ở holdout P2-GLOBAL-R1, 18 negative false accepts gồm 7/7 pose-turn, 5/6 partial-occlusion, 6/6 out-of-bounds; full-occlusion 0/6 và identity-ambiguity 0/6 bị chặn trong fixture. Sáu wrong-location eligible mang nhãn non-rigid/mouth-deformation/affine (nhãn có thể chồng lấp). G3 chấp nhận toàn bộ negative labels; không có true-negative. Phân loại theo event của generator giúp tìm lỗ hổng test, không xác nhận nguyên nhân ngoài synthetic.
