# V3.2 — NO_GO cho promotion

Đã triển khai prototype face association, face-conditioned candidate search/gate, prior mắt/môi, train CNN thật và benchmark chín phương pháp trên fixture mới. **Không đạt quality/identity gate; không thay CNN V3/V3.1 hoặc production M2.** Mặc định `selected=CNN_V3` là fallback không promotion, không phải tuyên bố V3 đạt gate hoặc là model tốt nhất ở mọi family. Giữ cả candidate mới dưới dạng artifact nghiên cứu private.

## Kết quả trên cùng dev mới

24 chuỗi, 3.840 frame, hai seed mỗi family; hai chuỗi 600 frame. Hai trusted-reference-mismatch là stress riêng, bị loại khỏi train positive và quality gate từ trước. Dev hợp lệ có 24.375 lost eligible, 13.120 negative lost. M2 là bridge production thật, không loss mask giả. Mỗi research method/sequence tạo session mới trên cùng M2 đã freeze, kiểm exact equality mọi tọa độ M2-valid. GT đích chỉ đi vào scorer sau inference.

| Method | TP | Wrong location | Negative FA | Point wrong-face / accepted | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| M2 | 0 | 0 | 0 | 0/0 | — | 0,00% |
| CNN_V3 | 6.273 | 6.227 | 8.985 | 13.402/21.485 | 29,20% | 25,74% |
| CNN_V31 | 6.794 | 6.576 | 9.110 | 13.792/22.480 | 30,22% | 27,87% |
| V31_Geometry_GRU | 5.809 | 4.919 | 8.465 | 11.927/19.193 | 30,27% | 23,83% |
| V32_Association | 6.668 | 5.772 | 7.107 | 11.331/19.547 | 34,11% | 27,36% |
| V32_Conditioned | 7.513 | 6.999 | 7.121 | 12.513/21.633 | 34,73% | 30,82% |
| V32_IdentityCNN | 9.191 | 679 | 4.074 | 3.554/13.944 | 65,91% | 37,71% |
| V32_Semantic | 7.513 | 6.980 | 7.117 | 12.503/21.610 | 34,77% | 30,82% |
| Full_V32 | 9.169 | 679 | 4.073 | 3.553/13.921 | 65,86% | 37,62% |

Precision/recall là recovery theo tọa độ 5px và eligibility synthetic, không phải nghiệm thu BP1/DMD. M2 không tạo recovery nên accepted=0 không chứng minh zero identity risk; xem `identity_point_audit` cho **mọi prediction**, gồm M2-valid. Point wrong-face tìm gần bất kỳ semantic ID trên distractor, ngoài 5px mọi ID driver. Raw registered counter còn union với proxy ellipse; raw report giữ nguyên, audit điểm báo riêng để không nhầm proxy với lỗi đã chứng minh theo điểm.

Full có 1.096 acceptance overlap mơ hồ. Không coi chúng là bằng chứng đúng người. Cận bảo thủ sau khi bỏ các TP mơ hồ: precision 65,86%, recall 37,62%. Tỷ lệ point wrong-face trên unambiguous acceptance lúc có distractor là 49,86%; không chỉ báo số lỗi tuyệt đối.

Trên giao 6.566 recovery slots với control V3, pixel mean control/candidate là 9,031/6,695 px. Kiểm noninferiority từng điều kiện ở `selection_checks`; không suy từ loss training.

## Candidate ceilings

| Method | Global raw | Global subpixel | All candidates | Correct-face | Semantic | Safe |
|---|---:|---:|---:|---:|---:|---:|
| CNN_V3 | 18.354 (75,30%) | 18.191 (74,63%) | 18.191 (74,63%) | N/A | N/A | N/A |
| CNN_V31 | 18.548 (76,09%) | 18.380 (75,41%) | 18.380 (75,41%) | N/A | N/A | N/A |
| V32_Conditioned | 18.548 (76,09%) | 18.425 (75,59%) | 18.863 (77,39%) | 17.214 (70,62%) | 17.206 (70,59%) | 11.963 (49,08%) |
| V32_IdentityCNN | 22.894 (93,92%) | 22.904 (93,97%) | 22.919 (94,03%) | 18.793 (77,10%) | 18.793 (77,10%) | 13.605 (55,82%) |
| Full_V32 | 22.894 (93,92%) | 22.904 (93,97%) | 22.919 (94,03%) | 18.793 (77,10%) | 18.793 (77,10%) | 13.605 (55,82%) |

