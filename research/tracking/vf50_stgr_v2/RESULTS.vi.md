# VF50-STGR V2 — kết quả nghiên cứu 13/12/2026

**Phân biệt phiên bản:** toàn bộ accuracy/calibration/holdout/timing dưới đây đo snapshot **2.0.0 / `209efa6`**. Source hiện tại **2.0.1** sửa fallback theo từng semantic slot để keyframe mới thiếu điểm không che human reference. Regression đã xác nhận lỗi F17–F20 trên ảnh tĩnh và sửa ở Python/JS; **chưa đo accuracy/runtime 2.0.1**, không mở lại holdout và không tuyên bố bản sửa tăng recall từ số 2.0.0. Snapshot source/hash 2.0.0 được giữ riêng local đúng freeze.

**NO_GO cho tích hợp/production.** Đã triển khai và đo một vòng nghiên cứu hữu hạn trên synthetic mới, không hoàn thành mục tiêu recovery 100% hoặc giảm 99% thao tác. Geometry cascade chủ động tìm lại điểm, nhưng còn recovery sai. Learned residual làm localization xấu đi nên bị tắt. Calibration không tìm được policy có recovery hữu ích đạt risk gate; bản freeze chọn abstain. Không thay sự thật bằng coverage.

V1 tại `ed0954d` được bảo toàn: source/report không đổi; SHA256 checkpoint vẫn khớp freeze. Không mở dataset/locked predictions V1; comparator chỉ đọc weights/config frozen và chạy trên fixture V2. Mọi ảnh, arrays, prediction, checkpoint và weights V2 nằm trong `.local/vf50-stgr-v2-r1/`, ignored. Không dùng DMD/gold, tải assets ngoài hay cài dependency.

## Báo cáo 22 mục yêu cầu

| # | Nội dung | Kết quả thật |
|---|---|---|
| 1 | Geometry V3 | G1 similarity IRLS; G2 affine robust, condition/spread/reflection/LOO/extrapolation; G3 quadratic seed-relative local deformation; G4 containing barycentric triangles; G5 regularized TPS. Không phải Delaunay/MLS/ARAP hoặc joint optimizer đầy đủ. |
| 2 | Tự tìm lại | Mỗi frame thử lại landmark lost; keyframe bank + adaptive ZNCC + subpixel + reciprocal + final-coordinate validation. Whole-face translation registration không cần M2 anchors; chưa tổng quát pose/scale hoặc xác minh biometric driver. |
| 3 | Lost eligible trước/sau | Holdout mới: 16440 trước; geometry cascade còn 12850 miss đúng-ngưỡng (gồm wrong-location). Freeze an toàn còn 16440 miss. |
| 4 | Recovery đúng/sai | Geometry: TP=3590, wrong-location=79, negative FA=0. Freeze validation: TP=0, WL=0, FA=0. |
| 5 | Unresolved | Freeze: 16440 eligible chưa được recovery đúng; không loại khỏi denominator. Không tự đổi Outside. |
| 6 | Recall/precision | Geometry 21.84%/97.85%; freeze 0.00%/N/A. Không có acceptance thì precision N/A, không phải 100%. |
| 7 | Episode dài | Dev có chuỗi 300 và 600 frame; holdout có chuỗi 300 frame. Chi tiết episode bên dưới. |
| 8 | Time-to-recovery | Đo từ first M2 loss tới recovery đúng đầu tiên; không có recovery thì N/A. Freeze không có episode recovered. |
| 9 | ID7 | Geometry TP=118/360, WL=0, recall 32.78%; freeze TP=0/360. Không suy nguyên nhân ID7 DMD. |
| 10 | Từng nhóm | Bảng bảy nhóm BP1 bên dưới; đúng 50 slot theo index/semantic ID; không đổi trái/phải theo x. |
| 11 | NME/PCK/pixel | Freeze NME macro 2.56%, PCK@2/5/10 macro 40.34%/53.26%/56.07%, mean/median/P95 pixel macro 1.808/1.337/6.324. |
| 12 | Geometry candidate | Conditional ablation bên dưới; shared references/temporal trace nên chưa phải ablation end-to-end độc lập. |
| 13 | Deep Learning | Hai model candidate MLP 695/1231 parameters, 12/11 epochs; chọn 1231 parameters. Residual dev cùng support 5018: geometry 0.931px → residual 0.946px, không cải thiện. V2 chưa có GNN/GRU mới. |
| 14 | False recovery/uncertainty | Geometry còn lỗi. Raw sigma không là xác suất đúng; sequence-bootstrap n=5 trong JSON. Zero observed negative FA không chứng minh zero risk. Wrong-driver image association chưa có ground-truth benchmark đầy đủ. |
| 15 | Runtime toàn pipeline | Node 120 frame p50/p95 371.33/451.17ms; 600 frame 268.31/371.47ms; gồm RGBA→gray, M2, G1/G2 subset, search/features/model/QC/state. Không gồm compressed image decode. |
| 16 | Browser | BLOCKED_NOT_MEASURED: CUA inventory apps/browsers rỗng; Chrome và Edge đều unavailable. Demo HTTP/module smoke 200, chưa verify UI/browser. |
| 17 | Test | Node core/extension 397 PASS; V1 Python 33 PASS; V2 Python 22 PASS; research 116 distinct PASS sau rerun provenance, V2 JS fallback 1 PASS; tổng 569 distinct. Neural export/primitives parity PASS max 5.7e-07, báo riêng không cộng vào tổng. |
| 18 | Pilot | NOT_MEASURED. Có PilotLog phân biệt operation counts, active/wait/review/Apply/Save; QC/matched-scope gate. Không gọi synthetic seed là human approval thật. |
| 19 | Giảm thao tác tay | NOT_MEASURED cho cả manual-operation, human-active-time và end-to-end-time reduction. Không suy từ recall/runtime. |
| 20 | Git/PR | Nhánh tracking/VF-046-optical-flow; commit tách nhỏ, selective handoff riêng. PR #78 vẫn Draft/conflicting; scope PASS không là merge-ready. Không merge/rebase/reset/force-push. |
| 21 | Hạn chế | Các nhánh và gate chưa hoàn tất ở ma trận bên dưới; domain gap lớn, chỉ synthetic, cùng agent train/evaluate. |
| 22 | GO/NO_GO | NO_GO cho tích hợp/production; tiếp tục nghiên cứu có kiểm soát sau review độc lập. Không đạt các mốc recall 85/90/95/99/100%. |

