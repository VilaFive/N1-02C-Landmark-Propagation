# Kết quả VF50-STGR V3 — 13/12/2026

**CNN trực tiếp tìm tọa độ từ pixel đã vượt candidate gate trên synthetic dev; NO_GO cho production/đánh giá độc lập.** Raw image oracle 99,86%, safe/final recall 85,53%, precision 99,67%. Calibration mới với policy không đổi: precision 99.80%, recall 96.01%, TP=8919, WL=18, negative FA=0. Identity/annotation gate chưa đủ nên `qualified=false`, không sinh/mở holdout và giữ baseline production.

## Thiết kế và dữ liệu thực sự đã chạy

Tiếp tục từ `e3de210` trên tracking branch đã xác minh login. Chỉ thêm V3; V1/V2/V2.1/evidence, M0–M2 production, contracts/dependency/CI giữ nguyên. 8 train sequences/960 frame, 6 dev/780 frame, 4 calibration/540 frame, seed/manifest mới; 192×144 là kích thước fixture gốc. Các số dưới đây không so trực tiếp với V2.1 cũ ở 256×192. Tolerance Visible synthetic 5px Euclidean; không thay BP1 QC thực tế.

Markerless renderer dùng contour/texture liên tục, không ID-coded landmark markers; proportions/texture seed khác nhau nhưng vẫn là một họ procedural đơn giản. Các split chia sẻ renderer và lịch motion/expression cùng family; không độc lập về domain/camera/motion generator. Convex surface/projection chỉ là surrogate, chưa phải face mesh 3D thật. Reentry là ảnh biến mất rồi quay lại, chưa là benchmark vật lý đầy đủ cho out-of-frame/re-entry. Query seed t0 là mock seed của harness synthetic, không phải annotation được người thật review hoặc một approval giả.

M1/M2 observations lấy từ production StepTracker thật, không mask lost ngẫu nhiên. CNN shared encoder hai scale lấy descriptors đúng 50 query, tạo correlation toàn ảnh, top-16 NMS, local soft-argmax, exact-coordinate descriptor/cycle và peak ambiguity. M2 không phải điều kiện để tạo candidate. Robust similarity 2D chỉ kiểm kết quả khi có support. Một immutable reference giữ semantic order và revalidate sau mỗi recovery; không promote machine point thành seed. Chưa có adaptive CNN reference bank hoặc 3D head-pose fitting.

## Candidate ceiling trước khi train

Trên 16.770 lost eligible: geometry V2.1 raw 8.421/50,21%, searched 6.641/39,60%, safe 3.906/23,29%, final 3.905/23,29%. Raw→search mất 1.972 hit và có thêm 192 hit; không lấy chênh tổng làm số candidate bị loại. Search→safe mất 2.735 hit; safe→final mất 1.

Ngân sách rộng (16 shortlist, 6 references/10 frames, search radius 24 thay cho mặc định 4/3/6/≤12) đạt raw 49,40%, searched 33,44%, safe 23,04%, TP=3.862/WL=6/FA=0. Đây là hai bounded closed-loop budgets, không phải exhaustive mathematical ceiling. Ba thay đổi ngân sách đi cùng nhau và làm feedback state khác; không quy riêng tác động cho từng yếu tố. Kernel V2.1 prune trước search, nên shortlist trace và searched trace là cùng tập ở comparator này; không giả thêm một tầng độc lập.

## Oracle trực tiếp từ ảnh sau training

| Tầng | Correct slots | Recall |
|---|---:|---:|
| raw_geometry | 8421 | 50.21% |
| image_correspondence | 16746 | 99.86% |
| search_refinement | 16746 | 99.86% |
| shortlist | 16619 | 99.10% |
| safe | 14343 | 85.53% |
| final | 14343 | 85.53% |

Raw geometry và image correspondence là hai tập candidate không lồng nhau: CNN thêm 8.333 hit và mất 8 so với raw geometry trên cùng support. CNN không cần M2 anchors nhưng hai nguồn vẫn dùng chung seed/ảnh, không coi là bằng chứng thống kê độc lập. Image→refinement không mất hit; top-16→top-4 mất 127; shortlist→safe mất 2.276. Còn 24 slot chưa có đúng raw image candidate. Oracle chỉ scorer dùng sau inference; không đi vào API/model/policy.

