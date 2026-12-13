# Phân tích lỗi và negative results

Model vẫn bỏ lỡ 1854 lost eligible trên locked synthetic. Missing/ill-conditioned affine base, lack of texture/unique match, extrapolation và uncertainty gate là các lý do cần abstain; không dùng tọa độ null như điểm thật. Geometry G3 legacy và V2 standalone là comparator, không tự đủ điều kiện production.

Thành công cao có thể dựa mạnh vào texture stamp nhân tạo và affine motion; không chứng minh recovery trên mặt thật. Các họ blur/illumination có thể làm M2 mất gần toàn bộ anchors; model không được vượt missing-base guard để đạt recall đẹp. Repeated texture negatives là procedural events, không phải nhãn identity ambiguity do reviewer người xác nhận.

Analyzer `episodes-v2` thay thế việc dùng analyzer cũ cho báo cáo mới. Regression đã tái hiện và sửa cách đếm episode kết thúc bằng ok; hỗ trợ nhiều episode, cuối sequence, gap/reseed/generation. Không sửa `phase2-recovery.mjs` hoặc kết quả frozen lịch sử; defect cũ vẫn được lưu trong audit.

Root cause ID7 DMD, real visibility accuracy, face identity model errors và annotator pilot vẫn chưa đo. Không đổi model/threshold sau khi xem locked output.
