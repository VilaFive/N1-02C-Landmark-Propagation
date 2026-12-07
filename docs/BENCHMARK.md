# Đánh giá thực tế

Đề bài yêu cầu NME, số điểm phải sửa/frame và thời gian/chuỗi. Coverage bổ sung để không bỏ qua điểm mất dấu. Đây là protocol đề xuất, chưa có xác nhận công thức NME cụ thể của mentor.

## Mốc ban đầu
S01/S02: cùng session, chỉ dev; mỗi chuỗi 120 frame, một seed đã review và bốn gold đích độc lập cần QC. Không chấm seed. Chạy M0/M1/M2 cùng seed, stride và frame; freeze prediction/config/lineage trước khi evaluator nhận gold. Không đọc gold để chạy tracker hoặc tune held-out. [Dữ liệu](DATA_HANDOFF.md).

## Điều kiện
Tách hai phép thử:
- **Đối chứng thuật toán:** copy M0 vs LK M1 vs FB M2; thêm M3/M4 từng bước nếu có. Open-loop không reseed bằng gold; cùng tập đủ điều kiện, ghi cấu hình và phiên bản.
- **Pilot người dùng:** gán tay vs hỗ trợ CVAT trên đoạn tương đương 5–10 frame liên tiếp trước; cân bằng độ khó/thứ tự, tránh nhớ gold, giữ chất lượng review và đo mọi frame trong phạm vi. Không ngoại suy từ pilot nhỏ. Mở rộng sang clip/người/session độc lập sau khi khóa cấu hình.

## Chỉ số
| Chỉ số | Cách đo |
|---|---|
| NME | Trung bình khoảng cách Euclid prediction–gold, chia scale gold của mặt ở từng frame |
| Coverage | Số prediction hợp lệ / số điểm gold đủ điều kiện |
| Điểm sửa/frame | Số ID duy nhất thực sự cần sửa ở mỗi frame đã review, không tính seed |
| Thời gian/chuỗi | Seed + xử lý/chờ + review/sửa/reseed + save; nghỉ ghi riêng |

NME ví dụ: lỗi trung bình 3 px, khoảng cách hai mắt 100 px → 3%. Đây chỉ là ví dụ, không phải kết quả DMD. Chốt normalizer trước chấm (đề xuất khoảng cách tâm hai mắt nếu xác định được từ gold; ghi rõ cách tính). Scale thiếu/không hợp lệ thì loại và đếm, không thay ngầm bằng chuẩn khác. Visible và occluded biết vị trí đủ điều kiện theo BP1; Outside/unknown loại và đếm. NME chỉ trên cặp prediction hợp lệ, không tính lost là 0. Báo NME theo frame/macro hoặc micro đã chốt, coverage và NME trên giao các điểm hợp lệ chung. Frame không có prediction hợp lệ: NME không xác định.

## Guideline và mục tiêu
BP1 Visible ±5 px, Occluded ±20 px. Chốt quy ước dung sai Euclidean hoặc theo guideline trước chấm. Tỷ lệ đạt dung sai có thể bổ sung (điểm lost đủ điều kiện không đạt); không thay NME, coverage hoặc công sửa thật. Đếm thêm/bỏ/đổi visibility/revert riêng; net-diff không phải event sửa thực tế. Không gọi thời gian thuật toán là thời gian gán nhãn. Speedup = thời gian gán tay / thời gian hỗ trợ, cùng phạm vi và chất lượng.

## QC theo batch linh hoạt
Hạ hoặc reviewer độc lập Lead chỉ định kiểm 8 gold, mapping, ID, state, revision và hash. Không tự duyệt nhãn mình. Giữ gold và prediction freeze riêng trong 05_evaluation; tracker chỉ nhận tổng hợp được phép. Nếu Hạ bận, không chặn MVP; đánh giá exploratory nếu protocol chưa khóa.

## Khung code hiện có
Backend là công cụ offline, không phải server sản phẩm. CLI hiện hỗ trợ NME và net-change chẩn đoán trên JSON chuẩn hóa:
```
python -m app.benchmark --before ../results/before.json --after ../results/after.json --gold ../results/gold.json --output ../results/run.json --tolerance-px 1
```
1 px là ví dụ, chưa duyệt. Cần kiểm evaluator với sparse gold, partial loss, frame không đủ và normalizer trước chấm thật; prototype tại [research/lead-handoff](../research/lead-handoff/README.md). CLI chưa chứng minh event correction/time pilot.

