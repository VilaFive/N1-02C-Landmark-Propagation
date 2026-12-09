# Hỏi đáp bảo vệ nghiên cứu theo dõi

**Vì sao M0 có độ bao phủ 100% nhưng độ chính xác kém?** M0 luôn sao chép tọa độ seed nên đưa ra tọa độ cho mọi vị trí. Độ bao phủ chỉ cho biết có đề xuất hay không, chứ không đánh giá điểm đó có được ghép đúng hay không.

**Sai số xuôi–ngược thấp có chứng minh điểm đặc trưng ngữ nghĩa là đúng không?** Không. Chỉ số này đo tính nhất quán khi đi-về. Hoa văn lặp lại có thể đưa điểm đến sai vị trí rồi quay về một cách nhất quán.

**Điểm bị mất có nghĩa là đặc trưng bị che khuất không?** Không. Điều đó chỉ có nghĩa bộ theo dõi không đưa ra đề xuất hợp lệ theo các bước kiểm tra. Có thể do ít kết cấu, điều kiện kém, chuyển động, nhòe, gần biên hoặc nguyên nhân khác; cần xem ảnh để phân biệt.

**Vì sao NME của M2 thấp hơn nhưng PCK/độ bao phủ lại thấp hơn trên tập tổng hợp giữ riêng?** M2 loại nhiều đề xuất hơn. Phân bố sai số của các điểm còn lại nhỏ, nhưng điểm mất vẫn nằm trong mẫu số không điều kiện của PCK và độ bao phủ. Chất lượng có điều kiện không thể thay thế độ bao phủ.

**Sao không tăng ngưỡng xuôi–ngược?** Ngưỡng lỏng hơn có thể nhận các vết theo dõi thiếu nhất quán và không chứng minh được chúng đúng. Các ngưỡng P3 đã đăng ký trước không tạo ra phương pháp ứng viên đạt đầy đủ tiêu chí.

**Vì sao không có phương pháp ứng viên nào được chọn?** Không yếu tố đơn lẻ nào đạt mức cải thiện NME trên tập hỗ trợ chung mà vẫn giữ độ bao phủ, PCK, sai số đuôi và thời gian xử lý trong giới hạn. Chúng tôi giữ phương pháp nền và lưu lại toàn bộ kết quả âm tính.

**Tiên nghiệm chuyển động có cải thiện theo dõi không?** Không trong kiểm tra phát triển đã đăng ký trước trên hai seed, với chuyển động tịnh tiến đều. Nó khớp chính xác với M1 về độ bao phủ, sai số trung bình trên tập hỗ trợ chung và PCK; thời gian xử lý dao động và không khôi phục được điểm mất. Đây vẫn là nguyên mẫu bật tùy chọn, chưa được nâng thành phương pháp ứng viên và không có tuyên bố nào về DMD.

**Tham chiếu thích ứng có giảm sai lệch không?** Trên hai chuỗi tịnh tiến tổng hợp 60 khung hình, khung tham chiếu thích ứng giảm sai số cuối trên tập hỗ trợ chung 19.5–36.9% so với M2 liên tiếp, nhưng giảm độ bao phủ tổng thể 8.1–10.2 điểm phần trăm và tăng số lần mất điểm. Phương pháp không đạt tiêu chí độ bao phủ đã đăng ký trước, nên M2 liên tiếp vẫn là nền. Tham chiếu cố định theo seed cho kết quả xấu hơn khi tham chiếu ngày càng cũ.

**Vì sao Adaptive Reference V1 thất bại, và V2 thay đổi gì?** Tham chiếu cũ của V1 đôi khi giảm sai số ở các điểm còn theo dõi được nhưng làm độ bao phủ giảm 8.1–10.2 điểm phần trăm, vượt mức cho phép đã khóa. V2 giới hạn tuổi tham chiếu ở tám khung hình và thử phương án M2 liên tiếp cùng bước trước khi đánh dấu các vị trí vừa bị loại là mất; phương pháp không khôi phục ID đã mất từ khung trước. V2 vượt qua kiểm thử tổng hợp đã khóa về tăng tốc/đảo chiều với độ bao phủ/PCK 100% và mức giảm NME trên hỗ trợ chung 41.21%/45.07%. Một thử thách phát triển riêng không đạt tiêu chí NME đã khóa trong cả tám so sánh về xoay, biến dạng, che khuất và sai khác kết cấu; vì vậy ứng viên chỉ còn bằng chứng cho nhóm tổng hợp ban đầu.

**Vì sao V2 chưa phải ứng viên tổng quát dù vượt qua kiểm thử đã khóa?** Kiểm thử đã khóa chỉ lấy mẫu nhóm tăng tốc/đảo chiều đăng ký trước. Ma trận phát triển tổng quát hóa độc lập cho thấy mức cải thiện không đáng kể trên các thử thách chuyển động và hình thức khác nhau, trong đó có một lần vượt ngân sách thời gian. Bằng chứng giới hạn phạm vi tuyên bố; các seed kiểm thử tổng quát hóa dành riêng chưa mở, phê duyệt sản phẩm và đánh giá dữ liệu thực vẫn đang chờ.

