# M4 — Bàn giao sprint 08–10/12/2026

## Kết quả synthetic

Experiment ID `M4-ROBUSTNESS-20261208`. Base SHA
`19bfaf36d8d73ec4967f22062ac7221bbd3a66b5`. Runner local có thay đổi
chưa commit. Khóa runner và bộ đo
`c0300d9a6c9a24ebbb0d963b2579f23b9b4ee0bc008f8a0c8a4029986a353603`.
Cấu hình và công thức ground truth nằm trong `run_robustness.py`. Dev dùng
seed 8100–8111 và test dùng 9100–9111. Tập dương được tạo từ che khuất đã
cài vào ảnh hoặc sai lệch proposal trên 2 px. Mỗi tập gồm 204 patch và
888 frame thuộc 84 chuỗi.

| So sánh trên test | TP stop | TN stop | FP stop | FN stop | Recall stop |
|---|---:|---:|---:|---:|---:|
| H3 baseline | 13 | 96 | 84 | 11 | 54,17% |
| H3 candidate | 13 | 132 | 48 | 11 | 54,17% |
| H4 baseline | 49 | 672 | 108 | 59 | 45,37% |
| H4 temporal | 40 | 743 | 37 | 68 | 37,04% |

H3 giảm dừng oan ca dễ từ 36/60 xuống 12/60, nhưng cảnh báo tăng từ
0 lên 0,1765/frame. Nếu tính warn hoặc stop là một lần làm phiền thì
confusion matrix H3 của hai policy giống nhau. H4 giảm 71 lần dừng oan
và tăng chín frame bỏ sót. Cả hai policy vẫn bỏ lỡ 11/12 episode che
khuất. Episode che khuất được phát hiện có delay tăng từ 0 lên 1 frame,
và đề nghị reseed tăng từ 1 lên 2 frame. Cảnh báo riêng, breakdown theo
family và cách chạy lại nằm trong [README](README.md).

Runtime p50/p95 lần chạy lại, tính bằng µs: probe 687,6/2067,8,
baseline policy 1,3/6,4, candidate 3,3/6,4 và temporal 5,7/11,8.
State Python đo nông là 72 byte/điểm. Fixture và timing chỉ đại diện
cho lần chạy synthetic. Chưa có số liệu accuracy trên clip thật.

## H6 — Interface đề xuất

Giữ `assessPatchQuality` hiện hành và thử adapter độc lập. Adapter nhận
ảnh nguồn Gray8 row-major và reference patch đã chụp ở seed được duyệt.
Reference gắn với generation, frame và semantic ID. Kiểm kích thước,
dữ liệu hữu hạn và bounds trước khi lấy mẫu. Với Float32, bắt buộc
metadata dải giá trị, sau đó clamp và lượng tử hóa có quy tắc được test.
Float32 ngoài contract hoặc sai dải trả lỗi đầu vào. Gray8 là đường
tương thích hiện hành.

Tâm subpixel dùng bilinear trên tọa độ ảnh gốc. Kiểm trước footprint
của cả patch và vòng so sánh. Trả `incomplete_patch` nếu support thiếu.
Lọc `lost`, null và Outside trước bước probe. Không tạo tọa độ hay đổi
visibility. Nếu cần bật subpixel sau này, chạy parity riêng với tọa độ
phân số, ảnh đối chứng và dung sai ghi rõ trước khi xét tích hợp.

Mỗi point trả hai phần. Observation gồm metrics, lý do, trạng thái
support và scope point. Suggestion gồm continue, warn, stop hoặc
reseed với provenance và generation. Point stop dùng cho truy vấn
review của điểm đó. Quy tắc nâng lên frame/session cần được Lead duyệt
sau khi có bằng chứng về cụm điểm lỗi và tác động thao tác. Temporal
state phân theo point và reset khi người dùng đổi seed, đổi generation,
nhảy frame hoặc đổi chiều. Stop/reseed là đề xuất để người dùng quyết
định. Chưa sửa tracker, extension hoặc default.

## H7 — Bài nói ngắn cho mentor

Lucas–Kanade tìm dịch chuyển nhỏ sao cho độ sáng của một patch khớp
giữa hai frame. Linear hóa cho phương trình `Ix*u + Iy*v + It ≈ 0`.
Nhiều pixel cho hệ bình phương tối thiểu. Eigenvalue nhỏ của ma trận
gradient cho thấy có hướng dịch chuyển khó quan sát. Cạnh đơn dễ gây
aperture problem, vùng phẳng thiếu thông tin theo cả hai chiều.

Blur làm yếu thành phần tần số cao, nên cả Laplacian variance và
eigenvalue có thể giảm cùng lúc. Tăng sáng toàn ảnh vi phạm brightness
constancy và làm residual tăng ngay cả khi tọa độ đúng. Khi có che
khuất, pixel ở frame sau có thể thuộc bề mặt khác. Một patch tuần hoàn
có thể có nhiều nghiệm cùng tốt dù residual nhỏ ở một nghiệm.

Ví dụ trình bày: patch texture yếu được chép nguyên sang frame kế.
Ground truth dịch chuyển bằng 0. Hai đặc trưng cùng báo yếu và baseline
stop; candidate gom chung để warn. Sau đó tăng sáng toàn patch, vẫn
giữ tâm đúng, để minh họa residual có thể gây stop oan.

Precision chia số lần dừng đúng cho tổng số lần dừng. Recall chia số
lần dừng đúng cho tổng số ca cần dừng. False-stop rate chia số lần
dừng oan cho số mẫu âm trong nhóm đang xét. Temporal có thể lọc chớp
nhiễu nhưng trả giá bằng delay hoặc bỏ lỡ ca ngắn. Một quality warning
đúng chỉ xác nhận dấu hiệu rủi ro. Accuracy tọa độ cần ground truth
độc lập và phép đo riêng.
