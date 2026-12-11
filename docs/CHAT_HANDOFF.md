# Handoff hiện hành — 11/12/2026

**Đọc [Checkpoint bàn giao 11/12](CHECKPOINT_2026-12-11.md) trước.** Demo Day Chủ nhật 13/12. Main sau PR #76: extension 0.10.2 đã nghiệm thu kỹ thuật, native Apply có quyền; R02 đã chấm 60 gold theo báo cáo Claude, chờ Hạ nghiệm thu độc lập; pilot chưa đo, task đã tạo. Không sử dụng snapshot bên dưới để giao việc mới hoặc xác định capability hiện tại.

---

# Snapshot lịch sử — 09/12/2026 (tối, sau PR #72)

Đọc [Checkpoint Build Phase 09/12](CHECKPOINT_2026-12-09.md), mục "Cập nhật tối 09/12", trước khi nhận việc. Thuật ngữ: [GLOSSARY](GLOSSARY.md). Các số liệu dưới đây là báo cáo của Lead/thành viên, chưa phải kiểm lại artifact, trừ khi ghi "đã kiểm".

- **Main `19d4157`**: PR #72 (single-annotator, seed tự xác nhận) đã merge; CI main xanh; `extension-build` đã publish. Đã kiểm lại 389/389 `npm test` trên snapshot main. Harness một annotator 7/7 và Apply 22/22 (bản cuối, theo báo cáo nghiệm thu) là synthetic, chạy tự động; lifecycle independent 10/10 và combined 13/13 chạy trên `8810ed3`, chưa chạy lại trên main cuối; Chrome thường mới smoke một phần trên `8810ed3` (job synthetic). Không đánh đồng các bản build.
- **Sản phẩm:** annotator gán seed → Bắt đầu tracking (tự xác nhận) → proposal → sửa/gán native → Save/reseed. Trên DMD extension chỉ đọc, **không Apply**, không ghi annotation. Apply chỉ synthetic. Independent review chỉ cho gold/seed benchmark/evaluation, giữ nguyên code.
- **Pilot:** Practice task #1/job #1 đã tạo trên CVAT pilot 2.83.0 (11 frame, 1280×720, 11/11 checksum PASS, extension `19d4157`); Dương đang Practice, không đổi extension giữa buổi. A/B chưa mở, chưa có log thời gian/correction. B là đề xuất overlay-assisted read-only; ưu tiên quy tắc 1 (Start một lần, dùng dấu `+`) nếu Practice chứng minh tham chiếu đủ rõ, quy tắc 2 chỉ xét nếu 1 không phù hợp; chưa khóa B trước khi có kết quả Practice và Lead duyệt; QC cuối dự kiến giao Hạ, cần xác nhận ([PILOT_B_DECISION](../benchmark/evaluation/PILOT_B_DECISION.md)).
- **Tracking (Quang):** preflight máy nhận 15/15, runtime hash đúng; Lead đã cho phép bắt đầu 15 prediction freeze. **Chưa có freeze nào bàn giao**; không tuyên bố tracking hoàn thành. R02 chưa có kết quả. Evaluator R02 do Hạ implement tại `daf2fa7`: Codex chạy full synthetic regression 86/86 PASS nhưng REQUEST CHANGES (hai P0: thiếu round completeness 15/15, thiếu binding manifest/round/output revision; một P1: split reporting và protocol binding). Hạ đang sửa; chưa merge, chưa nghiệm thu. Nghiên cứu sau P2 (QALT V2/V3/FB refinement/coarse scratch) đều DEV_GATE_FAIL synthetic, không thuộc MVP/Demo.
- **Dữ liệu/QC:** 8 gold P0 lịch sử đã nghiệm thu; 52 gold mới được Hạ QC độc lập hai lượt (reviewed). Tổng 60 reviewed gold: S01/S02/S03 mỗi sequence 20; S04/S05 chưa có gold target. Reviewed gold khác với kết quả accuracy đã chấm (chỉ P0 8 gold đã chấm và nghiệm thu). S05: expansion `S05_C01` hiện hành khác nguồn pilot, chỉ S05 R01 lịch sử cùng nguồn pilot; giữ evaluation-only, no-tune, báo riêng; provenance cũ là lịch sử.
- **Bằng chứng accuracy duy nhất đã nghiệm thu:** P0 dev, 8 gold, hai chuỗi cùng session ([tóm tắt](../benchmark/evaluation/MENTOR_SUMMARY.md)). Claim cho Mentor Duty 10/12: [MENTOR_DUTY_CLAIMS](MENTOR_DUTY_CLAIMS_2026-12-10.md).

