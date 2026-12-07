# Tín hiệu chất lượng patch

Prototype offline nhận patch tham chiếu và tâm proposal nguyên pixel trên ảnh xám 8-bit. Kết quả là các tín hiệu chất lượng và đề xuất tiếp tục, cảnh báo, dừng hoặc yêu cầu người dùng reseed. Prototype giữ nguyên tọa độ, ID và visibility.

## Phương pháp

- Patch 13 × 13. Độ tương phản là độ lệch chuẩn intensity. Tỷ lệ gần đen/trắng tính ở ngưỡng ≤8 và ≥247.
- Mờ được khảo sát bằng phương sai Laplacian 4 láng giềng. Dùng pixel nội vùng. Nhiễu có thể làm tăng chỉ số này.
- Tensor gradient là trung bình của `[[gx², gx·gy], [gx·gy, gy²]]` từ sai phân trung tâm. Giá trị riêng nhỏ đo lượng texture theo hướng yếu. Tỷ số nhỏ/lớn đo mức mất cân bằng hướng.
- Photometric residual là RMSE intensity giữa hai patch. Margin là RMSE nhỏ nhất của tám tâm thay thế cách ±4 px trên lưới trừ RMSE tại proposal. Margin thấp hoặc âm cho thấy một vị trí khác có độ khớp tương đương hoặc tốt hơn.
- Các ngưỡng thử đặt trong [patch_quality.py](patch_quality.py). Một tín hiệu yếu gây cảnh báo. Residual cao, margin nhỏ, patch sát biên thiếu pixel hoặc nhiều tín hiệu đồng thời đề xuất dừng. Hai frame dừng liền nhau đề xuất reseed. Đây là quy tắc thử trên synthetic.

## Tái lập

```text
python -B -m unittest discover -s research/hardcases
python -B research/hardcases/run_quality_experiment.py
```

Thí nghiệm dùng 9 điều kiện × 12 biến thể × 7 frame = 756 phép đo. Có 216 frame với sự kiện bất lợi được khai báo từ bộ tạo dữ liệu và 540 frame đối chứng. Sự kiện nằm ở frame 2–4. Frame 5 trả về ảnh và proposal đúng của fixture. Ca lag giữ nguyên vị trí đề xuất cũ khi ảnh dịch cứng 4 px, nên khoảng cách nội bộ của một cụm điểm vẫn giữ nguyên. Ca tăng sáng 42 mức xám giữ đúng tâm nhưng làm residual vượt ngưỡng. Cảnh báo được tính là dương với từng tín hiệu và với hợp của mọi tín hiệu.

| Tín hiệu | Phát hiện đúng / 216 | Bỏ sót / 216 | Báo sai / 540 |
|---|---:|---:|---:|
| Laplacian | 75 | 141 | 0 |
| Exposure | 72 | 144 | 0 |
| Contrast | 54 | 162 | 0 |
| Texture | 105 | 111 | 0 |
| Residual | 180 | 36 | 36 |
| Ambiguity | 150 | 66 | 0 |
| Kết hợp | 216 | 0 | 36 |

Cảnh báo kết hợp có tỷ lệ báo sai 6,7% và precision 85,7% trên fixture này. Chính sách dừng ở frame 2 và trở lại continue tại frame 5 cho 60/72 episode bất lợi. Cả 12 episode blur chỉ cảnh báo. Có 36 frame đối chứng bị dừng vì tăng sáng và 0 lần trở lại continue sớm trong 60 episode đã dừng. Phép đo chi phí khoảng 0,60 ms/patch trung vị trên Python 3.12 local, gồm quét tám tâm, không tính sinh ảnh và không đại diện cho browser. Lệnh tái lập in số đo của lần chạy hiện tại.

| Quan sát | Đề xuất thử | Giới hạn cần trình bày |
|---|---|---|
| Patch nét, đủ texture, residual thấp, margin dương đủ lớn | Continue | Vị trí vẫn cần review. |
| Chỉ Laplacian thấp | Cảnh báo | Blur vừa có thể còn tín hiệu tốt. |
| Gần bão hòa cộng thêm mất texture | Dừng và yêu cầu reseed nếu kéo dài | Thông tin đã bão hòa khó phục hồi bằng tăng tương phản. |
| Residual cao do đổi sáng | Cần kiểm tra thêm hoặc thử residual sau chuẩn hóa sáng | Đối chứng +42 chứng minh nguy cơ dừng oan của cutoff hiện tại. |
| Texture lặp, lag hoặc patch thiếu bằng chứng | Dừng và đề nghị người gán xác nhận mốc nếu kéo dài | Tám tâm so sánh có thể bỏ qua vị trí cạnh tranh nằm ngoài lưới. |

Kết quả chỉ dùng dữ liệu tổng hợp, cùng họ tín hiệu và bộ tạo ảnh. Frame hồi phục xác nhận phản ứng của chính sách khi fixture phục hồi; chưa đánh giá tracker tự khôi phục, ngưỡng trên DMD, hoặc pilot. TV4 và Lead có thể dùng các ca âm để so chính sách sau khi có tracker và dữ liệu được phép.

## Module TypeScript

`packages/qc-core/src/hardcases/patch-quality.ts` nhận ảnh xám 8-bit theo hàng, patch tham chiếu 13 × 13 và tâm proposal nguyên pixel. Dùng `captureReferencePatch` để lấy patch nguồn. `assessPatchQuality` trả các chỉ số, lý do và đề xuất `continue`, `warn`, `stop` hoặc `reseed`. Bên gọi giữ số frame dừng liên tiếp cho từng điểm và đặt lại sau khi tiếp tục, cảnh báo hoặc reseed. Module giữ nguyên ID, tọa độ và visibility.

```text
python -B research/hardcases/run_quality_experiment.py --parity-frames | node --experimental-strip-types research/hardcases/check_typescript_parity.mjs
```

Lần chạy Node 22.23.4 đối chiếu cả 756 frame với Python. Tất cả chỉ số khớp trong sai số tuyệt đối 10⁻⁹, lý do và hành động khớp từng frame. Chính sách tổng hợp có 216 phát hiện đúng, 0 bỏ sót, 36 báo nhầm và 504 đối chứng đúng. Cả 36 lần dừng nhầm thuộc ca tăng sáng 42 mức. Trung vị khoảng 11 µs/patch trên lần chạy local này, bao gồm đánh giá patch và quyết định, ngoài thời gian tạo dữ liệu và chuyển đổi ảnh. Ngưỡng tiếp tục cần đánh giá trên dữ liệu được cấp quyền. Các test biên ảnh, ảnh bão hòa và đầu vào sai chạy cùng bộ test repo.
