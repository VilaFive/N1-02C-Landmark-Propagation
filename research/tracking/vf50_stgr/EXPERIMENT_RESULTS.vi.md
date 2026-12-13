# Kết quả thực nghiệm VF50-STGR

**Chỉ synthetic, đánh giá nội bộ, chưa nghiệm thu độc lập.** Quyết định `RESEARCH_GATE_PASS` cho research targets; production vẫn `NO_GO_PENDING_ACCEPTANCE`.

| Method | Coverage micro | PCK@5 macro | NME macro | Recovery precision | Recovery recall | Negative FAR |
|---|---|---|---|---|---|---|
| B0 | 100.00% | 25.49% | 15.90% | 17.33% | 17.73% | 100.00% |
| B1 | 52.75% | 52.81% | 0.49% | 98.81% | 16.74% | 7.89% |
| B2 | 43.24% | 43.28% | 0.47% | N/A | 0.00% | 0.00% |
| B3 | 56.14% | 56.22% | 0.55% | 100.00% | 22.73% | 0.00% |
| B4 | 83.65% | 83.85% | 0.53% | 99.65% | 71.17% | 9.87% |
| STGR | 83.63% | 83.84% | 0.63% | 100.00% | 71.16% | 0.00% |

Recovery đúng **4574/6428 lost eligible**; precision **4574/4574**. Negative false accepts **0/152**. Common-support NME của STGR `0.004725932882865891` bằng M2 vì các prediction M2 valid được giữ nguyên. Đọc NME cùng coverage và PCK, không suy thành accuracy phần trăm.

ID7: TP=77, lost eligible=121, precision=100.00%, recall=63.64%, negative FAR=N/A. Đây là synthetic ID7, không giải thích nguyên nhân ID7 ảnh DMD.

Lợi ích đo được là thêm proposal đúng trong fixture; không đo công sửa hoặc thời gian annotator. Không có kết quả xếp hạng Top1. [CSV](reports/accuracy.csv), [đồ thị](reports/accuracy-training.svg), [aggregate đầy đủ](reports/summary.json).

So Geometry V2 (B4), STGR giảm negative FAR quan sát từ **9,87% xuống 0%**, nhưng NME macro tăng từ khoảng **0,53% lên 0,63%** và recall gần như bằng nhau. Learned residual chưa cải thiện localization so với geometry standalone trên fixture này; lợi ích chính là rejection/selectivity. Không claim STGR thắng mọi chỉ số hoặc rằng mạng neural tốt hơn geometry trong mọi ca.
