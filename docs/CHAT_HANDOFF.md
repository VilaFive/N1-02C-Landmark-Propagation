# VilaFive — checkpoint 03/12/2026 (UTC+7)

Đây là snapshot, không phải trạng thái live. Kiểm main/PR/CI trước khi nhận việc. Phân công hiện hành ở [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp); prompt chung ở [START_HERE](START_HERE.md). Khi chat để học, không sửa repo/Drive/CVAT nếu Lead chưa yêu cầu. Lịch sử checkpoint cũ giữ trong Git, không dùng làm trạng thái hiện tại.

## 1. Đề tài và nguyên tắc không đổi
N1-02C — Propagate landmark qua frame video DMD. Seed VF50 do người gán → đề xuất theo ảnh → annotator kiểm tra/sửa trong CVAT. 7 skeleton, 50 ID; VF50-BP1 lấy trái/phải theo giải phẫu người lái, 10 giữa hai khóe trong, 13 chóp mũi; môi ngoài cần 33/39 và ≥6/12, kính râm Outside hai mắt. Visible ±5 px, Occluded ±20 px theo guideline. Không tự suy visibility khi mất dấu. Không bắt buộc train model, không phải 200 clip. M0–M4 là mã phương pháp, TV1–TV5 là thành viên.

Extension browser-local: V nổi kéo thả/thu gọn, panel tối giản, tự nhận job/frame/ID; native review/undo/save, không auto-write/save, không dashboard riêng, không mở port/server phụ hay bypass quyền. Đề xuất khác nhãn đã duyệt; giữ nguồn seed và lineage, vô hiệu hóa kết quả lỗi thời khi sửa/reseed. 10 phút → 1 phút/frame chỉ mục tiêu minh họa, chưa đo. Xem PRODUCT_SPEC, VF50_GUIDELINE, CONTRACTS, METHODOLOGY.

## 2. GitHub và trạng thái sản phẩm

- Main tại lần kiểm: `e0de0992`, CI 47080703171 success. PR38–44 đã merge; không có PR đang mở tại lần kiểm. PR24 UI, PR25 adapter, PR26 phân phối, PR30 tích hợp bước 1, PR36/37 BP1, PR40/41 tài liệu, PR44 phân công mới.
- PR38 tích hợp: Codex báo 159/159 Node, 14/14 Python scripts, 16/16 browser checks trên CVAT local 2.83.0 synthetic; pixel RGBA gốc, revision semantic, target draft, stale/cancel/reseed, packaging và contract lineage. 7/9 probe cũ pass, I4 cũ thay bằng seed QC và prediction loss; I5 cần nghiệm thu StepTracker thật. 0 request ghi annotation, tracker HTTP403 gold theo báo cáo.
- PR42 tracking đã merge: StepTracker M0–M2, runner 120 frame synthetic, agent báo 194/194 Node pass. Repo lồng đã bỏ khỏi index. Report synthetic JSON 14,5 MB còn trong Git, cần thu gọn ở PR riêng nếu phù hợp; không rewrite lịch sử.
- PR39 geometry và PR43 hardcases là prototype Python, chưa port TypeScript. PR44 phân công: Dương sở hữu M3, Hùng M4, Quang M0–M2, Lead/Codex tích hợp, Hạ đánh giá độc lập. Scope riêng hardcases đã mở rộng.
- Extension entry vẫn chưa nối tracker thật/approval provider, Start/Apply chưa bật cho production. Chưa nghiệm thu đầy đủ Worker/full reader, segment startFrame>0 và xác minh seed trước Apply qua nhiều tab. Không đánh đồng merge tracker với chạy thật trên CVAT. Kiểm branch extension-build riêng trước khi cài; không sửa branch generated.

## 3. Nghiên cứu đã có bằng chứng

Quang: M0 copy, M1 sparse pyramidal LK, M2 forward-backward; coarse patch search, fallback pyramid, partial loss, cancellation. Nghiên cứu cũ 840 method-runs generalization, 480 pairwise method-runs multi-frame synthetic. M1+FB 8 gross errors >5 px, M2 tại snapshot đó 16, max error 226.862 px dù FB nhỏ. Không mặc định cải tiến luôn tốt. StepTracker 120 frame đã merge, khác harness cũ 21 frame đổi draft thành seed chỉ để test toán học. Xem [research/tracking](../research/tracking/README.md).