## Dataset và freeze

Protocol đăng ký trước train: 8 train, 5 dev, 5 calibration, 5 locked identities bằng seed disjoint. Độ dài 24/60/120/300/600 frame; hai kích thước 256×192 và 320×240. Anatomy curves và dense face texture không gắn marker riêng từng landmark; identity thay tỷ lệ/kết cấu. Blink, mouth, asymmetric expression, procedural 3D yaw/pitch/roll/perspective, blur/illumination, partial/full occlusion, reappearance và duplicate appearance. Chưa photorealistic; chưa đủ kiểm định toàn bộ BP1 visibility/Outside hoặc out-of-frame re-entry.

M1/M2 thật từ `track_fixture.mjs`, hash/effective config và bytes lưu trong manifest. Train/dev/calibration có trước selection; holdout chỉ sinh sau freeze, receipt mở một lần. Năm sequence không phải năm người thật; n nhỏ. Không nhìn holdout rồi đổi threshold/model. Source Python được kiểm hash không đổi đến hết evaluation 2.0.0; source/hash này đã lưu read-only riêng trước fix 2.0.1. Source 2.0.1 cố ý khác freeze và evaluator từ chối tái mở run cũ. V1/source/checkpoint được giữ nguyên; V1 comparator thiếu FB/coarse diagnostics (mask unavailable) và giữ lỗi bounds/evidence cũ, vì vậy không phải comparator đầy đủ đã sửa defect và không dùng để claim thắng V1 tổng quát.

## Development mới — cùng fixture

