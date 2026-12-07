# Geometry Validator VF50-BP1 (prototype nghiên cứu, v0.2.1 đã khóa)

Nhiệm vụ của thư mục này: kiểm tra hình học các landmark VF50 (M3 trong METHODOLOGY), phát hiện **đảo ID, outlier, biến dạng bất thường và drift**, đồng thời **không báo nhầm** khi nhắm mắt, há miệng, cười hay quay đầu vừa phải. Validator chỉ trả về **ID nghi ngờ, lý do và bằng chứng số**. Nó không sửa tọa độ, không đổi visibility và không thay quyết định của người duyệt.

Toàn bộ số liệu dưới đây lấy từ **dữ liệu tổng hợp** ([synthetic_report.md](synthetic_report.md)). Đó không phải độ chính xác trên DMD. Ảnh và nhãn thật không đưa vào Git.

**v0.2 (06/12) — giảm báo sai sau audit của Lead** ([research/lead-handoff](../lead-handoff/README.md)). Audit cho thấy v0.1 báo sai 61–98% frame khi nhiễu 1,5–2 px trên mặt nhỏ, 100% khi ngáp hay cúi 25°, và **bỏ qua toàn bộ output của tracker** (trạng thái `proposed`/`unknown`). v0.2 sửa nguyên nhân gốc (§2.6–2.9), kết quả trước/sau ở §3. Đánh đổi chính: bắt điểm trượt dọc bờ và outlier nhỏ kém hơn (§3.3).

| File | Vai trò |
|---|---|
| [vf50_geometry.py](vf50_geometry.py) | Topology BP1, similarity/Procrustes robust, các luật vùng, drift, kiểm tra cấu trúc một frame |
| [synthetic_vf50.py](synthetic_vf50.py) | Mặt 3D tham số theo BP1 (biểu cảm, yaw/pitch/roll), không dựa trên dữ liệu thật |
| [run_experiment.py](run_experiment.py) | So sánh 4 phương pháp trên cùng dữ liệu, ghi `synthetic_report.md` và `synthetic_results.json` |
| [check_cvat_xml.py](check_cvat_xml.py) | Chạy kiểm tra trên file CVAT for images 1.1 ở máy local (hỗ trợ review seed/gold), chỉ đọc |
| [test_vf50_geometry.py](test_vf50_geometry.py) | 29 unit test (7 test hồi quy cho audit v0.1, 2 test giới hạn bù tư thế) |
| [make_parity_fixtures.py](make_parity_fixtures.py) | Sinh fixture parity Python → TypeScript cho phiên bản đã khóa (§8) |
| [test_parity_fixtures.py](test_parity_fixtures.py) | 9 test: fixture tái lập trong dung sai, khớp version/config, phủ mọi phép kiểm/trạng thái/ca giới hạn; quy tắc so sánh |

Chạy (Python ≥ 3.11, chỉ dùng thư viện chuẩn, không thêm dependency):
```
cd research/geometry
python -m unittest -v test_vf50_geometry test_parity_fixtures
python make_parity_fixtures.py --check   # sinh lại trong bộ nhớ, so với file theo dung sai (không so từng byte)
python run_experiment.py          # 400 seed kiểm thử, khoảng 20 giây
python check_cvat_xml.py <annotations.xml> --reference-image <ảnh seed>   # dữ liệu local, không commit kết quả
```

## 1. Bài toán và đầu vào/đầu ra

Đầu vào gồm hai frame 50 điểm `{id, x, y, state}`:
- **reference:** seed đã review;
- **candidate:** đề xuất của tracker.

Một điểm **được kiểm tra** khi có tọa độ hữu hạn và không phải `outside`/`lost`. Vì vậy output của tracker theo CONTRACTS (`visibility: "unknown"`, `state: "proposed" | "review"`) được kiểm tra đầy đủ; v0.1 chỉ nhận `visible`/`occluded` nên khi nối với M2 thật đã không kiểm điểm nào (probe G3 của Lead). Dict có thể theo CONTRACTS: `{id, x, y, visibility, state}`; `state: "lost"` thắng, còn lại dùng `visibility`. Điểm không kiểm nằm trong `not_checked`; validator không tự suy ra visibility. `occluded` vẫn được nới ngưỡng ×2.

Đầu ra (`Report.as_dict()`):
```json
{"status": "ok | warning | unknown", "reason": "insufficient_anchors | ... | null",
 "suspicious_ids": [33],
 "findings": [{"id": 33, "code": "local_shape_spike", "score": 2.1,
               "evidence": {"value": 15.8, "tolerance": 7.5, "neighbours": [32, 34]}}],
 "fit": {"scale": 1.02, "rotation_deg": -3.1, "d_t_px": 132.4, "anchor_inliers": [...], ...},
 "not_checked": [...]}
```
- `score = giá trị đo / ngưỡng`. Điểm bị cảnh báo khi score ≥ 1.
- Khi không đủ căn cứ, kết quả là `unknown`, không phải `ok`.
- `validate_sequence(reference, frames)` thêm finding `drift`.
- `pose_skipped`: ID bị **bỏ** kiểm phần dư vì được quy cho tư thế (mũi 10–13). `pose_compensated`: ID có ngưỡng bị **nới** theo cận thị sai, kèm số pixel đã cộng. Cả hai **không phải bằng chứng điểm đúng** (§3.4): `status: "ok"` với hai danh sách này khác rỗng nghĩa là "không thấy lỗi vượt ngưỡng đã nới", không phải "đã xác minh".
- `fit` có thêm `sigma_px` (σ dùng cho ngưỡng), `sigma_local_px`, `sigma_anchor_px`, `pose` (`explained`, `tip_residual`) và `undecided_checks` (phép kiểm bị bỏ vì không phân xử được, ví dụ `eye_block:mattrai`).