**Kết quả tập giữ riêng có chứng minh độ chính xác trên khuôn mặt thật không?** Không. Đây là mô hình khuôn mặt 2D được tạo sinh với phép biến đổi đã biết. Nó hữu ích cho kiểm tra có kiểm soát nhưng không mô phỏng đầy đủ hình thức 3D, hiệu ứng camera thực và sự mơ hồ khi gán nhãn.

**Lượt chạy 120 khung hình riêng cho thấy điều gì?** M1/M2 đạt độ bao phủ 82% và NME vi mô khoảng 0.822% trên một chuỗi chuyển động tăng dần tổng hợp; cả hai mất điểm ở bước chuyển tiếp đầu tiên. Đây là kiểm tra sai lệch của phương pháp nền, không phải xác minh ứng viên hay bằng chứng DMD.

**Các số thời gian xử lý Q7 mới có ý nghĩa gì?** Chúng đến từ sáu ca tổng hợp một bước, mỗi phương pháp được đo sáu lần trên một máy Windows chạy Node. Kết cấu lặp lại xử lý chậm; vùng ít kết cấu không có đề xuất; các phép tính gradient, lấy mẫu song tuyến tính, cấp phát mảng con và chọn tham chiếu chưa có bộ hẹn giờ riêng. LK ngược, xác thực xuôi–ngược và xác thực đầu ra đã được đo; không diễn giải các số này thành độ trễ trên trình duyệt hay sản phẩm.

**Bộ theo dõi có giảm công việc của người gán nhãn không?** Chưa đo. NME/PCK không trực tiếp đếm số lần sửa hay thời gian. Cần thử nghiệm sử dụng thực tế được cho phép và có người đánh giá được xác nhận.

**Có thể dùng tham chiếu thích ứng làm seed của con người không?** Không. Ảnh tham chiếu là trạng thái nghiên cứu nội bộ; đề xuất của máy vẫn là bản nháp. Chỉ người có thẩm quyền sau khi rà soát mới được tạo hoặc sửa seed.

**Vì sao chưa chạy R02?** Chưa có bàn giao R02 được cho phép hoặc cấu hình đã khóa. Chúng tôi không chạy lại các lượt P0/P1/P2 lịch sử. Bộ chạy manifest tổng quát có bằng chứng trên S01–S05 tổng hợp và khớp với bộ chạy cũ, nhưng chưa có bàn giao dữ liệu thực. Bàn giao mới phải có quyền sử dụng nguồn, ACL/giấy phép, ánh xạ/checksum, seed đã duyệt, phân loại, cấu hình đã khóa và phiên bản đầu ra mới.

**Q6 đã thay đổi điều gì?** Một giao diện dòng lệnh theo manifest riêng hiện chạy theo dõi M0/M1/M2 thực tế và xuất bản nguyên tử các bản đóng băng tổng hợp có checksum. Năm chuỗi 120 khung hình tạo 15 bản đóng băng và 89,250 vị trí danh nghĩa. Đây là bằng chứng thực thi trên dữ liệu tổng hợp, không phải độ chính xác DMD. R02 vẫn cần gói seed đã duyệt được cho phép và cấu hình được phê duyệt độc lập.

**Hồ sơ thời gian Q7 chi tiết mới chứng minh điều gì?** Hồ sơ so sánh thời gian theo giai đoạn khi tắt/bật đo trên ba ca tổng hợp cho M1/M2; hash dự đoán khớp chính xác ở cả sáu cặp. Phần chênh lệch trung vị dao động (−4.60% đến +6.69%); phép đo giai đoạn giải thích 63–90%, phần còn lại chưa quy được. Thời lượng song tuyến tính là ước lượng lấy mẫu có giới hạn; bộ theo dõi từng bước ghép cặp không chọn tham chiếu, và thời gian phần đó chưa được đo riêng.

**Đã kiểm tra xử lý lỗi Q6.3 như thế nào?** Tiêm lỗi tổng hợp đã thay đổi định danh mã nguồn/thời gian chạy, byte khung hình, seed, manifest và cấu hình được duyệt sau tiền kiểm; ép lỗi ghi vùng tạm; hủy ngay trước khi xuất bản; tạo đầu ra sau tiền kiểm; và chạy đồng thời. Các lượt không hợp lệ bị chặn, chỉ dọn vùng tạm/khóa của chính chúng và giữ nguyên đầu ra của tiến trình khác. Khóa chung chỉ điều phối các tiến trình tuân thủ khóa.