| Method | TP | WL | Negative FA | Recall | Precision | Coverage micro |
|---|---:|---:|---:|---:|---:|---:|
| m0 | 4271 | 23861 | 3900 | 15.18% | 13.33% | 100.00% |
| m1 | 167 | 674 | 0 | 0.59% | 19.86% | 51.14% |
| m2 | 0 | 0 | 0 | 0.00% | N/A | 49.63% |
| geometry_v2 | 1224 | 235 | 33 | 4.35% | 82.04% | 52.24% |
| stgr_v1 | 0 | 0 | 0 | 0.00% | N/A | 49.63% |
| Geometry V3 cascade | 3762 | 128 | 0 | 13.37% | 96.71% | 56.59% |

Ngưỡng calibration 0.9 còn 59 wrong-location; từ 0.97 không còn proposal. Không có ngưỡng đạt precision ≥99% với proposal hữu ích và FAR=0 trong grid đăng ký. Threshold freeze=1 có nghĩa **abstain tường minh**, không công nhận score float32 bão hòa 1 là bằng chứng tuyệt đối.

## Conditional ablation development

| Candidate set | TP | WL | FA | Recall |
|---|---:|---:|---:|---:|
| G1_global | 675 | 39 | 0 | 2.40% |
| G2_affine | 565 | 16 | 0 | 2.01% |
| G1_G2 | 848 | 51 | 0 | 3.01% |
| global_local | 857 | 51 | 0 | 3.05% |
| nonrigid | 911 | 58 | 0 | 3.24% |
| without_temporal | 3751 | 124 | 0 | 13.33% |
| without_global_reacquisition | 923 | 62 | 0 | 3.28% |
| geometry_all | 3762 | 128 | 0 | 13.37% |
| learned_validation | 0 | 0 | 0 | 0.00% |

Đây là replay candidate trace trên cùng causal bank/temporal path; không cô lập feedback của memory/state. Không gọi consensus từ cùng support M2 là bằng chứng độc lập. V2 chọn candidate đã validate, không trung bình tọa độ đang mâu thuẫn. Chưa ablate descriptor NCC/Census/gradient, loss từng thành phần, reference-bank riêng hoặc joint face energy.

## Holdout — freeze validation theo bảy nhóm

| Nhóm | Lost eligible | TP | Sai | Recall | Precision |
|---|---:|---:|---:|---:|---:|
| left_brow | 1500 | 0 | 0 | 0.00% | N/A |
| right_brow | 1800 | 0 | 0 | 0.00% | N/A |
| nose | 1470 | 0 | 0 | 0.00% | N/A |
| left_eye | 2550 | 0 | 0 | 0.00% | N/A |
| right_eye | 3120 | 0 | 0 | 0.00% | N/A |
| outer_lip | 3600 | 0 | 0 | 0.00% | N/A |
| inner_lip | 2400 | 0 | 0 | 0.00% | N/A |

### Geometry exploratory trước learned validation

| Nhóm | Lost eligible | TP | Sai | Recall | Precision |
|---|---:|---:|---:|---:|---:|
| left_brow | 1500 | 438 | 0 | 29.20% | 100.00% |
| right_brow | 1800 | 601 | 5 | 33.39% | 99.17% |
| nose | 1470 | 546 | 0 | 37.14% | 100.00% |
| left_eye | 2550 | 438 | 10 | 17.18% | 97.77% |
| right_eye | 3120 | 593 | 44 | 19.01% | 93.09% |
| outer_lip | 3600 | 512 | 20 | 14.22% | 96.24% |
| inner_lip | 2400 | 462 | 0 | 19.25% | 100.00% |

Geometry còn 12771 eligible slot null và 79 wrong-location; cả hai đều là miss cho recall đúng-ngưỡng.

M2 valid giữ đúng từng tọa độ, bất kể có cảnh báo shadow drift. Đây không chứng minh M2 valid đúng gold. Visibility proposal luôn unknown; logits visibility chỉ research, không tự tạo Visible/Occluded/Outside. Chưa đo đầy đủ annotation quality hoặc guideline ±20px Occluded; scoring recovery này dùng eligible visible synthetic và Euclidean 5px theo protocol nghiên cứu, chưa phải nghiệm thu mentor.

## Episode — freeze validation