## 2. Phương pháp, từng bước

### 2.1 Chuẩn hóa khoảng cách
Mọi khoảng cách được chia cho **d = khoảng cách giữa hai tâm mắt**, với tâm mắt là trung điểm hai khóe: (14+18)/2 và (22+26)/2.
- Ở reference: d_ref.
- Ở candidate: d_t = s·d_ref, trong đó s là scale tìm được ở bước 2.2.
- Nhờ vậy một ngưỡng như "0.08·d" mang cùng ý nghĩa khi mặt gần hay xa camera. Đây cũng là normalizer quen thuộc của NME trong face alignment (R10).
- Validator **không dùng gold** để chuẩn hóa: d lấy từ seed/candidate.

### 2.2 Căn chỉnh similarity (Procrustes / Umeyama 2D)
Tìm phép biến đổi q ≈ a·p + b, viết **bằng số phức**: a = s·e^{iθ} gồm scale s và góc xoay θ, b là tịnh tiến. Lời giải bình phương tối thiểu có trọng số:

```
p' = p − p̄,  q' = q − q̄   (p̄, q̄ là trọng tâm có trọng số)
a* = Σ w q' conj(p') / Σ w |p'|²,    b* = q̄ − a* p̄
```
- Công thức này tương đương Umeyama (1991, R5) trong 2D.
- Nhân với một số phức chỉ có thể xoay và co giãn, **không thể phản chiếu**. Vì vậy ràng buộc det R = 1 được bảo đảm tự động; test `test_no_reflection` kiểm chứng điều này.
- Residual chuẩn hóa của điểm i: e_i = |q_i − (a p_i + b)| / d_t.

**Vì sao chỉ dùng similarity mà không dùng affine?**
- Giữa hai frame gần nhau, đầu người lái chủ yếu tịnh tiến, xoay trong mặt phẳng và đổi khoảng cách tới camera. Similarity mô tả đúng 4 bậc tự do đó.
- Affine có thêm 2 bậc (cắt, co giãn không đều). Hai bậc này có thể "hấp thụ" một phần lỗi drift hoặc đảo ID, làm lỗi bị che đi (METHODOLOGY §4).
- Yaw/pitch vừa phải được xử lý bằng ngưỡng theo vùng chứ không bằng mô hình linh hoạt hơn.

### 2.3 Robust: neo gần cứng + RANSAC tất định
- **Neo:** `10, 11, 14, 18, 22, 26` (gốc mũi và bốn khóe mắt).
  - Không dùng 12/13 vì chóp mũi nhô ra, dịch khi quay đầu.
  - Không dùng mày và môi vì chúng đổi theo biểu cảm.
- **Fit robust:** hai điểm đủ xác định một similarity, nên thuật toán thử **mọi cặp neo** (RANSAC tất định, không cần seed ngẫu nhiên, R7).
  - Đếm inlier theo ngưỡng 0.08·d. Chọn giả thuyết nhiều inlier nhất rồi fit lại bằng least squares trên inlier.
  - **v0.2:** chọn lại inlier với bán kính theo nhiễu `max(0.08·d, 3.5·σ_med)`, σ_med = trung vị |r| / 1.1774 (trung vị phân phối Rayleigh). Bán kính cố định cắt mất phần dư lớn hợp lệ đúng lúc frame nhiễu, làm ước lượng nhiễu lệch thấp.
  - Neo bị loại → `anchor_outlier`.
  - Đã thử tiêu chí LMedS (Rousseeuw 1984): tách mắt bị dời tốt hơn nhưng làm frame cúi/quay đầu báo sai 20–30%, nên không dùng; mắt bị dời được kiểm riêng (§2.8).
- **Trả `unknown`** khi còn dưới 3 inlier, khi scale nằm ngoài [0.5, 2], hoặc khi không tính được d.
- **Lý do cần robust:** least squares thường (Procrustes thuần) bị một điểm sai kéo lệch. Kết quả là điểm sai trông "bớt sai", còn điểm đúng thì bị đẩy lệch.

### 2.4 Luật trong khung cục bộ của từng vùng (bất biến với biểu cảm)
Mỗi vùng có hai "góc" định nghĩa trục: mắt 14→18 / 22→26, môi ngoài 30→36, môi trong 42→46, mày 0→4 / 5→9, mũi 10→13. Mỗi điểm có:
- **u**: vị trí dọc trục, tính bằng phần chiều rộng vùng;
- **v**: vị trí theo hướng xuống cằm.

Hướng "xuống" lấy từ trục hai mắt của reference rồi xoay theo θ, nên mặt nghiêng vẫn tính đúng. Ý tưởng then chốt: **nhắm mắt hay há miệng chủ yếu thay đổi v, còn u của từng ID gần như cố định theo định nghĩa BP1** (1/4, 1/2, 3/4; 0.18…0.84).