**Đã chạy lại nghiệm thu năm chuỗi chưa?** Chưa. Hash báo cáo gốc và 60 mục checksum của bản đóng băng đã được xác minh rồi sao chép vào vùng lưu trữ cục bộ riêng bị Git bỏ qua. Phép đo vẫn gắn với mốc mã nguồn `0b4cd2052a75207377585d3afe89d39d62c4b59d`; nó không phải bằng chứng từ HEAD của báo cáo về sau.

**Bước tiếp theo hữu ích là gì?** Lead cung cấp gói R02 đã duyệt; người đánh giá xác nhận bàn giao dữ liệu tổng hợp được phép; sau đó chỉ chạy các phương pháp đã khóa và được cho phép, đồng thời để người đánh giá quản lý quyền truy cập nhãn chuẩn.

Kiểm thử tổng hợp đã khóa sau đó vượt qua trên seed 46513/46519; xem trạng thái Q5 cuối cùng bên dưới. Kết quả này không chứng minh hiệu năng sản phẩm hay dữ liệu thực.

Kiểm thử đã khóa không đạt ngân sách suy giảm trên đối chứng sạch ở seed 46619; không cấu hình mặc định M1/M2 nào thay đổi.

**Kiểm thử Adaptive Reference V2 đã khóa cho thấy gì?** Theo quy trình tăng tốc/đảo chiều đã đóng băng, cả hai seed 46513/46519 đều đạt: độ bao phủ và PCK@5 là 100%, không có sai số lớn hay điểm mất, mức giảm NME trên tập hỗ trợ chung là 41.21% và 45.07%, tỷ lệ thời gian trung vị là 1.019× và 0.848×. Đây chỉ là bằng chứng nghiên cứu tổng hợp cho nhóm chuyển động đó; không chứng minh độ chính xác sản phẩm hay hiệu năng DMD.

**Hiệu chỉnh gain/bias affine của LK có vượt qua kiểm thử đã khóa không?** Không. Các ca chiếu sáng cải thiện trên cả hai seed, nhưng sai số trung bình đối chứng sạch tăng 0.01041 px ở seed 46619, vượt giới hạn 0.01 px không đổi. Trạng thái: `SYNTHETIC_TEST_FAIL`; không thay đổi ứng viên/cấu hình mặc định. Đây là các phép đo LK riêng lẻ, một bước.

**Vì sao loại chuẩn hóa affine dù số liệu chiếu sáng tốt?** Tiêu chí đã khóa yêu cầu vừa cải thiện trong điều kiện chiếu sáng vừa không làm sai số sạch/nhiễu tăng quá 0.01 px. Mức tăng sai số sạch +0.01041 px vượt giới hạn 0.00041 px. Không thể nới tiêu chí sau khi xem kết quả mà không sử dụng mất tập kiểm thử và làm mất tính độc lập của phép kiểm tra đạt/trượt.

**Vì sao không chỉnh tiêu chí chọn sau khi chạy kiểm thử?** Quy tắc chọn được đăng ký trước để kết quả kiểm thử không quyết định hồi tố thế nào là thành công. Sửa ngưỡng sau khi xem kết quả sẽ biến tập kiểm thử thành dữ liệu tinh chỉnh; ngưỡng mới cần quy trình mới và tập kiểm thử độc lập chưa từng dùng.

**V2 có tổng quát hóa sang xoay, biến dạng, che khuất hay sai khác tham chiếu không?** Cổng phát triển độc lập không đạt: không so sánh nào trong tám so sánh đạt mức cải thiện NME 10% trên tập hỗ trợ chung; một tỷ lệ thời gian ở ca che khuất vượt 1.25×. Không mở các seed tổng quát hóa dành riêng 46713/46719. Khả năng bền vững rộng hơn chưa được xác lập.

**Trạng thái cuối của ứng viên và sản phẩm là gì?** Adaptive Reference V2: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, `RESEARCH_CANDIDATE` ngoại tuyến cho một nhóm tổng hợp, nhưng phát triển tổng quát hóa rộng hơn không đạt. LK affine: `DEV_GATE_PASS`, `SYNTHETIC_TEST_FAIL`, không có ứng viên. Với cả hai, `PRODUCT_APPROVAL_PENDING` và `REAL_DATA_EVALUATION_PENDING`. Cấu hình mặc định M1/M2 không đổi; R02 vẫn `BLOCKED_DATA_HANDOFF`.

**Còn cần đánh giá độc lập nào?** Bàn giao seed đã duyệt và được cho phép, xác minh ACL/giấy phép, ánh xạ và hash; cấu hình nền đã khóa, được phê duyệt độc lập; đóng băng đầu ra trước khi người đánh giá tiếp cận; người rà soát không tạo seed/nhãn chuẩn; cùng các số liệu tổng hợp NME, độ bao phủ/PCK, điểm mất và số lần sửa/thời gian theo quy trình đã duyệt. Vai trò tracking không được tinh chỉnh theo nhãn chuẩn hoặc S03/S04/S05.
