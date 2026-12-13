# Ablation và chọn mô hình

Đã train D1–D10 và 16 trial R2; thêm control12 và auxiliary run. Xem [candidate CSV](reports/candidates.csv), [ablation CSV](reports/ablation.csv), [plot](reports/ablation-runtime.svg). Ablation removal phải so control12 cùng max12 epoch, không lấy R1 max16 làm đối chứng công bằng. Hai intervention `no_geometry_base`/`no_residual` dùng R1 checkpoint và được ghi riêng là inference-only.

Control12 dev: TP=4263, WL=2, FA=8. Bỏ image evidence tạo nhiều negative accepts; bỏ rejection và uncertainty phải đọc riêng số lỗi/coverage. GNN/GRU/auxiliary loss không được mặc định tốt hơn: một số removal giữ hoặc tăng utility, và chỉ có một seed cho đa số removal. Chưa chứng minh mọi thành phần đều có đóng góp thống kê.

R2 chưa lọc chọn no_visibility_loss; vì yêu cầu bốn head được train, eligibility amendment trước locked loại các head-removal ablation khỏi final model. Final window32 có đầy đủ supervision. Đây là chọn theo utility, không bằng chứng rằng GRU/GNN là tối ưu toàn cục hoặc vượt mọi MLP trên dữ liệu thật. Không hạ gate sau locked test.