| Mã | Đo cái gì | Bắt lỗi gì |
|---|---|---|
| `lateral_shift` | \|u_t − u_s\|·W (pixel) | Điểm trượt dọc bờ, đảo ID gần nhau |
| `corner_shift` (v0.2) | Mọi điểm giữa dịch theo mẫu Δu = α(1−u) + βu (≥4 điểm) | Một **góc** vùng lệch làm cả trục co giãn: báo góc, không đổ cho các điểm giữa |
| `order_inversion` | Thứ tự u của hai điểm **cùng một bờ** (trên với trên, dưới với dưới) bị đảo, khoảng cách và độ đảo đều vượt 2σ | Đảo ID. Quy trách nhiệm bằng **bỏ phiếu**. v0.1 so cả điểm bờ trên với bờ dưới có cùng u danh nghĩa (17 và 19), nhiễu biến thành "đảo" |
| `contour_crossing` | v(mí/môi trên) > v(dưới) | Bờ trên chui xuống dưới bờ dưới. **Cho phép trùng** (BP1: 15–21, 16–20, 17–19, 43–49, …) |
| `local_shape_spike` | Thay đổi **tọa độ Laplace** δ_i = p_i − (p_{i−1}+p_{i+1})/2 sau khi bỏ xoay và scale. Ở bờ kín (mắt, môi), thành phần **dọc mặt** (ngang bờ) có ngưỡng tăng theo độ mở | Một điểm "nhô" khỏi đường bờ (outlier). Báo tại điểm có thay đổi cực đại cục bộ |
| `region_offset` | **Trung vị** vector residual cả vùng (môi, mày) theo trục ngang/dọc mặt; mắt: kiểm riêng (§2.8) | Cả vùng trôi như một khối (tracker bám sai cấu trúc) |
| `inner_outside_outer` | Điểm môi trong nằm ngoài đa giác môi ngoài | Vi phạm BP1 "môi trong nằm trong môi ngoài" |
| `global_residual` / `anchor_outlier` | e_i so với ngưỡng theo vùng; môi: ngưỡng **dị hướng** (ngang mặt 0.45/0.55·d, dọc mặt 1.0/1.1·d vì hàm dưới hạ khi ngáp) | Lỗi lớn, đảo trái/phải |

Tọa độ Laplace là biểu diễn vi phân dùng trong xử lý lưới (Sorkine 2006). Nó nhạy với một điểm lệch đột ngột nhưng ít nhạy với biến dạng mượt cả vùng (há miệng làm môi cong đều).

**Ngưỡng có sàn nhiễu.** Mọi ngưỡng có dạng `max(tỉ lệ × kích thước, z × c × σ)`; σ ước lượng theo từng frame, c là hệ số khuếch đại nhiễu của phép đo (§2.6).
- Mắt chỉ rộng khoảng 30–40 px. Ngưỡng tương đối 0.12·W chỉ còn 4 px, ngang mức nhiễu gán nhãn (BP1 cho Visible ±5 px).
- Sàn nhiễu ngăn việc báo nhầm do run tay.

**Quy trách nhiệm (giảm "lây" cảnh báo).** Mục tiêu là cảnh báo chỉ vào đúng ID gây lỗi, không vào láng giềng của nó.
- Nếu một góc vùng đã bị nghi, khung cục bộ của vùng đó không còn tin được, nên chỉ báo góc đó.
- Nếu môi ngoài đang bị nghi thì bỏ qua luật môi trong.
- Với một cặp `contour_crossing`, chỉ báo điểm có thêm bằng chứng khác.
- Ở bộ seed dev, ba quy tắc này nâng precision với outlier 30 px từ khoảng 30% lên khoảng 75%.

### 2.5 Drift theo thời gian
Mỗi ID có một **score liên tục** (giá trị đo / ngưỡng). Score chỉ lấy từ các phép đo không phụ thuộc biểu cảm:
- tính: `lateral_shift`, spike ở mắt/mày/mũi, residual của mũi và neo, `region_offset` theo chiều ngang;
- không tính: residual môi/mày và lệch dọc, vì há miệng hay nhướn mày làm chúng tăng hợp lệ.

`drift` được báo khi cả bốn điều kiện cùng đúng:
- trên toàn chuỗi (≥6 frame), Spearman ρ(score, thời gian) ≥ 0.8;
- trung bình hai frame cuối ≥ 0.5;
- score tăng ≥ 0.35 so với hai frame đầu;
- score vẫn < 1 (chưa vượt ngưỡng đơn frame).

Đây là cảnh báo **sớm**: lỗi đang tích lũy nhưng chưa đủ lớn để phát hiện trong một frame.

### 2.6 Mô hình nhiễu (v0.2)
**Vấn đề của v0.1:** σ cố định 1.5 px và hệ số k = 4–5 không tính khuếch đại nhiễu. Khoảng 100 phép kiểm mỗi frame, mỗi phép có xác suất vượt ngưỡng không nhỏ → khi nhiễu thật 1.5–2 px/trục gần như frame nào cũng có ít nhất một cảnh báo.

**Cách làm:**
- **σ cục bộ:** thành phần **ngang mặt** của thay đổi Laplace ở mắt, mày, mũi (khoảng 24 giá trị). Đại lượng này không đổi khi mặt dịch/xoay, khi đầu quay ngoài mặt phẳng (bậc nhất), khi cả vùng dời, và hầu như không đổi khi chớp mắt/nhướn mày (tác động theo chiều dọc). Mỗi giá trị ~ N(0, 1.5σ²) nên `σ = trung vị|x| / (0.6745·√1.5)`.
- `σ_dùng = max(sàn 1.5 px, 1.25 × σ cục bộ)`. Hệ số 1.25 bù sai số của ước lượng (lập luận Student-t).
- σ từ phần dư điểm neo (8 bậc tự do) **chỉ dùng để chẩn đoán**: nó trộn nhiễu điểm với sai số mô hình (tư thế, vùng bị dời kéo lệch phép khớp). Bản thử dùng σ neo làm ngưỡng đã che mất cả một mắt dời 20 px.
- **Hệ số khuếch đại c** (σ là độ lệch chuẩn của hiệu reference→candidate mỗi trục):

