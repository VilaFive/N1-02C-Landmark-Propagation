# VF50-BP1 — guideline nội bộ VilaFive (02/12/2026)

Áp dụng Build Phase, dựa trên V1 AI20K nhưng nhóm chốt 4 thay đổi: trái/phải theo người lái; 13 ở chóp mũi; môi ngoài cần đủ mốc và điểm thấy; kính râm Outside hai mắt. Chưa có xác nhận mentor, không gọi là guideline chính thức V1. Không trộn V1/BP1.

## ID và hướng
Chỉ người lái, 7 skeleton Shape, 50 ID toàn cục 0–49; tên label và cạnh giữ nguyên. Trái/phải theo giải phẫu người lái, chính diện không mirror: trái người ở phải ảnh. Không tự đổi ID theo x khi quay đầu hoặc ảnh mirror; xác minh nguồn. Tọa độ pixel gốc. Các vòng mắt/môi qua bờ trên từ phải ảnh sang trái ảnh rồi bờ dưới chiều ngược (ngược chiều kim đồng hồ trên ảnh chính diện không mirror).

| Skeleton | ID | Mốc và thứ tự |
|---|---|---|
| longmaytrai | 0–4 | 0 đuôi ngoài mày trái người → 4 đầu trong |
| longmayphai | 5–9 | 5 đầu trong mày phải người → 9 đuôi ngoài |
| songmui | 10–13 | 10 lõm giữa hai khóe mắt trong; 11/12 chia đều dọc sống mũi; 13 chóp mũi |
| mattrai | 14–21 | 14 khóe ngoài mắt trái, 15–17 mí trên ngoài→trong, 18 khóe trong, 19–21 mí dưới trong→ngoài |
| matphai | 22–29 | 22 khóe trong mắt phải, 23–25 mí trên trong→ngoài, 26 khóe ngoài, 27–29 mí dưới ngoài→trong |
| moingoai | 30–41 | 30 khóe trái người, 31–35 bờ trên, 36 khóe phải người, 37–41 bờ dưới về 30 |
| moitrong | 42–49 | 42 khóe trái người, 43–45 bờ trong trên, 46 khóe phải người, 47–49 bờ trong dưới về 42 |

Mày: các điểm trung gian chia đều dọc bờ trên (ranh giới lông/da trán); đầu mút theo bổ sung 04/12 bên dưới. Mũi: 4 điểm chia 3 đoạn dọc sống mũi tới chóp, không phải lỗ mũi. Mắt: 3 điểm trung gian mỗi mí ở 1/4,1/2,3/4 chiều rộng, đúng bờ mi, không lông mi/lòng trắng. Môi ngoài 31–35 ở tỷ lệ 0.18/0.36/0.50/0.66/0.84 từ khóe trái người sang phải; 37–41 chia đều chiều ngược; 33/39 mốc giữa trên/dưới. Môi trong 43–45 và 47–49 ở 1/4,1/2,3/4, 44/48 giữa; nằm trong môi ngoài, không bắt chéo. Mày/mũi hở, mắt/môi kín.

### Bổ sung nội bộ nhóm — 04/12/2026

Các điểm 0, 4, 5, 9 nằm tại đầu mút tương ứng, ngang thân lông mày; các điểm trung gian bám bờ trên. Cặp 30/42 và 36/46 được phép trùng tọa độ. Giữ nguyên ID, topology và quy tắc visibility. Đây là quy định nội bộ nhóm bổ sung ngày 04/12, không tự sửa nhãn hiện có hoặc thuật toán của thành viên.

## Trạng thái
Visible: nhìn thấy trực tiếp, Outside=0/Occluded=0. Occluded: bị che nhưng đủ căn cứ ước lượng trong ảnh, Occluded=1. Outside: ngoài ảnh/không đủ căn cứ, Outside=1, tọa độ không dùng. Hidden không phải Outside. Lost/unknown/review là trạng thái tracker riêng. Dung sai V1 giữ nguyên: Visible ±5 px, Occluded ±20 px.

| Cụm | Quyết định |
|---|---|
| Mắt | ≥4/8 nhìn thấy; dưới ngưỡng chỉ khi đủ căn cứ như V1. Kính râm → Outside cả hai mắt. |
| Mày | ≥3/5; dưới ngưỡng chỉ khi đủ căn cứ. |
| Môi ngoài | Thấy cả hai mốc 33/39 (mốc giữa bờ trên/dưới) và ≥6/12 nhìn thấy; thiếu điều kiện → Outside cả cụm. |
| Môi trong | ≥4/8; dưới ngưỡng chỉ khi đủ căn cứ như V1. Nếu vùng môi không xác định được, Outside cả hai cụm. |
| Mũi | ≥2/4; dưới ngưỡng chỉ khi đủ căn cứ. |

Gán được: đủ ID, điểm che chỉ Occluded khi có căn cứ. Không đạt: Outside cả skeleton, không xóa ID để đánh tráo với thiếu prediction. Quy tắc 33/39 là diễn giải hai đỉnh môi; môi trong giữ V1. Kính râm không tự đổi state mày/mũi/môi. Kính trong, tay/vật che xét từng điểm, không đặt trên vật che.
Mặt nghiêng: không dồn điểm về giữa. Nhắm mắt: 15–21,16–20,17–19 và 23–29,24–28,25–27 có thể trùng nếu thấy khe mí. Miệng đóng: 43–49,44–48,45–47 có thể trùng, không Outside chỉ vì đóng. Miệng mở bám mép môi không răng/lưỡi. Không mặt thì không gán; nhiều mặt chỉ driver. Thiếu sáng/mờ chỉ nội suy có căn cứ.

## Kiểm tra và bàn giao
Seed/gold Shape (không Track). Kiểm hai lượt trước Save: ID/state, bên người, 13 chóp mũi, biên/thứ tự/topology, dung sai; ca chưa rõ ghi UNCERTAIN_CLASS/UNCERTAIN_BOUNDARY/UNCERTAIN_SCOPE/ATTRIBUTE_CHECK/LOW_VISIBILITY rồi nhóm/mentor review. Ghi VF50-BP1 kèm XML/manifest. Nhãn V1/không rõ: cách ly, kiểm ảnh và sửa/duyệt, không tự đảo ID/toàn ảnh. Không chấm NME giữa phiên bản; Outside loại tọa độ, ghi state/số loại riêng. Schema vf50 không phân biệt phiên bản. Task cũ có cùng ID/cạnh, không cần xóa/tạo lại; SVG cũ có thể ngược hướng, đặt node đúng ID thủ công. Task mới dùng helper BP1. Không đưa guideline gốc/ảnh/nhãn lên Git. Xem START_HERE.
