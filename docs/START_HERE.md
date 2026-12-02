# Bắt đầu — một prompt cho cả nhóm

## Prompt nhận việc
```text
Đọc AGENTS.md và docs/START_HERE.md trên main của repo VilaFive/N1-02C-Landmark-Propagation. Thực hiện NHẬN VIỆC của tôi. Drive riêng: [link Hải cấp]. Dùng VF50-BP1. Tự chuẩn bị dữ liệu và CVAT local hoặc môi trường nghiên cứu đúng vai trò, đưa tôi link job và việc cần làm. Không bắt tải/giải nén thủ công nếu có đường tự động hợp lệ. Không tự gán gold, không vượt phạm vi.
```

## NHẬN VIỆC
1. Đọc main mới nhất, PLAN, role card, VF50_GUIDELINE, DATA_HANDOFF. Xác minh username đăng nhập (gh api user --jq .login hoặc connector), quyền/task/branch; không reset worktree, không suy danh tính từ git config. Thiếu xác minh thì hỏi username một lần và chỉ hướng dẫn. Đọc METHODOLOGY/ALGORITHM_THEORY theo role.
2. Mở đúng folder Drive riêng được cấp, không folder cha/batch người khác. Kiểm quyền dự án (anyone-with-link không phải quyền gold). Đọc mapping.csv, taxonomy_vf50.json, README.vi.md, annotation_status.csv, input/output. BP1 trên main ưu tiên hơn README/config V1 cũ; không đổi ảnh/hash.
3. Agent trên máy thành viên dùng Drive connector/API xác thực của chính người dùng hoặc Drive for desktop đã đăng nhập để lấy đúng file theo mapping, giữ input/S01, input/S02 và mapping.csv tại data/handoff/<batch> hoặc thư mục Git ignore. Không cần ZIP cả Drive, không lấy token/cookie hay bypass. Connector cloud chỉ có file reference không đồng nghĩa bytes trên máy cá nhân; nếu không có bridge/API/local sync, yêu cầu một thao tác kết nối Drive hoặc chọn folder đã tải. Không tuyên bố đã tải khi chưa kiểm.
4. Dương/Hùng mỗi người 2 task riêng S01/S02 (2 ảnh/task, 4 ảnh tổng); dùng helper bên dưới. Hải dùng task #37/#39 trên máy Hải, chỉ frame 0, kiểm ID BP1, không tạo lại. Quang 240 ảnh và seed đã duyệt, không gold; nghiên cứu không bắt buộc CVAT, synthetic ngay nếu thiếu seed. Hạ audit QC/metric, chỉ tạo task riêng nếu cần xem ảnh và đã được phép.
5. Kiểm Docker/CVAT local, phiên bản, không reset/xóa volume/mở port. Kiểm hash ảnh, số ảnh/thứ tự, kích thước, template 7 skeleton/50 ID/cạnh BP1: 0,14,30,42 ở phải ảnh chính diện không mirror; 13 chóp mũi. Dùng token local nhập kín hoặc biến môi trường, không chat/Git. Chỉ tạo task mới khi được yêu cầu; nếu trùng tên hoặc task cũ chưa xác minh, báo, không sửa/xóa. Đọc lại metadata và job rồi gửi link thật; người dùng gán Shape thủ công, kiểm hai lượt, Save.
6. Khi người dùng nói đã gán: export CVAT for images XML 1.1 đúng task, kiểm filename/ID/state/BP1, ghi metadata VF50-BP1, annotator, reviewer, mapping và pending/reviewed; chỉ QC độc lập xác nhận reviewed. Trả output/S01 hoặc S02 khi quyền annotation và cách ly gold đã xác minh; không ghi đè, không nhãn thật trong Git. Nếu upload không có quyền thì đưa đường dẫn local.
7. Code/nghiên cứu trong scope PLAN, branch đúng, test thật, PR Lead duyệt. Không push main/tự merge/nhận task mới. Một writer/worktree. Báo ngắn đầu ra, blocker và bước tiếp.

## Helper local
`python scripts/prepare_member_cvat.py --batch <đường dẫn batch> --role geometry` (Hùng: hardcases; Hạ: benchmark nếu cần). Mặc định kiểm ảnh/mapping và in kế hoạch offline. Thêm `--apply` khi được phép tạo task CVAT localhost:8080; nhập kín token hoặc CVAT_LOCAL_TOKEN. Dùng Python có requests, không tự cài nếu chưa được phép. API mục tiêu CVAT local 2.83.0, kiểm trên máy thật. Helper không tải Drive, không gán nhãn, không sửa task cũ, sinh SVG BP1 thay vì layout V1. Template là sơ đồ, không tự xác định chóp mũi; người gán đọc guideline. Không dùng script VF043 lịch sử để nhận batch thành viên.