Các snapshot dưới đây là lịch sử, không phải hiện trạng.

---

# Snapshot lịch sử — 08/12/2026

Main tại audit 6d13858, QC PASS (run 47883335918). PR #55–#62 đã merge; tại audit không còn PR mở. #55 HEAD runtime 7b42c5d được Claude APPROVE cho MVP synthetic theo báo cáo Lead nhận qua chat, không phải review GitHub; package identity và 42 entry được Claude đối chiếu, Node 323/323, Apply 22/22, review hai tài khoản 10/10. Chưa nghiệm thu DMD pilot; Chrome thông thường còn thiếu manual smoke. Không bật M3/M4/P2/cache hoặc cấp grant DMD.

P0 r02 giữ nguyên nghiệm thu 8 gold. P1/P2 code đã merge; P2 freeze riêng và handoff checksum 17/17 được Lead kiểm, chưa chấm NME P2. M3 Python prototype 0.2.1 và M4 TS module đã merge, không tích hợp. Claude ghi analyzer P2 còn thiếu kiểm config mọi repeat, lineage/diagnostic uniqueness, source và CLI variant; theo dõi audit riêng trước báo cáo mới. P1/P2 benchmark source lịch sử khác HEAD merge, không relabel.

Codex đã đề xuất pilot-readiness guard, evidence và tham chiếu chỉ đọc để sửa native cho Lost/Outside, chưa triển khai; không partial Apply trước 10/12. Kế hoạch tiếp theo: [Sprint 08–10/12](EXPERIMENT_SPRINT_2026-12-08.md), ưu tiên chuẩn bị batch gold, P2 audit/P3 accuracy, M4 robustness, QC độc lập và pilot dự kiến 09/12 chiều/tối. Các mốc là kế hoạch, không phải kết quả. Drive role folders tồn tại; quyền chia sẻ dữ liệu dẫn xuất, ACL từng account và source batch vẫn cần xác minh. Không ghi gold, dữ liệu, link riêng hoặc thông tin nguồn vào repo.

Các snapshot dưới đây là lịch sử; trạng thái PR/pending ở đó không còn là hiện trạng.

---

# Bàn giao evaluator — 06/12/2026

