# VF-044 / VF-049 / VF-054 — Geometry Validator VF50-BP1 (prototype nghiên cứu)

Nhiệm vụ của thư mục này: kiểm tra hình học các landmark VF50 (M3 trong METHODOLOGY), phát hiện **đảo ID, outlier, biến dạng bất thường và drift**, đồng thời **không báo nhầm** khi nhắm mắt, há miệng, cười hay quay đầu vừa phải. Validator chỉ trả về **ID nghi ngờ, lý do và bằng chứng số**. Nó không sửa tọa độ, không đổi visibility và không thay quyết định của người duyệt.

Toàn bộ số liệu dưới đây lấy từ **dữ liệu tổng hợp** ([synthetic_report.md](synthetic_report.md)). Đó không phải độ chính xác trên DMD. Ảnh và nhãn thật không đưa vào Git.

| File | Vai trò |
|---|---|
| [vf50_geometry.py](vf50_geometry.py) | Topology BP1, similarity/Procrustes robust, các luật vùng, drift, kiểm tra cấu trúc một frame |
| [synthetic_vf50.py](synthetic_vf50.py) | Mặt 3D tham số theo BP1 (biểu cảm, yaw/pitch/roll), không dựa trên dữ liệu thật |
| [run_experiment.py](run_experiment.py) | So sánh 4 phương pháp trên cùng dữ liệu, ghi `synthetic_report.md` và `synthetic_results.json` |
| [check_cvat_xml.py](check_cvat_xml.py) | Chạy kiểm tra trên file CVAT for images 1.1 ở máy local (hỗ trợ review seed/gold), chỉ đọc |
| [test_vf50_geometry.py](test_vf50_geometry.py) | 20 unit test |

Chạy (Python ≥ 3.11, chỉ dùng thư viện chuẩn, không thêm dependency):
```
cd research/geometry
python -m unittest -v test_vf50_geometry
python run_experiment.py          # 400 seed kiểm thử, khoảng 20 giây
python check_cvat_xml.py <annotations.xml> --reference-image <ảnh seed>   # dữ liệu local, không commit kết quả
```

## 1. Bài toán và đầu vào/đầu ra

Đầu vào gồm hai frame 50 điểm `{id, x, y, state}`:
- **reference:** seed đã review;
- **candidate:** đề xuất của tracker.

`state` nhận một trong các giá trị `visible | occluded | outside | lost`. Chỉ điểm `visible`/`occluded` có tọa độ hữu hạn mới được kiểm tra. Các điểm còn lại nằm trong `not_checked`, validator không tự suy ra trạng thái cho chúng.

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
  - Neo bị loại → `anchor_outlier`.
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
| `order_inversion` | Thứ tự u của hai điểm cách xa nhau (≥0.15·W) bị đảo | Đảo ID. Quy trách nhiệm bằng **bỏ phiếu**: điểm đảo với nhiều điểm nhất mới bị báo |
| `contour_crossing` | v(mí/môi trên) > v(dưới) | Bờ trên chui xuống dưới bờ dưới. **Cho phép trùng** (BP1: 15–21, 16–20, 17–19, 43–49, …) |
| `local_shape_spike` | Thay đổi **tọa độ Laplace** δ_i = p_i − (p_{i−1}+p_{i+1})/2 sau khi bỏ xoay và scale | Một điểm "nhô" khỏi đường bờ (outlier). Báo tại điểm có thay đổi cực đại cục bộ |
| `region_offset` | **Trung vị** vector residual cả vùng (môi, mày) theo trục ngang/dọc mặt | Cả vùng trôi như một khối (tracker bám sai cấu trúc) |
| `inner_outside_outer` | Điểm môi trong nằm ngoài đa giác môi ngoài | Vi phạm BP1 "môi trong nằm trong môi ngoài" |
| `global_residual` / `anchor_outlier` | e_i so với ngưỡng theo vùng | Lỗi lớn, đảo trái/phải |

Tọa độ Laplace là biểu diễn vi phân dùng trong xử lý lưới (Sorkine 2006). Nó nhạy với một điểm lệch đột ngột nhưng ít nhạy với biến dạng mượt cả vùng (há miệng làm môi cong đều).

**Ngưỡng có sàn nhiễu.** Ngưỡng được tính là `ngưỡng_px = max(tỉ lệ × W_vùng, k × σ)`, với σ = 1.5 px.
- Mắt chỉ rộng khoảng 30–40 px. Ngưỡng tương đối 0.12·W chỉ còn 4 px, ngang mức nhiễu gán nhãn (BP1 cho Visible ±5 px, xấp xỉ 3σ).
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

## 3. Kết quả tổng hợp (400 seed kiểm thử 1000–1399, xem [synthetic_report.md](synthetic_report.md))

Mô hình dữ liệu: nhiễu σ = 1 px, d ≈ 130 px, tư thế ngẫu nhiên (±80 px, ±20°, scale ×e^{±0.2}).

