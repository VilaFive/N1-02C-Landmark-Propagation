# Cài và cập nhật VilaFive

Cần Git (hoặc GitHub Desktop), quyền vào repo private và Chrome/Edge cho phép Developer mode. Không cần Node.js, Python hay chạy script cho người chỉ dùng extension. Không dùng Git: tải ZIP bản 0.10.2 cố định theo commit, xem [QUICK_START](QUICK_START.vi.md).

## Cài lần đầu
Phần phân phối đã merge và branch `extension-build` đã xuất thành công. Cài demo hiện tại bằng:
```powershell
git clone --single-branch --branch extension-build https://github.com/VilaFive/N1-02C-Landmark-Propagation.git VilaFive-Extension
```
Mở chrome://extensions hoặc edge://extensions → Developer mode → Load unpacked → chọn đúng thư mục VilaFive-Extension (manifest.json nằm ngay root). Giữ nguyên đường dẫn. Nếu đã load dist cũ, chuyển sang folder mới một lần. GitHub Desktop: clone repo vào folder riêng, chọn branch extension-build rồi Load unpacked folder đó.

## Mỗi lần cập nhật
Lưu công việc CVAT theo quy trình cho phép, dừng tracking. Mở terminal trong folder đã clone:
```powershell
git pull --ff-only
```
Hoặc bấm Pull origin trong GitHub Desktop khi đang ở extension-build. Vào trang extensions, bấm Reload trên VilaFive, refresh tab CVAT. Không Remove/Load lại, không build, không chạy script, không tải ZIP. Browser không tự reload unpacked extension từ Git; không tự reload trong lúc đang gán nhãn. Không sửa/commit trực tiếp branch generated. Nếu pull lỗi, giữ bản cũ và hỏi Lead; không reset dữ liệu. 
Main là source; extension-build do CI xuất bản sau khi toàn bộ main checks pass, chỉ runtime đã build + build-info.json (source SHA/run). PR chưa merge hoặc CI fail không cập nhật branch. Kiểm tra [branch](https://github.com/VilaFive/N1-02C-Landmark-Propagation/tree/extension-build) và [Actions](https://github.com/VilaFive/N1-02C-Landmark-Propagation/actions/workflows/ci.yml) trước lần clone đầu. Nếu publisher báo skip stale, phiên bản hiện có là bản đã publish gần nhất; Lead rerun main khi cần. Không force push; publisher serialize và kiểm tra source main trước push. Bản ZIP cũ còn trên Actions làm fallback khẩn cấp, không dùng hằng ngày. 
Icon V chạy trực tiếp trên CVAT local 2.83.0. Tracking (M2) hoạt động khi job có tệp quyền đọc pixel và seed hợp lệ theo chế độ của job (xem "Chế độ seed" bên dưới). Bản phân phối không chứa job ID hay mapping của máy Lead.

Cấp quyền một lần: bấm icon VilaFive trên thanh extension → chọn tệp quyền local do Lead chuẩn bị từ inventory được phép → Cấp quyền → refresh tab CVAT. Tệp chỉ có origin local, job/driver identity và mapping frame; không chứa credentials hay nhãn. Quyền lưu trong extension qua Git Pull/Reload, không cần build/script/server phụ mỗi lần cập nhật. Khi đổi quyền hoặc thu hồi, phiên đang mở dừng ngay; refresh tab để nạp quyền mới. Gold phải ở tài khoản/job riêng, ngoài allowlist. Không chia sẻ tệp local hay mở proxy ra mạng khi chưa được phép.

Chỉ localhost/127.0.0.1:8080 được hỗ trợ; không CVAT Online, không auto-apply/save. Developer làm source trong worktree khác; npm build chỉ dành cho dev/CI.

Đọc pixel cần `readPixels: true` riêng từng job trong tệp quyền; grant cũ chỉ đọc metadata/annotation, không tự mở rộng. Nạp lại tệp qua trang cấp quyền rồi refresh CVAT. Không lưu ảnh/nhãn vào cấu hình quyền. Quyền đọc pixel **không** cấp quyền ghi. Apply cần thêm **quyền Apply theo job** do Lead cấp (mục bên dưới); thiếu quyền đó extension chỉ hiện proposal tham khảo.

# Chế độ seed

Chế độ chọn **theo từng job trong tệp quyền do Lead cấp**, không hỏi người dùng.

| | Self (workflow annotator) | Independent (benchmark/seed freeze) |
|---|---|---|
| Khóa trong tệp quyền | `"seedMode": "self"` (bắt buộc kèm `"readPixels": true`) | thiếu khóa hoặc `"independent"` (mặc định) |
| Seed | Nhãn native hiện tại; bấm **Bắt đầu tracking** là xác nhận | Gói reviewed hoặc review độc lập bằng tài khoản thứ hai |
| Cần reviewer/receipt/issue/XML/gói seed | Không | Có |
| Là bằng chứng độc lập | Không (seed `self:` chỉ trong RAM) | Có |

Job không có `seedMode` chạy chế độ independent: panel sẽ chờ bằng chứng review. Nếu bạn là annotator và thấy yêu cầu review độc lập, báo Lead sửa tệp quyền; đừng tự tìm gói reviewed.

## Mẫu tệp quyền self mode (placeholder)

Tệp chỉ chứa origin, định danh job và mapping frame. Không chứa token, mật khẩu, nhãn, pixel, ID Drive hay link riêng. Không commit tệp thật lên Git.

```json
{
  "origin": "http://localhost:8080",
  "version": "2.83.0",
  "jobs": {
    "<JOB_ID>": {
      "sequenceId": "<SEQUENCE_ID>",
      "ungroupedDriverId": "driver",
      "readPixels": true,
      "seedMode": "self",
      "originalFrames": {"0": "<ORIGINAL_FRAME_0>", "1": "<ORIGINAL_FRAME_0 + 1>", "…": "…"}
    }
  }
}
```

- `origin`: chỉ `http://localhost:8080` hoặc `http://127.0.0.1:8080`. `version`: chỉ `"2.83.0"`; CVAT khác phiên bản thì extension tắt, không bypass.
- Khóa job là số ID job CVAT (từ URL `/tasks/<TASK>/jobs/<JOB>`). `sequenceId`: chữ, số, `_`, `-`, tối đa 80 ký tự.
- `ungroupedDriverId` (hoặc `groupFaces`: CVAT group id → face id): định danh ổn định của skeleton người lái.
- `originalFrames`: frame CVAT (từ 0) → frame gốc, **tăng nghiêm ngặt** và phải phủ mọi frame của job. Tracking chỉ chạy trên frame liền kề trong nguồn gốc; mapping sai hoặc lỗ hổng làm Start bị khóa.
- `readPixels`: bắt buộc `true` ở self mode. Tệp quyền đọc không có khóa nào cấp quyền ghi/Apply (quyền Apply là tệp riêng, xem dưới).

Nạp: icon VilaFive → "Tệp cấp quyền" → Cấp quyền → F5 tab CVAT. Thao tác này **thay** quyền đã nạp trước đó trong profile.

## Seed đã được review (chỉ independent/benchmark)

Phần "Seed đã review" và "Quyền Apply riêng" ở trang quyền không dùng cho annotator self mode. Sau khi Lead cấp quyền job/pixel và gói reviewed hợp lệ (quyết định reviewer độc lập đã được Lead xác minh), chọn `manifest.reviewed.json` và `seed.normalized.reviewed.json`, bấm **Nạp seed đã duyệt**, refresh CVAT. Nhập gói không phải thao tác duyệt mới. Sai hash/nội dung native thì Start bị khóa. Quyền Apply synthetic chỉ cho fixture `vf-apply-noise-v1`; DMD dùng quyền Apply theo job. Extension không tự Save.

## Quyền Apply theo job (Lead cấp)

Apply ghi proposal thành nhãn native **chưa Save** qua API plugin công khai của CVAT, bằng phiên đăng nhập CVAT đang mở của annotator. Không có đăng nhập riêng, không lưu mật khẩu/token. CVAT vẫn quyết định quyền khi Save; extension kiểm thêm tài khoản đang đăng nhập là chủ task, người được giao job/task hoặc admin (đọc `GET /api/users/self`, `/api/jobs/<id>`, `/api/tasks/<id>`), không đủ thì khóa Apply.

Lead cấp trên máy annotator (hoặc xuất tệp để nạp): icon VilaFive → **Quyền Apply theo job (Lead cấp)**:
1. Chọn **Mục đích sử dụng** (xem bảng dưới), chọn job (chỉ job đã có quyền đọc pixel), nhập **Task ID**, **từ frame → đến frame** (bắt buộc, không mặc định cả job), **Người cấp**, **Mục đích**.
2. Tick **đủ** các xác nhận của mục đích đã chọn. Chỉ tick khi Lead đã tự kiểm chứng; đổi mục đích sẽ xóa mọi dấu tick.
3. **Cấp quyền Apply** → trang hiện mã kiểm tra SHA-256 của quyền; F5 tab CVAT. **Xuất tệp** / **Nạp tệp** để chuyển quyền giữa máy; **Thu hồi** từng job hoặc tất cả (phiên đang mở dừng ngay).

| Mục đích | Dùng cho | Lead phải xác nhận |
|---|---|---|
| **Test/demo** | Job test/bản sao riêng, không phải task đang đo | chỉ CVAT local · không phải gold/R02 · không phải task đang đo pilot (Manual/Assisted) · quyền dữ liệu |
| **Assisted pilot** | Nhánh **Assisted** của pilot chính thức | chỉ CVAT local · không phải gold/QC/R02 · **không phải nhánh Manual** · Lead cho phép Apply proposal vào job Assisted này · annotator phải kiểm/chỉnh visibility và landmark theo VF50-BP1 trước khi hoàn thành · quyền dữ liệu |

Một tệp quyền chỉ có **một** mục đích: cấp job với mục đích khác sẽ thay quyền cũ (không trộn test với pilot). Hai mục đích có tập xác nhận khác nhau; tệp thiếu `use`, hoặc có xác nhận của mục đích kia, bị từ chối.

**Manual, gold, QC và R02 evaluation không bao giờ nhận Apply**, kể cả khi có quyền: (1) Lead phải xác nhận; (2) `sequenceId` chứa từ `manual`, `gold`, `qc` hoặc `r02` bị từ chối khi cấp; (3) lúc ghi, extension đọc tên task/job từ CVAT và khóa Apply nếu chứa các từ đó (báo "Task/job này có tên thuộc nhánh Manual/gold/QC/R02"). Vì vậy **đừng đặt tên task Assisted có các từ trên**; nếu lỡ, nhờ Lead đổi tên rồi cấp lại.

Apply không bao giờ ghi vào frame anchor và chỉ ghi trong khoảng frame đã cấp. Visibility của landmark được ghi **kế thừa từ anchor và chưa được xác minh**: panel, hộp xác nhận và kết quả Apply đều nhắc annotator kiểm tra/chỉnh Visible/Occluded từng điểm theo VF50-BP1 trước khi hoàn thành.

Giới hạn: tối đa 20 job, chỉ origin local và CVAT 2.83.0, job/task/sequence phải khớp quyền đọc. Không cấp cho job gold, QC, Manual hoặc job chưa được Lead cho phép dùng dữ liệu. Tệp quyền Apply không chứa ảnh/nhãn/credential; không commit lên Git.

### Cấp quyền Assisted pilot cho annotator (Lead làm)

Điều kiện: job Assisted đã có quyền đọc pixel ở chế độ self (xem mẫu ở trên) và tên task không chứa manual/gold/QC/R02.

1. Trên máy annotator, mở trang quyền → **Quyền Apply theo job** → Mục đích sử dụng = **Assisted pilot**.
2. Chọn **đúng một** job Assisted; nhập Task ID đúng với URL `/tasks/<TASK>/jobs/<JOB>`; nhập khoảng frame được phép Apply (không gồm frame anchor, không rộng hơn phạm vi pilot); ghi Người cấp và Mục đích.
3. Đọc từng dòng trong 6 xác nhận; chỉ tick dòng đã đúng sự thật. Không đúng → không cấp, báo Lead.
4. Cấp quyền, chép **mã SHA-256 đầy đủ** hiện trên trang; F5 tab CVAT.
5. Kiểm trên CVAT: panel hiện `Quyền: Assisted pilot · Job … · frame a–b · cấp bởi …` và dòng cảnh báo visibility. Nếu hiện "tài khoản không đủ quyền" hoặc "thuộc nhánh Manual/gold/QC/R02", dừng và báo Lead.
6. Giao tệp cho máy khác bằng **Xuất tệp** → máy kia **Nạp tệp** → đối chiếu mã SHA-256 với Lead → F5. Mẫu tệp: [`docs/samples/vilafive-apply.assisted-pilot.template.json`](samples/vilafive-apply.assisted-pilot.template.json) (cố ý không nạp được cho tới khi Lead điền và đổi `false` thành `true`).
7. Hết pilot: **Thu hồi** job hoặc **Thu hồi toàn bộ**, rồi F5.