Lead PHai237 đã nghiệm thu NME dev P0 r2 trên đủ 8 frame gold và yêu cầu đóng băng `dev-r02-run01`. Checkpoint code evaluator là `1f19f0066db6f929d32954671e4d9cb2d4eb4105`, được Claude review độc lập APPROVE theo xác nhận chính thức của Lead; đây không phải review đã ghi trên GitHub. [PR #56](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/56) chờ Lead review/merge. Phần cập nhật bàn giao chỉ sửa tài liệu; không chạy lại thực nghiệm.

## Kết quả đã nghiệm thu

Ghép theo sequence, frame gốc, face và semantic ID BP1. Có 399 điểm gold hợp lệ để chấm, 1 Outside bị loại, 0 Occluded, 0 normalizer không hợp lệ; common support gồm 389 điểm. NME dưới đây là micro, trình bày bằng phần trăm; pixel là khoảng cách Euclidean trung bình trên prediction hợp lệ.

| Phương pháp | Điểm hợp lệ / gold eligible | Coverage | NME | NME common support | Sai số trung bình (px) |
|---|---:|---:|---:|---:|---:|
| M0 | 399/399 | 100,0000% | 21,5711% | 21,3719% | 20,4116 |
| M1 | 389/399 | 97,4937% | 4,2261% | 4,2261% | 4,0575 |
| M2 | 389/399 | 97,4937% | 4,2261% | 4,2261% | 4,0575 |

Trên cùng support, M1/M2 giảm NME tương đối 80,2260% so với M0. Cả hai mất 10 slot frame–ID ở lông mày; không có frame nào đủ toàn bộ điểm eligible, nên complete-frame NME là N/A. Coverage lông mày phải/trái theo giải phẫu người lái lần lượt 80% và 95%. Không chuyển số lost thành số thao tác sửa.

Normalizer `eye-corner-midpoints-v1` theo [BENCHMARK](BENCHMARK.md) là protocol dev nội bộ được Lead duyệt, chưa được mentor xác nhận. Tám frame thuộc hai sequence cùng session, không phải kiểm định tổng quát hóa. M1/M2 giống nhau trên gold; kiểm toàn bộ prediction phát hiện hai slot khác nhau ngoài tập gold. Config còn khác `ablation.ambiguityRejectionEnabled` ngoài FB, nên chưa cô lập được tác dụng FB. Visibility của tracker chưa xác nhận; không có số accuracy visibility.

## Đóng băng và provenance

Run giữ nguyên CSV, báo cáo, biểu đồ, manifest, quyết định review, revision nguồn, seed nguyên bytes và lineage. Batch đánh giá r02 độc lập revision annotation nguồn; không đổi r3 thành r02. Artifact thật, hash đầu vào, receipt và đường dẫn riêng chỉ lưu ở vùng ignored/private. Biên bản nghiệm thu và danh mục SHA256 được tạo riêng ngoài run, không viết lại seal hoặc ZIP đã bàn giao. Không đưa ảnh, XML, tọa độ, kết quả từng frame hay link Drive riêng lên Git.

Trước nghiệm thu đã có 72/72 regression và 5/5 kiểm tra bổ sung về hash XML/visibility cấp skeleton; arithmetic được đối chiếu độc lập. 60 file nguồn giữ nguyên hash; 23 file bàn giao gồm ZIP đã được đọc lại và kiểm bytes. Đây là bằng chứng của lượt chạy đã hoàn tất, không phải test/thực nghiệm mới trong cập nhật tài liệu này.

## P1 và phần việc tiếp

[PR #57](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/57) còn mở, HEAD `df4d952`, chưa merge. Theo báo cáo Quang trong PR: cache pyramid opt-in giữ prediction parity với P0 trên 36 tổ hợp; speedup median sequence cache-off/on là 1,790×/1,642× cho M1/M2 ở sequence thứ nhất và 1,796×/1,475× ở sequence thứ hai. Đây là báo cáo runtime Node trên DMD, chưa được evaluator xác minh độc lập từ artifact P1. File timing đã commit trong PR là synthetic, không thay bằng chứng DMD. Coverage proposal của P1 khác mẫu số coverage theo gold ở bảng trên. Hai seed P0 đã được evaluator nhận và kiểm hash; dòng seed handoff pending trong mô tả P1 không còn là blocker của P0.

- Lead review/merge checkpoint tài liệu PR #56; giữ code evaluator đã duyệt và run đóng băng làm mốc so sánh. Không tự merge hoặc đổi scope/CI, PR #55.
- Quang bàn giao artifact P1 qua đích được xác minh quyền; reviewer độc lập kiểm config/cache mode, hash, parity, median/p95 và môi trường trước nghiệm thu. Chưa tự bật cache/Apply, chưa suy runtime thành thời gian gán nhãn.
- Giữ phân tích lông mày thành quan sát dev; nguyên nhân ảnh chưa được gán độc lập. Mọi thay đổi thuật toán hoặc đối chứng FB cần nhiệm vụ và run mới được Lead duyệt, không tune theo gold của run này.
- Lead/mentor chốt protocol và thiết kế pilot; chỉ chạy khi workflow assisted được nghiệm thu và có quyền. [PILOT_PROTOCOL](../benchmark/evaluation/PILOT_PROTOCOL.md) cùng hai CSV hiện là bản chuẩn bị, chưa có time/correction thực đo.
- Bản trình bày mentor: [tóm tắt thực nghiệm](../benchmark/evaluation/MENTOR_SUMMARY.md). Chưa có số tiết kiệm thời gian gán nhãn, corrections/frame hoặc nghiệm thu sản phẩm từ NME dev.

---

# Snapshot tích hợp lịch sử — 05/12/2026, sau PR #51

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