**Cảnh báo sai** (tỷ lệ frame hợp lệ có ít nhất 1 cảnh báo):

| Kịch bản | ratio | Procrustes LS | robust + residual | **đề xuất (full)** |
|---|---|---|---|---|
| chuyển động cứng | 0% | 0% | 0% | 1.8% |
| nhắm hai mắt | 0% | 0% | 0% | 6.2% |
| há miệng | **100%** | 0% | 0% | 1.8% |
| biểu cảm hỗn hợp | 30.2% | 0% | 0% | 2.8% |
| yaw 15° / pitch 15° | 1.2% / 18.2% | 0% / 0% | 0.2% / 0% | 2.8% / 0.8% |

**Phát hiện lỗi** (recall / precision ở mức điểm):

| Lỗi | ratio | Procrustes LS | robust + residual | **full** |
|---|---|---|---|---|
| đảo ID xa trong vùng | 66.8 / 48.3 | 17.6 / 100 | 18.0 / 100 | **96.9 / 93.7** |
| đảo ID kề nhau | 42.4 / 37.2 | 18.8 / 100 | 15.5 / 100 | **81.2 / 74.2** |
| đảo trái/phải | 94.5 / 27.1 | 63.5 / 92.5 | 63.8 / 100 | **100 / 80.7** |
| outlier 12 px / 20 px / 30 px | 23.5 / 61.8 / 82.2 | 7.8 / 21.8 / 46.0 | 4.2 / 26.0 / 50.5 | **64.8 / 86.8 / 97.8** |
| cả vùng trôi 10 px / 20 px | 15.4 / 64.4 | 0 / 0 | 0 / 0 | **24.1 / 82.6** |
| điểm trượt dọc bờ | 6.5 | 0 | 0 | **67.5** (precision 95.7) |
| thiếu neo → `unknown` | — | — | — | **100%** |

**Drift** (chuỗi 8 frame, lỗi trôi tăng dần tới 8 px):
- Cờ drift bật ở **38%** chuỗi có lỗi, so với **8%** nếu chỉ dùng luật đơn frame ở frame cuối.
- Cờ drift sai ở **5%** chuỗi hợp lệ có biểu cảm và tư thế thay đổi dần.

**Đọc kết quả**
1. **Tỷ lệ khoảng cách (METHODOLOGY §4) không đủ.** Không cần căn chỉnh là ưu điểm, nhưng mọi thay đổi biểu cảm đều làm đổi tỉ lệ, nên há miệng bị báo 100%. Một neo hỏng còn làm hỏng tỷ lệ của mọi điểm, nên precision thấp.
2. **Procrustes residual thuần gần như không báo sai, nhưng bỏ sót nhiều.** Muốn không báo nhầm khi há miệng, ngưỡng môi phải lớn (0.45·d ≈ 58 px), nên outlier 20–30 px ở môi lọt qua. Đảo ID gần nhau cũng chỉ tạo residual nhỏ.
3. **Kết hợp đạt cả hai mục tiêu.** Similarity robust lo phần "mặt di chuyển". Luật trong khung cục bộ lo phần "ID có còn đúng chỗ theo định nghĩa BP1". Cái giá là 1.8–6% frame hợp lệ bị cảnh báo sai, phần lớn do nhiễu ở vùng mắt nhỏ.
4. **Giới hạn rõ:**
   - Outlier ≤ 8 px (≈ dung sai BP1 Visible ±5 px cộng nhiễu) chỉ bắt được khoảng 30%. Đây là mức hình học không thể tách khỏi nhiễu.
   - Yaw 30° vượt mô hình 2D: 100% frame bị cảnh báo. Validator cần trả `unknown` khi có ước lượng tư thế, phần này để VF-049.

Các ngưỡng được đặt trước theo hình học (§4), rồi thay đổi **chỉ dựa trên seed dev 0–199**:
- thêm sàn nhiễu;
- tách luật drift khỏi các chỉ số phụ thuộc biểu cảm;
- thêm quy tắc quy trách nhiệm;
- dùng trung vị cho `region_offset`.

Các bảng trên lấy từ seed kiểm thử, chạy một lần sau khi chốt cấu hình. Chưa tinh chỉnh trên dữ liệu thật hay gold ẩn.

## 4. Bảng quy tắc hình học theo vùng (VF50-BP1)

