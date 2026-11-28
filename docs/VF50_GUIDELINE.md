# VF-50 — yêu cầu kỹ thuật từ guideline V1

Nguồn: Facial Landmark-50 Annotation Guideline V1, AI20K / Data Annotation / 2D Guideline, 8 trang, bản người dùng cung cấp. Đây là bản diễn giải yêu cầu kỹ thuật phục vụ nhóm private, không phải bản sao tài liệu trường. Không đưa ảnh minh họa, file gốc hoặc dữ liệu người lái lên Git. Tài liệu gốc/mentor có thẩm quyền khi có mâu thuẫn. Tên/ID bên dưới đã xác minh theo V1; vẫn cần kiểm tra taxonomy thực tế của job và guideline có áp dụng cho DMD hay không.

## Taxonomy và phạm vi (tr. 2–3)
Chỉ người lái; 7 skeleton, 50 ID toàn cục 0–49, không reset theo từng skeleton. Tên label đúng nguyên dạng. Trái/phải theo vị trí trên ảnh nhìn thấy, không theo phía giải phẫu hay mirror. Contour kín đi theo chiều kim đồng hồ, từ điểm trái nhất. Ảnh lab trong tài liệu là 1280×720, 150 ảnh rời (50 pre-label, 100 gốc), tất cả cần kiểm tra/sửa. KHÔNG suy ra job N1-02C có 150 frame, cùng kích thước, hay ảnh liền nhau về thời gian. Chỉ track chuỗi DMD có thứ tự đã xác minh.

| Skeleton | ID | Số | Topology | Định nghĩa |
|---|---|---:|---|---|
| longmaytrai | 0–4 | 5 | Hở | Bờ trên lông mày, tiếp giáp lông và da trán; 0 đuôi ngoài, 4 đầu trong |
| longmayphai | 5–9 | 5 | Hở | Bờ trên; 5 đầu trong, 9 đuôi ngoài |
| songmui | 10–13 | 4 | Hở | 10 chỗ lõm giữa hai mắt ngang khóe trong; 13 chân sống mũi phía trên lỗ mũi, chưa tới chóp |
| mattrai | 14–21 | 8 | Kín | 14 khóe ngoài, 18 khóe trong |
| matphai | 22–29 | 8 | Kín | 22 khóe trong, 26 khóe ngoài |
| moingoai | 30–41 | 12 | Kín | Biên môi đỏ/da, 30 và 36 khóe, 33/39 giữa bờ trên/dưới |
| moitrong | 42–49 | 8 | Kín | Mép môi/khoang miệng, 42 và 46 khóe, 44/48 giữa bờ trên/dưới |

- Lông mày: 5 điểm chia 4 đoạn đều dọc bờ trên; không đặt giữa đám lông hoặc ngoài biên trên da trán. Không tự dịch model xuống chỉ vì điểm ở bờ trên.
- Sống mũi: 4 điểm chia 3 đoạn gần đều.
- Mắt trái: 15–17 mí trên theo chiều trái→phải; 19–21 mí dưới theo chiều ngược. Mắt phải tương ứng 23–25 và 27–29. Ba điểm giữa hai khóe trên mỗi mí ở 1/4, 1/2, 3/4 chiều rộng, nằm đúng bờ mi (không lông mi/lòng trắng).
- Môi ngoài: 31–35 bờ trên trái→phải tại 0.18, 0.36, 0.50, 0.66, 0.84 chiều rộng. 37–41 bờ dưới phải→trái, chia đều hai khóe. 33/39 mốc giữa.
- Môi trong: 43–45 bờ trong trên trái→phải, 47–49 bờ trong dưới phải→trái; mỗi bờ chia 1/4, 1/2, 3/4. Contour nằm trong môi ngoài, không bắt chéo; hai khóe có thể chung biên. Không biến định nghĩa theo ảnh thành định nghĩa giải phẫu. Khi nghiêng mạnh, hỏi mentor nếu thứ tự/biên không xác định; không tự đổi ID.

