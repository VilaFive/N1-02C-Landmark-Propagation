# Checkpoint Build Phase — 09/12/2026

## Cập nhật tối 09/12 — sau PR #72 (hiện hành)

Mục này thay các phần "hiện hành" bên dưới khi mâu thuẫn; các phần dưới giữ làm lịch sử. Số liệu là báo cáo Lead/thành viên, chưa kiểm lại artifact, trừ khi ghi "đã kiểm".

- **Main `19d4157`** (PR #72 merged). CI main xanh; `extension-build` publish `03add7e` (đã kiểm). `npm test` 389/389 trên snapshot main (đã kiểm). Mục bên dưới "Claude đang triển khai thiết kế mới riêng" và "Main tại audit `627a4c3`" đã superseded: single-annotator đã có trên main (xem [INTEGRATION](INTEGRATION.md)).
- **Gold (cập nhật cuối 09/12):** 8 gold P0 lịch sử đã nghiệm thu; 52 gold mới được Hạ QC độc lập hai lượt, trạng thái **reviewed**. Tổng **60 reviewed gold**: S01, S02, S03 mỗi sequence 20. S04/S05 **chưa có gold target**. *Reviewed gold* là nhãn chuẩn đã QC, **không phải** kết quả accuracy đã chấm: accuracy duy nhất đã chấm và nghiệm thu vẫn là P0 trên 8 gold. Các chỗ cũ ghi "52 mới chưa có thống kê release" là lịch sử.
- **Nghiệm thu runtime (không đánh đồng các bản build):** main `19d4157`: `npm test` 389/389 (đã kiểm). Harness một annotator synthetic 7/7 và Apply 22/22 trên bản cuối theo báo cáo nghiệm thu. Lifecycle independent 10/10 và combined 13/13 chạy trên `8810ed3`, **chưa chạy lại trên main cuối**. Chrome thật mới smoke một phần (job synthetic); chưa có kết quả trên DMD.
- **Đính chính S05:** expansion `S05_C01` hiện hành **khác** nguồn pilot; chỉ S05 R01 lịch sử mới cùng nguồn pilot (metadata đã được Codex đối chiếu trước đó). Provenance cũ ghi "cùng nguồn pilot" là **lịch sử**, không phải trạng thái hiện hành. S05 giữ evaluation-only, no-tune, báo riêng. Không sửa manifest/protocol đã seal; không công khai định danh nguồn private.
- **Mục tiêu sản phẩm (không đổi):** một annotator gán seed → Start → proposal → sửa native → Save/reseed. Không QC dashboard, không multi-user approval, không train model. Independent review cho gold/seed benchmark/evaluation, không bắt buộc trong workflow annotator. Thuật ngữ: [GLOSSARY](GLOSSARY.md).
- **Giới hạn sản phẩm trên DMD:** read-only; không Apply, không ghi annotation; Apply chỉ synthetic. Chưa có số đo thời gian/thao tác/correction; không hứa speedup.
- **Practice:** task #1/job #1 trên CVAT pilot 2.83.0 đã tạo; 11 frame, 1280×720, 11/11 checksum PASS; Dương đang Practice trên extension `19d4157`, không đổi package giữa buổi. Checklist acceptance và memo quy tắc B: [PILOT_B_DECISION](../benchmark/evaluation/PILOT_B_DECISION.md). A/B chưa mở; chưa có log. B tiếp tục là **đề xuất** overlay-assisted read-only, chưa khóa. Ưu tiên quy tắc 1 (Start một lần, dùng dấu `+`) nếu Practice chứng minh tham chiếu đủ rõ để người gán dùng; quy tắc 2 chỉ xét nếu quy tắc 1 không phù hợp và chi phí reseed chấp nhận được; không đặt ngưỡng `t10` tùy tiện. Không khóa B chính thức trước khi có kết quả Practice và Lead duyệt. QC cuối dự kiến giao Hạ, cần xác nhận trước A/B.
- **Quang:** preflight máy nhận 15/15, runtime hash đúng (theo báo cáo). Lead đã cho phép bắt đầu 15 prediction freeze (S01–S05 × M0/M1/M2). **Chưa có freeze nào được bàn giao**; không tuyên bố tracking hoàn thành và không ghi kết quả tracking trước khi có bàn giao.
- **Hạ:** QC gold xong (xem mục Gold). Evaluator R02 do Hạ implement tại `daf2fa7`; Codex chạy full synthetic regression 86/86 PASS nhưng **REQUEST CHANGES**: hai P0 (thiếu kiểm round completeness 15/15; thiếu binding manifest/round/output revision) và một P1 (split reporting và protocol binding). Hạ đang sửa; **chưa merge, chưa nghiệm thu R02**. Chấm chỉ sau freeze hợp lệ.
- **Phạm vi:** KEEP single-annotator, M0–M2, native edit/reseed, GET-only pixel, gold QC độc lập, Apply synthetic. DEFER tích hợp M3/M4, cache P1, đánh giá P2/P3, cải tiến UI không chặn, DMD writer. Ngoài MVP/Demo (giữ source, không xóa): QALT V2/V3/FB refinement/coarse scratch, dashboard QC, train model, auto-save/auto-apply, multi-user reviewer cho annotator.
- **Mentor Duty 10/12:** không đợi R02. P0 đã nghiệm thu là bằng chứng chính; R02 ghi in-progress; pilot ghi chưa đo; không dùng synthetic thay accuracy DMD. Bảng claim/bằng chứng: [MENTOR_DUTY_CLAIMS](MENTOR_DUTY_CLAIMS_2026-12-10.md).
- **Demo Day 17/12:** synthetic dùng để trình diễn full Apply (seed → tracking → proposal → Apply → sửa native → reseed → Save). DMD dùng số liệu tổng hợp; chỉ trình diễn read-only nếu Practice đã nghiệm thu và được phép hiển thị ảnh. Giải thích M1/M2; P0 kèm giới hạn; R02 chỉ khi freeze và chấm hợp lệ; không tuyên bố speedup/correction/accuracy chưa đo; nêu giới hạn (không DMD Apply, không snapshot correction, pilot n=1).
- **Chờ Lead duyệt:** khóa B chính thức (ưu tiên quy tắc 1, sau kết quả Practice) hoặc hoãn B; QC cuối giao Hạ; F6 (trang options) và F7 (câu chữ) sau Practice; PR docs này.

---

## Điều phối hiện hành — sau audit phạm vi chiều 09/12 (trước PR #72; lịch sử một phần)

Phần này thay thế các việc pending/ưu tiên trong snapshot bên dưới, không thay thế lịch sử thực nghiệm. Main tại audit: `627a4c37964321d6bd710568bca8a02c7b41d927` (#70 đã merge); 5 check main success. Không có PR mở tại audit. Các cập nhật local là báo cáo thành viên/agent, chưa phải kiểm lại artifact.

**Mục tiêu duy nhất của sản phẩm:** một annotator gán seed → Start → đề xuất landmark → Apply nếu có quyền → sửa điểm lệch native → Save/reseed khi cần. Giảm thao tác tay, không xây hệ thống quản lý QC. Independent review bắt buộc cho benchmark/gold/reviewed research seed, có thể là chế độ sản phẩm tùy chọn; không bắt reviewer thứ hai trong workflow thông thường sau khi single-annotator được nghiệm thu. Không gọi self-confirmed là independent. Claude đang triển khai thiết kế mới riêng; đây là hướng đích, không tuyên bố code main đã hỗ trợ. Giữ nguyên quyền đọc/ghi, seed hash/identity, invalidation, lineage, lost/null, visibility, no overwrite và native Save. Hiện Apply vẫn chỉ synthetic; mở quyền/triển khai writer DMD là việc riêng, không bypass hoặc suy quyền từ self mode. M3/M4 là thuật toán hỗ trợ, không chặn MVP.

**Bằng chứng mới theo báo cáo local:** 3 seed S03–S05 đã được Hạ QC hai lượt, Lead ghi nhận và Codex seal; 3/3 qua validator/parser, 42 file checksum. Không làm lại seed. 600 ảnh và 15 manifest draft, source baseline `1b2dae5` đã pin; Lead xác nhận request cuối, Codex đang hoàn thiện package. Effective ACL/quyền dữ liệu và preflight thực tế chưa có báo cáo cuối. Claude báo lifecycle 10/10, combined 13/13, package 43/43, trước đó Apply 22/22 và Node 377/377 trên 1b2dae5; đều synthetic. Chrome manual chưa chạy; hai tài khoản không còn là gate của workflow self mới. Không có log pilot mới. QC gold đang làm; chỉ 8 gold P0 đã nghiệm thu trước đây, 52 mới chưa có số release cuối.

| Luồng / người | Làm ngay | Chờ trước khi chạy |
|---|---|---|
| Codex data ops | Hoàn tất package 04_tracking, 15 preflight local; tìm đúng 3 batch pilot A/B/practice 11 frame/batch; bàn giao đường dẫn và recipe/ZIP nếu được phép | Quyền DMD/derived, effective ACL trước chuyển data; không đọc gold |
| Quang | Chuẩn bị checkout/runtime baseline, kiểm truy cập đúng account khi được phép; không mở gold | Package hợp lệ, 15/15 preflight trên máy nhận rồi chạy 15 freeze theo runner; không cần đợi extension hoặc evaluator code |
| Claude extension | Hoàn thành single-annotator theo task đã giao; tự test, PR và package; cập nhật spec/UI/integration/runbook tương ứng | Không smoke bản đang sửa; synthetic Apply chỉ fixture/grant; DMD read-only chỉ quyền hợp lệ; không mở writer mới trong PR self |
| Dương | Xác nhận CVAT 2.83.0 và gold cũ nguyên vẹn; practice riêng nếu được cấp dữ liệu/quyền; không xem A/B trước | A/B chính thức sau khóa phiên bản/workflow, clip, order, tiêu chí, reviewer và logger. Manual A có thể trước B nếu thiết kế đã khóa và môi trường không đổi |
| Hạ | QC gold S01–S03, ghi quyết định theo revision thật; xác nhận metric/split thực tế, không nhập hash/JSON thủ công | Chấm sau prediction freeze + intake tương thích đã nghiệm thu; không cho Quang xem gold |
| Hùng | Phản hồi/sửa gold theo QC nếu được yêu cầu; giữ M4 evidence | Không thêm hướng nghiên cứu hoặc gold mới trước báo cáo trừ Lead giao |
| Hải | Điều phối, xác nhận còn thiếu một lần; chuẩn bị demo dự phòng từ package ổn định | Nghiệm thu single-annotator và pilot khi đủ gate; không tự approve nhãn mình |

### Blocker kỹ thuật mới: evaluator intake

Audit main cho thấy `research/tracking/run-manifest-tracking.mjs` xuất `vf046-manifest-freeze-v1` riêng từng method; `benchmark/evaluation/dmd_intake.py` chỉ nhận `vf046-offline-freeze-v1` gộp M0/M1/M2, revision r2, split dev và protocol 06/12. CLI evaluator yêu cầu --score-dev. Đây là không tương thích schema thực sự, không phải thiếu approval. Sau khi Codex hoàn tất handoff và pilot package, giao nhiệm vụ riêng cho lane evaluator (Lead/Codex hoặc Hạ nếu có writer được giao), không đụng tracker. Thiết kế adapter/intake riêng cho round mới, kiểm đủ 3 method/sequence, exact approval/source/runtime/config, mapping/image/seed/review/checksum, immutable lineage/slot state, split và gold release. Test synthetic positive/negative, regression P0, giữ nguyên file freeze cũ/mới; không giả chuyển schema, không nới gate để qua test. Hạ review độc lập trước chấm. Quang vẫn có thể chạy và freeze sau gate handoff, không phải chờ adapter xong.

Metric giữ eye-corner-midpoints-v1 nếu Lead/Hạ thực sự chốt round mới; NME undefined với neo không Visible, vẫn báo pixel/coverage. S01/S02 dev; S03/S04 khóa không tune, S05 báo riêng không tune (lịch sử: lý do "cùng nguồn pilot" chỉ đúng cho S05 R01 cũ, không đúng cho `S05_C01` hiện hành, xem mục đầu), không coi là độc lập subject/session. S04/S05 hiện chưa có gold target, chỉ coverage proposal/diagnostics nếu được phép; không chấm NME/coverage theo gold thiếu. Mục tiêu 60 gold hiện tại là inventory, không phải 60 đã QC. Không chọn config theo held-out.

### Pilot và demo

A/B/practice đã chuẩn bị 33 frame theo báo cáo; dùng đúng batch có mapping/checksum, không lấy gold hoặc 600 frame tracking thay thế. Handoff tooling Claude không chứa DMD; Codex cần cung cấp đúng path/recipe riêng. Kiểm quyền, annotator chưa thấy A/B, tương đương độ khó bằng mắt, cùng CVAT/máy, khóa thứ tự trước đo. B dùng self workflow đã nghiệm thu, không thêm chi phí reviewer seed/package không thuộc workflow. Nếu DMD chỉ đọc, gọi read-only assisted, không giả correction rate hoặc full Apply. Manual và assisted cùng số frame (11 mỗi lượt, gồm seed), tính từ bắt đầu tới Save cuối; log active/waiting/pause, QC cuối độc lập cả hai. Không dùng synthetic demo thay DMD pilot. Không đo A/B chính thức khi chưa khóa workflow và package; không đưa Dương xem B sớm.

Demo dự phòng tối 09/12: package ổn định đã kiểm, synthetic fixture được phép, seed/propagation/Apply/sửa/Save theo capability thật; nếu chưa smoke Chrome chỉ trình diễn evidence runtime đã có, ghi giới hạn. P0 NME đã nghiệm thu là bằng chứng dev riêng. Không hứa speedup chưa đo; không ép kết quả đẹp. Hoãn port M3/M4, 40 gold mới S04/S05, UI bổ sung, cleanup code/branch và research mới không chặn hai luồng chính.

### Quy tắc điều phối

Một xác nhận thực chất của Lead/Hạ đủ cho việc đã quyết; agent ghi hồ sơ, hash, manifest và thời điểm thật. Không hỏi lại nếu không có mâu thuẫn/thông tin mới. Không coi việc này là quyền bỏ kiểm kỹ thuật hoặc license/ACL. Không gán trùng nhiệm vụ đang chạy; không tự merge/push main. Không commit private data, thay config/freeze, đổi scope hoặc xóa lịch sử. Phân biệt code CI, runtime tự động, nghiệm thu người dùng và thực nghiệm thật.

---

## Snapshot lịch sử — đầu chiều 09/12

Mốc cập nhật chiều 09/12 trước Mentor Duty 10/12 và Demo Day 17/12. Đây là snapshot điều phối của Lead, không phải biên bản mentor, không cấp quyền dữ liệu hay thay thế quyết định review. Giữ nguyên [sprint 08–10/12](EXPERIMENT_SPRINT_2026-12-08.md) như kế hoạch lịch sử.

## 1. Trạng thái và nguồn bằng chứng

- **Đã kiểm GitHub:** main nền `1b2dae59b4391a71bb2c2fb5ab1d923d50ff0138`; backend, extension-core, Windows setup, extension-package và extension-publish đều success; tại thời điểm audit không còn PR mở. #65, #66, #67, #68, #69 đã merge. Không đồng nhất CI với nghiệm thu người dùng.
- **Đã kiểm inventory private:** ba revision gold S01/S02/S03 có 48/48/60 PNG tương ứng; mỗi target có original, annotated và face crop; technical có ZIP/XML, mapping và checksum. Đây là kiểm kê file tồn tại, không phải kiểm hash độc lập hay QC thị giác. Dương báo readback SHA256 S01 60/60, S03 72/72 khớp; Hùng đã bàn giao S02.
- **Theo cập nhật Lead:** Hải đã gán native và Save 3 seed mới, Hạ đã hoàn thành phần review ba seed theo báo cáo và đang QC khoảng một nửa gold mới. Chưa đối chiếu quyết định reviewer, revision/hash và gói release cuối; không ghi reviewed chỉ từ tin nhắn. Codex và Claude đang thực hiện các việc đã giao; Dương đã kiểm môi trường.
- **Theo báo cáo local:** không có log pilot thực đo, không có kết quả chấm gold mở rộng mới. Không chạy lại test hay benchmark trong lần cập nhật tài liệu này.

## 2. Dữ liệu và evaluation

| Sequence | Phân loại sử dụng | Gold target đã gán | Trạng thái |
|---|---|---:|---|
| S01 | Dev | 20 (4 cũ + 16 mới) | 4 cũ đã nghiệm thu; batch mới chờ QC release (lịch sử; hiện hành: 20 reviewed, xem mục đầu) |
| S02 | Dev | 20 (4 cũ + 16 mới) | 4 cũ đã nghiệm thu; batch mới chờ QC release (lịch sử; hiện hành: 20 reviewed) |
| S03 | Held-out đề xuất, khóa trước chấm | 20 | Đã gán, bàn giao; QC đang diễn ra (lịch sử; hiện hành: 20 reviewed) |
| S04 | Held-out đề xuất | 0/20 | Đã chuẩn bị input/seed theo báo cáo, chưa gán gold target |
| S05 | Held-out đề xuất | 0/20 | Đã chuẩn bị input/seed theo báo cáo, chưa gán gold target |

Inventory được báo cáo: 5 × 120 frame tracking, 100 gold target dự kiến; 60/100 gold đã gán, 8 gold P0 đã nghiệm thu, 52 mới chưa có thống kê release đã kiểm độc lập [lịch sử; hiện hành: 60 reviewed gold, xem mục đầu]. Seed không tính vào gold target. Không lấy số PNG preview làm số gold. Độ khó và độc lập subject/session của các sequence mới cần xác nhận từ provenance private; không tune S03–S05 hoặc chọn candidate theo kết quả held-out.

Hạ tiếp tục QC độc lập, ưu tiên hoàn tất từng batch; phản hồi ID/frame cụ thể, người gán sửa native và xuất revision mới. QC S01 cần kiểm mọi điểm Visible; S03 cần kiểm căn cứ thị giác của trạng thái mắt Occluded/Outside, không tự chuyển trạng thái chỉ để qua validator. Không xem prediction khi QC gold. Kiểm release, reviewer thật, checked_twice, hash và mapping theo [BENCHMARK](BENCHMARK.md). Giữ tất cả revision cũ. Chỉ báo reviewed count theo quyết định thực tế.

Có thể đánh giá thêm gold dev trên prediction freeze S01/S02 lịch sử nếu khớp chính xác source/input/seed/config/mapping/lineage và evaluator hỗ trợ frame set mở rộng; không overwrite P0 hoặc giả dùng freeze lịch sử như run mới. Nếu cần sửa evaluator, tạo nhiệm vụ/PR đúng scope và regression trước khi chấm.

## 3. Bằng chứng thực nghiệm hiện có

| Bằng chứng | Kết quả | Giới hạn |
|---|---|---|
| P0 dev r02 đã nghiệm thu | 8 gold, 399 eligible, 389 common support; NME common M0 21.3719%, M1/M2 4.2261%; giảm tương đối 80.2260%; coverage M1/M2 97.4937% | Hai chuỗi cùng session; không phải tổng quát hóa, correction hoặc time |
| P1 cache | Quang báo cáo median runtime giảm khoảng 32–44% tùy method/sequence; prediction parity được báo cáo | Opt-in, chưa thay default; runtime runner không phải thời gian gán; kiểm artifact riêng trước nghiệm thu |
| P2 factorial/audit (#62/#67) | 24 lượt báo cáo; 142800 nominal target slots, A00/M1 và A11/M2 parity theo báo cáo; analyzer audit đã merge | Nominal slot khác eligible gold; chưa có NME P2 được nghiệm thu |
| P3 và nghiên cứu tiếp (#68/#69) | Synthetic dev/test, manifest preflight, profiling; Adaptive Reference V2 cải thiện trên family acceleration/reversal nhưng generalization dev gate thất bại; affine normalization cải thiện illumination nhưng fail clean-control gate theo báo cáo PR #69 | Không đổi M1/M2 defaults, không dùng candidate nghiên cứu trong real-data baseline |
| M3 (#59) | Geometry prototype Python v0.2.1 đã merge | TS port/integration chưa phải sản phẩm đã nghiệm thu |
| M4 (#60/#66) | TS quality/policy và robustness tests đã merge | Không bật mặc định; warning/stop không chứng minh accuracy tăng |

Nguồn chi tiết: [mentor summary P0](../benchmark/evaluation/MENTOR_SUMMARY.md), [tracking sprint report](../research/tracking/VILAFIVE_TRACKING_SPRINT_FINAL_REPORT.md), [PR #69](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/69), [geometry](../research/geometry/README.md), [hardcases](../research/hardcases/README.md). Không cộng gộp các mẫu số khác nhau. Normalizer eye-corner-midpoints-v1 là protocol dev nội bộ, chưa có xác nhận mentor mới.

## 4. Critical path A — tracking handoff

Codex đang export 3 seed và chuẩn bị gói private. Không tạo task/gán lại nếu dữ liệu đã có. Reviewer seed phải khác annotator; kiểm quyết định review thật và hash của đúng revision. Kiểm lại seed S01/S02 lịch sử. Chuẩn bị effective config M0/M1/M2, exact source HEAD, compiled runtime/source hashes; Lead xem và phê duyệt độc lập trước khi tạo approval hợp lệ. Không lấy checkpoint main trong tài liệu này làm approval.

Theo [frozen real evaluation handoff](../research/tracking/FROZEN_REAL_EVALUATION_HANDOFF.md):
1. Xác minh quyền, input/mapping/checksum, reviewed seeds, taxonomy và config; khóa protocol/metric trước prediction.
2. Chỉ giao role 04_tracking được phép cho Quang, không có gold. Nếu thiếu seed/config/permission, giữ BLOCKED_DATA_HANDOFF.
3. Tạo 15 manifest riêng cho S01–S05 × M0/M1/M2; preflight đủ 15 trước khi chạy theo kế hoạch hiện hành. Không bỏ gate để chạy lẻ.
4. Freeze prediction, lineage, timing và checksum theo output revision mới. Không ghi đè run cũ. Chỉ sau freeze chuyển prediction hợp lệ tới evaluator.
5. Hạ chấm trên gold đã release; báo coverage, micro/macro/common NME, pixel error, PCK nếu protocol đã khóa, mẫu số, lost và invalid normalizer. Nếu chưa đủ điều kiện, công bố blocker, không suy số.

Quang giữ một branch `tracking/VF-046-optical-flow`; archive P2/P3 tags/bundle theo PR #69, không dọn tag. Lead đã đồng ý nghiên cứu offline conditional normalization V2, bounded FB retry, adaptive reference V3 và runtime parity; synthetic dev/test độc lập, không đổi default, không đọc gold, không sửa extension. Khi real handoff đủ điều kiện, ưu tiên evaluation thật. Không mở thêm hướng trước checkpoint.

## 5. Critical path B — extension và pilot

Theo báo cáo Claude: worktree riêng trên main nền 1b2dae5, build lại khớp artifact CI, 377/377 Node và Apply runtime 22/22 synthetic. M1/M2 default identity không đổi so với #65. Review lifecycle, combined runtime và smoke Chrome thông thường còn pending tại báo cáo; Claude đang xử lý tooling/acceptance. Không ghi chúng PASS trước evidence mới. DMD writer không được cấp; synthetic Apply giới hạn fixture/grant hợp lệ.

Theo báo cáo Dương: extension-build `00a1848` (v0.9.0 từ 1b2dae5), Chrome 158, logger monotonic và CSV private sẵn, chưa xem đoạn đo và chưa bấm giờ. CVAT local 2.81.0 không khớp guard 2.83.0. Lead ưu tiên chuẩn bị 2.83.0 an toàn: bảo toàn gold task/annotation, backup và xác minh restore/migration trước khi nâng; ưu tiên môi trường riêng nếu đủ tài nguyên. Không bypass version/authority; không reset database. Cả hai trial cùng môi trường.

Ba batch A/B/practice 11 frame, 1 seed + 10 target, đã chuẩn bị theo báo cáo Claude. Cần kiểm overlap R01, quyền dữ liệu, annotator chưa xem, độ khó tương đương bằng quan sát trước trial. Thống kê toàn ảnh không đủ chứng minh độ khó landmark. Seed builder đang làm: dùng XML/mapping/hash và quyết định reviewer thật, xuất đúng schema, fail closed; không giả review/grant. Không tự cấp quyền DMD.

### Hai phạm vi đo khác nhau

- DMD read-only (chỉ khi được phép): manual native vs native có overlay tham chiếu. Không Apply, điểm đặt mới là added, không gọi là correction của proposal. Nếu thiếu snapshot proposal, correction rate không xác minh được; ghi N/A và lý do.
- Synthetic full assisted (chỉ fixture/grant hợp lệ): demo Apply → review → sửa native → Save/reseed theo workflow đã nghiệm thu. Có thể đo time/correction riêng nếu có đối chứng tương đương và snapshot gốc; không ngoại suy sang DMD. Nếu không đủ đối chứng, chỉ gọi rehearsal/demo.

Theo [PILOT_PROTOCOL](../benchmark/evaluation/PILOT_PROTOCOL.md), khóa đoạn/thứ tự/guideline/tiêu chí correction/reviewer/thiết bị trước khi chạy. Practice riêng không tính. Đo từ bắt đầu công việc tới Save cuối: seed, review seed, package/load, processing, waiting, native review/correction/annotation, reseed, save; pause riêng. Ghi timeline không chồng lấn; tách công reviewer, latency và active/elapsed time. Correction unique ID trên target đã review đủ, không seed/reseed; added/missing/visibility/reverted riêng, giữ snapshot gốc nếu có. QC cuối cả hai trial độc lập; chỉ tính speedup/saving nếu phạm vi và chất lượng tương đương. Không tạo số giả, không ép deadline. Một annotator n=1 chỉ là pilot sơ bộ.

## 6. Việc còn lại và phân công

| Người / lane | Việc đang thực hiện / bước tiếp | Gate hoàn thành |
|---|---|---|
| Hải / Lead | Đã gán 3 seed; chốt quyền, approval config, runtime reviewer/smoke, pilot order và reviewer cuối | Quyết định thật, không tự review seed mình |
| Codex | Export/validate seed và chuẩn bị tracking package | Reviewed release + quyền + hash/config; không gold |
| Hạ | QC gold mới, đã báo phần review seed xong | Quyết định QC thật từng revision, sau đó evaluator |
| Dương | Pilot readiness; CVAT 2.83.0 an toàn; sửa gold nếu có feedback | Môi trường khớp, trial được duyệt, log thực |
| Claude | Pilot seed builder, lifecycle/combined, hướng dẫn smoke và package | Evidence đúng source/package, không DMD grant |
| Quang | Offline research đã duyệt; nhận handoff khi đủ gate | Freeze baseline hợp lệ, không đọc gold |
| Hùng | M4 evidence và phản hồi QC S02 | Sửa native nếu cần; không tự duyệt |

Không giao trùng task đang chạy. Hoãn 40 gold S04/S05, port/tích hợp M3/M4, UI không chặn pilot và dọn lịch sử đến sau 10/12, trừ khi Lead quyết khác. Không ép cả pilot và evaluation hoàn tất nếu điều kiện chưa đủ.

## 7. Checklist báo cáo 10/12

- [x] Xác minh main và CI, các PR tích hợp.
- [x] Gán 60 gold target theo báo cáo; kiểm inventory các batch mới.
- [x] Lead gán/Save 3 seed theo báo cáo.
- [ ] Xác minh reviewed seed release, quyền và config; giao Quang.
- [ ] QC độc lập từng gold revision, ghi số thực được release.
- [ ] Freeze/chấm mở rộng nếu đủ điều kiện; giữ P0 làm mốc.
- [ ] Lifecycle/combined và smoke Chrome thật, chỉ báo phần thực chạy.
- [ ] Dương chuẩn bị CVAT tương thích, đủ quyền; pilot nếu đủ gate.
- [ ] Thu log thực, QC cuối, tính time/correction nếu hợp lệ.
- [ ] Chốt báo cáo: phương pháp, baseline, ablation/negative results, dữ liệu, sản phẩm, bằng chứng và giới hạn.

**Mức tối thiểu ngày 10/12:** trình bày P0 đã nghiệm thu, tiến độ data/QC, nghiên cứu đã merge, demo synthetic/overlay trong phạm vi thực sự nghiệm thu, và blocker còn lại. Không gọi plan, số synthetic hoặc CI là kết quả pilot thực. Nếu không có time/correction mới, ghi chưa đo.

**11–16/12:** hoàn thành QC/evaluation và pilot còn thiếu; gán 40 gold còn lại nếu đủ quyền/nhân lực; chọn candidate dựa trên protocol khóa, giữ held-out; nghiên cứu/port M3/M4 chỉ khi bằng chứng và scope được Lead duyệt; ổn định demo 17/12. Đây là ưu tiên đề xuất, không cam kết kết quả.

## 8. Quyền và bảo mật

Không có thay đổi ACL, license, grant, tracker config, code, benchmark freeze hoặc annotation trong cập nhật này. Quyền dữ liệu dẫn xuất/consent và ACL thực tế từng account vẫn phải xác minh, không suy từ việc upload thành công. Không công bố raw/derived DMD, XML, tọa độ, source identifiers, private links/paths, token hoặc hash ảnh trong Git. Theo [DATA_HANDOFF](DATA_HANDOFF.md) và [AGENTS](../AGENTS.md).