| Sequence synthetic | First loss | Recovered đúng | Longest unresolved eligible | TTR mean frame | Reappearance đúng/eligible |
|---|---:|---:|---:|---:|---:|
| v2-locked-00 | 0 | 0 | 0 | N/A | 0/0 |
| v2-locked-01 | 20 | 0 | 90 | N/A | 0/5 |
| v2-locked-02 | 50 | 0 | 60 | N/A | 0/50 |
| v2-locked-03 | 50 | 0 | 150 | N/A | 0/0 |
| v2-locked-04 | 48 | 0 | 90 | N/A | 0/0 |

## Episode — geometry exploratory (chưa đạt risk gate)

| Sequence synthetic | Recovered episode đúng | TTR mean frame | Episode re-loss | Longest unresolved eligible |
|---|---:|---:|---:|---:|
| v2-locked-00 | 0 | N/A | 0 | 0 |
| v2-locked-01 | 20 | 14.350 | 16 | 48 |
| v2-locked-02 | 50 | 59.300 | 38 | 47 |
| v2-locked-03 | 50 | 88.840 | 50 | 134 |
| v2-locked-04 | 48 | 52.792 | 36 | 78 |

Machine-recovered hypotheses có thể hỗ trợ dự đoán temporal sau đó nhưng phải validate ảnh lại. Tuổi ≤12 frame, depth ≤2; hết hạn vẫn tiếp tục thử geometry/reference mới, không absorbing loss. Bank tối đa bốn reference, giữ seed, M2 observation không được nâng thành human-confirmed; machine reference API phân loại riêng nhưng session không tự thêm machine hypothesis vào bank. Native correction/reseed/cancel/revision mismatch invalidate session. Baseline M2 không nhận recovered point làm seed.

## Failure atlas dev

Đơn vị là **gate events không loại trừ nhau**, không phải tỷ lệ nguyên nhân trên toàn bộ eligible miss. Các candidate cùng slot có thể sinh nhiều sự kiện. Cần instrument root cause chi tiết hơn ở vòng tiếp theo; không gán nguyên nhân chỉ từ aggregate.

| Gate event | Count | Tỷ lệ gate events |
|---|---:|---:|
| ambiguous_image_matching | 3337 | 9.72% |
| unresolved | 4281 | 12.48% |
| poor_texture | 307 | 0.89% |
| incorrect_global_transform | 2529 | 7.37% |
| insufficient_anchors | 23826 | 69.43% |
| no_base | 35 | 0.10% |

Các mục yêu cầu chưa được instrument tách đủ: ill-conditioned geometry, local deformation, long occlusion như nguyên nhân độc lập, accumulated drift, no-base decomposition chi tiết. Out-of-frame/invalid-normalizer/uncertainty/rejection được gate nhưng nếu không xuất hiện trong trace thì count chỉ ở tầng đó là 0, không chứng minh fixture đã cover đầy đủ. Wrong-location đã đo trực tiếp theo GT; reappearance/time-to-recovery ở episode. Không biến những mục chưa instrument thành count bịa.

## Runtime, parity, demo

Đo Node trên máy có generation/regression chạy đồng thời: không benchmark idle, không dùng so speedup với V1 30ms neural-only. 120/600 frame algorithm sequence latency 44.56/120.42s; peak RSS 169.77/286.32MiB. Reference peak 2460800 bytes, giới hạn bốn frame; heap snapshots có GC noise, chưa chứng minh không leak. Python full G1–G5 recovery p50/p95 51.12/1566.19ms, tách M2 trong manifest. Chưa profile đầy đủ từng stage Python/decode/RAM process.

Browser code chạy RGBA→M2→G1/G2→adaptive patch→features18→neural→exact validation→bounded state. G1/G2 JS dùng implementation khác, chưa parity toàn pipeline, không G3/G4/G5 hoặc global reacquisition JS. Neural outputs/parity primitives có test; asset thiếu/sai schema/config/checksum fail closed. Model weights local SHA256 `c56c19bab5535666168ac3220fb0e9ce38c92b20d2e52c001a3c7e919e0ee787`; checkpoint `3a1a44952a1da674cf1f1826089665db671f7fbde1f01868a8ca6fff1d5b312e`; protocol/config `11b62cd4f83e9bcad668f0577a11a38ca8d90f82af13e1f8f68e69a0a2a8f9dd`. Root taxonomy hash nằm trong registration. Visibility/identity image assertions chưa là production capability.

