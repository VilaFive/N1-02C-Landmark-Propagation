# Chuẩn hóa quang trắc có điều kiện V2 — kết quả phát triển

**Trạng thái:** `DEV_GATE_FAIL`; `SYNTHETIC_TEST_NOT_RUN`; không được chọn làm ứng viên nghiên cứu hoặc sản phẩm.

## Thí nghiệm đã đóng băng

Quy trình thử nghiệm: `QALT_PHOTOMETRIC_V2_PROTOCOL.json`, SHA-256 `81fb6596143c8928a77fe2cd6ef65b6279d88d8ddeadf716bac52f3d12ddd7f7`.

Mã nguồn đã chạy: `ac3212b94c8d46baab1efec340a9b160a3d7a754`; Node `v22.17.1`; kích thước `256×192`; hai seed phát triển tổng hợp mới là `46801` và `46807`; 15 nhóm bộ ca thử; M2 được dùng làm phương pháp nền, đối chứng affine luôn bật và ứng viên có điều kiện. Mỗi phương pháp nhận cùng dữ liệu đầu vào được tạo và cùng ID ngữ nghĩa. Mỗi phương pháp/ca thử được đo ba lần sau một lượt làm nóng. Không đọc DMD, gold hoặc seed kiểm thử.

Artifact thô theo từng điểm của bộ chạy phát triển là `qalt-photometric-v2-dev-results-20261209.json` (SHA-256 `96c694fc0356e604cf79702cef6d4edf44b9e5fb2bcf523f9cdbf1b5dbf1b646`). Hash cấu hình:

| Phương pháp | SHA-256 cấu hình |
|---|---|
| M2 cũ | `88d28584e3c9f4c543e2125b736f3fd50a7d154585449ce8696a7a3ec906b6d7` |
| Đối chứng affine luôn bật | `c3ba47a3752e1492f7b96410f925876760148da10b869170f05afba9e1a89adb` |
| V2 affine có điều kiện | `7f0f823d9a1e523c3eb9415c613e5a2c46c46ffd15cf7347e9bff39716c70a4e` |

## Kết quả

Ứng viên cải thiện rõ sai số trên hỗ trợ chung ở các bộ ca lệch độ sáng, gain phơi sáng, tương phản, chiếu sáng thay đổi dần và chiếu sáng thay đổi đột ngột một bước. Độ bao phủ vẫn thấp hơn đối chứng luôn bật ở từng nhóm này. Các đối chứng sạch, nhiễu, nhòe, chỉ chuyển động, biên, che khuất, ít kết cấu, kết cấu lặp và bão hòa không kích hoạt lần nào ở cả hai seed. Với các điểm không hoạt động ở cả lượt theo dõi xuôi lẫn ngược, kết quả không kích hoạt giống hệt phương pháp nền.

Nhóm chiếu sáng gain/bias kết hợp là trở ngại. Trên seed `46801`, độ bao phủ nền là `2%` còn ứng viên là `50%`, nhưng tập hỗ trợ chung chỉ có một điểm và sai số điểm đó không cải thiện (`87.285 px` ở cả hai). Trên seed `46807`, độ bao phủ nền là `0%` nên không có hỗ trợ chung. Ứng viên chỉ kích hoạt cho `29/50` và `23/50` điểm hoạt động trên hai seed này, vì vậy cũng trượt giới hạn bỏ sót kích hoạt đã khóa. Mức thay đổi sai số lớn khi tính trên mọi đề xuất không thể thay thế tiêu chí hỗ trợ chung đã đăng ký trước.