| Vùng | Quy tắc (căn cứ) | Biến đổi hợp lệ, không được báo | Dấu hiệu lỗi | Mơ hồ → không kết luận |
|---|---|---|---|---|
| Khóe mắt 14/18/22/26, gốc mũi 10/11 | Gần cứng; 10 nằm giữa hai khóe trong (BP1) | Tịnh tiến, xoay, đổi scale | Neo lệch ≥0.08·d khỏi fit robust; trái/phải bị đảo | Thiếu neo (<3) → `unknown` |
| Mí mắt 15–17 / 19–21 / 23–25 / 27–29 | Ở 1/4, 1/2, 3/4 giữa hai khóe; trên/dưới theo BP1 | Nhắm/nheo: cặp trên–dưới **trùng nhau** | u lệch, thứ tự đảo, mí trên dưới mí dưới, spike | Mắt rộng < ~25 px: nhiễu chiếm ưu thế |
| Mày 0–4 / 5–9 | 5 điểm chia đều bờ trên, 0 và 9 là đuôi ngoài | Nhướn hoặc nhíu mày (dịch dọc) | Thứ tự đảo, spike, cả mày trôi ngang | Bị tóc/tay che (Occluded: ngưỡng ×2) |
| Sống mũi 10–13 | 13 = chóp mũi, nằm dưới 10 | Yaw ≤ ~15° (chóp lệch ngang) | Residual lớn, chóp không ở dưới gốc | Yaw lớn |
| Môi ngoài 30–41 | 31–35 ở 0.18…0.84; 33/39 giữa; BP1 cần 33/39 + ≥6/12 visible | Há miệng, cười (khóe rộng/nâng) | Spike, thứ tự đảo, cả miệng trôi ngang | Che miệng → Outside cả cụm |
| Môi trong 42–49 | 1/4, 1/2, 3/4; nằm trong môi ngoài | Miệng đóng: 43–49, 44–48, 45–47 trùng nhau | Nằm ngoài môi ngoài, spike lớn | Môi ngoài đang bị nghi → bỏ qua |

Ví dụ:
- **Hợp lệ:** tịnh tiến (10, 20), scale 1.2, xoay 15° cho mọi điểm; nhắm hai mắt; há miệng hết cỡ.
- **Lỗi:** đổi chỗ 15↔17; 14↔26; 33 lệch 30 px; cả môi dịch 20 px; 16 trượt 60% về phía 17.

Các ví dụ này đều có trong `test_vf50_geometry.py` và `run_experiment.py`.

## 5. Kiểm tra trên dữ liệu thật (local, không commit)

`check_cvat_xml.py` đã chạy trên 4 gold BP1 của TV2 (S01 3930/3960, S02 720/750, đang `pending_review`):
- 0 lỗi cấu trúc BP1;
- frame sau so với frame trước: S01 `ok`. S02 có 1 cảnh báo biên `lateral_shift` ở ID 32 (score 1.02, u từ 0.31 lên 0.43, trong khi BP1 định nghĩa 0.36). Đây là gợi ý xem lại vị trí 32, chưa phải lỗi đã xác nhận.
- d thật khoảng 100 px, nhỏ hơn giả định 130 px của dữ liệu tổng hợp. Cần kiểm tra lại tỷ lệ cảnh báo sai trên seed/gold thật khi có thêm dữ liệu.

## 6. Câu hỏi bảo vệ thường gặp

- **Sao không tự sửa điểm theo template?** Template không biết biểu cảm thật. Ép điểm về template sẽ làm méo mặt hợp lệ và tạo nhãn giả. BP1 và METHODOLOGY yêu cầu người duyệt quyết định; validator chỉ đưa ra bằng chứng.
- **Sao số phức?** Phép nhân a·p với a phức chính là xoay cộng co giãn. Lời giải đóng ở §2.2 chính là Umeyama 2D, ngắn và không thể phản chiếu.
- **Vì sao 2 điểm mỗi giả thuyết?** Similarity có 4 bậc tự do, mỗi điểm cho 2 phương trình. Với 6 neo chỉ có 15 cặp, nên thử hết rẻ hơn RANSAC ngẫu nhiên và kết quả tái lập 100%.
- **Sao không train model?** Không có nhãn lỗi thật để học. Luật hình học giải thích được và kiểm thử được. Đề tài không bắt buộc train.
- **Có rò gold không?** Không. Đầu vào chỉ gồm seed (reference) và đề xuất; d lấy từ seed/candidate. Gold chỉ dùng cho evaluator (TV5).
- **Sao biết không overfit?** Ngưỡng có căn cứ hình học. Chỉnh sửa chỉ làm trên seed dev; seed kiểm thử chạy một lần. Kết quả âm (outlier nhỏ, yaw 30°) được báo cáo rõ.

## 7. Bước tiếp theo (VF-049, cần Lead duyệt)
1. Chạy lại tỷ lệ cảnh báo sai trên seed/gold thật (mặt nhỏ, d ≈ 100 px) và trên chuỗi M2 đã khóa của TV4 qua evaluator.
2. Thêm gating theo tư thế (yaw lớn → `unknown`).
3. Thống nhất giao diện `{id, code, score, evidence}` để TV4 ghép vào M3.
4. Cân nhắc port sang TypeScript (`packages/qc-core/src/geometry/`) khi hợp đồng được duyệt.

Nguồn: R5 Umeyama 1991; R7 Fischler & Bolles 1981; R10 Wu et al. 2018 (NME/normalizer); Sorkine 2006, *Differential Representations for Mesh Processing*, Computer Graphics Forum 25(4) (tọa độ Laplace). Xem [ALGORITHM_THEORY](../../docs/ALGORITHM_THEORY.md).