| Phép đo | c | Lý do |
|---|---|---|
| `lateral_shift` | √(1 + u² + (1−u)²) | u phụ thuộc điểm và hai góc với trọng số 1, 1−u, u |
| `local_shape_spike` | √1.5 | δ = p_i − (p_{i−1}+p_{i+1})/2 |
| `global_residual`, `anchor_outlier` | √(1 + h) | h = leverage của phép khớp: 1/n + \|p − p̄\|²/Σ\|p_k − p̄\|² (như hồi quy tuyến tính). Miệng xa các neo nên sai số góc xoay được nhân theo cánh tay đòn |
| `region_offset` | √(h_tâm + 1.57/n) | sai số khớp tại tâm vùng + phương sai trung vị của n điểm |

- **z = 4**: khoảng 100 phép kiểm/frame, z = 4 giữ tỷ lệ báo sai mức frame thấp. Đường đánh đổi (z, hệ số an toàn) ở §3.3.

### 2.7 Biểu cảm lớn (ngáp)
- Ngưỡng phần dư của môi **dị hướng**: ngang mặt giữ 0.45/0.55·d, dọc mặt 1.0/1.1·d (hàm dưới hạ khi ngáp là hợp lệ; lỗi thật thường có thành phần ngang).
- Spike ở bờ kín được tách hai thành phần: **dọc bờ** (trượt/điểm sai) giữ ngưỡng theo chiều rộng; **ngang bờ** (độ cong đổi khi mở mắt/miệng) có ngưỡng theo `chiều rộng + độ mở`.

### 2.8 Tư thế ngoài mặt phẳng và mắt bị dời
**Nhận diện tư thế bằng mũi.** Mũi nhô ra theo thứ tự gốc < sống < chóp, nên khi cúi/quay đầu, phần dư của 11, 12, 13 (so với phép khớp trên khóe mắt) **cùng hướng** và **tăng dần theo độ sâu**: \|r11\| ≤ \|r12\| ≤ \|r13\|, \|r11\| ≤ 0.75\|r13\|, cos(r12, r13) ≥ 0.8, \|r13\| ≥ 0.06·d. Một phép khớp bị mắt dời kéo lệch làm mũi dịch gần đều nên không thỏa.
- Khi tư thế được nhận diện: không kiểm phần dư của mũi (đã được giải thích), và cộng **cận thị sai** vào ngưỡng phần dư/dời vùng. Cận này dựa trên giải phẫu: chóp mũi là điểm nhô nhất, nên không điểm nào khác có thị sai lớn hơn \|r13\|. Tỷ lệ theo độ sâu: mắt 0.2, gốc/sống mũi 0.6, mày/môi 1.0.
- \|r13\| > 0.30·d (rất nghiêng) → `unknown` (`out_of_plane_pose`).

**Mắt bị dời (leave-one-eye-out).** Hai khóe mắt là neo, nên khi cả một mắt trôi, RANSAC đếm inlier có thể nhận một phép khớp "thỏa hiệp" và đổ lỗi sang miệng/mày.
- Mỗi mắt được dự đoán từ phép khớp **không chứa nó**: hai khóe mắt kia + gốc mũi 10. So trung vị 2D độ dời của 8 điểm với `max(0.07·d, z·σ·√(h + 1.57/8)) + 0.5·thị sai`.
- **Cơ sở phải nhất quán:** 3 điểm, 4 tham số → còn 2 bậc tự do. Nếu mắt kia mới là mắt dời, cơ sở (khóe đã dời + 10) không khớp → phép kiểm này `undecided` thay vì đổ nhầm. Điểm cơ sở đã là `anchor_outlier` → cũng `undecided`.
- Chỉ báo mắt có điểm cao hơn. Khi một mắt bị kết luận dời, **khớp lại** phép biến đổi tổng không dùng mắt đó trước các kiểm tra khác.

### 2.9 Cách tinh chỉnh và kiểm chứng v0.2
- Mọi thay đổi chỉ dựa trên seed dev của nhóm (0–199 của `run_experiment.py --dev`, và các dải 60 000+, 90 000+ trong script chẩn đoán local), tách khỏi seed kiểm thử 1000–1399 và seed của probe Lead (50 000+, 70 000+, 80 000+).
- Ngoại lệ cần nói rõ: lỗ hổng "cả một mắt dời" được **phát hiện nhờ probe G2 của Lead** chạy trên bản trung gian. Sau đó cách sửa (§2.8) được thiết kế và kiểm trên dải seed riêng 90 000+; probe Lead chỉ chạy lại một lần ở cuối. Kết quả G2 vì vậy không còn hoàn toàn "mù".
- Một số đo lường trung gian đã sai và được sửa: đo "bắt được" ở mức frame đã đếm cả những frame chỉ báo nhầm sang môi/mày; v0.2 đo ở **mức ID**.

## 3. Kết quả tổng hợp

