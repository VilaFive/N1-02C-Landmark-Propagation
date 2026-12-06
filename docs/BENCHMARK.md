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

## Evaluator M0–M2 — chuẩn bị ngày 06/12, chỉ synthetic

Lead giao Codex phần evaluator độc lập trên `lead/VF-047-evaluator` trong thời gian Hạ chưa tham gia. Gold đang chỉnh revision; lần chuẩn bị này không mở gold hoặc prediction thật, không kết nối CVAT/Docker và không sửa tracker/extension. Công thức dưới đây **chờ Lead duyệt trước chấm thật**. Không tự coi protocol đã khóa hoặc metadata là bằng chứng người duyệt thực sự xác nhận.

Evaluator mới: [benchmark/evaluation/evaluator.py](../benchmark/evaluation/evaluator.py), chạy offline bằng thư viện chuẩn Python. Vẽ biểu đồ tùy chọn bằng matplotlib **đã cài sẵn**, không tự cài hoặc thêm dependency dùng chung. CLI before/after cũ và prototype `eval_v2.py` giữ nguyên: CLI cũ chỉ chẩn đoán cặp đầy đủ, chưa có adapter freeze/common-support M0–M2; prototype chưa kiểm manifest/hash/mapping đủ cho bàn giao này.

### Normalizer đề xuất: `eye-corner-midpoints-v1`

Với tọa độ **gold của chính frame/mặt**, đặt:

\[
c_L=(p_{14}+p_{18})/2,\quad c_R=(p_{22}+p_{26})/2,\quad d_f=\|c_L-c_R\|_2.
\]

Đây là trung điểm hai khóe của mỗi mắt, không phải tâm đồng tử hay trung bình toàn bộ mí mắt. Cần cả bốn ID 14/18/22/26 **Visible**, tọa độ hữu hạn, đúng biên ảnh gốc và `d_f > 0`. Chọn điều kiện Visible để không dùng điểm neo ước lượng Occluded cho mẫu số; điểm Occluded khác vẫn được chấm nếu gold biết vị trí. Không dùng scale từ prediction/seed, không đọc `normalizer_px` tùy ý trong nhãn để ghi đè công thức.

Thiếu neo Visible, kính râm/Outside, hoặc hai tâm trùng: NME của frame không xác định, đếm lý do `anchor_not_visible` hoặc `nonpositive_or_nonfinite_scale`. Vẫn báo coverage và sai số pixel; không thay bằng bbox/đường chéo ảnh hoặc scale frame trước. Profile có thể làm khoảng cách chiếu nhỏ và NME tăng; protocol này không tự phát hiện góc mặt hay đảm bảo scale ổn định ở profile. Lead cần duyệt công thức, điều kiện neo và chính sách loại trước so sánh thật; nếu muốn chuẩn thay thế, đặt tên/bảng riêng và kiểm thử trước, không trộn trong một NME.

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

Format exporter đã đối chiếu từ source của Quang: `vf046-offline-freeze-v1` tại `research/tracking/run-dmd-offline.mjs` (ref tracking `6ea51b214df5ce0bbfc8ddff73ec2c259f18e876`). `r2` là revision gói bàn giao, **không** phải tên schema JSON mới. Chưa đọc hoặc xác minh nội dung/checksum gói prediction r2 thật. Adapter được thử bằng fixture cùng cấu trúc, không gọi tracker.

Manifest evaluator cục bộ `vf047-evaluation-v1` pin revision `r2`, SHA256 gold, SHA256 `freeze.json` và `checksums.sha256` của từng sequence. Bộ tạo synthetic bên dưới tạo một ví dụ đầy đủ, không chứa ảnh hay link private. Các trường chính:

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

Adapter kiểm metadata trước khi mở nhãn; hiện **chỉ chấp nhận `synthetic-fixture`**, từ chối real manifest hoặc gold `pending_review` trước khi đọc file gold. Khi Lead duyệt normalizer và bàn giao gold BP1 revision đã review độc lập, cần task tiếp mở gate dữ liệu thật, kiểm quyết định reviewer/annotator/revision/hash và ghép manifest thật. Không chỉ đổi tên nhãn thành reviewed hoặc dùng cờ bỏ qua gate. Lần này chưa nghiệm thu adapter trên gói thật.

Với fixture, adapter kiểm mọi artifact trong checksum, run `complete`, schema/evidence/guideline, version/config hash khớp freeze/run, mapping original↔CVAT↔image, target đầy đủ, driver ổn định, identity/kích thước giống nhau giữa phương pháp và với gold. Đường dẫn phải nằm trong thư mục manifest; không đọc ảnh, không glob tìm nhãn, không tải Drive. SHA256 chỉ xác minh bytes so bản pin cục bộ, không chứng minh quyền truy cập, chữ ký/review, hay cấu hình khoa học tương đương. Khi chấm thật còn cần audit seed/stride/reset, cấu hình LK chung M1/M2, thay đổi FB, provenance/lineage và ACL; không suy các điều đó chỉ từ tên `r2`.

### Chạy synthetic và đầu ra

Từ root worktree, dùng Python sẵn có (ví dụ trên máy Lead `py -3.13`; có thể thay bằng `python`):

```powershell
py -3.13 -m unittest discover -s benchmark/evaluation -p test_evaluator.py -v
py -3.13 benchmark/evaluation/synthetic.py --output results/vf047-synthetic-input
py -3.13 benchmark/evaluation/evaluator.py --manifest results/vf047-synthetic-input/manifest.synthetic.json --output results/vf047-synthetic-report --plots
```

`--plots` dùng matplotlib hiện có; bỏ cờ nếu chỉ cần CSV/JSON. Chọn output mới cho mỗi lượt; không ghi đè output/fixture đã có. Input/output nằm trong `results/` bị Git ignore, không commit artifact. Không có ảnh thật/synthetic nào cần decode. Hash ảnh giả bằng 0 trong fixture chỉ mô tả input hư cấu, không phải bằng chứng đã xác minh ảnh.

Xuất bảy CSV: `points`, `frames`, `landmarks`, `regions`, `visibility`, `sequences`, `summary`; `summary.md`, `report.json` chứa provenance/hash/config và `checksums.sha256` của đầu ra. `--plots` xuất `comparison.svg/.png` (NME, common NME, coverage) và `errors.svg/.png` (landmark/vùng). Biểu đồ ghi rõ synthetic, scale chưa duyệt; không đưa vào bảng kết quả DMD. Tọa độ/gold không được sửa hoặc xuất thành nhãn mới.

Fixture có seed 100, ba target liên tiếp 101–103, gold chỉ seed/101/103. Frame 101 scale 100 px; frame 103 có neo Occluded nên không có scale. Mỗi frame gold đích có 48 eligible; M2 mất ID0. Đáp án kỳ vọng:

| Phương pháp giả | valid / eligible | Coverage | NME micro | common NME micro |
|---|---:|---:|---:|---:|
| M0 (dịch 3,4 px) | 96/96 | 100% | 0.05 | 0.05 |
| M1 (dịch 0,2 px) | 96/96 | 100% | 0.02 | 0.02 |
| M2 (dịch 0,1 px, mất ID0) | 94/96 | 97.9167% | 0.01 | 0.01 |

M0/M1 có 48 cặp NME, M2 có 47; mỗi phương pháp có 94 common-support points nhưng chỉ 47 common NME points vì frame 103 thiếu scale. Một seed và một prediction không gold được đếm riêng. Đây là đáp án được thiết kế để kiểm công thức, không phải kết quả thuật toán chạy trên ảnh hoặc so sánh chất lượng thật.
