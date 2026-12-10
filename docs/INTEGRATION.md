# Tích hợp extension CVAT

## VF-FINAL — Apply theo job, lineage nhiều anchor (`lead/VF-FINAL-annotator-apply`)

Thay phần "Phạm vi hiện có" và "Hành vi" của VF-048 bên dưới khi được merge. Người dùng: [ANNOTATOR_GUIDE](ANNOTATOR_GUIDE.md); cấp quyền: [INSTALL_EXTENSION](INSTALL_EXTENSION.md#quyền-apply-theo-job-lead-cấp).

**Session (`step-session.ts`, `lineage.ts` `LineageBook`):** mỗi anchor đã xác nhận mở một segment; proposal không bị xóa khi sửa mà bị đánh dấu **cũ** khi (a) có sửa native tại k với anchor ≤ k < t, hoặc (b) có anchor mới a' với a < a' ≤ t. Tiến độ, proposal frame hiện tại và các frame trước k giữ nguyên. Native thắng **theo nhóm** (proposal các nhóm khác vẫn hiện). "Xác nhận frame & tiếp tục" lấy frame hiện tại (đủ 7 nhóm, đọc lại native, hash, lineage mới) làm anchor và chạy tiếp. Ghi của chính VilaFive được nhận ra bằng chữ ký nội dung (begin/done) nên không tính là sửa; Undo/Redo về đúng trạng thái đó cũng không. Bỏ barrier "frame phía trước có nhãn native" và UI visibility từng ID/dấu `+` tham chiếu. Sửa frame trong lúc tracking vẫn dừng lần chạy; authority invalid/revoked xóa toàn bộ proposal.

**Writer (`apply.ts` `NativeApplyWriter`):** chỉ `job.annotations.put` công khai; không Save, không REST mutation, không Redux/private hook. Quyền: grant synthetic (fixture, như trước) **hoặc** grant job `vfJobApplyV1` (Lead, khoảng frame, 4 xác nhận, SHA-256) + kiểm tài khoản CVAT. Mỗi frame: đọc lại → anchor không đổi → kế hoạch theo nhóm (native/lost/ngoài biên bị bỏ qua và báo) → đọc lại lần cuối → một put → readback đúng một skeleton mỗi nhóm, tọa độ/visibility khớp, nhóm khác không đổi. Một xác nhận cho cả lô; Stop/lỗi dừng và báo đúng phần đã ghi; retry không trùng. Visibility = visibility của anchor (thay đổi chính sách so với V/O từng ID; nêu trong dialog). Provenance (anchor, generation, thuật toán, config) chỉ trong RAM; sau reload CVAT chỉ còn `source=auto`.

**Hotfix VF-FINAL-H2 (writer):** (1) Ngay trước `put`, mỗi frame chạy `revalidate()` (authority) rồi đọc **cùng một lượt** target + anchor (`Promise.all`); sau lần await cuối này chỉ còn kiểm đồng bộ: `guard()`, anchor signature, `isCurrent(item)` (lineage/stale), `scopeReason(frame)` (quyền/range/access), target signature, rồi mới `begin` + `put`. Proposal stale, anchor vừa sửa, target vừa có nhóm hoặc authority bị thu hồi giữa batch đều dừng trước khi ghi. (2) Mọi đường thoát sau `begin` đều phát đúng một `done` hoặc `failed` (`finish`). Nếu `put` đã trả về mà readback/đọc lại lỗi, frame được báo **chưa xác minh** (`report.unverified`, feedback "CHƯA XÁC MINH"), không tính là đã ghi, không tự ghi lại, và frame đang hiển thị được refresh để extension thấy nội dung thật. (3) Session khôi phục `known[frame]` về trạng thái trước `begin` khi nhận `failed`, nên nội dung native thấy sau đó được coi là thay đổi và proposal downstream thành cũ.

**Hotfix VF-FINAL-H1 (grant theo mục đích):** `vfJobApplyV1` có khóa bắt buộc `use` = `test` | `assisted-pilot`; mỗi `use` có đúng tập xác nhận riêng (`ATTESTATIONS_BY_USE`), tệp thiếu `use` hoặc lẫn xác nhận bị từ chối. Assisted pilot không cần `notMeasurement` nhưng cần `notManual`, `assistedPilot`, `reviewRequired`. Manual/gold/QC/R02 vẫn cấm: `sequenceId` bị denylist khi parse, tên task/job bị kiểm lúc ghi (`forbiddenName` → access `denied`). Visibility kế thừa anchor được ghi rõ là chưa xác minh trong panel (`apply.notice`), hộp xác nhận và kết quả Apply. Test `Apply on a completed frame while tracking continues…` chờ tín hiệu xác định (không chạy, đủ tiến độ) thay vì nhãn phase `done`, vì frame vừa Apply đủ 7 nhóm nên phase hợp lệ có thể là `ready` (candidate resolve bất đồng bộ).

**Kiểm:** `npm test` 373/373. Runtime CVAT 2.83.0 bằng dist của branch: job synthetic face (task 95/97), bản sao DMD S01 được Lead cho phép (task 94 / job 83, 31 frame), job probe (task 93) cho repro và ca âm. Chi tiết trong PR.

## Workflow một annotator (`seedMode: "self"`) — `lead/VF-048-single-annotator`

Lead duyệt 09/12/2026: đây là workflow sản phẩm chính của annotator; independent review là chế độ tùy chọn dành cho benchmark/seed freeze, giữ nguyên code và hợp đồng. Thuật ngữ: [GLOSSARY](GLOSSARY.md). Hướng dẫn người gán: [ANNOTATOR_GUIDE](ANNOTATOR_GUIDE.md).

**Phạm vi hiện có (main `19d4157`):** trên job DMD extension **chỉ đọc**: hiện proposal tham khảo, không Apply, không ghi annotation; mọi điểm do người gán tạo/sửa và Save bằng CVAT native. Apply chạy được duy nhất trên fixture synthetic `vf-apply-noise-v1` với grant riêng. Chưa chứng minh giảm thao tác hay thời gian (chưa có số đo).

**Luồng:** gán seed trực tiếp trên CVAT → bấm **Bắt đầu tracking** (hành động này chính là xác nhận dùng nhãn hiện tại làm seed) → xem đề xuất → Apply nếu có quyền synthetic → sửa điểm lệch bằng CVAT native → đứng tại frame đã chỉnh đủ 50 điểm, bấm Bắt đầu để tiếp tục từ đó → Save bằng CVAT. Không có reviewer thứ hai, grant review, receipt, issue, export XML, gói seed hay workspace Review; không có nút xác nhận riêng.

**Chọn chế độ:** theo cấu hình từng job trong tệp quyền do Lead cấp, không hỏi người dùng. Thêm `"seedMode": "self"` vào job (bắt buộc kèm `readPixels: true`); thiếu hoặc `"independent"` là chế độ review độc lập như trước. Chế độ self chạy được trên job DMD đã có quyền đọc; **không** mở thêm quyền ghi/Apply DMD (Apply vẫn chỉ cho fixture synthetic với grant riêng).

**Ranh giới giữa hai chế độ:**
- Seed self mang `approvedBy` bắt đầu bằng `self:` và chỉ tồn tại trong RAM của phiên. Không bao giờ là bằng chứng review độc lập: gói reviewed/benchmark/seed freeze vẫn đi qua `dmd_intake` và quy trình độc lập. `parseApprovals` từ chối `self:`; `NativeReviewProvider` từ chối seed không có receipt; `StepControls` từ chối seed self ở job independent và seed `reviewer:` ở job self.
- Không fallback: job independent không bao giờ rơi về self khi review/authority lỗi; job self không chạm tới receipt.
- Hợp đồng `HumanSeed` giữ nguyên, không thêm trường `assurance`.

**Kiểm cục bộ thay cho audit server:** trước Start/Resume/Apply, provider so hash nội dung nhãn native của frame seed với hash lúc xác nhận (đọc qua API công khai nếu frame seed không đang hiển thị). Đổi nhãn seed, đổi job, mất quyền hoặc reload thì seed mất hiệu lực. Reload không khôi phục approval cũ: frame có nhãn đủ chỉ là ứng viên cho tới khi bấm Bắt đầu. Các kiểm tra khác giữ nguyên: quyền job/pixel, định danh job/frame/driver, taxonomy, content hash, generation, sửa native hủy draft phía sau, Stop/cancellation/stale, không ghi đè nhãn, không tự Save, lost không bịa tọa độ, guard Apply (đọc lại nhãn seed và target trước khi ghi).

**Hành vi:** sửa native một frame sau seed hủy draft phía sau nhưng giữ dấu `+` tham chiếu chỉ đọc cho tới khi bấm Bắt đầu ở frame đã chỉnh. Frame ở phía trước có nhãn native chặn Start từ seed cũ (thông báo hiện tại: "Frame n có nhãn native; cần seed được duyệt tại đó"; ở self mode nghĩa đúng là: đứng tại frame đó, nhãn đủ 50 điểm, bấm Bắt đầu — đề xuất sửa câu chữ ở [F7](../benchmark/evaluation/PILOT_B_DECISION.md), chưa sửa code) và là ứng viên seed của chính nó.

**Nghiệm thu:** `npm test` 388/388 khi viết PR #72; kiểm lại trên main `19d4157`: 389/389 (11 test mới `self-seed.test.mjs`); harness một tài khoản `verify_single_annotator_runtime.mjs` 7/7 trên fixture synthetic riêng (Start, Stop/Resume, Apply, sửa native, tiếp tục từ frame đã chỉnh, Save, reload, sửa seed, không ghi issue, 1 Save); Apply 22/22 trên bản cuối theo báo cáo nghiệm thu; lifecycle independent 10/10 và combined 13/13 chạy trên `8810ed3`, **chưa chạy lại trên main cuối** (không đánh đồng các bản build). Chạy chỉ đọc cỡ pilot (1280×720, 11 frame) trên ảnh synthetic: 10/10, 0 ghi. Chưa chạy trên ảnh DMD thật. Đây là kịch bản tự động trên fixture, không phải quyết định của người.

## Pilot readiness — 08/12/2026 (`lead/VF-048-pilot-readiness`)

> **Phạm vi:** mục E1 (bằng chứng review), E2 (visibility khi Apply) và hướng dẫn reviewer bên dưới thuộc chế độ **independent** và đường Apply **synthetic**. Annotator ở self mode không dùng; xem phần "Workflow một annotator" ở đầu file.

Claude triển khai theo phân công của Lead; Codex hoặc Lead review, Claude không tự duyệt/merge. Gói #55 và evidence cũ giữ làm demo dự phòng. Không đổi tracking, M0–M4, P2, contract chung, dependency, CI/policy hoặc ACL. M1/M2 giữ mặc định, pyramid reuse vẫn tắt, không cấp writer/grant DMD.

### Hành vi mới

- **E1 — bằng chứng review có bốn trạng thái**: `valid`, `unverified`, `revoked`, `invalid`.
  - `unverified`: timeout, lỗi mạng, HTTP 5xx, JSON hỏng, hoặc đọc audit không trọn (sai `count`/`next`, trùng ID, vượt giới hạn trang).
    - Start, Resume và kiểm trước put đều dừng và **không ghi barrier**. Seed, draft và tham chiếu được giữ nguyên.
    - Panel luôn hiện "Chưa xác minh được bằng chứng review (…); bấm … lại để kiểm mới", kể cả khi nút Start vẫn bật.
    - Không tự chạy lại. Mỗi lần bấm lại đọc mới authority, seed, audit và target.
  - `invalid`: HTTP 401/403/404, dữ liệu server sai dạng, hoặc không còn grant/receipt đơn nhất.
    - Riêng khi đã khẳng định seed native đổi hoặc receipt không còn khớp (mismatch), provider ghi đúng một barrier.
  - `revoked`: đã thấy barrier của browser khác, hoặc proof đã bị vô hiệu tại chỗ. Undo/reload không hồi sinh proof cũ.
  - Câu trả lời đến sau Stop, đổi frame hoặc reseed bị bỏ qua. `step-session` không biến `unverified` thành `revoked`.
  - Lần đầu xem một frame đã có nhãn từ trước vẫn chặn lineage, nhưng không thu hồi proof. Chỉ revision đổi thật mới tính là sửa native. Xem frame **trước** seed không xóa draft.
- **E2 — Visible không ghi đè Occluded**:
  - Panel liệt kê ID Occluded trong seed và ID đang Occluded.
  - Visible áp cho nhiều ID bỏ qua các ID này và báo rõ đã bỏ qua ID nào. Muốn đổi, người gán chọn riêng từng ID trên cùng frame/proposal.
  - Visibility của seed không bao giờ được dùng làm visibility đích. Dialog Apply hiện đúng quyết định V/O thật, không mặc định Visible. Prediction gốc, stale token và định danh proposal giữ nguyên.
- **E3 — Tham chiếu chỉ đọc cho Lost/Outside**:
  - Hiển thị:
    - Là ảnh chụp RAM của proposal hợp lệ cuối cùng mỗi frame, vẽ bằng dấu `+` màu vàng, tách khỏi vòng proposal hiện hành.
    - Danh sách "ID hoặc nhóm tham chiếu" có tất cả, theo nhóm, hoặc từng ID kèm tọa độ.
    - Lost hiện "không có tọa độ". Outside chỉ ghi "Outside từ seed".
  - Giới hạn:
    - Không phải seed hay đề xuất hiện hành, không qua cổng Apply, không ghi gì.
    - Lost luôn là `null`, không tự thành Outside. Không có placeholder hay tọa độ giả.
  - Tự ẩn khi đổi frame/job, mất quyền, seed không còn khớp, hoặc reload (vì chỉ nằm trong RAM).
  - Chưa có partial Apply hay prefill (để sau 10/12).
- **E4 — audit và evidence**:
  - Issue/comment đọc đủ phân trang. Đọc không trọn được coi là `unverified`.
  - Harness kiểm từng barrier mới: actor, job/task/frame, annotator/reviewer và đúng proof, thay vì chỉ `barriers>=1`.
  - Request guard ghi đúng phạm vi đã kiểm: `/api/**` của cả hai browser context; request tới job/task khác bị chặn và ghi lại.
  - Lượt chạy lỗi được giữ nguyên.

### Hướng dẫn người gán — self mode (không cần lập trình)

Bản đầy đủ có checklist và mẫu grant: [ANNOTATOR_GUIDE](ANNOTATOR_GUIDE.md). Tóm tắt:

1. Lead đã cấp tệp quyền job có `seedMode: "self"` và `readPixels: true`; bạn nạp một lần ở trang tùy chọn rồi F5 CVAT.
2. Mở job. Gán đủ 7 skeleton / 50 ID ở frame seed theo [VF50-BP1](VF50_GUIDELINE.md), **Save** bằng CVAT.
3. Bấm **V**, bấm **Bắt đầu tracking**. Bấm này chính là xác nhận nhãn hiện tại làm seed; không có reviewer, không có bước xác nhận khác. Chờ "Đã tạo đề xuất"; đừng sửa nhãn khi đang chạy.
4. Sang frame tiếp theo: vòng tròn mỏng là **proposal tham khảo**, chưa phải nhãn. Trên DMD không có Apply: bạn tự tạo/kéo điểm bằng công cụ CVAT. Lost = không có đề xuất cho ID đó, tự quyết theo guideline.
5. Khi bạn gán nhãn native ở một frame, proposal từ frame đó trở đi bị bỏ (nhãn native luôn thắng); dấu `+` vàng là tham chiếu chỉ đọc từ lần chạy trước.
6. Muốn proposal mới từ frame vừa gán: đứng tại frame đó (đủ 50 điểm) rồi bấm **Bắt đầu tracking** (reseed).
7. Lost/Outside/Occluded theo guideline: Lost không có tọa độ; không đặt điểm giả. Outside là ngoài ảnh **hoặc không đủ căn cứ ước lượng**; bị che nhưng đủ căn cứ là Occluded; áp quy tắc theo cụm (ví dụ kính râm: Outside cả hai mắt).
8. **Save** bằng CVAT. Extension không tự Save.

### Independent review — chỉ benchmark/seed freeze (hai tài khoản)

Không phải workflow annotator. Dùng cho seed benchmark, gold và evaluation cần reviewer độc lập (job không có `seedMode` hoặc `"independent"`):

1. Annotator gán đủ 50 ID ở frame seed và Save. Lead tạo grant review cho frame đó.
2. Reviewer (tài khoản khác) mở cùng frame, kiểm ảnh gốc, bấm **Xác nhận review độc lập**.
3. Annotator quay lại frame seed, bấm **Dùng seed đã duyệt** nếu nút hiện, rồi **Bắt đầu tracking**. Nếu thấy "Chưa xác minh được bằng chứng review", chờ rồi bấm lại.
4. Xem proposal, chọn V/O theo ID hoặc nhóm (ID Occluded chọn riêng) nếu có Apply synthetic; sửa native khi proposal sai.
5. Muốn tracking tiếp từ frame đã sửa thì cần review độc lập frame đó rồi reseed.

Log pilot theo [PILOT_PROTOCOL](../benchmark/evaluation/PILOT_PROTOCOL.md), không dùng mẫu khác:
- Hai file riêng: [pilot_time_log.csv](../benchmark/evaluation/pilot_time_log.csv) và [pilot_correction_log.csv](../benchmark/evaluation/pilot_correction_log.csv), ghi tay đúng header trên bản copy local bị Git ignore.
- Thời gian dùng đồng hồ đơn điệu theo protocol; correction là event thực tế, không suy từ nhãn cuối. Lost tự nó không phải một correction.

### Còn chặn pilot DMD

- **Chưa có writer/grant DMD**: Apply chỉ chạy trên fixture synthetic `vf-apply-noise-v1` đã kiểm pixel. Không bypass fixture guard.
  - Đề xuất cho pilot: chế độ read-only kết hợp gán native, tức xem proposal và tham chiếu rồi sửa/Save trong CVAT, không Apply.
  - Hoặc diễn tập synthetic, ghi rõ là synthetic. Không trình bày synthetic như pilot DMD.
- Review trong harness là kịch bản tự động trên fixture synthetic, không phải quyết định nghiệm thu của con người hay accuracy DMD.
- Chrome thông thường chưa được kiểm. Harness chỉ chạy Chrome for Testing headless.

### Smoke test của Lead trên Chrome thông thường

1. Giải nén ZIP của package, mở `chrome://extensions` và bật Developer mode.
2. Bấm Load unpacked, chọn thư mục `package/`, rồi ghi lại extension ID.
3. Trong trang tùy chọn của extension, nạp tệp quyền đọc của fixture synthetic. Chỉ khi muốn thử Apply thì nạp thêm quyền Apply synthetic.
4. Mở job fixture, bấm V. Kiểm các mục sau:
   - **Job self** (`seedMode: "self"`): gán đủ 50 điểm → panel hiện Sẵn sàng, không có nút review; bấm Start là xác nhận seed. **Job independent**: panel hiện seed, review và reseed.
   - **Start**: bấm Start; nếu đang thử lỗi mạng (DevTools → offline) thì phải thấy thông báo "Chưa xác minh" và không có issue mới (kiểm này chỉ cho job independent; self mode không đọc issue).
   - **Proposal**: proposal hiện dạng vòng tròn.
   - **Occluded**: Visible hàng loạt không đổi ID Occluded.
   - **Tham chiếu**: sau khi sửa native, dấu `+` vàng vẫn hiện; đổi frame thì dấu `+` biến mất.
   - **Save**: chỉ có Save do người bấm.
5. Ghi kết quả (pass/fail kèm ảnh chụp) vào evidence private. Chỉ khi Lead tự kiểm mới được ghi "Chrome thông thường pass".

Lệnh harness (cần CVAT local 2.83.0 và tài khoản fixture trong `.local`):
- `verify_native_review_apply_runtime.mjs <playwright index.mjs> <chrome> <package> <config-root> <fixture-job.json> <root> <out>`: chạy ở root có hai frame trống liền sau.
- `verify_review_lifecycle_runtime.mjs … <root> <target-trống> <out>`.
- `verify_apply_runtime.mjs … --prepare-synthetic --output-dir=<out-mới>`.

## Kiểm lại packaged runtime — 07/12/2026

> **Từ đây trở xuống là lịch sử** (checkpoint 02–07/12, chủ yếu independent review và Apply synthetic). Hiện hành: phần "Workflow một annotator" ở đầu file. Giữ nguyên làm bằng chứng.

Đã merge main `e32a283` (gồm PR #61, #58, #56) vào branch tích hợp, không conflict. Main QC đã pass. Không đổi production, M0–M4, contract, CI/policy hoặc quyền DMD; PR #55 tiếp tục draft.

- Build và **318/318 Node test**, **73/73 test tập trung Apply/review/session**, **14/14 script test** pass sau cập nhật base.
- `verify_apply_runtime.mjs` chạy trên CVAT 2.83.0 với chính dist mới: **22/22 kiểm tra pass**. Có 5 Apply, V/O tường minh, refresh lỗi/không cập nhật adapter, readback/duplicate, 5 Undo/Redo, bỏ redo stack rồi re-Apply, zoom trong held refresh, stale/Stop preflight, Resume, native correction và downstream invalidation, Undo không hồi sinh draft, Save/reload giữ nguyên năm frame. Chỉ có một Save native trong chu trình và một Save setup số; không có browser error hoặc request ghi ngoài dự kiến.
- Harness Apply giới hạn cả GET và mutation annotation vào fixture synthetic; bỏ các probe DMD/gold, kể cả probe mong đợi HTTP403. Không đọc gold hoặc cấp grant DMD. Fixture mới riêng, không reset hay ghi đè các job cũ.
- Gói có **41 file**; ZIP SHA256 `7dc2566f5284c09a4906e1d73b53d15066b53b864e5f078ea485cc8c1ab58d88`. Manifest SHA256 theo danh sách đường dẫn/kích thước/hash file là `06810798a942899334ae7675640a532b0ad9fbc812211df7711df72b8b24cabf`; dist và snapshot khớp, băm lại sau harness vẫn khớp. Evidence chỉ ở `.local/runtime-20261207/`, gồm `apply/checks.json`, `review-verified/checks.json`, các lượt lỗi giữ nguyên, log, hash và gói build.
- `verify_review_lifecycle_runtime.mjs`: **10/10 kiểm tra pass** qua hai tài khoản thật trên cùng gói. Kiểm owner bằng metadata public, receipt server, reseed không tự tracking/Apply, Save frame khác giữ proof của seed, correction thu hồi proof liên browser, Undo/reload không hồi sinh receipt cũ, review mới rồi reseed và Save/reload giữ nguyên annotation. Reseed root mới vẫn khóa Start/Resume/Apply khi đã biết target có nhãn native; không dùng approval để vượt rào cản đó. Chu trình có đúng một Save native; mọi shape đã Save trước đó giữ nguyên.
- Lead đã cấu hình stage/assignee của fixture; reviewer còn cần quyền đọc metadata task để xác minh owner. GET task từng trả HTTP403 dù job/annotation/issue đọc được; sau cấu hình task của Lead, API của hai tài khoản đều trả HTTP200. Harness preflight kiểm quyền này trước tạo grant, không tự đổi ACL/nâng role. Đã sửa helper để giữ proof cũ khi resolve bị từ chối; assertion tiếp tục kiểm receipt mới không hồi sinh proof cũ. Các lượt retry dùng target trống khác, không reset hoặc ghi đè fixture.

CVAT/Docker đang hoạt động sẵn; không chạy lệnh khởi động hay vượt policy Docker. Đây là kiểm workflow tự động synthetic, không phải quyết định nghiệm thu của con người hoặc accuracy DMD. Hai harness đã hoàn tất; PR vẫn draft chờ Lead nghiệm thu. Giới hạn audit/cross-browser/unsaved correction và race sau lần đọc cuối bên dưới vẫn còn; chưa có grant ghi DMD, pilot hoặc số đo thời gian/correction mới. Quyền reviewer trên task pilot riêng không được suy thành quyền đọc gold hay quyền ghi DMD.

## Checkpoint chuẩn bị writer DMD sau PR #53 — 05/12, chờ nghiệm thu fixture

Nền main `d2aeace` đã có PR #53/#54. **Chưa mở writer/grant DMD hoặc gold**; parser và kiểm pixel vẫn chỉ chấp nhận fixture synthetic đã biết. Nội dung dưới đây thay mô tả giới hạn PR #53 ở các mục lịch sử: chưa coi test Node hoặc một phần runtime là nghiệm thu DMD.

- History UI chỉ là tín hiệu thử đọc lại, không chứng minh Undo. Khi put/refresh/readback đang chạy hoặc chưa xác minh, kể cả adapter đã thấy đủ skeleton và người zoom, record vẫn pending và khóa ghi phụ thuộc. Đọc public collection/history trước và sau snapshot phải nhất quán. Prefix creation bất biến chứng minh Undo; Undo đã xác minh còn hợp lệ khi Apply frame trước xóa redo stack. Action sửa/xóa thật tại target sau Undo vẫn loại downstream. Không retry put, không polling hoặc tự Save.
- Revision portable của review là `frame:<SHA256>` của riêng Shapes đã Save tại seed, gồm native IDs và visibility; hash semantic vẫn kiểm độc lập với collection root. `job.updated_date` là điều kiện đọc server, không còn dùng làm revision toàn seed. Receipt timestamp cũ chỉ tương thích khi toàn bộ binding/hash frame gốc còn khớp. Save frame khác không buộc review lại seed; sửa root thật vẫn chặn Start/Resume/put và cần review/reseed.
- Grant được chọn theo issue ID mới nhất trong các grant có owner/assignee/binding hợp lệ; session pin **cả issue ID và hash** receipt. Hai receipt hợp lệ cùng grant gây ambiguity và khóa resolve/review, không chọn receipt đầu tiên. Lead cấp grant mới rồi reviewer xác nhận lại, hoặc hoàn tất thu hồi và review mới. Correction/thu hồi đã quan sát ghi public Issue `vf50-review-revoke-v1` chứa danh sách receipt `issue:<id>:<hash>` đã vô hiệu hóa; server xác nhận actor là owner/reviewer hiện tại và kiểm pixel synthetic trước ghi. Browser khác đọc lại audit ở Start/Resume/pre-put. Thu hồi muộn từ browser cũ chỉ nhắm receipt cũ, không thu hồi quyết định mới có cùng nội dung. Issue là audit metadata, không ghi annotation hoặc Save.
- Visibility không có mặc định. Người chọn ID/nhóm và Visible/Occluded trong V; bản native nhận `occluded=true/false`, luôn `outside=false`, prediction gốc giữ unknown. Quyết định bám proposal/lineage/generation và revision target; UI truyền token của frame đã render để chặn click cũ sau navigation. Dialog cuối nêu số V/O. ID lost/null/Outside/ngoài biên hoặc chưa xác nhận khóa cả frame, hiện ID/lý do và hướng sửa native rồi review/reseed. Không clamp, tự sinh tọa độ, ghi đè hoặc Apply một phần skeleton.

**Đã xác minh:** `npm test` build và **318/318 test**. Regression gồm re-Apply + refresh lỗi + zoom đang refresh; adapter đã khớp nhưng readback chưa xong; Undo 1–5/Redo/redo stack bị bỏ; correction; visibility/token stale; Save frame khác; multiple receipts, invalidate/reload/provider khác và receipt mới cùng hash. Probe Claude giữ tình huống/assertion an toàn, bổ sung xác nhận visibility fixture và public collection history; assertion Undo đợi readback có thẩm quyền thay vì tin UI đồng bộ.

**Runtime chưa nghiệm thu bản cuối:** một lượt dist trên CVAT 2.83.0 đã xác minh 5 Apply, 5 Undo/Redo, visibility V/O, refresh lỗi/không cập nhật adapter, duplicate và zoom lúc held refresh; lượt đó phát hiện thêm lỗi Undo downstream sau redo stack bị xóa, đã sửa bằng regression nhưng chưa chạy lại hết chu trình. Hai tài khoản thật trên fixture cũng đã xác minh Save frame khác đổi job revision nhưng seed không đổi, trước khi probe kéo sửa native bị timeout. Harness mới dùng public `ObjectState.save()` để sửa collection fixture và native Undo; đây không phải `job.annotations.save()` hay REST ghi, nhưng chưa xác minh runtime hoàn chỉnh. Chỉ Save native của fixture đã ghi annotation; không ghi DMD/gold. Không dùng kết quả PR #53 thay cho kiểm bản mới. Receipt/log local ignored: `.local/dmd-writer-checkpoint/`.

Docker/CVAT mất kết nối trong lượt kiểm tiếp; automatic approval review từ chối lệnh khởi động Docker kèm chờ dịch vụ và chạy browser, chỉ trả “blocked by policy”. Không đổi CI/policy hoặc dùng đường khác để vượt chặn. PR để draft; cần chạy lại `verify_apply_runtime.mjs` và `verify_review_lifecycle_runtime.mjs` với chính dist cuối, hoàn tất Undo/correction/Save/reload/hash và review/reseed qua hai browser trước nghiệm thu.

**Giới hạn trước pilot:** Issue/comment không phải ledger bất biến hoặc lease/transaction nhiều browser. Xóa/sửa audit ngoài extension, unsaved correction chưa được browser nào quan sát, write audit thất bại và race sau lần đọc cuối chưa có bảo đảm liên browser; import reviewed package vẫn là cấu hình operator tin cậy, không phải chữ ký server. Thu hồi chưa xác minh khóa provider hiện tại; không được coi đó là thu hồi đã bàn giao thành công. DMD tiếp tục fail closed, không tự cấp quyền từ package, receipt hoặc tên sequence.

**Đề xuất sau nghiệm thu fixture:** Lead chuẩn bị một task pilot S01 riêng từ 120 frame/mapping local đã duyệt, giữ nguyên task S01/S02 cũ và gold. Chỉ đề nghị frames 1–5 trống, seed frame 0 có bằng chứng độc lập khớp task mới, một annotator/job và reviewer riêng; ghi cụ thể origin/version/task/job/frame/mapping trong grant riêng do Lead cấp. Chưa tạo task, copy nhãn, phát hành grant hoặc ghi DMD ở PR này. Cần Lead chốt ranh giới audit/cross-browser nêu trên trước mở quyền mới. `CHAT_HANDOFF.md` giữ nguyên bản main.

## Hậu kiểm PR #53 tại `82a7a21` — 05/12

Đã chạy nguyên ba probe Claude trước sửa: P1 owner tự review với annotator giả và P2 reviewer không phải assignee đều trả HumanSeed; Q2/Q3/E2/E3 mất downstream qua Undo sau refresh lỗi; Q4/E4 cho ghi tiếp khi readback lỗi; E5 tiếp tục dùng proof đã thu hồi; P6 sống lại qua receipt thứ hai. Probe gốc chỉ log nên số test pass của lượt đó không chứng minh an toàn. Bản regression giữ các tình huống và thêm assertion cho ranh giới đúng, cùng test hiệu lực proof trước Start/Resume/put.

Khi đọc grant, cả eligibility/review/resolve/validate đều kiểm annotator bằng task owner, reviewer khác owner và bằng assignee hiện tại từ server. Phiên pin đúng receipt đã nhận, không resolve receipt khác để thay cho proof thu hồi. Start/Resume kiểm lại authority, revision/hash và collection seed native trước khi chạy; Stop/đổi job hủy kết quả kiểm muộn. Ngay trước put, sau xác nhận, writer bắt buộc gọi lại validator rồi đọc lại seed và target; thiếu validator, lỗi đọc, quyền/revision đổi hoặc target có nhãn đều chặn. Target đã Apply nhưng chưa Save không làm seed bất biến mất hiệu lực chỉ vì cờ unsaved toàn job; vẫn kiểm riêng collection root và bản Save gắn receipt. Fallback reviewed package giữ nguyên, kiểm lại package và root native; không coi import là chữ ký danh tính server.

Sau put, history creation lấy từ public `job.actions.get()` trước refresh; snapshot UI cũ không được thay prefix đã xác minh. Reconcile dùng history public và exact IDs/nội dung, giữ Undo hợp lệ dù adapter chưa từng hiển thị skeleton. Mỗi lần readback bắt đầu/lỗi đều đặt chưa xác minh và khóa Apply phụ thuộc. Quay qua frame khác rồi trở lại cho phép thử đọc lại, kể cả revision ảnh không đổi; không polling hoặc thêm nút đọc frame thủ công. Khác nội dung thật vẫn loại downstream; readback muộn không được hồi sinh session cũ.

Giới hạn receipt: PoC còn chọn grant/receipt hợp lệ đầu tiên theo kết quả server, chưa có UI chọn/gộp nhiều receipt. Invalidate loại tất cả receipt cùng binding đã quan sát trong provider, không chỉ receipt vừa chọn; validator không thay proof đã pin. Tombstone trong RAM chỉ phủ phiên/provider hiện tại, chưa đồng bộ lịch sử unsaved correction hoặc invalidate sang tab/browser/provider mới; bản Save/revision/ACL và proof server vẫn được đọc lại tại các hành động nhạy cảm. Không có lease/transaction liên tab: thay đổi sau lần đọc cuối vẫn có cửa sổ race, pilot giữ một annotator/job. Không triển khai writer hoặc quyền DMD/gold trong checkpoint này. `CHAT_HANDOFF` tiếp tục thuộc PR tài liệu Lead #54.

Kiểm sau sửa: **307/307 Node/build**, **20/20 packaged Apply synthetic**, **10/10 packaged review hai tài khoản thật**, **18/18 packaged chỉ đọc S01/S02**. Luồng review tiêm fault GET ẩn grant để kiểm Start/Resume và không hồi sinh proof, không xóa issue/đổi ACL. Writer test dùng xác nhận fixture synthetic được khai báo riêng, không giả review người thật; kiểm proof bị thu hồi ngay trước put bằng regression fixture. Harness Undo phải chờ CVAT hoàn tất điều hướng theo history UI cũ, rồi kiểm collection đích và quay lại; không đổi runtime để ép đường điều hướng. Ngoài Save native của fixture, không request ghi annotation; hash DMD giữ nguyên, gold HTTP403. Receipt local ignored tại `.local/pr53-review/`, không đưa dữ liệu/bằng chứng thật vào Git.

## Checkpoint sau PR #51 — 05/12, chỉ synthetic

Main nền `0830e81` đã ghép PR #51. Regression Claude tại `7514d02` được tái lập trước sửa: put thành công nhưng refresh lỗi/adapter chưa thấy skeleton khiến record Apply bị mất rồi downstream bị coi là correction. Writer hiện giữ trạng thái committed-pending, client IDs/nội dung và đọc lại collection qua `annotations.get` public. Refresh lỗi không được báo thành put thất bại để retry. Target pending chặn put trùng; collection chưa xác minh chặn ghi thêm. Đổi frame rồi quay lại để CVAT nạp native; exact IDs/nội dung mới chốt applied. Collection thật khác vẫn là correction và hủy downstream; kết quả readback muộn không được khôi phục session đã đổi job/reseed. Không polling, tự Save hoặc rollback giả.

Đã kiểm 19/19 packaged synthetic với M2 thật: put rồi refresh ném lỗi hoặc không cập nhật adapter, giữ nguyên draft/generation khi xem downstream và quay lại, duplicate, stale, Stop/Resume, nhiều Undo/Redo, correction, Save/reload/hash. Fault chỉ tiêm ở dispatch refresh public trong harness; put/collection/tracker vẫn thật. Kết quả cũ 267/17/18 tại `7514d02` không phủ lỗi này. Checkpoint vẫn chỉ synthetic; chưa nghiệm thu Apply DMD.

### Review độc lập và reseed tại CVAT

PoC chỉ fixture `vf-apply-noise-v1`, không mở quyền review/ghi DMD hoặc gold. Identity lấy từ GET public `users/self`; quyền review là issue grant do server ghi owner của task làm tác giả. Owner phải là Lead được giao task trong PoC, không suy quyền từ tên sequence/localStorage hoặc tự nhận mọi admin là reviewer. PoC chỉ hỗ trợ annotator là owner và reviewer là assignee thực tế của job do CVAT trả về; chưa hỗ trợ Lead ủy quyền annotator khác. Grant ràng buộc job/frame gốc, annotator/reviewer khác nhau, BP1, content hash, hash bản annotation đã Save và revision `job.updated_date`. Lead cung cấp hai account ID một lần qua `NativeReviewProvider.createGrant`; context/hash/mapping lấy từ CVAT, không nhập lại mỗi frame. Server ACL vẫn phải cấp reviewer quyền đọc job; extension không nâng quyền hay sửa database. Trong kiểm local, owner nhận HTTP403 khi gán reviewer; Lead đã gán qua CVAT ở stage Validation trước khi tiếp tục.

Reviewer đăng nhập đúng tài khoản mới thấy **Xác nhận review độc lập**. Thao tác xác nhận ghi issue qua public `Issue`/`openIssue`, không put/save annotation, không chuyển proposal thành seed. Recipient đọc lại issue/comment qua API public, kiểm tác giả server, grant hash và revision/content; native issue ID và link job là bằng chứng bàn giao giữa các account/browser. JSON/localStorage tự khai không đủ. **Dùng seed đã duyệt** là hành động reseed riêng: kiểm lại native và bằng chứng rồi hủy lineage cũ, tăng generation và bắt đầu từ root mới. Sửa native loại bằng chứng đã dùng trong phiên, Undo không hồi sinh draft/proof đã vô hiệu hóa; revision server đổi phải review lại. Receipt còn nguyên để truy xuất lịch sử.

Thiếu API, ACL, owner/grant, bản Save khớp hoặc danh tính reviewer: không xác nhận, giữ import reviewed package làm fallback. Chưa có cơ chế xác minh lịch sử unsaved edit ở tab/browser khác; revision portable bám bản Save trên server, không dùng UUID adapter giữa hai browser làm revision server. Revision toàn job được kiểm bảo thủ: Save frame khác cũng có thể khiến receipt cũ không còn dùng để reseed. Chưa tự động tạo grant trong UI, chưa có thao tác export receipt riêng; bàn giao bằng native issue trên server có ACL. UI chỉ thêm một hành động theo ngữ cảnh (review hoặc reseed), giữ chỉnh điểm/visibility, Undo và Save native. Bằng chứng tự động synthetic chỉ kiểm workflow, không phải review thật của thành viên.

Kiểm checkpoint: 279/279 Node/build; 19/19 packaged Apply synthetic; 7/7 packaged review hai tài khoản thật; 18/18 packaged chỉ đọc S01/S02 với imported reviewed package. Review gồm một Save native tạo fixture số và hai POST issue grant/decision; từ xác nhận review qua reseed/tracking, hash annotation không đổi, không put/save annotation. Lượt đầu gặp race harness bấm Stop khi M2 vừa hoàn tất; lượt đầy đủ sau chờ trạng thái hoàn tất và dùng source synthetic trống khác, giữ nguyên lịch sử. Receipt ignored: `.local/post51-apply-final/browser/checks.json`, `.local/post51-native-review/browser/checks.json`; kiểm S01/S02 lưu ở `.local/vf048-step-runtime/checks.json` tại checkout cấu hình local. Không đưa account ID, job máy cá nhân, bằng chứng thật hoặc dữ liệu vào bản phân phối.

### Thiết kế writer DMD — Lead duyệt 05/12, chưa cấp quyền ghi

Đề xuất đợt đầu vẫn chỉ ghi target hoàn toàn trống, một driver, đủ 7 skeleton/50 ID. Grant ghi DMD phải riêng với đọc pixel và review; không suy quyền từ receipt, Save hay Apply synthetic. Lead cấp origin/version/job/task/frame/mapping cụ thể sau khi duyệt thiết kế và kiểm thử; gold không thuộc grant. Các bước public put/refresh, committed-pending, Undo/Save, kiểm seed/target và không ghi đè giữ nguyên ranh giới hiện tại.

| Điểm trong proposal | Quyết định của người trước khi ghi DMD | Hành vi đề xuất |
|---|---|---|
| Có tọa độ hợp lệ, visibility unknown | Xác nhận Visible hoặc Occluded cho từng ID | Chỉ bản native nhận visibility đã chọn; prediction gốc vẫn unknown |
| Seed Occluded | Xem lại ảnh đích và chọn trạng thái; không mặc định Visible | Occluded có tọa độ được người chấp nhận → `occluded=true`, `outside=false` |
| Lost/null/ngoài biên hoặc chưa quyết định | Chưa đủ dữ liệu để ghi | Chặn cả frame, hiện ID/lý do; không clamp, bịa vị trí, bỏ ID hoặc chuyển lost thành Outside |
| Người xác nhận Outside theo guideline | Thao tác native rồi review/reseed | Đợt đầu chưa ghi Outside qua writer khi chưa chứng minh biểu diễn điểm null bằng API public; không dùng tọa độ giả |

Lead duyệt thiết kế này làm cơ sở checkpoint sau, **không phải cấp quyền ghi DMD/gold**. Không mặc định toàn bộ landmark Visible: người phải xác nhận từng ID, được chọn nhiều điểm cùng lúc để giảm thao tác; không tự đưa Occluded vào nhóm Visible. UI dự kiến chỉ hiện ID cần quyết định, Visible/Occluded và nhóm ID do người chọn, không bảng 50 dòng hoặc dropdown thuật toán. Phải hiện rõ ID lost/null/Outside/chưa xác nhận và lý do khóa Apply; khi bị khóa vẫn cho gán/sửa native rồi reseed sau review độc lập.

Quyết định tách khỏi raw prediction, ràng buộc ID, root/proposal hash, target/revision và generation; sửa điểm/chọn trạng thái/đổi frame/seed làm quyết định cũ stale. Ngay trước put phải kiểm lại target, quyền, seed và revision. Xác nhận cuối liệt kê job/frame và số V/O trước một put. Giữ Undo/Redo/Save native, không ghi đè hoặc tự Save; một annotator thao tác trên một job tại cùng thời điểm trong pilot. Sau Apply vẫn là prediction chưa được reviewer duyệt; reviewer độc lập phải xác nhận native revision trước reseed. Partial loss đợt đầu có đường xử lý thủ công trên CVAT rồi review/reseed, **chưa hỗ trợ Apply một phần skeleton**; cần thiết kế/kiểm API và Lead duyệt riêng nếu mở rộng. PR hiện tại chỉ synthetic, chưa viết writer/grant DMD và chưa bật quyền mới.

## Ranh giới Apply — Lead duyệt 04/12/2026

Đã đọc source CVAT local và probe runtime 2.83.0, không ghi annotation: `registerComponent` công khai cấp `core`, `dispatch`, `store`, `actionCreators.changeFrameAsync`; `core.classes.ObjectState`, job `annotations.get/put` hiện diện. ObjectState skeleton phải có objectType/shapeType/frame/Label thật cho cả parent và child. `annotations.put()` thêm vào collection/history local; `changeFrameAsync(frame, false, undefined, true)` là hướng refresh frame hiện tại. Chưa coi source/probe đọc là bằng chứng Apply/Undo/Save hoàn chỉnh.

Phạm vi đã được Lead duyệt riêng trước khi viết writer:
- Chỉ dùng các tham chiếu từ callback plugin public; whitelist dispatch đúng `changeFrameAsync` với forceUpdate, không raw Redux action, private hook/store discovery, REST ghi hoặc gọi `annotations.save()`.
- Grant Apply riêng với pixel grant, bound origin/version/job/task và frame đích, mặc định không có quyền; PoC chỉ job synthetic Lead cho phép. Chưa mở quyền ghi S01/S02/gold.
- Xác nhận riêng từng Apply: job/frame/seed root/generation, nội dung proposal và visibility; không đồng nhất Apply với seed đã duyệt. PoC chỉ target trống hoàn toàn, 7 skeleton/50 ID đủ tọa độ trong biên. Occluded từ seed/proposal chặn Apply và nêu ID cần xử lý, không đổi thành Visible. Người dùng xác nhận Visible cho bản copy đủ điểm còn lại; lost/null/Outside cũng chặn cả Apply, không bịa tọa độ. Prediction gốc vẫn unknown.
- Ngay trước put: đọc lại seed và toàn bộ target qua `annotations.get` không filter, đối chiếu seed semantic hash/approval, target trống/revision, mapping, topology/native labels, quyền và generation; không overwrite/duplicate. Tạo ObjectState mới clientID null, source auto, thêm đủ 7 Shapes trong một put rồi refresh public; không dispatch save.
- Ghi operation token và expected client IDs/content trong RAM để phân biệt kết quả Apply với native edit. Chỉ khớp exact expected delta mới đánh dấu applied; thay đổi khác vẫn là correction, native thắng và loại downstream. Apply không tự tạo HumanSeed.
- Kiểm synthetic bằng fixture công khai là fixture, không giả human review hoặc metric DMD: Apply → Undo native → Apply → Save native → reload. Trước Save hash server phải giữ nguyên, không request ghi annotation; Save native là thao tác duy nhất được ghi, sau reload khớp output đã Save. Giữ DMD/gold nguyên trạng. Nếu API không giữ Undo/refresh hoặc quyền/bằng chứng chưa đủ, Apply tiếp tục khóa.

`SyntheticApplyWriter` chỉ nhận grant `vfSyntheticApplyV1` riêng trong trang quyền. Format local: `{origin,version:"2.83.0",kind:"synthetic",jobs:{"<job>":{taskId,sequenceId:"synthetic-<fixture>",frames:[<target>],fixture:"vf-apply-noise-v1"}}}`. Job phải đồng thời có pixel grant đúng sequence/mapping/driver; build không có job ID/grant mặc định. Tên sequence hoặc `kind` tự khai chưa chứng minh synthetic: trước mỗi put, kiểm kích thước 320×240, đủ 8 frame 0–7/mapping gốc tương ứng, rồi so SHA256 RGBA gốc của seed và target với bộ tạo fixture cố định trong `synthetic-fixture.ts`. Đổi tên ảnh/sequence của dữ liệu khác không qua kiểm pixel. Grant cũ thiếu bằng chứng bị từ chối; chỉ cấu hình QA cần nạp grant mới một lần. Đổi/thu hồi grant hoặc approval đóng runtime ngay. Chỉ một driver ungrouped, đủ 50 điểm, không Occluded/lost/null/Outside. S01/S02/gold tiếp tục khóa ghi.

## Hồi quy Undo/Redo — 05/12

Writer theo dõi history public chung qua mọi cập nhật native sẵn sàng, kể cả frame trống; mỗi Apply giữ nguyên prefix history tại lúc tạo. Một hoặc nhiều Undo chỉ được nhận khi hai stack undo/redo chuyển đổi khớp chính xác prefix đó. Quay lại frame không thay bằng chứng bằng history mới của frame khác. Redo còn phải khớp client IDs và nội dung chính xác; correction/xóa khác vẫn loại draft tại frame đó và downstream. Thiếu hoặc history không đủ chứng minh thì không coi target rỗng là Undo của Apply.

V chỉ hiện nút Apply khi `canApply=true`; lý do khóa vẫn hiện trong panel. Stop truyền AbortSignal tới đọc pixel preflight, giữ draft và báo “Đã hủy kiểm tra Apply do Dừng; chưa ghi annotation”, không báo nhầm lỗi kỹ thuật. Nếu put đã bắt đầu thì không hứa rollback: báo Apply đang hoàn tất trong CVAT, kiểm tra Undo native. Không đổi shared contract, quyền, tracker hoặc Save.

Regression trước sửa thất bại tại Undo frame 4 sau Apply 1–5. Sau sửa: 267/267 Node; chính dist trên CVAT 2.83.0 qua 17/17 synthetic (5 Undo, 5 Redo, Undo/re-Apply, duplicate/stale, Stop preflight, correction, Save/reload/hash) và 18/18 chỉ đọc S01/S02. Draft giữ nguyên object/generation qua Undo, tracker không chạy lại prefix. Trước Save hash không đổi, chu trình có đúng một PATCH từ Save native; năm frame sau reload khớp tọa độ/visibility, seed gốc không đổi. DMD không ghi, gold403. Đây chỉ là bằng chứng workflow synthetic; history thiếu/không chứng minh được vẫn fail closed, không đảm bảo đồng bộ nhiều tab/server.

## Checkpoint 04/12 — viewer, Resume và Apply synthetic

Viewer native độc lập cursor pixel: đổi frame trong cùng job không dừng tracking. Stop hủy bước đang chạy, bỏ kết quả muộn, giữ prefix; Resume đọc lại pixel draft cuối và chạy suffix với cùng HumanSeed/generation/config/parent/hops, không đổi draft thành seed. Đổi job/quyền, sửa seed hoặc target hủy các draft phụ thuộc; sau correction cần reseed/restart, Undo không phục hồi lineage đã hủy. Mất điểm hiển thị tổng, ID và lý do; Outside từ seed được đếm riêng. Các đoạn mô tả navigation hủy session hoặc Apply luôn false bên dưới là lịch sử trước checkpoint này.

Writer kiểm lại seed semantic SHA256, native target không filter, mapping/driver/taxonomy/quyền/revision/generation trước put; tạo 7 ObjectStates mới trong collection local, public forced refresh, không gọi save. Sau review Claude: giữ record client IDs + nội dung Apply theo từng frame trong RAM; kiểm exact delta trước khi xử lý correction, nên Apply đúng và quay lại frame đã Apply không làm mất downstream. Native Undo chỉ giữ draft khi history public khớp thao tác Created objects của chính Apply đó; xóa/sửa khác vẫn hủy target và downstream, Undo correction không hồi sinh lineage đã hủy. Apply không tạo HumanSeed. Proposal đã hoàn tất được Apply khi tracker còn chạy, không phát lại tracking; V giữ Stop và thêm nút Apply cho frame hiện tại, hiện trạng thái đã Apply/Undo hoặc lỗi để retry. Không claim atomic compare-and-put liên tab/server; thay đổi ngoài tab chỉ được thấy khi CVAT nạp lại. PoC chỉ synthetic, không mở ghi DMD.

`verify_apply_runtime.mjs` kiểm chính dist qua plugin public trên task riêng từ bộ tạo fixture xác định, giữ nguyên job cũ/DMD. Setup numeric geometry dùng put + Save native. Harness ghép các class đóng gói với confirmation fixture ghi rõ không phải human review, không nạp approval giả vào provider/storage; dùng TV4 M2 thật, chỉ giữ bước 6 chờ để kiểm Apply các proposal 1–5 khi tracker còn chạy. Kiểm Undo/re-Apply không tracking lại, lỗi pixel có thể retry, native correction vô hiệu hóa downstream, Save/reload và hash/request. Đây là kiểm workflow synthetic, không phải metric DMD hoặc chất lượng reviewer. `verify_step_runtime.mjs` riêng dùng hai seed reviewed thật, chặn annotation writes và kiểm hash/gold403. Native reload về frame 0 nên harness điều hướng native tới target để kiểm dữ liệu Save; so toàn bộ trường seed theo server ID vì CVAT có thể đổi thứ tự record sau Save. Receipt/hash/request ở local ignored. Sau review: 261/261 Node, 13/13 writer nhiều frame, 18/18 read-only; chu trình có đúng một PATCH từ Save native, hash trước Save không đổi, năm frame sau reload khớp tọa độ/visibility đã Apply.

Phần bổ sung VF50_GUIDELINE đã được Lead duyệt ngày 04/12 (đầu mày và cặp khóe môi trùng) được tách nguyên nội dung sang [PR #52](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/52), branch tài liệu `lead/VF-070-bp1-guideline`. PR #51 chỉ giữ phạm vi tích hợp, không còn thay đổi file guideline; scope policy và CI giữ nguyên.

## Checkpoint 04/12 — tracker và approval provider

Entry hiện nối `StepControls` với TV4 `createStepTracker("m2")`, giữ nguyên default/effective config và hash thuật toán. Cùng orchestration đã kiểm với M1; chưa thêm chọn method vào V. M0 hiện chỉ có `createCopyTracker`/PairwiseTracker một bước; API StepTracker của TV4 từ chối M0. Không shim draft thành seed hoặc sửa thuật toán để chạy M0 nhiều frame. Các ghi chú chưa có provider/entry ở checkpoint cũ bên dưới là lịch sử.

Một lần trong trang quyền extension: nạp grant local có `readPixels:true`, driver identity và mapping đúng; chọn `manifest.reviewed.json` + `seed.normalized.reviewed.json` từ gói đã được Lead xác minh reviewer độc lập, rồi **Nạp seed đã duyệt** và refresh CVAT. Đây là nhập bằng chứng đã có, không phải nút duyệt nhãn. Provider kiểm BP1, reviewed/checked_twice, reviewer khác annotator, hash normalized, job/task/driver/frame gốc/kích thước và hash semantic native không làm tròn. Storage chỉ giữ mapping, hash và reviewer pseudonym; không giữ tọa độ/ảnh/quyết định chứa so sánh gold. Đây là cấu hình local do người vận hành tin cậy nhập, không phải chữ ký số chứng minh reviewer. Không suy approval từ Save hoặc native read; gói/identity sai phải sửa cấu hình hoặc review revision mới.

Start chạy các frame liên tiếp bằng public API ảnh gốc, chỉ giữ hai buffer và draft trong RAM; không chuyển frame native để lấy pixel. Stop/ngắt navigation hủy bước đang chạy và loại kết quả muộn, giữ các proposal đã hoàn tất để xem. Đổi job/quyền/dispose xóa session. Sửa seed loại draft ngay trước cả khi hash async hoàn tất; sửa target loại target và downstream. Seed mới chỉ nhận từ provider đã đối chiếu nội dung, không đổi prediction thành approved seed. Undo về đúng nội dung seed gốc có thể khớp lại approval gốc; draft đã vô hiệu hóa không tự phục hồi. Navigation tới frame trống hiển thị draft cùng key native đã kiểm; native annotation luôn thắng. Zoom/pan chỉ đổi projection.

Apply vẫn `false`, không có write/save handler. V chỉ hiển thị proposal để kiểm tra/sửa bằng CVAT native; chưa đạt workflow Apply đầy đủ hay pilot thời gian. Không worker/dependency/host permission mới; tracker có cooperative yield/AbortSignal sẵn có. Approval và draft trong tab khác/server chỉ được kiểm lại khi native frame được quan sát; reload bỏ draft, giữ bằng chứng local. Test CVAT thật: `research/lead-integration/verify_step_runtime.mjs` dùng đúng dist, hai seed reviewed được phép, non-admin/gold 403; chặn mutation annotation và so hash server trước/sau. Không fixture approval hoặc tracker thay thế trong bài kiểm này.

Lead giao Codex làm sole writer, branch `lead/VF-048-integration`, worktree riêng ngoài clone release; bắt đầu từ main sau PR kickoff. Claude dừng hoặc read-only review khi Lead yêu cầu. Không chờ member 4 viết tracker. Adapter (PR25), UI (PR24), phân phối (PR26) đã merge; extension-build hiện có bản popup mock. Mục tiêu checkpoint: bản build chung hiện V trực tiếp trên CVAT local đã được phép, tự nhận diện/cập nhật, không giả tracking.
 
## Scope được duyệt
extension/src/ (adapter, ui, entry/bridge/session/feedback), extension/tests/, extension/manifest.json, extension/demo.html, scripts/build_extension.mjs, packages/qc-core/src/contracts/ (chỉ shared integration types, giữ PairwiseTracker tương thích), packages/qc-core/tests/contracts.test.mjs, research/lead-integration/, tài liệu INTEGRATION/CONTRACTS/INSTALL_EXTENSION nếu cần. Không đụng packages/qc-core/src/tracking/, backend/app/tracking/, các role khác, CI/publisher/deps ngoài approval. Nếu cần thay đổi đóng gói ngoài allowlist hiện có, đề xuất riêng Lead; JS runtime hiện được phép dưới extension/src hoặc packages/qc-core/src. Không thêm framework/model/worker deps, không clone lồng trong release. Không trực tiếp sửa extension-build.
 
## Nghiệm thu checkpoint
1. Manifest MV3 chỉ cho localhost/127.0.0.1 origin/version được phép; không quyền Online, all_urls, private hooks, token scraping, CORS bypass hoặc remote code. Dùng plugin entrypoint công khai đã verified. Cơ chế authorization local rõ ràng, deny-by-default, explicit allowlist job/driver/original-frame mapping và server-side non-admin tracker/gold ACL; tuyệt đối không hardcode job ID/mapping/credentials của Lead trong build chung. Không tự nhận tất cả job là được phép. Job mới trên máy khác cần cấu hình local một lần (không sửa source/rebuild/reinstall), không bắt người dùng nhập mỗi frame. Ưu tiên luồng cấp quyền/config đơn giản ở browser action, tách khỏi V panel; không tự thu thập data. Nếu chưa thể làm an toàn thì report blocker.
2. Ghép adapter với UI, V nhỏ kéo thả/thu gọn chỉ V, panel ngắn gọn một nút chính, status job/seed/frame/tiến độ thật; không extra tab/dropdown, không đọc frame thủ công, không nút ẩn overlay. Tự đồng bộ khi đổi job/frame/native edit/Undo; giữ V position nếu phù hợp. Cleanup trên navigation/reload/dispose, không duplicate plugin/UI, stale guard. Không ghi label hay pixels ra storage/network. Không giả state ready khi thiếu seed/capability; canStart/canResume/canApply explicit true, apply handler bắt buộc.
3. Xác minh viewport gốc → screen với zoom/pan/resize, không đoán transform, không vẽ overlay sai (null khi thiếu dữ liệu). Xác minh authorized original-resolution pixel capture/adjacent frames nếu feasible, chỉ local memory; nếu chưa có bằng chứng cơ chế public thì báo blocker, không bypass. Không thêm server phụ/proxy mới; CVAT local existing là dev environment, không bắt user chạy build hay server riêng.
4. Chuẩn hóa TrackingControls/SessionState interface cho tracker, preserve PairwiseTracker current input/output; native unreviewed points không được đổi thành reviewed seed tự động. Pipeline/start/apply disabled rõ lý do khi tracker/chứng cứ/quyền chưa có. Chưa cần thuật toán, worker thật, batch propagation hay apply production ở checkpoint này. Các bước sau khi tracker sẵn sàng: draft lineage, reseed, cancellation, stale guard, explicit apply nếu được phép, native review/undo/save, benchmark.
5. Test npm test, scope/layout, test load unpacked chính dist build (không chỉ .local/vf043-extension hoặc preview), CVAT local 2.83.0 authorized synthetic job; giữ nguyên bốn job DMD trống/nhãn thật, không reset Docker/db/volume. Test job trống, đầy đủ 7 skeleton/50 point, frame switch/native unsaved edits/Undo, unsupported/gold deny, no stale overlay, V drag/resize/idle, no duplicate. Không ghi fake demo là tracking thật. Kiểm tra packaged runtime assets và reload same folder; sau PR/CI/merge Lead xác minh extension-build trên Chrome. Báo test nào không chạy được và limitation.
 
Handoff: 1 PR, source SHA, test count, browser evidence, config setup once, remaining blockers; không auto-merge. Người 4 được giao ngày 02/12; đừng làm thuật toán thay. Data/Drive handled separately per DATA_HANDOFF. 

## Next checkpoints after PR #30 (02/12)
Checkpoint 1 merged. Codex sole writer only when Lead assigns next approved integration task; read METHODOLOGY.md §8 and CONTRACTS before pixel capture/session integration. Implement authorized original-pixel/adjacent-frame path first, synthetic contract tests; no bypass or new server. Then consume TV4-owned approved PairwiseTracker (not implement a replacement); keep method/config/status/lineage, explicit human seed, cancellation/stale guards, partial loss, review/apply/native undo/save, no auto-save and no overwrite reviewed labels. Do not hardcode research thresholds, expose gold or falsely enable controls. Preserve original prediction and actual permitted review events for independent metrics. Claude review read-only after integration: minimal V, actual capabilities, coordinates, frame/job/revision transitions, cancel/partial-loss/reseed/explicit apply/native review, accessibility and no extra dashboard; send repro evidence to Codex. Claude writes only a separate approved task after writer handoff; no overlapping edit, no tracker research. Any shared contract/dependency changes need Lead approval. METHODOLOGY describes proposed methods, not a tracker already implemented. No change to scope or permissions.

Codex/Claude also read ALGORITHM_THEORY §§4–5,8–10 for API/capability/status and review semantics. Do not implement TV4 algorithms or new UI knobs; consume approved interfaces and report blockers.

## Pixel/session checkpoint (after BP1 seeds, pending independent review)
Original pixels use the public CVAT 2.83.0 `GET /api/jobs/{id}/data?type=frame&quality=original&number=...` endpoint with same-origin authentication. Each job needs explicit `readPixels: true` in the local permission file; older grants remain metadata-only. Decode into detached original-size RGBA buffers in memory. Never read the display canvas or navigate native frames to capture pixels. Only consecutive native AND original-frame indices form a pair. Job/frame/revision/permission changes and disposal abort reads; late decode/results are discarded.

Session consumes the unchanged TV4 `PairwiseTracker`: one explicitly reviewed seed to one adjacent target, immutable draft + human-seed lineage, no draft-as-reviewed chaining. Native reads never approve seed. Missing tracker, pixel grant or matching reviewed seed disables Start; deployed entry deliberately supplies no tracker/approval provider yet. Synthetic contract stubs are test-only, not production tracker implementations. Active work is aborted on navigation; a completed draft survives the native loading interval and target navigation. Seed edits, target annotation/correction, job/permission changes, reseed, Stop and disposal invalidate dependent drafts. Native labels always win. Partial loss stays null/unknown; tracker cannot infer human visibility. No native apply/save or real annotation writes. Full batch/worker integration, reviewed-seed approval flow and authorized apply remain later checkpoints.

## Review fixes and approved contract — 03/12

Lead approved the additive HumanSeed/DraftFrame/TrackStepInput/StepTracker contract and half-open pixel bounds in CONTRACTS. Existing PairwiseTracker remains unchanged; its second-step draft validation still belongs to Quang. `lineage.ts` provides caller-side orchestration/store and contract regression tests; it never changes a draft to a human seed or implements optical flow. Its readFrame callback must be authorized by the caller. The shipped entry still has no production tracker or human-approval provider.

Adapter revisions are cached by job/task/frame and exact semantic annotation content. Navigating away/back, native runtime ID reassignment, Hidden and viewport changes do not create new annotation revisions. Empty-target display copies bind to the verified native target revision, while the immutable raw proposal/root lineage retain their original keys. No UI key check is weakened. WAR exposes the existing compiled core/contracts/tracking JavaScript paths to the same two localhost origins; no new host permission, publisher allowlist or dependency. PR38 itself ships copyBaseline and contract runtime, not TV4 tracking files; actual tracking module imports are tested separately with its unchanged branch in a local synthetic compatibility snapshot.

Claude's original nine acceptance probes were reproduced before edits and remain unchanged. I1×4/I2/I3/I6 are regression targets. Original I4 expects an invalid human seed at x=width to be silently lost: the Lead-approved rule supersedes that expectation with QC rejection; new tests separately require per-point loss for out-of-bounds predictions. I5 calls the unchanged TV4 PairwiseTracker with a draft and remains a TV4 validator migration item; no shim is allowed. New StepTracker fixtures test multi-frame lineage, absorbing partial loss, edge/QC distinction, correction/reseed, permissions, malformed identity/buffers and stale/abort/config changes.

Actual-package CVAT check: `research/lead-integration/verify_review_regressions.mjs` accepts Playwright/Chromium/package/config-root paths. It uses only the authorized synthetic CVAT job, imports real packaged copyBaseline in MAIN world, checks pixel hashes, target overlay/revision, native edit/Undo, Stop/stale, additive contract execution and gold HTTP403. Annotation write routes are blocked, server annotation hashes must stay unchanged. Fixture approval is synthetic and never used for DMD; production tracking remains disabled. No Docker reset or ACL changes.

Limits: adapter revisions/store live in one page session, not across reloads. Changes in another tab/server are detected only when that native frame is observed again; a future Apply flow must reread and verify the human seed content first. No Apply capability is enabled here. The C1 multi-frame reader/tracker integration remains gated on TV4 StepTracker and an authorized reader/approval provider; tests use declared synthetic boundaries, not a replacement tracking algorithm.

Cached drafts recheck pixel permission/origin/route when read or displayed, even before a CVAT dispatch. Display access is separate from pair availability: an authorized final frame may show its completed draft without permitting a nonexistent next pair. Neither path fetches pixels just to check access.

## Quyền sở hữu module — 03/12
Theo PLAN §6: TV4 chỉ M0–M2/StepTracker; TV2 sở hữu M3 geometry TypeScript/test; TV3 sở hữu M4 quality/policy TypeScript/test. Lead/Codex nối các module tại lớp orchestration trong phạm vi tích hợp đã duyệt, không port thuật toán thay thành viên. Module riêng phải có interface được duyệt, config/version, parity/regression, kết quả và giới hạn; không mở quyền, dependency hoặc auto-recovery/apply chỉ vì đã có prototype. M3/M4 chưa là production; không chặn PoC M0–M2. Nếu cần sửa scope tích hợp hoặc hợp đồng, xin duyệt riêng trước khi sửa.