### 3.1 Probe của Lead (điều kiện ngoài phân phối của PR39), trước/sau
Chạy `python -I research/lead-handoff/probes/<probe>.py research/geometry`, 300 frame mỗi dòng.

| Frame hợp lệ (tỷ lệ frame bị báo, thấp là tốt) | v0.1 | **v0.2** |
|---|---|---|
| Trung tính, nhiễu 1 px, d = 130 | 1.3% | **0%** |
| Ngáp mouth_open = 2 / 3 | 40.7% / 100% | **0% / 18.7%** ¹ |
| Nhiễu 2 px, d = 100 / có biểu cảm | 98.7% / 97.7% | **2.7% / 4.0%** |
| Cúi 25° / yaw 20° / yaw 20° + nhiễu 2 px | 100% / 20.0% / 99.7% | **0.7% / 5.3% / 7.3%** |
| Cười lệch / mím môi / nhíu mày | 5.0% / 1.7% / 3.7% | **1.7% / 0% / 1.0%** |
| Chuỗi 120 frame sạch (frame bị báo / chuỗi có cờ drift) | 52.3% / 0 | **1.8% / 0** |
| Nhiễu 1.5 / 2 / 2.5 px, d = 100 | 61.0% / 98.3% / 100% | **2.0% / 2.7% / 3.3%** |
| Nhiễu 2.5 px, d = 80 | 100% | **4.3%** |
| Seed nhiễu 2 px + tracker 2 px, d = 100 | 65.3% | **8.7%** |
| Output tracker (`proposed`/`unknown`) | **không kiểm điểm nào** | kiểm đủ 50 điểm |

¹ Template tổng hợp ở mouth_open = 3 (ngoài khoảng thiết kế 0–1) tự đặt điểm 44 ra ngoài môi ngoài 2.6 px khi **không có nhiễu**: đây là lỗi của template, không chỉnh ngưỡng theo nó.

| Lỗi tracking "hợp hình dạng" (probe G2, tỷ lệ frame có cảnh báo) | v0.1 | **v0.2** |
|---|---|---|
| Cả mặt trễ như M0 / mặt nhỏ đi 6% | 0% / 0.3% | 0% / 0% |
| Môi dưới đứng yên khi há / mí đứng yên khi chớp | 1.7% / 1.7% | 0% / 0% |
| Một mắt trôi 8 px / 15 px | 5.3% / 86.3% ² | 8.7% / 66.0% |

² v0.1 "bắt" phần lớn các frame này bằng cảnh báo **sai chỗ** (môi/mày) do phép khớp bị mắt dời kéo lệch. v0.2 quy đúng mắt: trên dải seed riêng, mắt dời 20 px được báo đúng ID với precision 86% (bản trung gian trước §2.8: 45%). Các lỗi giữ nguyên hình dạng (trễ cứng, mặt co đều, môi/mí đứng yên) **về bản chất không thấy được bằng hình học**; chúng cần FB của M2 hoặc tín hiệu ảnh (M4).

### 3.2 Seed kiểm thử 1000–1399 ([synthetic_report.md](synthetic_report.md)), phương pháp `full`
Mô hình dữ liệu: nhiễu σ = 1 px, d ≈ 130 px, tư thế ngẫu nhiên (±80 px, ±20°, scale ×e^{±0.2}). Đây là điều kiện **thuận lợi nhất cho v0.1** (nhiễu thấp, mặt lớn). Các baseline `ls_all`, `robust_res` trong báo cáo dùng cùng mô hình nhiễu v0.2.

| Kịch bản hợp lệ (tỷ lệ frame bị báo) | v0.1 | **v0.2** |
|---|---|---|
| Chuyển động cứng / nhắm hai mắt / một mắt | 1.8% / 6.2% / 4.5% | **0% / 0.8% / 0.2%** |
| Há miệng / cười / nhướn mày / biểu cảm hỗn hợp | 1.8% / 1.8% / 1.8% / 2.8% | **0% / 0% / 0% / 0%** |
| Yaw 15° / pitch 15° | 2.8% / 0.8% | 2.2% / 1.5% |
| Yaw 30° (stress) | 100% | **23.0%** |

| Lỗi (recall / precision mức điểm) | v0.1 | **v0.2** |
|---|---|---|
| Đảo ID xa trong vùng | 96.9 / 93.7 | 88.4 / 81.4 |
| Đảo ID kề nhau | 81.2 / 74.2 | 81.0 / **88.4** |
| Đảo trái/phải | 100 / 80.7 | 100 / 72.8 |
| Outlier 8 / 12 / 20 / 30 px (recall) | 29.5 / 64.8 / 86.8 / 97.8 | 9.2 / 48.5 / 79.8 / 92.2 |
| Outlier 20 px (precision) | 71.7 | **78.4** |
| Cả vùng trôi 10 / 20 px | 24.1 / 82.6 (prec. 99.7) | 22.8 / 82.1 (prec. **100**) |
| Điểm trượt dọc bờ | 67.5 / 95.7 | **32.5** / 100 |
| Drift: chuỗi lỗi có cờ / chuỗi hợp lệ có cờ | 38% / 5% | 36% / 4% (số điểm drift sai 10 → 16) |

### 3.3 Đánh đổi và điểm vận hành
v0.2 **cố ý** đổi một phần độ nhạy lấy ít báo sai, vì một checker báo đỏ gần như mọi frame thực tế sẽ bị annotator bỏ qua. Quét trên seed dev (120 frame mỗi ô; FP = tỷ lệ frame hợp lệ bị báo):