Mẫu số mỗi cột là lost eligible trên cùng fixture. Correct-face oracle chỉ tính candidate thuộc hypothesis có pose gần target, semantic/safe là prior và image gate, không phải nhãn semantic QC độc lập. Control cũ không có face-hypothesis API: raw JSON giữ counter 0, bảng hiển thị N/A cho chuỗi face/semantic/safe vì thiếu measurement qua API đó, **không phải** bằng chứng không có candidate đúng/an toàn. Raw oracle V3.1 cũ 31.627/57.270 =55,22% thuộc renderer/mẫu số khác; không dùng để chứng minh cải thiện matched. CNN-only controls dùng exact gate V3.1 với weights V3/V3.1. Matcher mới khác subpixel neighborhood/selection; đây là broad pipeline ablation, không quy mọi delta cho riêng Kalman.

## Family và chất lượng dataset

| Family | Lost eligible | Negative lost | Full TP | Full precision | Full recall | Point wrong-face / accepted |
|---|---:|---:|---:|---:|---:|---:|
| crossing | 555 | 2.676 | 0 | 0,00% | 0,00% | 1.343/2.378 |
| two_faces | 1.210 | 0 | 120 | 100,00% | 9,92% | 0/120 |
| similar_faces | 1.735 | 221 | 1.122 | 91,97% | 64,67% | 0/1.220 |
| duplicate | 990 | 0 | 17 | 100,00% | 1,72% | 0/17 |
| near_driver | 3.817 | 3.223 | 0 | 0,00% | 0,00% | 417/478 |
| disappear_return | 4.390 | 4.000 | 1.411 | 45,98% | 32,14% | 1.658/3.069 |
| head_pose | 5.678 | 0 | 809 | 85,70% | 14,25% | 135/944 |
| eyes | 0 | 0 | 0 | — | — | 0/0 |
| mouth | 0 | 0 | 0 | — | — | 0/0 |
| full_loss | 6.000 | 3.000 | 5.690 | 99,91% | 94,83% | 0/5.695 |
| long_term | 0 | 0 | 0 | — | — | 0/0 |

Renderer mới compositing có thứ tự, alpha/mask opaque thay `np.minimum`; điểm bị che có visibility/eligibility tương ứng. Audit không thấy Visible-but-ineligible hoặc Occluded-but-eligible theo chính protocol này. Đây là kiểm consistency của generator, chưa là QC realism độc lập.

**Dataset F chưa đủ coverage recovery chuyên biệt:** eyes, mouth và cả hai long_term có 0 M2-lost eligible. Không gán precision=100%, không gọi 600 frame đó là chứng minh persistent recovery 600 frame. Per-ID mắt/môi vẫn đo được trong full_loss và các family khác, nhưng thử recovery riêng khi mắt/môi mở lại và long-gap recovery dài còn thiếu. Không sửa dataset/metric đã freeze hoặc bơm loss mask để che hạn chế này. Xem [dataset audit](reports/dataset-audit.json).

## Nguyên nhân và quyết định theo phase