[Biểu đồ recall từng tầng](reports/candidate-recall.svg).

CNN chưa train có raw image oracle 81,70%, shortlist 63,95%, safe 0%. Cùng encoder/query/search, training nâng raw lên 99,86%, shortlist 99,10% và safe 85,53%. Đây là cải thiện localization/correspondence đo được, không train thêm ranking GNN trên các tọa độ geometry cũ.

## Cùng dev mới — counts micro

| Method | TP | WL | Negative FA | Precision | Recall | Eligible coverage |
|---|---:|---:|---:|---:|---:|---:|
| M0 | 3961 | 12809 | 3150 | 19.88% | 23.62% | 100.00% |
| M1 | 188 | 532 | 60 | 24.10% | 1.12% | 54.85% |
| M2 | 0 | 0 | 0 | N/A | 0.00% | 52.83% |
| STGR_V1 | 1530 | 48 | 0 | 96.96% | 9.12% | 57.27% |
| Geometry_2.0.1 | 3771 | 3 | 0 | 99.92% | 22.49% | 63.44% |
| V21 | 3905 | 0 | 0 | 100.00% | 23.29% | 63.81% |
| V21_learned | 2244 | 0 | 0 | 100.00% | 13.38% | 59.14% |
| V21-wide | 3862 | 6 | 0 | 99.84% | 23.03% | 63.71% |
| CNN-untrained | 0 | 0 | 0 | N/A | 0.00% | 52.83% |
| CNN | 14343 | 47 | 0 | 99.67% | 85.53% | 93.31% |
| geometry+CNN | 14387 | 47 | 0 | 99.67% | 85.79% | 93.43% |

M2 recovery recall=0 do chính M2-lost là mẫu số, không có nghĩa toàn bộ M2 accuracy bằng 0. CNN bao gồm verifier similarity 2D; full-image candidate search vẫn độc lập anchors. Geometry+CNN chọn candidate từ hai output causal riêng và reject mâu thuẫn >5px; không averaging. Fusion table là exploratory comparator composition, chưa là calibrated adaptive fusion/reference-feedback policy.

NME/PCK là sequence-macro, counts/coverage/precision/recall là micro. CNN NME 2.26%, PCK@2/5/10=81.20%/92.64%/92.93%; common-M2 support NME=3.02%, M2 valid giữ nguyên. Đọc cùng coverage; unresolved eligible vẫn là miss. Sequence bootstrap dev n=6: precision CI95% 99,30–99,95%, recall 71,74–95,18%; đây chỉ là uncertainty trong họ synthetic này.

## Nhóm, ID7 và full M2 loss

| Nhóm | TP / lost eligible | WL | Recall |
|---|---:|---:|---:|
| left_brow | 1440/1590 | 0 | 90.57% |
| right_brow | 1650/1800 | 0 | 91.67% |
| nose | 1310/1470 | 0 | 89.12% |
| left_eye | 2197/2790 | 19 | 78.75% |
| right_eye | 2470/3120 | 28 | 79.17% |
| outer_lip | 3209/3600 | 0 | 89.14% |
| inner_lip | 2067/2400 | 0 | 86.12% |
| ID7 | 330/360 | 0 | 91.67% |
| full_m2_loss | 10084/12000 | 29 | 84.03% |

Trái/phải theo BP1 driver, không reorder ID theo x. Cho phép landmark đồng vị trí khi mắt/miệng đóng. Metadata identity và duplicate-face fixture không thay benchmark driver association đầy đủ. Wrong-driver chưa được đo đầy đủ, không báo bằng 0.

## Long-term và M2-valid QC

| Sequence | Episodes recovered/total | TTR mean từ M2 loss | Longest eligible unresolved | Re-loss episodes | Post-recovery WL / missing slots |
|---|---:|---:|---:|---:|---:|
| v3-dev-00 | 0/0 | N/A | 0 | 0 | 0 / 0 |
| v3-dev-01 | 22/22 | 11.818 | 30 | 9 | 0 / 162 |
| v3-dev-02 | 50/50 | 30.120 | 23 | 10 | 0 / 110 |
| v3-dev-03 | 49/49 | 1.327 | 26 | 13 | 0 / 174 |
| v3-dev-04 | 50/50 | 29.360 | 37 | 9 | 6 / 142 |
| v3-dev-05 | 50/50 | 30.520 | 26 | 14 | 7 / 151 |