| z | hệ số an toàn | FP nhiễu 1.5 px / 2 px, d = 100 / 2 px, d = 80 | Recall trượt bờ | Recall / prec. outlier 12 px |
|---|---|---|---|---|
| 3.5 | 1.0 | 18% / 23% / 24% | 57% | 58 / 64 |
| 3.5 | 1.25 | 5% / 8% / 10% | 48% | 51 / 64 |
| 4.0 | 1.0 | 9% / 14% / 14% | 47% | 55 / 63 |
| **4.0** | **1.25** (mặc định) | **2% / 3% / 5%** | 32% | 46 / 68 |

`Config(z=..., noise_safety=...)` cho phép Lead/evaluator chọn điểm khác khi có số liệu thật về chi phí một cảnh báo sai so với một lỗi bỏ sót.

### 3.4 Đọc kết quả
1. **Tỷ lệ khoảng cách (METHODOLOGY §4) không đủ.** Mọi thay đổi biểu cảm đều làm đổi tỉ lệ, nên há miệng bị báo 100%. Một neo hỏng còn làm hỏng tỷ lệ của mọi điểm.
2. **Procrustes residual thuần gần như không báo sai, nhưng bỏ sót nhiều**: ngưỡng môi phải lớn để chịu được há miệng, đảo ID gần nhau chỉ tạo residual nhỏ.
3. **Kết hợp similarity robust + luật vùng** vẫn là lựa chọn: v0.2 giữ khả năng bắt đảo ID và dời vùng, trong khi báo sai trên frame hợp lệ giảm từ 61–100% xuống 0–9% ở các điều kiện Lead đưa ra.
4. **Giới hạn rõ:**
   - Outlier ≤ 8 px chỉ bắt được khoảng 9%; trượt dọc bờ khoảng 33%. Với nhiễu 1.5–2 px/trục, đây gần mức không tách được khỏi nhiễu ở ngưỡng z = 4.
   - Lỗi giữ nguyên hình dạng (cả mặt trễ, mặt co đều, môi/mí đứng yên) không thấy được bằng hình học.
   - Một mắt dời **cùng lúc** đầu xoay: trong 2D hai trường hợp gần như không phân biệt; ngưỡng mắt được nới theo thị sai nên recall giảm (mắt dời 15 px ≈ 46–66%).
   - Kính râm (cả hai mắt Outside) → `unknown` vì không còn khóe mắt để chuẩn hóa.
   - Mô hình tư thế dựa trên thứ tự độ sâu giải phẫu của mũi; tỷ lệ 0.2/0.6/1.0 là cận bảo thủ, **chưa đo trên DMD**.
   - **Bù tư thế có thể che lỗi** (phát hiện khi review PR59; khóa bằng `PoseCompensationLimitTest` và hai ca `limit_*` trong fixture). Đo trên 100 seed riêng (3 000 000+), nhiễu 1 px, d ≈ 130 px:

     | Ca | Kết quả |
     |---|---|
     | Mặt thẳng, tracker kéo 11/12/13 theo hướng xuống, tăng dần tới chóp (13 lệch 8 / 12 / 16 px) | bị coi là tư thế và mũi không bị báo ở 36% / 88% / 99% frame; mũi được báo 0% |
     | Cả miệng lệch ngang 10 / 14 px | mặt thẳng: bắt 73% / 100%; cúi 20°: chỉ 1% / 1% vì ngưỡng được cộng ≈ \|r13\| |

     Nguyên nhân: trong 2D, một lỗi kéo mũi tăng dần theo độ sâu giống hệt cúi/quay đầu; cận thị sai là đẳng hướng nên nới cả hướng ngang mặt dù cúi chủ yếu làm dịch theo chiều dọc. **Bù tư thế chỉ là một cách giải thích phần dư, không phải bằng chứng điểm đúng**: các ID trong `pose_skipped`/`pose_compensated` phải được hiển thị là "chưa xác minh", không được tính vào tỷ lệ "đạt" hay dùng để tự chấp nhận proposal. Hướng giảm (chưa làm, cần dữ liệu thật): cận thị sai có hướng theo r13, và kiểm tính nhất quán của tư thế theo thời gian.
   - Tất cả số liệu là tổng hợp; template 3D tự viết, không phải mặt người thật.

## 4. Bảng quy tắc hình học theo vùng (VF50-BP1)

