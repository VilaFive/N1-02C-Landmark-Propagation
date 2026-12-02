# Dữ liệu và bàn giao qua Drive

Quy chuẩn về kênh, quyền, cấu trúc folder, batch, revision/preview, provenance và review. **Trạng thái theo ngày** (đã upload gì, ai đã có quyền, cái gì còn pending) chỉ ghi ở [CHAT_HANDOFF](CHAT_HANDOFF.md). Nguồn DMD và cách chọn clip: [DATA_PROTOCOL](DATA_PROTOCOL.md). Cách agent nhận file: [START_HERE §3](START_HERE.md#3-dữ-liệu-trên-drive).

## 1. Kênh và giấy phép
GitHub dùng cho code, tài liệu, issue và aggregate không định danh. Google Drive private dùng cho dữ liệu, **chỉ khi permission/license cho phép**. Không đẩy data lên Git, kể cả repo private. Không tải hết 14 archive.

DMD chính thức dùng giấy phép CC BY-NC-ND 4.0 (https://dmd.vicomtech.org/, https://creativecommons.org/licenses/by-nc-nd/4.0/). Giấy phép cho chia sẻ bản gốc phi thương mại có attribution theo điều kiện, nhưng không cho phân phối bản adaptation; Drive private không tự cấp quyền chia sẻ clip/ảnh đã trích. Kiểm terms email/portal, quyền riêng tư và mentor/provider về shared storage, CVAT local, frame trích xuất, annotation và kết quả. Không chia sẻ link cấp quyền cá nhân, token, credentials hoặc toàn bộ archive. Nếu chưa có permission rõ: mỗi người xin access DMD riêng, lấy source gốc, tạo cùng frame range ở local theo recipe; chỉ trao đổi recipe/manifest phù hợp quyền. Không tải ảnh/clip lên bên thứ ba và không chặn nghiên cứu synthetic.

CVAT hiện chạy localhost trên từng máy; link không mở được từ máy khác. Không expose Docker/proxy/credentials qua Internet, không mở port. CVAT chung chỉ dùng khi mentor phê duyệt và có phân quyền tracker/gold. Chưa có quyền CVAT Online.

## 2. Cấu trúc folder và quyền
Folder cha Restricted, không dùng anyone-with-link. Viewer cả nhóm ở folder cha chỉ được phép **khi** từng folder con bật Limited access thật và đã kiểm từng tài khoản; nếu không thì gửi link folder con riêng. Quyền kế thừa Reader không phải là cách ly: kiểm ACL trực tiếp ở folder con. Lead gửi link riêng ngoài Git; agent không tự đổi quyền, không xin access toàn bộ Drive, không đồng bộ Drive vào Git clone.

| Folder | Nội dung | Ai được mở |
|---|---|---|
| 00_protocol | README/hướng dẫn, guideline BP1, config chuẩn, ID clip ẩn danh, frame mapping, danh sách task; không raw data/secret | Tất cả |
| 01_seed | 2 ảnh seed S01/S02 và nhãn | Lead + reviewer được giao |
| 02_gold_m2 | 4 ảnh target (2 S01, 2 S02) và nhãn | Dương + evaluator/reviewer |
| 03_gold_m3 | 4 ảnh target còn lại (2 S01, 2 S02) và nhãn | Hùng + evaluator/reviewer |
| 04_tracking | 2 chuỗi 120 frame đúng thứ tự, `input/reviewed_seed`, config method, proposal chưa chỉnh | Quang + Lead; **không gold** |
| 05_evaluation | Gold độc lập, snapshot prediction đóng băng từ 04, QC log, aggregate NME/coverage, log pilot | Hạ + reviewer độc lập/Lead khi cần; không cấp cho tracker |
| 06_report | Aggregate kết quả, demo/chứng cứ được phép | Tất cả |

Cùng một ảnh nguồn có thể có ở cả tracker và gold, nhưng nhãn gold phải ẩn với tracker. Không chuyển nhãn gold vào 04.

## 3. Batch: nội dung và frame
Frame index là **frame gốc, đếm từ 0**; index CVAT trên máy thành viên có thể khác, nên luôn dùng `mapping.csv`.

| Batch | Frame gốc |
|---|---|
| Seed | S01 3900, S02 690 |
| Gold Dương | S01 3930, 3960; S02 720, 750 |
| Gold Hùng | S01 3990, 4019; S02 780, 809 |
| Tracking | S01 3900–4019, S02 690–809, stride 1 |
| Evaluation | nhận gold/nhãn và proposal riêng, sau khi prediction đã đóng băng |

Mỗi batch có README.vi.md, `mapping.csv`, `taxonomy_vf50.json`, `annotation_status.csv`, `checksums.sha256`, recipe, `input/`, `output/`. Hằng ngày chỉ cần `input/`, `mapping.csv`, `output/`; metadata/recipe giữ để truy xuất nguồn. `taxonomy_vf50.json` cũ chỉ mô tả topology: gán nhãn dùng config BP1 chuẩn `scripts/vf50_bp1_labels.json` (bản trong 00_protocol). Không sửa ảnh/hash.

## 4. Revision output: ảnh preview ở gốc, dữ liệu máy đọc trong `technical/`
Mỗi lần export là một revision mới; không ghi đè revision cũ.
```text
<folder vai trò>/output/Sxx/<task>-BP1-<ngày hoặc revision>/
  <frame>.original.png      bytes gốc, khớp SHA256 trong mapping
  <frame>.annotated.png     độ phân giải gốc, đủ ID/cạnh/state
  <frame>.face.png          crop phóng to từ ảnh gốc; bbox/scale ghi trong manifest
  README.preview.vi.md      cách đọc ảnh, trạng thái review, link tới technical/
  technical/                XML/ZIP export, JSON native/normalized, mapping, manifest,
                            checksums (lịch sử + checksums.preview.sha256), form review
```
Reviewer mở PNG trực tiếp trên Drive; **không phải tải ZIP**. Agent và evaluator đọc `technical/`.

## Preview để review seed và gold BP1
Sau khi Save và export, agent của Lead/TV2/TV3 tạo preview trong batch được cấp quyền.

**Đầu vào.** Ảnh gốc khớp SHA256 trong mapping và tọa độ export. XML Shape phải có đúng 7 skeleton, 50 ID cho một driver. XML không chứng minh phiên bản BP1, nên kiểm thêm manifest/guideline. Track, thiếu ID, sai mapping/hash hoặc kích thước: dừng và báo người gán. Không tạo overlay gold khi chưa nhận nhãn.

**Vẽ.**
- Không dùng model, không dùng ảnh do AI sinh, không tự sửa ID/visibility, không tự duyệt.
- Ký hiệu: V chấm đặc = Visible; O ô vuông rỗng = Occluded. Outside được liệt kê đủ ID nhưng không vẽ tọa độ. Đường mảnh nối chữ tới điểm là callout, không phải cạnh skeleton.
- Không đổi bên/ID theo x; vị trí chữ chỉ để dễ đọc.
- Crop dựa vào bounds landmark cộng padding, không dùng face detector. Tất cả Outside thì dùng toàn khung.
- XML giữ độ chính xác export (thường 2 số lẻ); không sửa tọa độ để hai nguồn khớp nhau.

Renderer local `scripts/render_vf50_review.py` đang được phát triển riêng, chưa có trên main. Khi merge, lệnh và tham số theo docstring của script.

**Chọn ảnh.**
- Batch ≤20 ảnh đã gán: preview đủ.
- Batch lớn: 12 ảnh cách đều theo thứ tự export, thêm ví dụ đầu tiên của từng visibility thực sự có. Manifest ghi tổng số và chỉ số được chọn. Đây là mẫu để xem, không thay review đầy đủ và không chứng minh đã bao phủ góc mặt/ánh sáng/ca khó.
- Agent mở PNG kiểm độ rõ, chữ, topology/state, ảnh toàn khung và crop trước khi upload.

**Upload và provenance.**
- Upload PNG trực tiếp vào đúng `01_seed/output/Sxx/<revision>`, hoặc `02_gold_m2`/`03_gold_m3/output/Sxx/<revision>`, không chỉ upload ZIP. Đọc metadata/ACL folder trước; tracker không có gold.
- Sau upload/move: list lại số file, kiểm parent/file ID, tải raw để so SHA256, kiểm mọi link hiện hành. Thêm link Drive thật vào README.preview; không dùng link tải tạm.
- Khi tổ chức lại một revision đã có:
  - ghi bảng đường dẫn cũ → mới kèm hash;
  - chỉ di chuyển file đã xác minh; giữ Drive file ID/revision/bytes; không xóa bản gốc;
  - README cũ giữ lại, đánh dấu là lịch sử;
  - giữ `checksums.sha256` lịch sử. `technical/checksums.preview.sha256` dùng đường dẫn tính từ root revision.
- Manifest ghi mapping/frame gốc, source hash, bbox/scale và `pending_review`. Preview không phải nhãn mới và không chứng minh đã duyệt.
- Code/hướng dẫn generic có thể đặt ở 00_protocol; ảnh/nhãn tuyệt đối không ở 00_protocol hay Git.

## 5. Review và chuyển seed
Reviewer độc lập phải được mở cả ảnh nguồn và annotation (preview + `technical/`). Reviewer ghi quyết định `reviewed` hoặc `needs_correction`, kèm revision/hash và ID cần sửa. Giữ `pending_review` cho tới khi có quyết định thật. Cần sửa thì người gán sửa trên CVAT native rồi export revision mới.

Chỉ seed `reviewed` và metadata cần thiết được Lead copy vào `04_tracking/input/reviewed_seed`. Gold không bao giờ vào 04. Báo qua Zalo bằng link, không gửi file rời. Hạ bận thì Lead chỉ định reviewer độc lập khác (ví dụ Dương làm backup). Không ai tự duyệt nhãn của mình. Evaluation nhận gold và prediction đóng băng riêng.

## 6. Không được
- Đưa ảnh, nhãn, link Drive riêng, MSSV, token hay định danh nguồn vào Git, issue hoặc file batch công khai. Issue chỉ ghi trạng thái và aggregate không định danh.
- Tạo gold bằng model; đưa data vào dịch vụ AI chưa được phép; tự upload/chia sẻ/sửa quyền.
- Mở batch người khác dựa trên quyền kế thừa, trừ reviewer được giao.