Dương: similarity Umeyama 2D không phản chiếu, RANSAC neo 10/11/14/18/22/26, order/crossing/local shape/region offset, drift Spearman, chỉ cảnh báo. 400 synthetic test seeds: recall đảo ID xa 96.9%, đảo trái/phải 100%, outlier 20 px 86.8%, cả vùng trôi 20 px 82.6%; false alarm há miệng 1.8%, nhắm mắt 6.2%. Audit noise 1.5–2 px inter-eye ~100 px cho false alarm 61–98%, yaw 30° là giới hạn. Chưa hiệu chỉnh DMD. Xem [research/geometry](../research/geometry/README.md).

Hùng: PR43 prototype quality/policy, 756 phép đo tổng hợp; phát hiện 216/216 ca bất lợi, 36/540 false alarm, chưa browser/DMD, chưa chứng minh tự khôi phục. Xem [research/hardcases](../research/hardcases/README.md).

## 4. Data và review

Lead báo DMD nội bộ được phép; 3 archive verified, 17.145 decoded RGB frames 1280×720 khoảng 29.76 FPS; 10 clip ứng viên, S01/S02 dev cùng session, 120 frame/chuỗi; chưa có held-out độc lập. 04 tracking đủ 240 ảnh theo readback trước. Không tải thêm nếu chưa cần.

Hai seed BP1 do Lead gán tay, 7 skeleton/50 ID mỗi ảnh, 100 điểm Visible. Dương review độc lập, kết luận reviewed không yêu cầu sửa. Lead/Codex báo bàn giao hai gói 9 file vào reviewed_seed, tải lại 18/18 SHA256 khớp, ACL Lead/Quang; chưa xác minh lại toàn bộ hash trong chat. Giữ ghi chú ID6/môi, không sửa seed. Giữ revision, preview PNG, technical, mapping/hash và decision gốc. Gold Dương/Hùng mỗi người 4 ảnh đã upload kèm technical, chưa QC độc lập. Hạ tạm hoãn theo Lead. Quang chỉ nhận reviewed seed và 04_tracking, không gold. Dữ liệu thật, link Drive riêng và job grant không đưa lên Git. Xem [DATA_HANDOFF](DATA_HANDOFF.md).

## 5. Audit và việc tiếp theo

Audit lịch sử và prototype C1–C4 ở [research/lead-handoff](../research/lead-handoff/README.md). Merge thử cũ 149/149 JS pass nhưng 9/9 acceptance fail; sau PR38 báo 7/9 probe cũ pass. I4 mới phân biệt seed sai biên và prediction lost; I5 cần StepTracker thật. Prototype evaluator C4 8/8 synthetic, NME 0.0174 vs 0.0279 khác protocol; success@BP1 là ứng viên, chưa khóa. Không dùng số synthetic như độ chính xác thật.

Việc tiếp theo theo PLAN: Quang chạy M0–M2 offline, giữ prediction/config/lineage; Codex nối StepTracker và approval provider đã nghiệm thu; Dương/Hùng phát triển module riêng; Lead điều phối QC gold độc lập và đánh giá khi protocol đã khóa. Chưa có kết quả DMD, NME DMD, actual corrections/time hoặc tiết kiệm thao tác được xác nhận. Không ép M3/M4 hay bịa số.

## 6. Chat học dự án — cách tiếp tục
Đọc ALGORITHM_THEORY (phần cuối checkpoint thực nghiệm, rồi §2–10 theo chủ đề), METHODOLOGY, CONTRACTS, VF50_GUIDELINE. Đọc research/tracking/README.md trên main và PR39 khi học số liệu; kiểm ref mới trước khi dùng. Không đọc toàn repo mỗi câu hỏi.
Lead đang học từng bước bằng cách tự giải thích rồi được sửa hiểu nhầm. Đã thảo luận copy vs tracking, optical flow và visibility/occlusion. Tiếp tục từ câu đang học trong chat, không reset thành bài giảng từ đầu. Nếu chưa rõ checkpoint học, tóm tắt 1–2 câu và đặt một câu hỏi ứng dụng. Phân biệt sparse LK theo patch tại từng landmark (không bắt buộc theo cả mặt) với ràng buộc hình học; tool không thể tự biết Outside khi mất dấu, unknown/lost là trạng thái thuật toán; annotator xác nhận BP1. Học cách giải thích LK, pyramid, FB false match, geometry vs biểu cảm, M4, lineage, NME/coverage, vì sao chưa chứng minh giảm thời gian. Một câu hỏi một lượt, sửa theo câu trả lời, dùng ví dụ số thực nghiệm bên trên khi phù hợp. Không yêu cầu agent code trong chat học trừ khi Lead yêu cầu.
