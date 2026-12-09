# Checkpoint Build Phase — 09/12/2026

Mốc cập nhật chiều 09/12 trước Mentor Duty 10/12 và Demo Day 17/12. Đây là snapshot điều phối của Lead, không phải biên bản mentor, không cấp quyền dữ liệu hay thay thế quyết định review. Giữ nguyên [sprint 08–10/12](EXPERIMENT_SPRINT_2026-12-08.md) như kế hoạch lịch sử.

## 1. Trạng thái và nguồn bằng chứng

- **Đã kiểm GitHub:** main nền `1b2dae59b4391a71bb2c2fb5ab1d923d50ff0138`; backend, extension-core, Windows setup, extension-package và extension-publish đều success; tại thời điểm audit không còn PR mở. #65, #66, #67, #68, #69 đã merge. Không đồng nhất CI với nghiệm thu người dùng.
- **Đã kiểm inventory private:** ba revision gold S01/S02/S03 có 48/48/60 PNG tương ứng; mỗi target có original, annotated và face crop; technical có ZIP/XML, mapping và checksum. Đây là kiểm kê file tồn tại, không phải kiểm hash độc lập hay QC thị giác. Dương báo readback SHA256 S01 60/60, S03 72/72 khớp; Hùng đã bàn giao S02. 
- **Theo cập nhật Lead:** Hải đã gán native và Save 3 seed mới, Hạ đã hoàn thành phần review ba seed theo báo cáo và đang QC khoảng một nửa gold mới. Chưa đối chiếu quyết định reviewer, revision/hash và gói release cuối; không ghi reviewed chỉ từ tin nhắn. Codex và Claude đang thực hiện các việc đã giao; Dương đã kiểm môi trường.
- **Theo báo cáo local:** không có log pilot thực đo, không có kết quả chấm gold mở rộng mới. Không chạy lại test hay benchmark trong lần cập nhật tài liệu này.

## 2. Dữ liệu và evaluation

| Sequence | Phân loại sử dụng | Gold target đã gán | Trạng thái |
|---|---|---:|---|
| S01 | Dev | 20 (4 cũ + 16 mới) | 4 cũ đã nghiệm thu; batch mới chờ QC release |
| S02 | Dev | 20 (4 cũ + 16 mới) | 4 cũ đã nghiệm thu; batch mới chờ QC release |
| S03 | Held-out đề xuất, khóa trước chấm | 20 | Đã gán, bàn giao; QC đang diễn ra |
| S04 | Held-out đề xuất | 0/20 | Đã chuẩn bị input/seed theo báo cáo, chưa gán gold target |
| S05 | Held-out đề xuất | 0/20 | Đã chuẩn bị input/seed theo báo cáo, chưa gán gold target |

Inventory được báo cáo: 5 × 120 frame tracking, 100 gold target dự kiến; 60/100 gold đã gán, 8 gold P0 đã nghiệm thu, 52 mới chưa có thống kê release đã kiểm độc lập. Seed không tính vào gold target. Không lấy số PNG preview làm số gold. Độ khó và độc lập subject/session của các sequence mới cần xác nhận từ provenance private; không tune S03–S05 hoặc chọn candidate theo kết quả held-out.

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
