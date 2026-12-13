# VF50-STGR V3.1 — kết quả thực nghiệm 13/12/2026

**NO_GO cho production/nghiệm thu.** CNN V3 và evidence cũ được bảo toàn; không mở gold/R02/holdout. Mọi số dưới đây là synthetic mới, không phải độ chính xác DMD hoặc công gán nhãn của người.

Ứng viên theo quy tắc dev: **CNN_hard_negative**; quality/identity gate: **FAIL**. Wrong-driver acceptance tăng từ 117 lên 166; đây là blocker bắt buộc. Ứng viên không được promote vào production; CNN V3 mặc định/evidence giữ nguyên. Không bật learned residual hoặc sửa M2-valid.

## Chẩn đoán 18 ca sai cũ

Replay bằng đúng checkpoint V3 khớp sai số tuyệt đối 0 px với tọa độ đã lưu. 18/18 ca ở mắt: ID24=13, ID25=3, ID21=2. Tất cả raw peak đã sai trước subpixel; không ca nào raw đúng bị refinement làm vượt 5 px. Sai số cuối 5,199–8,722 px.

Cả 18 ca có ứng viên đúng ở **rank 1 (peak thứ hai)** trong top-16, nhưng 0 ứng viên đúng vượt image gate. Các tọa độ đã chọn gần cặp mí đối diện: 24→28 (13), 25→27 (3), 21→15 (2). Đây là bằng chứng trực tiếp về sai vị trí peak được chọn và cạnh tranh giữa hai mí; không dùng can thiệp oracle này làm inference hoặc train/tune từng mẫu calibration.

| Nhóm nguyên nhân | Bằng chứng / giới hạn |
|---|---|
| CNN correlation peak | 18 raw peak sai; 18 ứng viên đúng ở peak thứ hai, không vượt gate |
| Semantic ID / sai mí | 18 tọa độ gần paired ID ở mí đối diện; chưa có reviewer ảnh độc lập để kết luận nguyên nhân semantic |
| Subpixel | 0 raw đúng→final sai; không phải nguyên nhân vượt dung sai trong 18 ca |
| Geometry candidate | Output gốc đều từ CNN; geometry chỉ verifier, support 0 hoặc 30; không chứng minh fit gây chọn sai |
| Reference contamination / temporal drift | Reference root bất biến, depth=1; không có machine-reference feedback. Chưa loại trừ ambiguity của root image |
| Confidence | Similarity 0,835–0,938 vẫn nhận sai; score không phải xác suất đúng đã hiệu chuẩn |
| Visibility | Targets synthetic ghi Visible ở cả 18 ca; chưa có đánh giá ambiguity của người gán |
| Môi / wrong face | 0 ca môi trong 18; calibration cũ không có face-distractor family nên không kiểm được wrong driver |
| Texture / pose | Chưa có can thiệp ảnh đủ để tách riêng hai nguyên nhân; không suy từ metric tổng |

Case records, ảnh synthetic và proposals chỉ ở vùng local ignored. Public report chỉ giữ aggregate/hash. Calibration cũ không vào train/selection V3.1.

## Train/dev mới và ngân sách

Đăng ký trước train/dev: 4 chuỗi train (400 frame), 12 chuỗi dev (1.820 frame), tám identity stress families và chuỗi pose 600 frame. Seed/config/source/import closure được hash. Một development slot; một CNN hard-negative continuation 200 steps; ba trial GNN/GRU/GNN+GRU, mỗi trial 180 steps. Không tăng vòng hoặc chọn checkpoint theo calibration cũ.

CUDA preflight không có optimizer phát hiện thiếu `CUBLAS_WORKSPACE_CONFIG=:4096:8`. Controller đầu được dừng trước khi tiêu training slot; child sinh dev hoàn tất nguyên trạng. Continuation kiểm hash mọi train/dev asset rồi chạy train. Source/protocol không sửa, ledger không reset. Receipt và cả controller cũ/mới được giữ; generation wall time không có receipt hoàn chỉnh từ controller đầu.

| Trial | Steps | Training seconds | Parameters |
|---|---:|---:|---:|
| CNN | 200 | 9.015 | 22376 |
| GNN | 180 | 1.625 | 1885 |
| GRU | 180 | 3.765 | 2717 |
| GNN_GRU | 180 | 4.171 | 3517 |

## So sánh trên cùng dev mới

`CNN_V3` là ImageSession V3 nguyên bản, gồm similarity veto hiện có. `CNN_only` dùng checkpoint cũ với final-coordinate/identity checks V3.1 và không geometry. Hard-negative thay checkpoint trên cùng CNN-only policy. Geometry/GNN/GRU/Full đều dùng checkpoint CNN cũ; đây là ablation trong V3.1, không trộn nhiều model được tune.

| Method | Đúng | Sai vị trí | Negative FA | Precision | Recall | Wrong driver |
|---|---:|---:|---:|---:|---:|---:|
| CNN_V3 | 21909 | 1440 | 0 | 93.83% | 38.26% | 117 |
| CNN_only | 21941 | 1741 | 0 | 92.65% | 38.31% | 120 |
| CNN_hard_negative | 22621 | 932 | 0 | 96.04% | 39.50% | 166 |
| CNN_Geometry | 21923 | 1714 | 0 | 92.75% | 38.28% | 114 |
| CNN_Geometry_GNN | 21647 | 877 | 0 | 96.11% | 37.80% | 95 |
| CNN_Geometry_GRU | 21280 | 318 | 0 | 98.53% | 37.16% | 59 |
| Full | 21491 | 548 | 0 | 97.51% | 37.53% | 71 |

