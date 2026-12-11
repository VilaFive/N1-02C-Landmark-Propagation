> **Lịch sử — không dùng để thực hiện pilot hiện hành.** Xem [Checkpoint 11/12](../../docs/CHECKPOINT_2026-12-11.md#3-pilot--chưa-đo) và package pilot 0.10.2 do Lead bàn giao riêng. Native Apply có grant; cùng 31 frame và seed, Manual trước Assisted. Không dùng protocol 11 frame/overlay-only cũ.

# Assisted B (overlay-assisted read-only) — memo quyết định cho Lead, và checklist acceptance Practice

Trạng thái: **bản đề xuất; Lead đã review hướng recovery (09/12/2026, main `19d4157`) nhưng B chưa được khóa** — chỉ khóa sau kết quả Practice và Lead duyệt. Hướng Lead: ưu tiên quy tắc 1. Không mở A/B, không đổi protocol chính thức, không đổi code. Thuật ngữ: [GLOSSARY](../../docs/GLOSSARY.md). Protocol: [PILOT_PROTOCOL](PILOT_PROTOCOL.md).

## 1. Điều cần quyết
Trên DMD extension chỉ đọc. B vì vậy là "gán tay có overlay tham khảo": annotator vẫn tạo mọi nhãn native, correction là N/A, chưa có bằng chứng giảm thao tác. Cần Lead chốt: (a) có chạy B thăm dò hay hoãn; (b) nếu chạy, dùng quy tắc cách làm B nào (mục 4). Không có quy tắc khóa trước thì thời gian B không tái lập được.

## 2. Hành vi hiện tại đã kiểm trong code và test (main `19d4157`)
| Sự kiện | Hành vi | Nguồn |
|---|---|---|
| Bấm Bắt đầu tracking (self) | Đọc lại nhãn trên màn hình, gắn làm seed, chạy M2 tuần tự tới frame cuối; mỗi draft lưu thêm một bản tham chiếu RAM | `step-session.ts` `startSelf` (:148), `run` (:281 `references.set`) |
| Sửa/gán nhãn native ở frame k sau seed | Hủy lần chạy đang diễn ra, **xóa mọi draft từ k trở đi** (`hiddenFrom=k`), vòng tròn proposal biến mất ở k, k+1, …; tạm dừng và yêu cầu Start lại | `step-session.ts` `nativeEdited` (:52); `lineage.ts` `onFrameEdited` (:85-88), `show` (:79) |
| Sau đó ở frame j>k | Hiện dấu `+` vàng (tham chiếu chỉ đọc của lần chạy trước) kèm danh sách chọn ID/nhóm; Start **không bật** ở j (Start thuộc frame đã gán k) | `getReferenceState`; test `self-seed.test.mjs:128-135` |
| Đứng tại frame k đã gán đủ 50 điểm, còn frame phía sau chưa gán | Start bật (ứng viên seed). Bấm: seed mới, generation mới, chạy lại **từ k đến cuối**, xóa dấu `+` cũ | `startSelf`, `clear` (:43), `fromCandidate` (:129) |
| Sửa nhãn trong lúc đang chạy | Hủy lần chạy (phải chờ chạy xong hoặc Dừng trước khi gán) | `nativeEdited` → `cancel()` |
| Có frame phía sau đã gán sẵn | Chặn Start từ seed cũ ("Frame n có nhãn native…") | `barrier` (:133) |

Hệ quả: nhãn native ở một frame luôn làm mất proposal dạng vòng tròn từ đó trở đi. Trong B đọc-chỉ, annotator **bắt buộc** gán native ở mọi frame, nên chỉ còn hai cách đi tiếp: dùng dấu `+` của lần chạy đầu, hoặc reseed.

## 3. Chi phí chưa đo
Thời gian xử lý một bước M2 trên ảnh DMD 1280×720 trong Chrome **chưa có số đo** (số hiện có là synthetic 256×192 trên Node). Practice của Dương là lần đo đầu tiên: ghi `processing` (từ bấm Bắt đầu tới "Đã tạo đề xuất") cho lần chạy 10 bước. Gọi đó là `t10`; giả sử cost tuyến tính theo số bước, `t_step ≈ t10 / 10`.

## 4. Hai quy tắc B (đều deterministic)
Đoạn 11 frame: frame 0 là seed, frame 1–10 là target.

| | **Quy tắc 1 — Start một lần** | **Quy tắc 2 — reseed sau mỗi frame đã gán** |
|---|---|---|
| Cách làm | Gán seed, Start một lần, chờ xong. Ở frame 1 xem vòng tròn; từ frame 2 trở đi dùng dấu `+` của lần chạy đầu. Không bấm Start lại. | Gán seed, Start, chờ xong. Gán frame 1 → ngay tại frame 1 bấm Start, chờ xong → gán frame 2 → Start… cho tới frame 9 (frame 10 là cuối, không Start). |
| Số lần Start | 1 | 10 (1 + 9 reseed) |
| Số bước tracking phải chờ | 10 | 10+9+…+1 = **55** (≈5,5× quy tắc 1) |
| Thời gian chờ ước lượng | ≈ `t10` | ≈ `5,5 × t10` |
| Proposal tại mỗi frame | Từ frame 2: dấu `+` không nhãn ID, sai số tích lũy 1–10 bước từ seed gốc. Cần mở danh sách chọn ID/nhóm nếu muốn xem ID | Vòng tròn mới, chỉ lệch 1 bước kể từ nhãn vừa gán; không cần danh sách `+` |
| Thao tác UI thêm | Thao tác với danh sách tham chiếu `+`; panel báo "Cần seed mới" (disabled) ở mỗi frame sau khi gán frame 1 | 9 lần bấm Start + 9 lần chờ |
| Giá trị với câu hỏi đề | Đo "lan truyền một lần qua 10 frame" nhưng mất overlay dạng vòng tròn ngay sau frame 1 | Đo vòng lặp sản phẩm thực (seed → proposal → gán → reseed) nhưng chi phí chờ gấp 5,5× và nằm vào `T` |
| Rủi ro tái lập | Thấp (không có lựa chọn của người dùng) | Thấp nếu bước chờ luôn chạy hết; thêm biến thiên nếu annotator Dừng giữa chừng — cấm trong quy tắc |

Không đề xuất quy tắc "reseed khi cần": chủ quan, không tái lập.

**Hướng Lead (09/12/2026):** ưu tiên **quy tắc 1** (Start một lần, dùng dấu `+`), nếu Practice chứng minh tham chiếu đủ rõ để người gán sử dụng (mục 10, 11, 14, 15 của checklist). Quy tắc 2 chỉ xem xét nếu quy tắc 1 không phù hợp **và** chi phí reseed chấp nhận được. Không đặt ngưỡng `t10` tùy tiện: `t10` là dữ kiện để Lead cân nhắc chi phí, không phải ngưỡng tự động. B chưa khóa chính thức. Với mọi trường hợp: ghi `processing` riêng, ghi mỗi lần Start vào `notes`, báo `T_active` kèm và không kèm `processing`.

## 5. Điều kiện hoãn B (khuyến nghị hoãn thay vì đo workflow không ổn định)
Hoãn B và chỉ giữ Manual A + Practice nếu Practice cho thấy một trong các điều sau: Start/Dừng/Tiếp tục không ổn định trên Chrome thật; `t10` quá lớn để quy tắc nào cũng chấp nhận được; annotator không phân biệt được vòng tròn/dấu `+`/trạng thái "Cần seed mới" sau hướng dẫn; overlay không đọc được trên viewport CVAT thật; lỗi mất đồng bộ frame/job. Khi đó B (nếu còn thời gian) dùng demo synthetic có Apply và gọi đúng là diễn tập.

## 6. Báo cáo nếu tiếp tục B read-only
Thời gian là thăm dò: tách `processing`/`waiting`/active/`pause`; correction = N/A (không có snapshot proposal); n=1, thứ tự cố định; QC cuối độc lập cho cả A và B; chi phí setup báo riêng; không khẳng định speedup tổng quát; không gọi B là gán nhãn tự động hay giảm thao tác.

## 7. Kiểm trước khi mở A/B (kết quả kiểm trên metadata private, không mở gold)
| Hạng mục | Kết quả | Mức chắc |
|---|---|---|
| Nguồn video A/B/Practice | Cùng một video nguồn, riêng; **khác** nguồn của S01/S02, S03, S04, S05_C01 theo `source_recipe` (so sánh SHA256 nguồn) | Đã đối chiếu hồ sơ; không đọc gold |
| Frame gốc | Ba đoạn 11 frame liên tiếp, không giao nhau và không giao với khoảng frame của S01–S05 (khác video) | Đã đối chiếu |
| Trùng R01/R02/gold | Không có trong hồ sơ nguồn | Đã đối chiếu hồ sơ |
| Lưu ý hồ sơ cũ | Đã Lead xác nhận: `S05_C01` hiện hành **khác** nguồn pilot; chỉ S05 R01 lịch sử cùng nguồn pilot (Codex đã đối chiếu metadata). Provenance cũ là lịch sử. S05 giữ evaluation-only, no-tune, báo riêng | Đã chốt (provenance) |
| Original frame/identity khớp mapping | Mapping 11 hàng, frame liên tiếp (script tạo task kiểm); Practice đã báo 11/11 checksum PASS | Theo báo cáo, chưa kiểm lại |
| Độ khó tương đương | Thống kê toàn ảnh của A và B rất gần nhau (độ sáng, độ nét, chuyển động) nhưng **chưa có duyệt thị giác local** của Lead; thống kê ảnh không chứng minh độ khó landmark | **UNVERIFIED** |
| Thứ tự trial | Chưa khóa | Chờ Lead |
| Annotator chưa xem A/B | Chưa xác nhận; Practice cùng video, cùng chủ thể (làm quen bình thường nhưng ảnh hưởng học) | **UNVERIFIED**, Lead xác nhận |
| Logger | Có logger đơn điệu, kiểm khoảng trống/chồng lấn; phase do người bấm tay ở cửa sổ khác; không tự ghi Start/Stop; mất đồng hồ khi reload trang logger; chưa dùng thử bởi annotator | Chưa kiểm thực tế |
| QC cuối | Dự kiến giao Hạ; cần xác nhận trước A/B | Chờ xác nhận |

## Practice — checklist acceptance
Mục đích: biết extension `19d4157` có dùng được trên DMD thật trong Chrome. **Không ai tự đánh PASS thay Dương**: Dương (và Lead khi quan sát) điền cột kết quả bằng pass/fail kèm ảnh chụp panel, lưu ở vùng private, không đưa lên Git/AI. Không đổi extension giữa buổi.

| # | Kiểm | Cách kiểm | Kết quả (người làm điền) |
|---|---|---|---|
| 1 | Bản đúng | `build-info.json` ghi commit `19d4157…`; tên "VilaFive N1-02C — CVAT Assistant (Dev)" | |
| 2 | Quyền | Nạp tệp quyền self; F5; V hiện, panel không đòi review/reviewer | |
| 3 | Chưa có seed | Frame 0 chưa đủ 50 điểm: panel nói gán đủ 50 điểm rồi Bắt đầu | |
| 4 | Start | Frame 0 đủ 50 điểm, Save; "Sẵn sàng"; bấm Bắt đầu tracking chạy được, không hộp thoại xác nhận khác | |
| 5 | Processing | Ghi thời gian từ bấm Bắt đầu tới "Đã tạo đề xuất" cho 10 bước (`t10`), bằng đồng hồ ngoài | |
| 6 | Proposal | Frame 1…10 có vòng tròn mỏng, đúng vị trí tương đối, không chặn chuột/kéo điểm của CVAT | |
| 7 | Stop/Resume | Dừng giữa chừng rồi Tiếp tục; tiến độ tiếp, không lỗi | |
| 8 | Điều hướng frame | Đổi frame bằng CVAT trong lúc chạy và sau khi xong; overlay đúng frame, không còn overlay cũ | |
| 9 | Hiểu read-only | Dương nói lại được: không có Apply, tự tạo nhãn native, proposal không phải nhãn | |
| 10 | Gán và dấu `+` | Gán native frame 1: vòng tròn từ frame 1 trở đi biến mất, frame 2 hiện dấu `+`; panel nói gì? Có hiểu không? | |
| 11 | Reseed | Đứng tại frame đã gán đủ 50 điểm, bấm Bắt đầu: proposal mới từ frame đó; dấu `+` cũ biến mất | |
| 12 | Save/reload | Save bằng CVAT, F5: nhãn đã Save còn; proposal và seed trong RAM mất; Bắt đầu lại từ frame đã gán dùng được | |
| 13 | Đổi job / mất quyền | Mở job khác: overlay biến mất, không rò sang job khác; (nếu thử) thu hồi quyền dừng ngay | |
| 14 | Panel và viewport | Panel 232px có che vùng thao tác không; kéo/thu gọn dùng được; panel có cao quá khi hiện danh sách `+` không | |
| 15 | Thông báo | Chép nguyên văn mọi thông báo gây hiểu nhầm (đặc biệt "cần seed được duyệt…") | |
| 16 | Quyết định B | Dựa trên mục 3–5: Lead khóa quy tắc 1 (ưu tiên), quy tắc 2 hoặc hoãn B | Lead |

## Đề xuất copy-only (F7) — chưa thực hiện, chờ Dương xong Practice và Lead duyệt
Chỉ đổi chữ, không đổi contract, mode mặc định, authority hay tracker. Phải rẽ nhánh theo mode vì chế độ independent có test harness kiểm chữ nguyên văn (`research/lead-integration/verify_review_lifecycle_runtime.mjs:88`).

| Vị trí | Hiện tại | Đề xuất self | Giữ nguyên independent |
|---|---|---|---|
| `step-session.ts:133` (barrier) | `Frame n có nhãn native; cần seed được duyệt tại đó` | `Frame n đã có nhãn native; đứng tại frame đó (đủ 50 điểm) rồi bấm Bắt đầu để dùng nhãn hiện tại làm seed` | Giữ chữ cũ (có thể thêm "review độc lập") |
| `step-session.ts:283` (xong) | `Đề xuất chưa duyệt; Apply chưa được cấp quyền` | `Đề xuất tham khảo, chưa phải nhãn; Apply chưa được cấp quyền` | Giữ |
| Mode không có `seedMode` | `Chưa có seed reviewed khớp nội dung` | — | Thêm tên chế độ: `Job này ở chế độ review độc lập; cần seed review độc lập` |
Câu chữ đúng: self = "sử dụng nhãn native hiện tại làm seed"; independent = "job yêu cầu seed review độc lập". Các câu `Đề xuất N điểm · chưa duyệt` (model.ts) và test `/chưa duyệt/` giữ nguyên để không đụng test UI. `model.ts:48,61` chỉ là fallback khi `reason` rỗng; self/independent đều có `reason` nên không cần sửa.

## Đề xuất F6 — trang options (chưa thực hiện, chờ Lead duyệt)
`extension/demo.html:9-12`: giữ "Tệp cấp quyền" làm mục chính; đưa "Seed đã review" và "Quyền Apply riêng (chỉ synthetic)" vào một `<details>` có nhãn "Nâng cao — benchmark/synthetic", mặc định đóng. Không đổi script, không xóa code hay quyền. Không làm khi Dương còn đang Practice (đổi package).