TTR từ M2 loss có thể gồm thời gian thật sự occluded. `episode_audit.py` đo riêng độ trễ từ eligible reappearance và drift trên **mọi** prediction hợp lệ sau first correct recovery, gồm cả error >5px; missing báo riêng. Helper cũ chỉ lấy correct hits cho drift mean nên không dùng con số đó để tuyên bố không drift. Aggregate đầy đủ ở `reports/summary.json`. Chưa có chuỗi 600 frame hoặc reseed need thực tế; không suy số thao tác tiết kiệm từ số lost.

Shadow QC: 194 M2 wrong trong 18780 eligible-valid; 175 image-disagreement flags gồm 157 true và 18 false flags. Chỉ cảnh báo, không overwrite M2 hoặc native annotation. Chưa phân loại đầy đủ semantic swap/contour/driver/visibility/anatomy.

## Calibration đóng băng — không conditional replay

Sau candidate gate, ghi freeze hash model/policy/source **trước** khi sinh bốn calibration sequences mới. Mỗi sequence bắt đầu ImageSession mới, inference model thật mỗi frame, cập nhật own memory theo chính acceptance; reference bất biến, không dùng future frame hoặc replay tọa độ. Không sweep threshold, không train tiếp hoặc dùng calibration chọn model.

Lost eligible=9290, negative lost=1590, TP=8919, WL=18, FA=0; precision=99.80%, recall=96.01%, coverage=98.60%. Coordinate risk/usefulness gate PASS. Identity/independent BP1 annotation gate FAIL/MISSING nên overall NO_GO. n=4 không đủ sequence bootstrap helper; không bịa CI. Calibration không có distractor family; zero observed FA không chứng minh zero population risk. Không sinh hoặc mở holdout cũ/mới.

## Runtime, ngân sách và verification

Một localization trial: 22376 parameters, 500 steps, CUDA, 11.61s trong cap 500 steps/180s, peak allocated CUDA 192.09MiB. Không thêm dependency hoặc external weights. CNN dev end-to-end p50/p95 23.71/78.31ms; calibration 25.01/62.55ms. CPU process peak working set 1.394GiB, gồm Python/Torch/startup/data/diagnostics; không chỉ weights và không phải browser RAM. Real M2 Node generation p50/p95 84.74/203.13ms; backend/device khác CNN GPU nên không gọi đây là speedup cùng runtime.

Hard cap dùng exclusive ledger: một development round, một training trial, một calibration policy. Phase A có một continuation sau session bị ngắt; compute chưa publish không biết chính xác. Benchmark có một lỗi JSON `numpy.bool_` khi xuất accepted proposal, sau đó một correctness continuation cùng model/policy. Giữ source trước sửa, original registration, receipt hash trước/sau và temporary output lỗi; đối chiếu exact mọi saved arrays/proposals. Encoder/train/generator/protocol/weights/thresholds không đổi. Không gọi đây là một first attempt sạch hoặc giấu lượt lỗi.

Fresh verification: **601 distinct PASS**, gồm 591 regression cũ và 10 V3 tests; không cộng lặp các smoke/rerun. Layout/scope/diff/preservation kiểm riêng trong handoff. `reports/verification.json` ghi source hashes và logs summary; source HEAD checkpoint cùng staged additions được khai rõ. Tests PASS không là evaluator/annotator approval.

## Quyết định và phạm vi chưa làm

Giữ CNN correspondence là research candidate có bằng chứng cải thiện mạnh trên fixture này. Chưa train neural ranking/residual mới; baseline production bất biến. CoTracker/TAPIR chỉ query adapters/license/API review, inference blocked assets approval; offline blocked Lead protocol. 3D mesh/pose, adaptive CNN references, full driver-identity benchmark, real-data domain adaptation, browser integration, detailed LK stage profiling và matched-scope pilot còn chưa làm. Không tuyên bố 99% giảm thao tác, 100% recovery, Top 1 hoặc DMD generalization. Không bật production khi chỉ mới coordinate gates synthetic PASS.