Mẫu số lost eligible/negative giữ nguyên giữa mọi phương pháp; báo đầy đủ trong summary JSON. Không loại ca khó để nâng precision. Chọn model chỉ khi precision, recall và pixel error trên đúng giao support không giảm, rồi mới xét utility `TP−25×(WL+FA)`; baseline thắng khi hòa. Các nhánh không đủ điều kiện không được bật mặc định.

| Method | Common recovered support | Error V3 (px) | Error candidate (px) |
|---|---:|---:|---:|
| CNN_V3 | 23349 | 1.6929 | 1.6929 |
| CNN_only | 23211 | 1.6559 | 1.6559 |
| CNN_hard_negative | 21497 | 1.1117 | 1.0828 |
| CNN_Geometry | 23093 | 1.6487 | 1.6472 |
| CNN_Geometry_GNN | 22209 | 1.2704 | 1.2694 |
| CNN_Geometry_GRU | 21412 | 1.0249 | 1.0237 |
| Full | 21754 | 1.1046 | 1.1032 |

Raw/top-four/refined oracle, toàn bộ 50 ID/bảy nhóm, QC counts và kết quả từng identity family ở [summary.json](reports/summary.json). Oracle là scorer hậu nghiệm, không đi vào inference. Các biến thể có ít lỗi hơn do abstain nhưng mất recall không tự được promote.

## Driver identity, QC và persistent recovery

Đã chạy two_faces, similar_faces, near_driver, crossing, disappear_return, duplicate, head_pose và reference_mismatch. Counter wrong driver là recovery nằm trong 5 px của target cùng ID trên distractor, trong khi xa driver >5 px/driver vắng. Hai target cách ≤10 px được báo ambiguous riêng; counter này không bao quát mọi semantic swap trên mặt khác và không chứng minh xác minh danh tính hoàn chỉnh.

| Method | Distractor-present lost slots | Accepted | Ambiguous overlap accepted | Unambiguous accepted | Wrong driver |
|---|---:|---:|---:|---:|---:|
| CNN_V3 | 37388 | 2590 | 551 | 2039 | 117 |
| CNN_only | 37388 | 2802 | 557 | 2245 | 120 |
| CNN_hard_negative | 37388 | 2732 | 563 | 2169 | 166 |
| CNN_Geometry | 37388 | 2778 | 558 | 2220 | 114 |
| CNN_Geometry_GNN | 37388 | 1706 | 527 | 1179 | 95 |
| CNN_Geometry_GRU | 37388 | 832 | 471 | 361 | 59 |
| Full | 37388 | 1206 | 511 | 695 | 71 |

Reference mismatch cố ý đưa ảnh seed của người khác trong khi metadata không đổi: đây là stress vi phạm trusted-reference assumption, không phải input seed hợp lệ đã review. Không giấu family này trong tổng và không dùng metadata làm bằng chứng ảnh.

Mỗi frame tái kiểm ảnh root/lineage, không feed recovery vào production M2 hoặc biến thành human seed. Có kiểm chuỗi 600 frame; report lag 10/50/100/300 là đúng ở hai đầu mốc khi M2 lost, không phải sống liên tục giữa hai mốc. Episode audit báo cả missing, wrong-location và correct→wrong/lost, không chỉ drift của các hit đúng.

Shadow QC chạy cả M2-valid và chỉ cảnh báo image disagreement/identity ambiguity. Không tuyên bố đã có classifier hoàn chỉnh cho mọi lỗi anatomical/visibility/driver. M2-valid được giữ exact array values, kể cả điểm baseline sai. Chưa có QC người gán độc lập nên chưa nghiệm thu annotation thật.

## Runtime thật, chưa phải browser

| Device | Frames | M2 + Full serial sequence (s) | Research p50/p95 (ms) | Parent peak RAM (MiB) | CUDA allocated/reserved peak (MiB) |
|---|---:|---:|---:|---:|---:|
| cpu | 59 | 25.778 | 85.28/114.95 | 587.5 | N/A |
| cuda | 59 | 25.433 | 70.44/121.75 | 1408.0 | 63.7/82.0 |

Model assets: CNN 97005 bytes; GNN+GRU 29113 bytes. Timing chạy raw RGBA → bridge StepTracker M2 thật → CNN → geometry → GNN/GRU → QC → recovery. Bridge còn chạy M0/M1 và serialize/process startup; đây là pipeline serial theo sequence, không frame-interleaved. p50/p95 chỉ phần research, không gồm M2. Parent RAM peak gồm trial trước, không gồm Node child; CUDA peak không phải toàn bộ VRAM hệ thống.

Chưa đo p50/p95 của pipeline frame-interleaved đầy đủ. Chưa có browser model port, nên không gọi Node/Python là Chrome/Edge inference benchmark. Chưa đo decode video/browser latency, quantization/student hoặc pilot người thật. [PILOT.vi.md](PILOT.vi.md) và hai CSV là protocol/header chuẩn bị, không có số giảm thao tác 99%.

## Kiểm thử và blocker

**619/619 regression PASS mới**: 601 cũ + 18 V3.1; build, layout, diff và preservation PASS. Source hashes giữ nguyên từ registration đến kiểm thử. Privacy scan và staged/scope checks ghi trong bàn giao commit. Test PASS không thay quality gate.

Calibration mới chỉ được sinh sau quality/identity gate. Receipt hiện ở summary; holdout không có API và không được sinh/mở. Không DMD/gold/R02, không weights/media/datasets/private link lên Git. Learned residual luôn off, model production không đổi.

Blocker còn lại: wrong-location/identity trên dev mới, trusted-seed mismatch, domain gap, độc lập evaluator/annotation QC, partial-seed support, browser port/runtime và pilot. 3D face fitting, explicit contour optimizer và adaptive multi-reference chưa triển khai. Không có cơ sở công bố Top 1, 100% recovery hoặc giảm 99% thao tác.