| Phase | Bằng chứng / giới hạn | Quyết định |
|---|---|---|
| A association | Full vẫn có 3.553 point wrong-face; không giữ đúng driver trong crossing/absence | Loại khỏi promotion |
| F dataset | 24 train +24 dev, mask ordering mới; ba family thiếu recovery opportunities | Giữ frozen evidence/generator prototype, chưa đạt coverage chuyên biệt |
| B/C correspondence/gate | Fixture heatmap thật đúng ở peak hai/ba pass; local context có lợi ở duplicate ổn định | Giữ làm fixture/ablation; không port gate khi A chưa an toàn |
| G CNN | 600 optimizer steps CUDA, 26.813s; đủ valid-input family trong cap | Giữ weights private để review; không promote do hard gates fail |
| D/E semantic geometry | Full mất 22 TP so cùng CNN chưa filter, chỉ giảm 1 FA; chưa spline/Hermite, contour-image fitting, temporal blink hoặc joint 50-slot optimization | Loại filter khỏi candidate triển khai; fitting chuyên sâu chưa hoàn tất |
| H GNN/GRU | Chỉ replay GRU frozen làm control, không train ranking mới | Dừng theo prerequisite |
| I memory/persistence | Root-image revalidation + V2.1 state cho recovery; chưa adaptive machine-reference bank, long recovery evidence thiếu | Không bật reference promotion |
| J/K identity/gates | Point/region/episode/association audit, ambiguity và conditional denominators; QC annotation độc lập chưa có | NO_GO; không calibration/holdout |
| L runtime/pilot | Đo Python/Node CPU/CUDA; không browser inference port, DMD, annotator QC/pilot | Dừng port/pilot |

Association bootstrap vẫn xuất phát từ sparse global CNN correspondences, không có face-instance detector/segmentation đã kiểm. Bốn nhóm support và một affine shape không chứng minh mọi support thuộc cùng người khi overlap. Beam giữ transform alternatives quanh **một** motion posterior, không phải các trajectory posterior độc lập.

Rule `gap >24` còn bỏ điều kiện motion-distance để tìm lại bằng appearance/support. Audit output quan sát 5/16 lần reacquire sau gap >24 chọn distractor theo centroid rule; có 1.658 proposal lúc driver vắng mặt. Đây là chẩn đoán sau inference, chưa là causal intervention. Không được dùng rule này như driver association an toàn. Xem [association audit](reports/association-audit.json).

CNN cross-face negatives không tạo ra identity evidence khi appearance thật sự không phân biệt được; cần giữ unresolved. Human seed gần nhắm mắt cũng khiến query hai mí gần trùng; prior seed không suy chắc được phía mí sau khi mở. Tangent/curvature hiện chỉ diagnostic. Counter semantic-swap dùng proximity ngoài 5px, chưa đo đủ sub-5px eyelid-side errors hoặc chứng minh nguyên nhân swap.

## Runtime đã đo

| Device | Serial pixels→bridge→research (s) | Bridge (s) | Research p50 (ms) | Research p95 (ms) | Target encodes |
|---|---:|---:|---:|---:|---:|
| cpu | 31.993 | 16.294 | 264.600 | 306.258 | 59 |
| cuda | 20.506 | 16.270 | 60.993 | 93.471 | 59 |

Mỗi run 59 transition. Bridge còn M0/M1/serialization; research percentile không gồm bridge/decode. Không phải frame-interleaved full-pipeline p50/p95, Chrome/Edge, CPU/CUDA accuracy parity hoặc thời gian annotator. Không có số giảm thao tác/thời gian pilot.

## Kiểm chứng và provenance

645/645 regression PASS mới ở release, gồm đủ 619 cũ +26 mới; build, layout, diff và preservation PASS. Scope hậu commit và full GitHub QC đúng HEAD ghi trong Draft PR #78, phân biệt hai loại check. Không có Lead/evaluator approval từ passing tests.

Một registration preflight lỗi do tham chiếu lockfile không tồn tại, trước registration/trial; log/empty directory giữ nguyên. Valid run chỉ có một CNN trial, một benchmark trial, một generation mỗi split và một runtime trial. Không tăng cap/reset ledger. Source/protocol giữ nguyên trong run; sau run chỉ bỏ dòng trắng dư cuối `contours.py`, AST giống hệt và rerun đủ suite. Original source bytes 131 file và format receipt được giữ riêng; xem [provenance](reports/provenance.json), [release verification](reports/verification-final.json), [format receipt](reports/format-receipt.json).

Không mở gold/R02/locked hoặc calibration cũ/mới. Không đưa weights, pixels, tọa độ, dataset hay private link lên Git. Nền V1/V2/V2.1/V3/V3.1, production, contracts/dependency/CI/publisher giữ nguyên. Kết quả này không chứng minh 99% thao tác, 100% recovery, TOP 1 hoặc nghiệm thu sản phẩm.