Demo local: `http://127.0.0.1:8766/` khi server còn chạy. Sáu pane phân biệt live M2/browser subset với replay Python geometry/V1/full V2/GT. Tọa độ replay được tạo từ inference thật; không hardcode demo. Chưa browser UI smoke; không gọi HTTP 200 là kiểm UI. Không DMD trong demo.

## Ma trận trạng thái và phần chưa làm

| Trạng thái | Phạm vi |
|---|---|
| Implemented | Python G1–G5 candidate cascade, bank, adaptive-radius ZNCC/subpixel/reciprocal/exact binding, local retry/global translation registration, temporal hypotheses, shadow M2 audit, masked candidate losses, dataset/real trackers, training/calibration/freeze/eval, runtime subset/demo, instrumentation/tests |
| Trained | Hai candidate MLP validation/residual/uncertainty/visibility; không V2 GNN/GRU mới |
| Measured | Train/dev/calibration/new holdout internal, conditional ablation, Node120/600, neural export parity |
| Independently verified | Chưa có reviewer/evaluator độc lập; test tự chạy không thay QC độc lập |
| Research only | Toàn bộ V2; proposal không phải native annotation |
| Integration ready | NO: risk gate fail, JS/Python capability khác, PR conflict, selective dependencies chưa tích hợp |
| Production approved | Không |
| Blocked | Browser không available; offline bidirectional cần Lead protocol; real-data train/test/pilot/annotation QC và ngoại assets chưa có grant |
| Chưa triển khai trong budget | MLS/ARAP/Laplacian residual basis, Delaunay, general pose-aware reacquisition/driver association, multiscale descriptor ablation, full 9-state semantic classifier, joint face optimizer, cycle/long-drift/reappearance loss ablation, native pilot UI instrumentation, full browser feature parity |
| No-go | Chưa đủ an toàn/recall để bật recovery sản phẩm; 99% manual reduction NOT_MEASURED |

Internal TRACKED/TEMPORARILY_LOST/MACHINE_RECOVERED/UNRESOLVED đang được trả về; không giả các trạng thái visibility chưa xác định. Non-fit candidates có method-conditioned sentinel cho conditioning/residual; chưa availability masks riêng toàn bộ feature18. Identity metadata guard không thay quan sát đúng người lái; global translation registration chỉ appearance/uniqueness, chưa bảo đảm wrong-driver acceptance=0 trên video thật.

## Tái lập

```powershell
npm run build
python -m research.tracking.vf50_stgr_v2 register .local/vf50-stgr-v2-new
python -m research.tracking.vf50_stgr_v2 generate .local/vf50-stgr-v2-new --split train
python -m research.tracking.vf50_stgr_v2 generate .local/vf50-stgr-v2-new --split dev
python -m research.tracking.vf50_stgr_v2 generate .local/vf50-stgr-v2-new --split calibration
python -m research.tracking.vf50_stgr_v2 collect .local/vf50-stgr-v2-new --split train
python -m research.tracking.vf50_stgr_v2 collect .local/vf50-stgr-v2-new --split dev
python -m research.tracking.vf50_stgr_v2 collect .local/vf50-stgr-v2-new --split calibration
python -m research.tracking.vf50_stgr_v2 train .local/vf50-stgr-v2-new
python -m research.tracking.vf50_stgr_v2 export .local/vf50-stgr-v2-new
python -m research.tracking.vf50_stgr_v2 freeze .local/vf50-stgr-v2-new
python -m research.tracking.vf50_stgr_v2 evaluate .local/vf50-stgr-v2-new
```

Chạy comparator trước demo: `comparators.compare_v1(root,'dev')`, cần checkpoint V1 đúng hash qua handoff private hoặc giữ comparator BLOCKED. Sau đó `python -m research.tracking.vf50_stgr_v2 demo <root>`; `python -m http.server 8766 --bind 127.0.0.1 --directory <root>/demo`. Demo assets và raw data không trong Git. Freeze/evaluation refuse overwrite; không dùng lại folder và không mở holdout lần hai. Hai trial train mất tổng 3.62s, nằm trong budget; không tăng trial để chọn kết quả đẹp sau locked.
