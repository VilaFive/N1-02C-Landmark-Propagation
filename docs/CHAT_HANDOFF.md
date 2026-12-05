# Checkpoint tích hợp — 05/12/2026, sau PR #51

Main nền `0830e81` đã ghép PR #51, QC CI main đã xác minh pass. Codex tiếp tục trên branch được giao `lead/VF-048-integration`, không sửa M0–M4, CI/policy hoặc quyền DMD/gold. Checkpoint mới chỉ synthetic; thiết kế writer DMD được Lead duyệt ngày 05/12 làm cơ sở bước sau, **chưa cấp quyền ghi**.

| Phần | Đã xác minh trong checkpoint này | Chờ nghiệm thu / giới hạn |
|---|---|---|
| Put/refresh | Tái lập refresh ném lỗi và adapter chưa cập nhật sau put; giữ committed-pending, kiểm collection public, chặn duplicate, giữ downstream/generation; 19/19 packaged synthetic | Chưa Apply DMD, chưa atomic liên tab/server; collection chưa xác minh thì khóa ghi thêm |
| Unit/build | 279/279 Node, gồm correction, stale/readback muộn, Stop, Undo/Redo, identity/revision review và reseed tăng generation | Passing tests không thay nghiệm thu annotator hoặc metric DMD |
| Review trực tiếp | 7/7 packaged hai tài khoản thật trên CVAT synthetic: grant owner, reviewer khác annotator, server-owned issue/revision/hash, bàn giao sang browser/account khác và reseed tường minh; review/reseed không đổi hash annotation | Xác nhận tự động synthetic, chưa nghiệm thu người thật. Lead đã gán reviewer bằng CVAT sau HTTP403 của owner; PoC chỉ owner làm annotator, assignee làm reviewer; không nâng quyền |
| Dữ liệu thật | 18/18 packaged chỉ đọc S01/S02 với M2 thật và reviewed package; không request ghi annotation, hash seed server giữ nguyên, gold HTTP403 | Không tạo review/Apply DMD; không mở gold hoặc đổi ACL |
| Writer DMD | Lead duyệt thiết kế: chọn visibility từng ID hoặc nhóm được chọn, hiện lost/null/Outside/chưa xác nhận, target trống, đủ 50 ID, kiểm lại quyền/seed/target/revision trước put | Chưa triển khai; partial loss/Outside chặn Apply, dùng gán/sửa native rồi review độc lập/reseed; pilot một annotator/job |
| Thuật toán và đánh giá | Không sửa module M0–M4; M2 thật dùng trong kiểm workflow | Không có số NME/correction/time pilot mới được xác minh; không lấy synthetic làm accuracy |

Bàn giao review trong PoC dùng link job và native issue ID; tài khoản nhận kiểm tác giả server, grant hash, BP1, mapping, native content và revision đã Save. Không dùng localStorage/JSON tự khai làm bằng chứng danh tính. Nút review không ghi annotation/Save và không tự bắt đầu tracking; reseed là thao tác riêng. Chưa có review thật của thành viên được tạo hoặc nghiệm thu trong bài test tự động synthetic. Receipt/hash chi tiết chỉ ở local ignored, không Git.

Bước tiếp theo: Lead nghiệm thu PR và thao tác review/reseed synthetic. Chỉ triển khai writer/quyền DMD ở checkpoint riêng sau grant cụ thể; gold tiếp tục cách ly. Giới hạn: chưa theo dõi unsaved edit ở tab/browser khác; revision toàn job có thể buộc review lại khi Save frame khác; grant setup chưa có UI. Mốc dữ liệu/research 04/12 bên dưới là lịch sử, chưa phải audit Drive mới.

## Snapshot lịch sử — 04/12/2026

Lead báo nhóm đã trình bày thành công, mentor đánh giá hướng triển khai tích cực. Chưa có biên bản xác nhận công thức/ngưỡng NME mới. Kế hoạch tiếp theo: [PLAN §6](PLAN.md#6-nhận-việc-tiếp--0312-sau-audit-tích-hợp). Snapshot này cần kiểm lại GitHub/Drive khi nhận việc.

| Phần | Trạng thái |
|---|---|
| GitHub | Main 259ea3ec tại lần kiểm; PR38–47 đã merge. PR46/47 QC xanh; scope startup_failure (không có job chạy). CI main sau PR47 chưa xác nhận xong. |
| Extension | Có adapter/pixel/revision/UI và hợp đồng lineage; StepTracker M0–M2 đã merge. Entry chưa nối tracker/approval provider và chưa bật Apply production theo checkpoint hiện có. |
| M3/M4 | Prototype Python geometry/quality đã merge; chưa xác nhận module TypeScript production. |
| Dữ liệu | 2 seed đã review, 8 gold đã gán pending QC; 240 ảnh tracking S01/S02 cùng session, dev only. Codex báo 18/18 hash gói seed khớp. |
| Tracking thật | PR46/47 đã merge; agent báo 196/196 Node, 28/28 runner tests. Runner giữ effective config và hash runtime, chống ghi đè/hủy khi publish. Chưa có kết quả DMD xác nhận: còn thiếu batch local/Drive bridge. Báo cáo synthetic lớn đã bỏ khỏi cây hiện tại, lịch sử giữ nguyên. |
| Đánh giá | Chưa có NME DMD, số điểm sửa hoặc thời gian pilot xác nhận; Hạ tạm hoãn theo Lead. |

Nguồn số liệu tổng hợp: [tracking](../research/tracking/README.md), [geometry](../research/geometry/README.md), [hardcases](../research/hardcases/README.md), [audit](../research/lead-handoff/README.md). Không coi synthetic là accuracy thật. I5 cần nghiệm thu StepTracker thật; I4 cũ được thay bằng seed QC/prediction loss. Giữ seed gốc và quyết định reviewer, không sửa nhãn khi chưa cần. [Data handoff](DATA_HANDOFF.md).

Bước ngay: Lead giúp Quang lấy batch được phép 04_tracking về máy, đối chiếu định dạng seed của runner (input/reviewed_seed/S01.json, S02.json) với gói Drive, dry-run trước; không tạo approval giả. Hạ hoặc reviewer độc lập QC gold. Codex nối tracker thật vào CVAT. Báo cáo Chủ nhật 06/12 dựa trên kết quả đã đo.

Chat học: đọc [ALGORITHM_THEORY](ALGORITHM_THEORY.md), [BENCHMARK](BENCHMARK.md), [CONTRACTS](CONTRACTS.md); tiếp tục từng câu hỏi, phân biệt thuật toán, thực nghiệm và sản phẩm. Không bắt đầu lại hoặc tự sửa repo trong chat học.