| Bộ ca | Seed 46801: độ bao phủ M2 → có điều kiện | Seed 46807: độ bao phủ M2 → có điều kiện | Kết quả trên hỗ trợ chung |
|---|---:|---:|---|
| Lệch độ sáng | 28% → 92% | 26% → 88% | NME `51.896% → 0.260%`; `26.123% → 0.235%` |
| Gain phơi sáng | 22% → 88% | 18% → 80% | NME `61.186% → 0.250%`; `158.804% → 141.698%` |
| Tương phản | 100% → 100% | 100% → 100% | NME `2.631% → 0.619%`; `2.864% → 0.495%` |
| Gain/bias kết hợp | 2% → 50% | 0% → 38% | Một điểm chung trên seed 46801, không có điểm nào trên 46807; trượt tiêu chí |
| Chiếu sáng thay đổi dần | 22% → 84% | 24% → 84% | NME `21.883% → 0.528%`; `48.012% → 30.688%` |
| Chiếu sáng thay đổi đột ngột | 8% → 82% | 8% → 64% | NME `37.054% → 0.184%`; `8.755% → 0.280%` |

Thời gian chạy ở ca nhiễu và chỉ chuyển động vượt tiêu chí ghép cặp của ứng viên trên seed `46807` (p95 nhiễu `1.35×`; p50 chỉ chuyển động `1.36×`). Màn hình kết cấu lặp không đo bộ nhớ hoặc sai lệch nhiều khung hình. Không thấy lỗi lớn tăng ở các đối chứng âm tính. Đối chứng luôn bật chỉ dùng để so sánh; bản thân nó cũng vượt giới hạn thời gian chạy ở ca bão hòa, nhưng đó không phải tiêu chí chọn ứng viên.

## Ghi chú kiểm toán và quyết định

Bản tóm tắt đầu tiên của bộ chạy áp dụng sai hai kiểm tra: chỉ dùng cờ kích hoạt xuôi khi đánh giá tính tương đương đầu ra M2 không hoạt động, và áp dụng tiêu chí thời gian chạy của ứng viên cho đối chứng luôn bật. Lượt chấm độc lập trong `qalt-photometric-v2-score-audit-20261209.json` sửa các lỗi chấm đó mà không chạy lại hoặc thay đổi đầu ra thô. SHA-256: `47ed3f605ccad27c82318dfbb974357633398ec96e8392bd87f8890b8fe9416c`.

Kiểm toán cũng phát hiện sai khác với đăng ký trước: phần triển khai dùng ngưỡng kích hoạt độ lệch tuyệt đối tối thiểu đã khớp là `0.04`, nhưng protocol đóng băng không liệt kê giá trị số này. Sai khác được công khai; không viết lại protocol hoặc đầu ra lượt chạy. Chấm điểm đã hiệu chỉnh vẫn cho thấy trượt tiêu chí đóng băng về kích hoạt/cải thiện ở gain/bias kết hợp, bỏ sót kích hoạt và thời gian chạy ứng viên ở một đối chứng nhiễu/chuyển động. Các seed kiểm thử dành riêng `46813` và `46819` vẫn chưa mở. Kết quả này không cho phép tinh chỉnh hoặc chạy lại trên các seed phát triển đã dùng.

Ứng viên tiếp tục là mã nghiên cứu chỉ bật khi chọn. Giá trị mặc định và hash lịch sử của M1/M2 không đổi. Ứng viên mới cần protocol sửa đổi, hằng số kích hoạt được nêu rõ, tập chia độc lập mới và đánh giá độc lập trước mọi lượt chạy tập giữ riêng. Nghiên cứu này không xác lập độ chính xác trên khuôn mặt hoặc DMD.

## Tái lập

```powershell
npm run build
node --test research/tracking/conditional-photometric-v2.test.mjs
node research/tracking/run-conditional-photometric-v2.mjs <private-output-directory> dev
node research/tracking/analyze-conditional-photometric-v2.mjs <private-output-directory>\qalt-photometric-v2-dev-results.json <score-audit.json>
```

Mã nguồn chạy chính xác và hash đầu ra được lưu cùng hiện vật theo từng điểm. Cố ý không chạy tập kiểm thử vì tiêu chí phát triển đã thất bại.
