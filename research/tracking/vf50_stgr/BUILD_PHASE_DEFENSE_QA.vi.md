# Câu hỏi bảo vệ

**Đóng góp là gì?** Một hệ thống residual recovery thực, topology BP1 chính xác, causal features có masks, GNN/GAT và temporal candidates, bốn head, training/resume/calibration, synthetic pixel-to-M2 pipeline, safety adapter và JavaScript export parity. Đây là đóng góp triển khai/nghiên cứu của lane Tracking, không claim phát minh toàn bộ GNN/GRU.

**Vì sao không điền mọi lost?** Không có base/evidence hoặc sai lineage phải abstain. Geometry đúng hình thức vẫn có thể sai pixel; valid M2 không bị model ghi đè.

**Vì sao precision100% chưa production-ready?** Chỉ một generator synthetic hẹp, mười locked parameter-seed sequences, n-negative nhỏ/correlated, cùng agent đánh giá. Không DMD/QC/pilot hoặc browser evidence độc lập. Zero observed error không chứng minh zero risk.

**GNN/GRU có chắc hữu ích?** Có ablation thật nhưng một số thành phần không cải thiện utility. Không claim ưu thế tổng quát từ một seed/fixture. Chọn model theo dev trước locked, bảo toàn negative results.

**Uncertainty có phải xác suất đúng?** Không. Đây là learned residual scale; dedicated calibration chọn acceptance threshold và có recovery-only radial diagnostics, chưa là calibrated correctness probability.

**Top1 đã đạt chưa?** Chưa có xếp hạng chính thức. Accuracy synthetic, tốc độ neural và chất lượng mã không thay demo sản phẩm/đánh giá độc lập hoặc thời gian gán nhãn thật.
