# N1-02C — thiết kế và điểm đọc

Đọc PRODUCT_SPEC.md (yêu cầu sản phẩm và đề chính thức), VF50_GUIDELINE.md (ngữ nghĩa/visibility), TRACKING_RESEARCH.md, METHODOLOGY.md và ALGORITHM_THEORY.md. Tài liệu cũ xung đột thì hỏi Lead, không quay lại QC dashboard hoặc web riêng.

## Ranh giới
Lead: adapter CVAT có quyền, nút V, worker/pipeline, seed đã duyệt/tính lại, apply tường minh, review/save native, timer/bằng chứng. TV4: tracking/preprocess/mapping/recovery trên trình duyệt, Python nghiên cứu tùy chọn. TV2: ngữ nghĩa, hình học, gold/mapping; TV3: ca khó, dữ liệu; TV5: đánh giá độc lập theo batch nhỏ. Mọi người gán/review theo khả năng. Phân công ở PLAN.

## Cấp quyền
Kiểm phiên bản CVAT, API/UI công khai được phép, quyền đọc metadata/pixel/skeleton, quyền ghi/apply và ghi log tách riêng. Chỉ mock/local khi chưa được phép. PR30 đã ghép V và adapter local 2.83.0 có điều kiện; chưa quyền Online, chưa pixel capture/tracking/apply. Không private API/hooks/token/cookie/CORS bypass, đưa data ra ngoài hay tự ghi/lưu. Chỉ đọc được: đề xuất overlay/sửa native; không đọc được: báo blocker, demo local/tổng hợp. Không giả thành công live. ID frame/mặt/ngữ nghĩa, kích thước, revision và thao tác apply rõ ràng; bỏ kết quả lỗi thời khi chuyển frame/job, sửa nhãn hoặc hủy. CVAT native là nguồn nhãn chuẩn.

## Mở rộng hợp đồng
TS PairwiseTracker/copy hiện nhận seed đã duyệt. Batch/reseed/tính lại cần mở rộng hợp đồng được Lead duyệt: seed gốc của người, dự đoán nháp trung gian, nhãn đã duyệt bất biến. Không đánh tráo proposal thành reviewed, dùng sai baseline hay sửa hợp đồng từ lane khác. Giới hạn worker/xử lý, khóa phiên bản, không mạng, không giả trạng thái/độ tin cậy. Giữ bất biến CONTRACTS.

## Mốc nghiệm thu
1. Adapter có quyền khả thi + UI mô phỏng độc lập. 2. So sánh tracker trình duyệt với seed và xử lý ca khó. 3. Tích hợp, apply có quyền/guard/tính lại, log được phép. 4. Pilot độc lập trong CVAT, chất lượng review, chỉ số và tốc độ thật. Không bịa. VF-063 đã publish extension-build, VF-048 bước 1 đã merge, các bước sau chưa hoàn tất. CI pass không đồng nghĩa tool live hoạt động.
