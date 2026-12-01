# Dữ liệu cho nhóm — 02/12 kickoff

DMD Gaze đã tải 3 archive, 10 clip ứng viên; S01/S02 ưu tiên dev. Dữ liệu thật vẫn ở máy Lead trong data/ (Git ignore). Không tải hết 14 archive, không đẩy data lên Git. Chưa tự động chia sẻ Drive.
DMD chính thức CC BY-NC-ND 4.0 (https://dmd.vicomtech.org/ và https://creativecommons.org/licenses/by-nc-nd/4.0/); license cho phép chia sẻ bản gốc phi thương mại có attribution theo điều kiện, không cho phân phối adaptation; private Drive không tự cấp quyền chia sẻ clip/ảnh đã trích. Kiểm tra terms email/portal, quyền riêng tư và mentor/provider về shared storage, local CVAT, extracted frames, annotation/results. Không chia sẻ link cấp quyền cá nhân, token, credentials hoặc toàn bộ archive vô ích. Nếu chưa có permission rõ: mỗi người xin access DMD riêng, lấy source gốc và tạo cùng frame ranges local; trao đổi recipe/manifest phù hợp quyền, không tải ảnh/clip lên bên thứ ba.
 
## Nếu được phép dùng storage nội bộ
Ưu tiên OneDrive/SharePoint VinUni hoặc Drive private theo tài khoản trường, restricted từng email, không anyone-with-link. Tách quyền thật (không share folder cha cho cả nhóm rồi tưởng folder con private). Có thể dùng CVAT chung được mentor phê duyệt với phân quyền tracker/gold; nhanh hơn copy job giữa máy. CVAT hiện localhost trên máy Lead, link không chạy ở máy khác; không expose Docker/proxy/credentials qua Internet. Nếu phải local từng máy, mỗi người tạo CVAT task với taxonomy VF50, verify mapping index, lưu/export nhãn được phép cho evaluator. Không bắt annotator tải tất cả source.
Đề xuất các thư mục riêng (tạo sau khi được phép, không phải trạng thái đã có):
- 00_protocol: README/guide, anonymous clip ID, frame mapping, task list; tất cả thành viên, không raw data/secret.
- 01_seed: 2 ảnh seed S01/S02 và labels đã review, Lead + reviewer; tracker chỉ nhận seed đã duyệt.
- 02_gold_m2: 4 ảnh target (2 S01, 2 S02), labels; member 2 + evaluator/reviewer.
- 03_gold_m3: 4 ảnh target còn lại (2 S01, 2 S02), labels; member 3 + evaluator/reviewer.
- 04_tracking: 2 chuỗi 120 frame đúng thứ tự (hoặc nguồn video + range), reviewed seed, method config, proposal chưa chỉnh; member 4 + Lead. Không gold target labels, không quyền gold folders.
- 05_evaluation: evaluator-only independent gold, prediction snapshots nhận từ 04, QC log, aggregate NME/coverage, pilot logs. Member 5 và approved independent reviewer/Lead khi cần; không cấp tracker gold.
- 06_report: aggregate kết quả, demo/chứng cứ chỉ khi được phép; all. 
Dữ liệu ảnh nguồn giống nhau có thể xuất hiện ở tracker và gold, nhưng nhãn gold phải ẩn. Không đặt toàn bộ shared folder trong đồng bộ Git. Chỉ gửi folder riêng nhỏ, mapping original index và CVAT local index, taxonomy version, license attribution, seed/gold status, assignment và review state. Không auto-gold bằng model. Người 5 bận: batch queue, member khác review độc lập nếu cần, không tự review nhãn mình.
 
## 02/12 ưu tiên
Lead gán 2 seed (CVAT job local đã tạo theo report), member 2/3 mỗi người 4 gold, member 4 copy/LK (MediaPipe optional) trên hai chuỗi, member 5 audit. Chia sẻ thực tế chưa xác nhận; nếu chưa được phép chia sẻ dữ liệu, bắt đầu synthetic/authorized local và nhờ mỗi người lấy đúng source DMD được cấp quyền. Không block thuật toán synthetic. Pilot riêng 5–10 frame nếu kịp, actual time/corrections, không suy diễn từ sparse gold. Xem BUILD_PHASE.