## So sánh từng cải tiến
Bảng báo cáo: clip/frame, phương pháp/SHA/config, số eligible/valid, NME, coverage, common support, lỗi theo vùng/ca khó, latency cùng phần cứng. Pilot riêng: số frame, người gán, correction/frame, tổng thời gian và chất lượng review. Ghi chưa đo nếu thiếu, không điền số synthetic thay số thực. Công thức chi tiết ở [METHODOLOGY §6](METHODOLOGY.md#6-đánh-giá--tv5-độc-lập-tv23-hỗ-trợ).

## Evaluator M0–M2 — dev nội bộ, cập nhật 06/12

Lead giao Codex phần evaluator độc lập trên `lead/VF-047-evaluator` trong thời gian Hạ chưa tham gia. Ngày 06/12 Lead PHai237 duyệt `eye-corner-midpoints-v1`, đúng công thức và điều kiện bên dưới, **chỉ cho thực nghiệm dev ban đầu**. Đây là protocol nội bộ, **chưa có xác nhận mentor**, không cho phép chấm held-out hay mở revision chưa được cấp quyền. Lead báo đã QC các export gold mới; đang chuẩn bị hồ sơ quyết định gắn hash/revision, chưa chấm NME thật hoặc chạy pilot. Đã kiểm prediction r2 theo quyền Lead cấp, không kết nối CVAT/Docker hoặc sửa tracker/extension/freeze gốc.

Evaluator mới: [benchmark/evaluation/evaluator.py](../benchmark/evaluation/evaluator.py), chạy offline bằng thư viện chuẩn Python. Vẽ biểu đồ tùy chọn bằng matplotlib **đã cài sẵn**, không tự cài hoặc thêm dependency dùng chung. CLI before/after cũ và prototype `eval_v2.py` giữ nguyên: CLI cũ chỉ chẩn đoán cặp đầy đủ, chưa có adapter freeze/common-support M0–M2; prototype chưa kiểm manifest/hash/mapping đủ cho bàn giao này.

### Normalizer dev đã được Lead duyệt: `eye-corner-midpoints-v1`

Với tọa độ **gold của chính frame/mặt**, đặt:

\[
c_L=(p_{14}+p_{18})/2,\quad c_R=(p_{22}+p_{26})/2,\quad d_f=\|c_L-c_R\|_2.
\]

Đây là trung điểm hai khóe của mỗi mắt, không phải tâm đồng tử hay trung bình toàn bộ mí mắt. Cần cả bốn ID 14/18/22/26 **Visible**, tọa độ hữu hạn, đúng biên ảnh gốc và `d_f > 0`. Chọn điều kiện Visible để không dùng điểm neo ước lượng Occluded cho mẫu số; điểm Occluded khác vẫn được chấm nếu gold biết vị trí. Không dùng scale từ prediction/seed, không đọc `normalizer_px` tùy ý trong nhãn để ghi đè công thức.

Thiếu neo Visible, kính râm/Outside, hoặc hai tâm trùng: NME của frame không xác định, đếm lý do `anchor_not_visible` hoặc `nonpositive_or_nonfinite_scale`. Vẫn báo coverage và sai số pixel; không thay bằng bbox/đường chéo ảnh hoặc scale frame trước. Profile có thể làm khoảng cách chiếu nhỏ và NME tăng; protocol này không tự phát hiện góc mặt hay đảm bảo scale ổn định ở profile. Lead đã duyệt điều kiện loại này cho dev; nếu muốn chuẩn thay thế, đặt tên/bảng riêng, duyệt và kiểm thử trước, không trộn trong một NME.

### Mask, mẫu số và tổng hợp

- Ghép bằng `(sequence_id, original_frame, face_id/object_id, semantic_id)`. Prediction `frame_index` là chỉ số CVAT, **không** phải frame gốc. Đối chiếu đồng thời mapping `input_frames` trong freeze, image ID và kích thước gốc. Không đoán ID theo thứ tự mảng prediction. Gold normalized theo CONTRACTS có 50 slot cố định; nếu có `semantic_id` tường minh phải đủ 50 ID duy nhất và ghép theo ID.
- Bỏ seed tường minh của từng sequence, đếm riêng. Prediction dày ở frame không có gold không được chấm và có số đếm; gold thưa không cho phép bỏ các frame khỏi freeze được khai báo `complete`. Thiếu cả object khi gọi hàm metric cho coverage 0; adapter từ chối freeze dở/thiếu frame thay vì coi đó là tracking loss.
- `E_f`: gold Visible/Occluded có vị trí. Gold Outside/unknown loại và đếm riêng. Gold Visible/Occluded null, ID thiếu/trùng, NaN, sai biên/identity là lỗi QC/input: từ chối, không tự sửa hoặc đổi state. Biên chuẩn `0 ≤ x < width`, `0 ≤ y < height`.
- `V_f^m`: ID trong `E_f` có prediction `proposed`, tọa độ hữu hạn đúng biên và visibility khác Outside. `proposed + unknown` vẫn có vị trí hợp lệ: tracker không dự đoán visibility người gán. `lost` phải null; không chấm raw `original_prediction` để lấp điểm lost. Giữ nguyên file/đề xuất gốc và hash, không ghi nhãn.
- `coverage = Σ|V_f| / Σ|E_f|`, kể cả frame có normalizer không hợp lệ. `NME_f = mean(error_px / d_f)` trên `V_f` nếu scale hợp lệ. Micro là trung bình mọi cặp chuẩn hóa; macro là trung bình các NME frame-face xác định, mỗi frame-face một trọng số. `nme_points` và `nme_frame_faces` ghi mẫu số thật. `complete_nme_macro` chỉ dùng frame-face có mọi điểm đủ điều kiện đều được dự đoán và scale hợp lệ; tập này có thể khác giữa phương pháp, không dùng riêng để xếp hạng.
- Common support `C_f = V_f^M0 ∩ V_f^M1 ∩ V_f^M2` trên cả ba phương pháp. Báo `common_support_points` kể cả frame thiếu scale; `common_nme_points` chỉ đếm giao điểm có scale để chia NME. Common NME micro/macro dùng cùng ID/frame và cùng scale gold. Giao rỗng là undefined, không bằng 0.
- Tập đủ điều kiện rỗng: coverage undefined. Không prediction hợp lệ: NME undefined, coverage 0 nếu `E_f` khác rỗng. JSON xuất `null`, CSV ô trống, bảng ghi `N/A`; không thay bằng 0 hoặc bỏ mẫu số.
- Sai số pixel mean/median/max được thống kê theo frame/mặt, từng semantic ID, bảy skeleton BP1, visibility gold và sequence. Coverage/mẫu số đi kèm mỗi nhóm. `prediction_on_gold_outside` là số vị trí dự đoán ở ID gold Outside, tách khỏi `visibility_mismatches`; tracker unknown không được coi là dự đoán visibility sai. So visibility chỉ trên cặp có hai visibility đã biết, ghi mẫu số và số unknown riêng. `lost_eligible_points` không đồng nghĩa mọi lost từ seed Outside là lỗi tracking mới.

Không tính success theo dung sai, correction event, latency hay thời gian pilot trong lần này. Các ngưỡng dung sai Euclidean và thước đo pilot vẫn cần protocol riêng được duyệt; NME/sai số pixel không phải số điểm sửa thực tế.

### Adapter freeze r2 và metadata

Format exporter: `vf046-offline-freeze-v1` tại `research/tracking/run-dmd-offline.mjs`. `r2` là revision gói bàn giao, **không** phải tên schema JSON mới. Đã nhận hai gói r2 được cấp quyền: 18/18 file tải raw có kích thước khớp metadata và checksum artifact khớp; mỗi chuỗi 120 input frame, mỗi phương pháp 119 target/lineage. Mapping, config hash, source revision sạch và chuỗi lineage đã qua validator. Đây là kiểm cấu trúc/provenance, không phải NME/coverage theo gold hay tái chạy thuật toán. File, hash chi tiết và báo cáo kiểm chỉ ở `results/` local ignored; không đưa link Drive/ID, nhãn hoặc prediction thật vào Git.

Manifest `vf047-evaluation-v1` dưới đây giữ tương thích fixture synthetic ban đầu; `pending` là metadata của fixture lịch sử, không phải trạng thái phê duyệt dev hiện tại. Dữ liệu thật bắt buộc dùng **v2** và gate ở phần kế tiếp. Bộ tạo synthetic không chứa ảnh hay link private:

```json
{
  "schema": "vf047-evaluation-v1",
  "evidence_class": "synthetic-fixture",
  "prediction_freeze_revision": "r2",
  "normalizer": {"id": "eye-corner-midpoints-v1", "approval_status": "pending"},
  "gold": {
    "file": "gold.synthetic.json", "sha256": "<SHA256 bytes thực>",
    "guideline": "VF50-BP1", "review_status": "synthetic_fixture",
    "frame_index_kind": "original", "coordinate_space": "original_pixels"
  },
  "freezes": [{
    "directory": "freeze_SYN01_r2", "revision": "r2",
    "sha256": "<SHA256 freeze.json>", "checksums_sha256": "<SHA256 checksums.sha256>"
  }]
}
```

Adapter v1 chỉ chấp nhận synthetic. Adapter v2 tại [dmd_intake.py](../benchmark/evaluation/dmd_intake.py) hỗ trợ DMD dev, kiểm metadata và quyết định review trước khi mở nhãn. Không có cờ bỏ qua review, revision hay SHA256. Node đã có sẵn được dùng riêng cho `JSON.stringify`/SHA256 tương thích producer (số thực, thứ tự và Unicode chính xác); không import/chạy tracker, không cài dependency, không mạng trong evaluator.

Adapter kiểm mọi artifact trong checksum, run `complete`, schema/evidence/guideline, version/config hash khớp freeze/run, mapping original↔CVAT↔image, target đầy đủ, driver ổn định, identity/kích thước giống nhau giữa phương pháp và với gold. Đường dẫn nằm trong thư mục manifest; không đọc ảnh, glob tìm nhãn hoặc tải Drive. SHA256 chỉ xác minh bytes so bản pin cục bộ, không chứng minh quyền hay chữ ký. Quyết định/metadata phải đến từ reviewer và handoff Lead đã xác minh, không tự sửa JSON để tạo approval. Hash source/runtime được pin theo freeze; validator không tái build hoặc tái xác minh ảnh nguồn.

### Gate v2 và nhận gold r02

Tạo manifest local bằng [prepare_manifest.py](../benchmark/evaluation/prepare_manifest.py), pin r2, source head, config, mapping và seed root. Script chỉ chuẩn bị manifest **chưa sẵn sàng chấm**, không mở gold hoặc tạo review. Các thư mục freeze phải ở trong root manifest; giữ nguyên bytes. Ví dụ generic, không phải đường dẫn Drive:

```powershell
py -3.13 benchmark/evaluation/prepare_manifest.py --freeze S01=results/dmd-r2-intake/S01 --freeze S02=results/dmd-r2-intake/S02 --mapping "<mapping.csv nguyên bytes từ handoff>" --output results/dmd-r2-intake/manifest.dev.r02.json
py -3.13 benchmark/evaluation/dmd_intake.py --manifest results/dmd-r2-intake/manifest.dev.r02.json --output results/dmd-r2-intake/prediction_validation.json
```

Lệnh thứ hai **không mở gold**, kể cả gold đang pending. Kiểm mapping SHA256 gắn freeze và từng dòng sequence/CVAT/original/image/dimensions/image SHA; đủ target liền kề, raw proposal giữ nguyên; counts proposed/lost khớp run. Lineage phải cùng seed/revision/config, parent trước đúng một frame, hops đúng, generation 1, cùng driver/semantic ID và lost không tự hồi phục. Config hiệu lực được hash lại bằng cách serialize của producer, không chỉ so chuỗi hash tự khai.

`normalizer` của manifest v2 phải đúng đối tượng:

```json
{"id":"eye-corner-midpoints-v1","approval_status":"lead_approved_dev","approved_by":"PHai237","approved_on":"2026-12-06","scope":"dev","mentor_confirmed":false}
```

R2 thực tế có cùng cấu hình LK nhưng `M1.ablation.ambiguityRejectionEnabled=false`, M2 là `true`. Ngoài FB còn yếu tố này: `declared_m1_m2_differences` phải khai báo đúng, report giữ nguyên khác biệt. Không kết luận đây là phép đo riêng đóng góp FB, không đổi config hoặc chạy lại freeze trong task evaluator.

Seed: mỗi entry cần canonical `annotator_id`/`reviewer_id` khác nhau (so case-insensitive), release metadata/decision/native/XML/normalized và file seed runner, mỗi file pin SHA256. Decision phải `reviewed`, `checked_twice`, BP1, đúng sequence/time/hash native/XML và revision; reviewer khớp metadata. Normalized bytes phải khớp hash trong release. Reviewed seed semantic hash phải khớp root lineage của cả ba phương pháp, M0 copy phải khớp seed. Release seed cũ dùng CVAT 0: khai báo `frame_index_kind: "cvat"`, chỉ ánh xạ trong RAM bằng `cvat_frame_index`, `original_frame`, `filename` trong release đã review; không thay file nguồn. Gold r02 yêu cầu normalized **frame gốc**, không đoán local index theo thứ tự mảng.

Trong lần kiểm này, review độc lập của hai seed và semantic root đã xác minh từ gói reviewed local. **Chưa nhận file seed đầu vào nguyên bytes của runner** khớp `freeze.seed.file_sha256` (khác file normalized trong gói reviewed). Không tái dựng file để giả khớp SHA. Có thể kiểm review/semantic trước bằng lệnh dưới; báo `producer_seed_bytes: not_received`, không coi đã đủ gate chấm:

```powershell
py -3.13 benchmark/evaluation/dmd_intake.py --manifest results/dmd-r2-intake/manifest.dev.r02.json --check-seeds --output results/dmd-r2-intake/prediction_and_seed_validation.json
```

Chỉ chấm batch đánh giá `r02` đã review độc lập và được cấp quyền. **Revision batch không phải revision annotation nguồn.** Nguồn có thể là `r3`, `r2` hoặc `r02`; giữ tên, bytes và revision thật. Không đổi annotation thành r02 để qua gate. Khi Lead cấp quyền chuẩn bị export đã QC nhưng manifest nguồn còn pending, chỉ chuẩn hóa và tạo hồ sơ pending; không tự sửa manifest nguồn hoặc sinh quyết định reviewed. Revision còn mơ hồ phải được Lead xác nhận trước khi mở XML. Với release native đã có metadata/decision kiểu seed, dùng [gold_r02.entry.template.json](../benchmark/evaluation/gold_r02.entry.template.json); đó là đường legacy dưới đây. Với export XML mới, dùng quy trình kế tiếp. Tạo **manifest mới** để giữ draft/pin lịch sử:

1. Reviewer/Lead cung cấp release metadata và decision nguyên bytes, danh tính canonical, revision/hash, frame gốc, annotation native, XML BP1 và normalized tương ứng. Gold nguồn không chuyển sang tracker; annotator không tự review. Không dùng prediction làm gold, không tune/reseed bằng target gold.
2. Release gold cần `release_revision: r02`, `source_revision: native-sha256:<hash native>`, `original_frames`, `sequence_id`, `guideline: VF50-BP1`, `review_status: reviewed`, `checked_twice: true`, `annotator`, `reviewer`, `reviewed_at` có timezone, `native_annotation_sha256`, `xml_sha256`, `normalized_sha256`, `review_decision_sha256`. Decision nguyên gốc cần `decision: reviewed`, cùng BP1/sequence/reviewer/reviewed_at, `checked_twice`, `source_annotation_sha256` và `xml_sha256` đúng release. Không tạo lại quyết định hoặc tự gắn reviewed nếu thiếu; yêu cầu reviewer/handoff hoàn chỉnh.
3. Mỗi entry dùng `frame_index_kind: original`, `revision: r02`, danh sách `original_frames` đã duyệt; pin descriptor `{file, sha256}` cho release/decision/native/XML/normalized, `annotation_revision` khớp release. `gold` cấp batch có `revision: r02`, `review_status: reviewed`, `files` không rỗng. Validator từ chối wrong revision, self-review, hash/review thiếu, frame/ID/image sai hoặc overlap. Metadata/review được kiểm trước khi đọc native/XML/normalized; không chỉ đổi tên file thành r02.
4. Bổ sung file seed runner **đúng bytes** đã freeze và xác minh hash/semantic tương ứng. Giữ bản seed review, original proposal và freeze gốc. Không clamp, đảo ID, sửa visibility hay tinh chỉnh nhãn để cải thiện NME.
5. Sau khi đã được giao chấm dev và đủ các điều kiện trên, lệnh NME là:

```powershell
py -3.13 benchmark/evaluation/evaluator.py --manifest results/dmd-r2-intake/manifest.dev.r02.ready.json --score-dev --output results/dev-r02-nme-run01 --plots
```

`--score-dev` thể hiện yêu cầu chấm thật, **không** bỏ qua gate. Không dùng manifest v1 hoặc đổi evidence thật thành synthetic. Thiếu bất kỳ artifact bắt buộc nào thì dừng, không xuất số NME thay thế. Normalizer không hợp lệ ở một frame đã review vẫn xuất NME null với lý do, coverage/pixel error riêng; không phải lỗi để tự sửa gold. Hồ sơ quyết định gold và seed runner exact bytes chưa đầy đủ, nên chưa chạy lệnh này.

### Hồ sơ review export XML và revision nguồn

[gold_xml.py](../benchmark/evaluation/gold_xml.py) chỉ mở các đường dẫn được chỉ định cho revision Lead đã cấp quyền. Kiểm source manifest BP1/sequence/revision/XML SHA/mapping, đủ frame kỳ vọng, đúng ảnh/local index/kích thước và 7 skeleton Shape/50 ID. Không dùng thứ tự XML, thứ tự điểm hoặc vị trí x để đoán ID/frame. Không chạy tracker, không đọc ảnh, không tune. Ví dụ generic:

```powershell
py -3.13 benchmark/evaluation/gold_xml.py --xml "<export_r3.xml>" --mapping "<mapping.csv>" --source-manifest "<export_r3.manifest.json>" --sequence S01 --frames 3930 3960 --source-revision r3 --annotator pvd2201 --reviewer PHai237 --output results/gold-intake/review/duong-s01-r3
```

Nếu nguồn có native JSON, thêm `--native "<native_annotations.json>"` để pin/copy nguyên bytes làm bằng chứng kèm. Không tạo native giả khi export chỉ có XML. XML là nguồn tọa độ cho đường adapter này; không thay tọa độ XML đã làm tròn bằng số native có nhiều chữ số hơn. `face_id` là `driver` theo handoff; nguồn khác phải khai báo `--face-id` đúng identity đã duyệt, không đoán.

Output mới chứa bản sao nguyên bytes của XML/mapping/manifest/native (nếu có), `normalized.json`, `review_request.json` và `decision.PENDING.template.json`. Giữ nguồn tại chỗ. Visible/Occluded giữ nguyên số từ XML; Outside dùng null ở tọa độ evaluator, giữ chuỗi tọa độ/flags gốc trong `source_xml`. ID explicit và frame gốc; không clamp hoặc đổi visibility. Chuẩn hóa là chuyển schema, **không phải review nhãn** và không phải số đo chất lượng.

`review_request.json` có `batch_revision: r02`, `source_annotation_revision` thật, `annotation_revision: xml-sha256:<hash XML>`, canonical annotator/reviewer, frame set, converter và SHA256 mọi artifact. Manifest nguồn còn pending được giữ nguyên; quyết định riêng mới là bằng chứng review. Lead phải kiểm hồ sơ/identity/revision và cấp quyết định thật, không chỉ đổi tên file. Template cố ý `decision: pending_review`, `checked_twice: false`, `reviewed_at: null`.

Quyết định thật theo `vf047-gold-review-decision-v1` cần `decision: reviewed`, `checked_twice: true`, `reviewer_id`, `annotator_id`, `reviewed_at` có timezone và `request_sha256` đúng bytes hồ sơ Lead duyệt. Không điền thay quyết định của Lead. Đường legacy native ở trên vẫn được hỗ trợ; không dùng revision annotation của nó để thay revision nguồn XML.

Sau quyết định thật:

1. Copy cả gói đã duyệt và quyết định vào đích evaluation được Lead chỉ định, bảo toàn tên/revision nguồn và bytes. Không move/xóa nguồn hay đổi ACL. Kiểm SHA256 bản copy; tracker không nhận gold.
2. Copy gói vào root manifest local, dùng [gold_xml.entry.template.json](../benchmark/evaluation/gold_xml.entry.template.json) trong `gold.files`. `revision` là batch `r02`; `source_annotation_revision`/`annotation_revision` phải đúng request; pin `review_request`/`decision` tương đối root manifest. Artifact bên trong request tương đối thư mục request. Chỉ đặt entry `review_status: reviewed` khi quyết định thật khớp.
3. Khai báo `gold.expected_frame_set` chính xác: `[["S01",3930],["S01",3960],["S01",3990],["S01",4019],["S02",720],["S02",750],["S02",780],["S02",809]]`. Batch phải đủ 8 frame, không trùng/thiếu/thừa. Gate kiểm lại quyết định **trước khi đọc labels**, kiểm hash mọi artifact, chuẩn hóa lại XML để đối chiếu chính xác JSON và so mapping tên ảnh/kích thước/SHA ảnh với freeze. Rà soát reviewer độc lập và PR evaluator trước chấm.
4. Bổ sung hai seed runner nguyên bytes khớp freeze, chạy lại `dmd_intake.py --check-seeds`, rồi lệnh `evaluator.py --score-dev ... --plots` ở trên. Đặt output mới trong local `results/.../evaluation/output/<run>`; chỉ upload kết quả vào evaluation/output sau khi đủ gate. Không tạo bảng NME thật hoặc số thay thế khi thiếu artifact.

Checksum preview có thể thuộc revision cũ: không dùng hash r1 để xác nhận XML r2/r3. Pin manifest revision mới và tính SHA256 XML raw; ghi rõ file preview nào chưa tái tạo/không được kiểm, không gọi cả gói preview đã pass nếu chỉ kiểm technical artifacts.

### Pilot — chỉ chuẩn bị

[PILOT_PROTOCOL.md](../benchmark/evaluation/PILOT_PROTOCOL.md) quy định phạm vi, cân bằng thứ tự, giấu gold, đồng hồ đơn điệu, timeline không đếm chồng, event correction thực và mẫu số frame review. [pilot_time_log.csv](../benchmark/evaluation/pilot_time_log.csv) và [pilot_correction_log.csv](../benchmark/evaluation/pilot_correction_log.csv) chỉ có header; copy sang vùng local trước ghi thật. Chưa chạy pilot, chưa thu event/time, chưa nghiệm thu writer hay Apply mới. Normalizer được duyệt không đồng nghĩa thiết kế pilot đã được duyệt.

### Chạy synthetic và đầu ra

Từ root worktree, dùng Python sẵn có (ví dụ trên máy Lead `py -3.13`; có thể thay bằng `python`):

```powershell
py -3.13 -m unittest discover -s benchmark/evaluation -p "test_*.py" -v
py -3.13 benchmark/evaluation/synthetic.py --output results/vf047-synthetic-input
py -3.13 benchmark/evaluation/evaluator.py --manifest results/vf047-synthetic-input/manifest.synthetic.json --output results/vf047-synthetic-report --plots
```

`--plots` dùng matplotlib hiện có; bỏ cờ nếu chỉ cần CSV/JSON. Chọn output mới cho mỗi lượt; không ghi đè output/fixture đã có. Input/output nằm trong `results/` bị Git ignore, không commit artifact. Không có ảnh thật/synthetic nào cần decode. Hash ảnh giả bằng 0 trong fixture chỉ mô tả input hư cấu, không phải bằng chứng đã xác minh ảnh.

Xuất bảy CSV: `points`, `frames`, `landmarks`, `regions`, `visibility`, `sequences`, `summary`; `summary.md`, `report.json` chứa provenance/hash/config và `checksums.sha256` của đầu ra. `--plots` xuất `comparison.svg/.png` (NME, common NME, coverage) và `errors.svg/.png` (landmark/vùng). Biểu đồ/bảng ghi đúng evidence synthetic hoặc DMD dev nội bộ; không đưa số synthetic vào kết quả DMD. Tọa độ/gold không được sửa hoặc xuất thành nhãn mới. Suite evaluator cũng được gọi trong backend test gate hiện có; không sửa CI.

Fixture có seed 100, ba target liên tiếp 101–103, gold chỉ seed/101/103. Frame 101 scale 100 px; frame 103 có neo Occluded nên không có scale. Mỗi frame gold đích có 48 eligible; M2 mất ID0. Đáp án kỳ vọng:

| Phương pháp giả | valid / eligible | Coverage | NME micro | common NME micro |
|---|---:|---:|---:|---:|
| M0 (dịch 3,4 px) | 96/96 | 100% | 0.05 | 0.05 |
| M1 (dịch 0,2 px) | 96/96 | 100% | 0.02 | 0.02 |
| M2 (dịch 0,1 px, mất ID0) | 94/96 | 97.9167% | 0.01 | 0.01 |

M0/M1 có 48 cặp NME, M2 có 47; mỗi phương pháp có 94 common-support points nhưng chỉ 47 common NME points vì frame 103 thiếu scale. Một seed và một prediction không gold được đếm riêng. Đây là đáp án được thiết kế để kiểm công thức, không phải kết quả thuật toán chạy trên ảnh hoặc so sánh chất lượng thật.
