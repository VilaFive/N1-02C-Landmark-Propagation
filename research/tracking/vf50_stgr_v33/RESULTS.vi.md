# Kết quả V3.3 — NO_GO

Một vòng sửa association, một lượt generation và một benchmark sáu method đã đăng ký trước; **không train**. Source đo tại `bb99f67e55fd66b4c4731a721c27e08811b85802`, nền `101a7d0`. V3.2 và mọi phiên bản trước giữ nguyên bytes/weights. Không mở calibration/holdout, không browser port hoặc pilot.

## Support và phương pháp

18 fixture procedural dev mới, 3.120 frame, **108.231 lost-eligible slot** từ M2 production thật. Chín family, hai seed/family; cả hai crossing đều đảo thứ tự ngang một lần, có absent-driver/distractor và re-entry. Mỗi family đạt minimum lost/episode đã đăng ký; hai chuỗi 600 frame có lost thật. Pixel occluder/blur được khai báo trong README, không bơm mask M2 và không sửa dataset cũ. Đây là synthetic stress, không phải video DMD hay QC con người.

Control `Frozen_V32` dùng frozen V3.2 trained weights + policy **conditioned/IdentityCNN**, tắt standalone semantic filter bị loại ở V3.2. Vì fixture/support/policy khác, không so trực tiếp với headline Full V3.2 65,86%/37,62%. Mỗi method tạo session mới trên đúng cùng bytes.

| Method | TP / lost eligible | Precision | Recall | Wrong-face | Negative FA | Absent-driver FA |
|---|---:|---:|---:|---:|---:|---:|
| Frozen_V32 | 84,359/108,231 | 97.02% | 77.94% | 1,721 | 2,068 | 498 |
| LongGap_V32 | 84,485/108,231 | 99.60% | 78.06% | 0 | 62 | 0 |
| IndependentTrajectory | 47,302/108,231 | 99.64% | 43.70% | 0 | 62 | 0 |
| IndependentEvidence | 83,816/108,231 | 99.60% | 77.44% | 0 | 62 | 0 |
| PresenceGate | 82,357/108,231 | 99.60% | 76.09% | 0 | 59 | 0 |
| FullTargetLocked | 82,357/108,231 | 99.60% | 76.09% | 0 | 59 | 0 |

Wrong-face và negative FA có thể chồng lấn; **không cộng**. Full wrong-face/accepted = 0.00%; khi distractor hiện diện trên acceptance không ambiguous = 0.00%. Wrong-driver episodes 0; identity switches 0; association recall 68.76%. Audit là proximity/region/centroid synthetic, không phải xác minh danh tính độc lập của người gán.

59 negative FA của Full đều nằm ở các slot renderer đánh dấu Occluded khi distractor hiện diện, không phải lúc driver absent hoặc trong interval pixel-occluder bổ sung. Root region đúng không đủ chứng minh từng landmark đang thấy. Đây là phân tích hậu nghiệm, không dùng để đổi threshold. PresenceGate và Full cho cùng output trong lượt đo này; không claim context guard tạo thêm TP/giảm FA trên các fixture này. Research eligibility chỉ lấy Visible của renderer; không định nghĩa lại quy tắc BP1 cho tọa độ Occluded có căn cứ.

## Can thiệp long-gap

Unit intervention giữ nguyên options/appearance/posterior, chỉ thay rule: V3.2 chọn distractor tại motion-distance 5.184 khi gap=25; V3.3 abstain khi chưa có independent proof. Short-gap posterior parity được test. Đây là unit fixture nhân tạo, báo riêng với benchmark M2 thật.

Trong benchmark fresh-session, Frozen có 15 reacquisition sau gap>24, 5 sai driver theo centroid audit. LongGap có 9 reacquisition, 0 sai theo cùng định nghĩa. Chỉ cặp này là single-rule causal intervention; các arm còn lại đổi thêm assignment/competition hoặc gate, không quy mọi delta cho Kalman.

Sau lượt đo, sửa thêm lỗi bookkeeping của **riêng LongGap**: bộ đếm confirmation không được tái sử dụng giữa hai đợt mất dấu. Regression đã fail trước sửa và pass sau sửa. **Không chạy benchmark lần hai**: số LongGap ở bảng thuộc source đã đăng ký trước fix, không phải measurement của arm đã sửa. FullTargetLocked không dùng class LongGap và behavior/source của Full không đổi; source hashes trước/sau có trong provenance. Không tuyên bố toàn bộ final checkout đã được re-benchmark.

## Full theo family

| Family | Lost eligible | TP | Precision | Recall | Wrong-face | Negative FA |
|---|---:|---:|---:|---:|---:|---:|
| crossing | 1,369 | 21 | 100.00% | 1.53% | 0 | 0 |
| disappear_return | 4,856 | 2,712 | 100.00% | 55.85% | 0 | 0 |
| partial_occlusion | 9,102 | 2,122 | 100.00% | 23.31% | 0 | 0 |
| full_occlusion | 8,600 | 3,517 | 98.35% | 40.90% | 0 | 59 |
| motion_blur | 6,904 | 2,388 | 99.96% | 34.59% | 0 | 0 |
| eyes | 8,800 | 8,314 | 99.98% | 94.48% | 0 | 0 |
| mouth | 8,800 | 8,134 | 99.86% | 92.43% | 0 | 0 |
| long_term | 53,800 | 49,645 | 99.53% | 92.28% | 0 | 0 |
| full_loss | 6,000 | 5,504 | 99.51% | 91.73% | 0 | 0 |

Synthetic full-loss: 5,504/6,000 TP, precision 99.51%, recall 91.73%, wrong-face 0, negative FA 0. Không lấy số single-face thay multi-face.

Continuous correct recovery max trên hai long-term fixture: [287, 281] frame; eligible episode maxima [290, 290]. Time-to-recovery, mean/max duration, never-recovered episodes, re-loss, raw/correct-face/safe oracle, PCK/pixel/NME và runtime có mẫu số trong `reports/summary.json`. NME/PCK summary là sequence macro; common-support pixel dùng tổng lỗi/tổng slot.

Same-support Full/Frozen có 81,671 recovery slot; baseline mean error 0.7297347927012935 px, Full 0.7297577977485543 px. Không suy coverage/accuracy từ việc abstain.

Delta common-support khoảng +0,000023 px rất nhỏ, nhưng gate đã đăng ký là không tăng lỗi; không làm tròn để báo pass. Crossing chỉ có 21 TP/1.369 lost eligible của Full (~1,53% recall); aggregate recall cao nhờ các family khác, không chứng minh crossing đã được giải quyết.

## Gate và kiểm tra

- `precision`: True
- `recall`: True
- `zero_wrong_face`: True
- `zero_negative_fa`: False
- `support`: True
- `localization_common_support`: False

Kết luận **NO_GO**. Không mở thêm trial để tìm số đẹp. Chưa có DMD/QC độc lập, independent face detector/segmentation, browser runtime hay số công sửa/thời gian người gán. Region verifier là raw-pixel evidence độc lập CNN nhưng vùng đề xuất vẫn CNN-derived; overlap/occlusion và anatomical renderer còn hạn chế.

664/664 fresh final regressions PASS: 645 cũ nguyên vẹn +19 mới; build, layout, diff, scope và preservation từ `101a7d0` PASS. Runtime đo Python research trên cuda, loại M2/decode; không phải runtime browser hoặc annotation-time. Đăng ký, nguồn và checksum report ở `reports/provenance.json`; pixels, coordinates, weights, predictions và chi tiết frame chỉ ignored/private. Oracles mô tả sự tồn tại của candidate theo gate, không phải recovery đạt được.