| Vùng | Quy tắc (căn cứ) | Biến đổi hợp lệ, không được báo | Dấu hiệu lỗi | Mơ hồ → không kết luận |
|---|---|---|---|---|
| Khóe mắt 14/18/22/26, gốc mũi 10/11 | Gần cứng; 10 nằm giữa hai khóe trong (BP1) | Tịnh tiến, xoay, đổi scale; cúi/quay vừa phải (nhận diện qua mũi) | Neo lệch khỏi fit robust; trái/phải bị đảo; cả một mắt dời (leave-one-eye-out) | Thiếu neo (<3) → `unknown`; mắt dời + đầu xoay cùng lúc → `undecided` |
| Mí mắt 15–17 / 19–21 / 23–25 / 27–29 | Ở 1/4, 1/2, 3/4 giữa hai khóe; trên/dưới theo BP1 | Nhắm/nheo: cặp trên–dưới **trùng nhau** | u lệch, thứ tự đảo, mí trên dưới mí dưới, spike | Mắt rộng < ~25 px: nhiễu chiếm ưu thế |
| Mày 0–4 / 5–9 | 5 điểm chia đều bờ trên, 0 và 9 là đuôi ngoài | Nhướn hoặc nhíu mày (dịch dọc) | Thứ tự đảo, spike, cả mày trôi ngang | Bị tóc/tay che (Occluded: ngưỡng ×2) |
| Sống mũi 10–13 | 13 = chóp mũi, nằm dưới 10 | Cúi/quay: 11–13 dịch cùng hướng, tăng theo độ sâu → coi là tư thế | Residual lớn không theo mẫu tư thế, chóp không ở dưới gốc | Chóp lệch > 0.30·d → `unknown` |
| Môi ngoài 30–41 | 31–35 ở 0.18…0.84; 33/39 giữa; BP1 cần 33/39 + ≥6/12 visible | Há miệng, ngáp (dọc mặt), cười (khóe rộng/nâng) | Spike dọc bờ, thứ tự đảo, cả miệng trôi ngang | Che miệng → Outside cả cụm |
| Môi trong 42–49 | 1/4, 1/2, 3/4; nằm trong môi ngoài | Miệng đóng: 43–49, 44–48, 45–47 trùng nhau | Nằm ngoài môi ngoài, spike lớn | Môi ngoài đang bị nghi → bỏ qua |

Ví dụ:
- **Hợp lệ:** tịnh tiến (10, 20), scale 1.2, xoay 15° cho mọi điểm; nhắm hai mắt; há miệng hết cỡ.
- **Lỗi:** đổi chỗ 15↔17; 14↔26; 33 lệch 30 px; cả môi dịch 20 px; 16 trượt 60% về phía 17.

Các ví dụ này đều có trong `test_vf50_geometry.py` và `run_experiment.py`.

## 5. Kiểm tra trên dữ liệu thật (local, không commit)

`check_cvat_xml.py` chạy trên gold BP1 của TV2 (S01 r3, S02 r2, `pending_review`), so frame sau với frame trước của cùng chuỗi:
- 0 lỗi cấu trúc BP1.
- S01: `ok` ở cả v0.1 và v0.2.
- S02 (720 → 750): cả v0.1 và v0.2 báo `lateral_shift` ở ID 31 (score 1.05) và 32 (score 1.23). Hai frame đặt 31/32 lệch về hai phía của vị trí BP1 (0.18 / 0.36), tổng chênh 11–13 px. Đây là gợi ý xem lại **tính nhất quán giữa hai frame gold**, chưa phải lỗi đã xác nhận; validator không sửa nhãn.
- σ cục bộ đo trên cặp gold thật khoảng **1.0 px**, d ≈ 100 px; ngưỡng dùng sàn 1.5 px. Hai cặp frame là quá ít để kết luận tỷ lệ báo sai thật: cần chạy trên prediction M2 đã freeze qua evaluator.

## 6. Câu hỏi bảo vệ thường gặp

- **Sao không tự sửa điểm theo template?** Template không biết biểu cảm thật. Ép điểm về template sẽ làm méo mặt hợp lệ và tạo nhãn giả. BP1 và METHODOLOGY yêu cầu người duyệt quyết định; validator chỉ đưa ra bằng chứng.
- **Sao số phức?** Phép nhân a·p với a phức chính là xoay cộng co giãn. Lời giải đóng ở §2.2 chính là Umeyama 2D, ngắn và không thể phản chiếu.
- **Vì sao 2 điểm mỗi giả thuyết?** Similarity có 4 bậc tự do, mỗi điểm cho 2 phương trình. Với 6 neo chỉ có 15 cặp, nên thử hết rẻ hơn RANSAC ngẫu nhiên và kết quả tái lập 100%.
- **Sao không train model?** Không có nhãn lỗi thật để học. Luật hình học giải thích được và kiểm thử được. Đề tài không bắt buộc train.
- **Có rò gold không?** Không. Đầu vào chỉ gồm seed (reference) và đề xuất; d lấy từ seed/candidate. Gold chỉ dùng cho evaluator (TV5).
- **Sao biết không overfit?** Ngưỡng có căn cứ hình học. Chỉnh sửa chỉ làm trên seed dev; seed kiểm thử chạy một lần. Kết quả âm (outlier nhỏ, trượt bờ, lỗi giữ hình dạng) được báo cáo rõ. Ngoại lệ về probe G2 được ghi ở §2.9.
- **Sao σ lấy từ hình dạng cục bộ mà không từ phần dư điểm neo?** Phần dư neo trộn nhiễu với sai số mô hình. Khi một mắt dời, phép khớp thỏa hiệp làm phần dư neo tăng; nếu coi đó là "nhiễu" thì ngưỡng nới ra và chính lỗi bị che. Thay đổi Laplace ngang mặt không đổi khi cả vùng dời hay đầu xoay, nên chỉ đo nhiễu.
- **Sao không ước lượng tư thế bằng mô hình 3D?** Cần một mô hình mặt 3D chung và thêm giả định về camera; dùng chính template tổng hợp để ước lượng sẽ là kiểm tra vòng tròn. v0.2 chỉ dùng thứ tự độ sâu của mũi, một tính chất giải phẫu không phụ thuộc template.
- **Vì sao chấp nhận recall trượt bờ giảm từ 67% xuống 33%?** Ở nhiễu 1 px v0.1 nhạy hơn, nhưng ở nhiễu 1.5–2 px (gần thực tế) v0.1 báo đỏ 61–98% frame, tức không dùng được. Điểm vận hành mới chọn có chủ đích và chỉnh được (§3.3).