## State và sai số (tr. 4)
Dùng property CVAT có sẵn, không tạo attribute thay thế. Hidden chỉ ẩn hiển thị, không phải Outside. Visible: Outside=0/Occluded=0, điểm nhìn được trực tiếp. Occluded: bị che nhưng vị trí trong khung còn có căn cứ ước lượng; Occluded=1. Outside: ngoài ảnh hoặc không còn căn cứ xác định; Outside=1, tọa độ không được dùng. Unknown/lost/review là trạng thái nội bộ proposal, KHÔNG phải state CVAT chính thức.
Sai số vị trí theo guideline: Visible ±5 pixel, Occluded ±20 pixel. Không phải ngưỡng confidence, không phải điều kiện tự accept, không tự đổi visibility theo tracking score. Cách lượng hóa khoảng cách cho benchmark cần thống nhất (ví dụ Euclidean như chỉ số bổ sung, ghi rõ chưa phải diễn giải chính thức).

| Skeleton | Số điểm còn thấy đủ để đặt cả cụm (điểm khuất đánh Occluded) |
|---|---:|
| Mắt | ≥4/8 |
| Lông mày | ≥3/5 |
| Môi ngoài | ≥6/12 |
| Môi trong | ≥4/8 |
| Sống mũi | ≥2/4 |

Dưới ngưỡng vẫn được đặt đủ nếu bằng chứng thị giác đủ; nếu không, Outside cả skeleton. Không suy ra số điểm nhìn thấy từ số điểm model detect. Không dùng ngưỡng này để tự quyết định state khi chưa được xác minh.

## Case đặc biệt (tr. 6–7)
- Profile mạnh: phía xa khuất, không gom điểm vào giữa mặt; Outside cụm không thể ước lượng.
- Nheo/nhắm mắt: giữ 8 ID, khe mí nhìn được là Visible; 15–21, 16–20, 17–19 (mắt còn lại tương ứng) có thể trùng. Hai khóe đúng. Không coi trùng điểm là lỗi tuyệt đối.
- Miệng mở: mép trong bám khoang thật, không đặt lên răng/lưỡi; lấy 44/48 làm mốc. Miệng đóng: giữ đủ 8 điểm theo khe khép; 43–49, 44–48, 45–47 có thể trùng/gần trùng. Không Outside chỉ vì đóng.
- Kính, tay, vật khác: Visible nếu nhìn được; Occluded nếu che nhưng ước lượng được; Outside nếu không thể xác định (kính râm là ví dụ). Đừng đặt điểm lên vật che.
- Thiếu sáng/mờ/nhòe: nội suy hợp lý nếu có bằng chứng, thảo luận khi không chắc. Nhiều mặt chỉ chọn driver; không có mặt không gán. Không mặc định mặt lớn nhất là driver.
- Pre-label đúng: giữ nguyên tọa độ nhưng vẫn xác nhận state cho từng điểm.
- Tr. 7 minh họa overlay pre-label chưa sửa ở các tình huống đặc biệt, không dùng như gold. Case chưa rõ: majority voting liên annotator rồi mentor review; nhóm issue UNCERTAIN_CLASS, UNCERTAIN_BOUNDARY, UNCERTAIN_SCOPE, ATTRIBUTE_CHECK, LOW_VISIBILITY.

## Checklist (tr. 8)
Đủ 7 skeleton/50 ID và state khi có mặt, đúng tên/biên/thứ tự/topology, không bắt chéo, môi trong nằm trong môi ngoài, không vẽ lên vật che, sai số phù hợp, nhất quán, raise issue khi chưa rõ. Guideline yêu cầu check toàn dữ liệu hai lần trước save; không rút bớt review để làm đẹp số thời gian. Không tự đặt thêm rule chưa có căn cứ.

## Implementation implication
ID mapping và tọa độ ảnh gốc là contract. Không ghi đè nhãn người sửa. Không dùng mesh native trực tiếp làm VF-50; mapping phải kiểm chứng từng ID. Outside lưu đúng semantics của CVAT (không dùng tọa độ cho metric); nội bộ null cho lost/outside, không tự gửi null nếu serializer CVAT không hỗ trợ. Khi mất dấu mà chưa biết visibility, giữ unknown/pending và người dùng quyết định. Không tự giả lập tọa độ hay topology chuẩn. Member 2 xác minh rule/ground truth; member 3 case khó; member 4 tracking/mapping runtime; Lead kiểm tra job và ứng dụng; member 5 audit độc lập.