## 7. Bước tiếp theo (cần Lead duyệt)
1. Lead chốt interface cho bản TypeScript. Thiết kế đề xuất (chưa phải contract chung):
   ```ts
   checkPair(reference, candidate, config?) / checkSequence(reference, frames, config?) → {
     version: "vf50-geometry/0.2.1", config: string,          // config_fingerprint
     status: "ok" | "warning" | "unknown", reason: string | null,
     findings: {semanticId, code, score, evidence}[],         // chỉ cảnh báo, không sửa điểm
     notChecked: number[],                                    // thiếu tọa độ, outside, lost
     poseSkipped: number[],                                   // bỏ kiểm phần dư vì quy cho tư thế
     poseCompensated: {semanticId, addedTolerancePx}[],       // ngưỡng bị nới theo thị sai
     fit: {...}                                               // sigma, pose, scale..., chẩn đoán
   }
   ```
   `poseSkipped` và `poseCompensated` bắt buộc có (kể cả rỗng). Lớp tích hợp không được hiển thị các ID này là "đạt" hay dùng chúng làm bằng chứng điểm đúng (§3.4).
2. Port v0.2.1 sang TypeScript (`packages/qc-core/src/geometry/`); test TS phải qua toàn bộ fixture parity ở §8.
3. Chạy trên prediction M2 đã freeze của S01/S02 qua evaluator: tỷ lệ cảnh báo trên frame có/không có lỗi vượt dung sai theo gold, không đưa gold cho developer.
4. Khi có số liệu thật, chọn lại điểm vận hành (z, hệ số an toàn) theo chi phí cảnh báo sai so với bỏ sót.

## 8. Khóa phiên bản và fixture parity
- **Phiên bản:** `VERSION = "vf50-geometry/0.2.1"` (0.2.1 chỉ thêm `pose_skipped`/`pose_compensated` vào đầu ra, quyết định không đổi so với 0.2.0); tham số được định danh bằng `config_fingerprint()` = 16 ký tự đầu SHA-256 của JSON chuẩn hóa của `Config` (hiện `6432e4872f033e0e`). Cả hai nằm trong mọi report (`version`, `config`). Đổi hành vi hoặc tham số mặc định → tăng `VERSION` và sinh lại fixture; test sẽ báo nếu quên.
- **Fixture:** [vf50-geometry-parity-0.2.1.json](../../packages/qc-core/tests/geometry/fixtures/vf50-geometry-parity-0.2.1.json), 29 ca, **chỉ dữ liệu tổng hợp**, seed riêng 2 000 000+ (tách khỏi dev, test và probe Lead):
  - 8 ca hợp lệ (cứng, nhắm mắt, ngáp, cười + nhướn mày, cúi 25°, yaw 15°, nhiễu 2 px mặt nhỏ, occluded/lost/outside);
  - 10 ca lỗi phủ đủ 9 mã kiểm một frame (kể cả mắt dời và `corner_shift`);
  - 2 ca giới hạn `limit_*` (mũi bị kéo giống tư thế, miệng lệch khi cúi 20°): kỳ vọng là **không báo** nhưng phải trả đúng `pose_skipped`/`pose_compensated`;
  - 4 ca `unknown` (thiếu neo, kính râm, cúi 50°, scale ×3);
  - 2 chuỗi 8 frame (drift / sạch) và 3 ca `structural_check`.
- **Định dạng đầu vào** theo contract TS: `{semanticId, position: {x,y} | null, visibility, state}`; reference là seed, candidate là output tracker (`visibility: "unknown"`, `state: "proposed"`). Tọa độ làm tròn 1e-3 px **trước** khi chạy, nên đầu vào lưu trong file đúng là đầu vào đã kiểm.
- **Đầu ra kỳ vọng** lưu độ chính xác đầy đủ (không làm tròn như `as_dict`): status, reason, not_checked, findings (id, code, score, evidence), score theo ID, fit, pose_skipped, pose_compensated.
- **Tiêu chí parity cho TS** (`make_parity_fixtures.compare`, dùng chung cho `--check` và test; file **không** được so từng byte): status, reason, ID, mã, not_checked, pose_skipped, khóa và độ dài danh sách phải khớp tuyệt đối; số thực khớp với |Δ| ≤ 1e-9 + 1e-9·|giá trị| (`tolerance` trong file). Mỗi ca chỉ được giữ khi mọi score cách ngưỡng 1.0 ít nhất 0.02, nên sai khác ở bit cuối không thể lật quyết định; biên còn lại lưu trong `min_score_margin`.
- Đã kiểm bộ so sánh: đổi `noise_safety` 1e-7 hoặc `z` 4 → 3.9 đều bị phát hiện.

Nguồn: R5 Umeyama 1991; R7 Fischler & Bolles 1981; R10 Wu et al. 2018 (NME/normalizer); Sorkine 2006, *Differential Representations for Mesh Processing*, Computer Graphics Forum 25(4) (tọa độ Laplace); Rousseeuw 1984, *Least Median of Squares Regression*, JASA 79(388) (LMedS, đã thử và không dùng). Xem [ALGORITHM_THEORY](../../docs/ALGORITHM_THEORY.md).
