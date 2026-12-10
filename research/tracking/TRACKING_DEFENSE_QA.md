# Hỏi đáp bảo vệ nghiên cứu theo dõi

## Cập nhật R02 — 10/12/2026

Lượt R02 đã hoàn tất theo phê duyệt Lead và các bản đóng băng được kiểm tra toàn vẹn trong vùng private. Báo cáo chi tiết, số liệu theo sequence/method, thời gian và checksum giữ ngoài repository cho tới khi Lead xác nhận quyền công bố. Chưa có NME, PCK hoặc gold coverage R02; đánh giá độc lập và nghiệm thu Lead đang chờ. Mọi nội dung công bố phải phân biệt tỷ lệ có đề xuất với độ chính xác.

Nhóm đánh giá tiếp tục được giữ khóa, không tune. S05 được phân loại evaluation-only và báo cáo riêng theo split đã khóa; thông tin này không khẳng định độc lập subject/session. Thời gian tracker không đại diện thời gian annotator. Prediction package được bàn giao qua đích Drive Lead chỉ định; Lead sẽ kiểm tra trước khi chuyển evaluator. Cấu hình mặc định M1/M2 không đổi.


**Vì sao M0 có độ bao phủ 100% nhưng độ chính xác kém?** M0 luôn sao chép tọa độ seed nên đưa ra tọa độ cho mọi vị trí. Độ bao phủ chỉ cho biết có đề xuất hay không, chứ không đánh giá điểm đó có được ghép đúng hay không.

**Sai số xuôi–ngược thấp có chứng minh điểm đặc trưng ngữ nghĩa là đúng không?** Không. Chỉ số này đo tính nhất quán khi đi-về. Hoa văn lặp lại có thể đưa điểm đến sai vị trí rồi quay về một cách nhất quán.

**Điểm bị mất có nghĩa là đặc trưng bị che khuất không?** Không. Điều đó chỉ có nghĩa bộ theo dõi không đưa ra đề xuất hợp lệ theo các bước kiểm tra. Có thể do ít kết cấu, điều kiện kém, chuyển động, nhòe, gần biên hoặc nguyên nhân khác; cần xem ảnh để phân biệt.

**Vì sao NME của M2 thấp hơn nhưng PCK/độ bao phủ lại thấp hơn trên tập tổng hợp giữ riêng?** M2 loại nhiều đề xuất hơn. Phân bố sai số của các điểm còn lại nhỏ, nhưng điểm mất vẫn nằm trong mẫu số không điều kiện của PCK và độ bao phủ. Chất lượng có điều kiện không thể thay thế độ bao phủ.

**Sao không tăng ngưỡng xuôi–ngược?** Ngưỡng lỏng hơn có thể nhận các vết theo dõi thiếu nhất quán và không chứng minh được chúng đúng. Các ngưỡng P3 đã đăng ký trước không tạo ra phương pháp ứng viên đạt đầy đủ tiêu chí.

**Vì sao không có phương pháp ứng viên nào được chọn?** Không yếu tố đơn lẻ nào đạt mức cải thiện NME trên tập hỗ trợ chung mà vẫn giữ độ bao phủ, PCK, sai số đuôi và thời gian xử lý trong giới hạn. Chúng tôi giữ phương pháp nền và lưu lại toàn bộ kết quả âm tính.

**Tiên nghiệm chuyển động có cải thiện theo dõi không?** Không trong kiểm tra phát triển đã đăng ký trước trên hai seed, với chuyển động tịnh tiến đều. Nó khớp chính xác với M1 về độ bao phủ, sai số trung bình trên tập hỗ trợ chung và PCK; thời gian xử lý dao động và không khôi phục được điểm mất. Đây vẫn là nguyên mẫu bật tùy chọn, chưa được nâng thành phương pháp ứng viên và không có tuyên bố nào về DMD.

**R02 có chứng minh accuracy hay chưa?** Chưa. Artifact R02 chưa được chấm với gold độc lập; NME, PCK và gold coverage chưa được tính. Bảng số liệu chi tiết đang giữ private cho tới khi xác nhận quyền công bố.

**Độ bao phủ khác accuracy thế nào?** Độ bao phủ là phần slot đủ điều kiện có proposal hợp lệ. Accuracy cần so tọa độ proposal với nhãn chuẩn theo metric và protocol đã khóa. Một proposal vẫn có thể sai; một điểm lost vẫn thuộc mẫu số theo định nghĩa metric tương ứng.

**NME và PCK đo gì?** NME chuẩn hóa khoảng cách sai số hình học theo normalizer đã khóa. PCK@5px của R02 là tỷ lệ điểm gold Visible đủ điều kiện có khoảng cách Euclidean giữa tọa độ dự đoán và tọa độ gold không quá 5 pixel trên ảnh gốc. Điểm lost được tính là không đạt và vẫn nằm trong mẫu số. PCK@5px không sử dụng sai số chuẩn hóa. Phải báo rõ mẫu số, quy tắc eligibility và cách gộp điểm theo protocol đã khóa; không thể tính các metric này từ proposal coverage.

**Vì sao M2 có thể có nhiều điểm lost hơn M1?** M2 thêm kiểm tra thuận–ngược và loại mơ hồ, nên có thể từ chối proposal mà M1 giữ. Cấu hình R02 bật đồng thời các điều kiện đã duyệt; không thể quy phần chênh lệch riêng cho FB. Từ chối không chứng minh điểm sai, cũng không chứng minh M2 chính xác hơn.

**Sequence có nhiều lost có phải dữ liệu lỗi không?** Bản công bố không nêu kết quả theo sequence. Chưa có phân tích nguyên nhân được duyệt; không kết luận seed thiếu landmark, ảnh kém hay lỗi dữ liệu. Mọi giả thuyết về seed hoặc loại failure cần được kiểm tra trong phạm vi Lead cho phép.

**Vì sao chọn Lucas–Kanade?** Đây là baseline optical flow cục bộ nhẹ, có thể chạy từng cặp frame và không cần huấn luyện model. Nó phù hợp với phạm vi MVP, nhưng nhạy với blur, occlusion, thay đổi sáng, texture lặp và chuyển động lớn.

**Forward–Backward hoạt động thế nào?** Theo dõi điểm thuận từ frame trước sang frame sau, rồi ngược về frame ban đầu; sai khác vượt ngưỡng có thể làm proposal bị loại. Tính nhất quán xuôi–ngược không xác nhận landmark đúng về ngữ nghĩa.

**Vì sao chưa dùng deep learning?** MVP ưu tiên tracker browser-local nhẹ, không cần weights hay dịch vụ suy luận. Chưa có quyết định sản phẩm hoặc bằng chứng đánh giá cho thấy một model mới phù hợp hơn với quyền dữ liệu và tiêu chí hiện hành.

**Vì sao không tune tập đánh giá đã khóa?** Dùng kết quả để điều chỉnh ngưỡng sẽ làm nhiễm tập đánh giá và khiến báo cáo sau đó không còn độc lập. Cần protocol và dữ liệu dev mới cho mọi nghiên cứu tiếp theo.

**Runtime tracker có phải thời gian annotator không?** Không. Runtime chỉ tính thời gian xử lý của tracker theo transition; không đo thời gian xem, sửa, lưu hoặc hoàn tất công việc của người gán nhãn.

**Các nghiên cứu nâng cao có thay baseline không?** Không. Motion Prior, các phiên bản Adaptive Reference, photometric normalization, FB refinement và Coarse Scratch Reuse được giữ như nghiên cứu riêng. Kết quả âm tính hoặc giới hạn không vượt toàn bộ gate; M1/M2 mặc định được giữ.

**Làm sao tái lập mà không chạy lại R02?** Reviewer được Lead chỉ định dùng source SHA, effective config, source/runtime hashes, manifest, lineage và checksum đã lưu ở vùng private. Tái lập kiểm toán không đồng nghĩa chạy lại tracker hay sửa freeze.

**Vì sao freeze prediction trước evaluation?** Đóng băng và ghi checksum trước khi evaluator mở nhãn giúp bảo toàn provenance và hạn chế điều chỉnh proposal theo gold. Mọi đánh giá độc lập phải dùng đúng freeze đã bàn giao và protocol đã khóa.

**Giới hạn hiện tại là gì?** Chưa có NME/PCK/gold coverage R02, chưa có đánh giá độc lập hoặc nghiệm thu Lead. Hash S05/M0 được Quang trực tiếp đối chiếu bằng PowerShell với inventory; Codex chỉ ghi nhận xác minh được cung cấp, không tự băm artifact. Hash và bằng chứng nguồn được giữ trong phụ lục private. S05 là evaluation-only, no-tune và báo cáo riêng theo split đã khóa; không khẳng định độc lập subject/session. Runtime không đại diện hiệu quả annotator.

**Tham chiếu thích ứng có giảm sai lệch không?** Trên hai chuỗi tịnh tiến tổng hợp 60 khung hình, khung tham chiếu thích ứng giảm sai số cuối trên tập hỗ trợ chung 19.5–36.9% so với M2 liên tiếp, nhưng giảm độ bao phủ tổng thể 8.1–10.2 điểm phần trăm và tăng số lần mất điểm. Phương pháp không đạt tiêu chí độ bao phủ đã đăng ký trước, nên M2 liên tiếp vẫn là nền. Tham chiếu cố định theo seed cho kết quả xấu hơn khi tham chiếu ngày càng cũ.

**Vì sao Adaptive Reference V1 thất bại, và V2 thay đổi gì?** Tham chiếu cũ của V1 đôi khi giảm sai số ở các điểm còn theo dõi được nhưng làm độ bao phủ giảm 8.1–10.2 điểm phần trăm, vượt mức cho phép đã khóa. V2 giới hạn tuổi tham chiếu ở tám khung hình và thử phương án M2 liên tiếp cùng bước trước khi đánh dấu các vị trí vừa bị loại là mất; phương pháp không khôi phục ID đã mất từ khung trước. V2 vượt qua kiểm thử tổng hợp đã khóa về tăng tốc/đảo chiều với độ bao phủ/PCK 100% và mức giảm NME trên hỗ trợ chung 41.21%/45.07%. Một thử thách phát triển riêng không đạt tiêu chí NME đã khóa trong cả tám so sánh về xoay, biến dạng, che khuất và sai khác kết cấu; vì vậy ứng viên chỉ còn bằng chứng cho nhóm tổng hợp ban đầu.

**Vì sao V2 chưa phải ứng viên tổng quát dù vượt qua kiểm thử đã khóa?** Kiểm thử đã khóa chỉ lấy mẫu nhóm tăng tốc/đảo chiều đăng ký trước. Ma trận phát triển tổng quát hóa độc lập cho thấy mức cải thiện không đáng kể trên các thử thách chuyển động và hình thức khác nhau, trong đó có một lần vượt ngân sách thời gian. Bằng chứng giới hạn phạm vi tuyên bố; các seed kiểm thử tổng quát hóa dành riêng chưa mở, phê duyệt sản phẩm và đánh giá dữ liệu thực vẫn đang chờ.

**Kết quả tập giữ riêng có chứng minh độ chính xác trên khuôn mặt thật không?** Không. Đây là mô hình khuôn mặt 2D được tạo sinh với phép biến đổi đã biết. Nó hữu ích cho kiểm tra có kiểm soát nhưng không mô phỏng đầy đủ hình thức 3D, hiệu ứng camera thực và sự mơ hồ khi gán nhãn.

**Lượt chạy 120 khung hình riêng cho thấy điều gì?** M1/M2 đạt độ bao phủ 82% và NME vi mô khoảng 0.822% trên một chuỗi chuyển động tăng dần tổng hợp; cả hai mất điểm ở bước chuyển tiếp đầu tiên. Đây là kiểm tra sai lệch của phương pháp nền, không phải xác minh ứng viên hay bằng chứng DMD.

**Các số thời gian xử lý Q7 mới có ý nghĩa gì?** Chúng đến từ sáu ca tổng hợp một bước, mỗi phương pháp được đo sáu lần trên một máy Windows chạy Node. Kết cấu lặp lại xử lý chậm; vùng ít kết cấu không có đề xuất; các phép tính gradient, lấy mẫu song tuyến tính, cấp phát mảng con và chọn tham chiếu chưa có bộ hẹn giờ riêng. LK ngược, xác thực xuôi–ngược và xác thực đầu ra đã được đo; không diễn giải các số này thành độ trễ trên trình duyệt hay sản phẩm.

**Bộ theo dõi có giảm công việc của người gán nhãn không?** Chưa đo. NME/PCK không trực tiếp đếm số lần sửa hay thời gian. Cần thử nghiệm sử dụng thực tế được cho phép và có người đánh giá được xác nhận.

**Có thể dùng tham chiếu thích ứng làm seed của con người không?** Không. Ảnh tham chiếu là trạng thái nghiên cứu nội bộ; đề xuất của máy vẫn là bản nháp. Chỉ người có thẩm quyền sau khi rà soát mới được tạo hoặc sửa seed.

**Vì sao tại checkpoint trước chưa chạy R02?** Chưa có bàn giao R02 được cho phép hoặc cấu hình đã khóa. Chúng tôi không chạy lại các lượt P0/P1/P2 lịch sử. Bộ chạy manifest tổng quát có bằng chứng trên S01–S05 tổng hợp và khớp với bộ chạy cũ, nhưng chưa có bàn giao dữ liệu thực. Bàn giao mới phải có quyền sử dụng nguồn, ACL/giấy phép, ánh xạ/checksum, seed đã duyệt, phân loại, cấu hình đã khóa và phiên bản đầu ra mới.

**Q6 đã thay đổi điều gì?** Một giao diện dòng lệnh theo manifest riêng hiện chạy theo dõi M0/M1/M2 thực tế và xuất bản nguyên tử các bản đóng băng tổng hợp có checksum. Năm chuỗi 120 khung hình tạo 15 bản đóng băng và 89,250 vị trí danh nghĩa. Đây là bằng chứng thực thi trên dữ liệu tổng hợp, không phải độ chính xác DMD. Sau checkpoint này, R02 đã được chạy theo bàn giao được duyệt; preflight, freeze và integrity được xác minh trong artifact private. Số lượt cụ thể không đưa vào bản công bố; đánh giá độc lập vẫn đang chờ.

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

**Trạng thái cuối của ứng viên và sản phẩm là gì?** Adaptive Reference V2: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`, `RESEARCH_CANDIDATE` ngoại tuyến cho một nhóm tổng hợp, nhưng phát triển tổng quát hóa rộng hơn không đạt. LK affine: `DEV_GATE_PASS`, `SYNTHETIC_TEST_FAIL`, không có ứng viên. Với cả hai, `PRODUCT_APPROVAL_PENDING` và `REAL_DATA_EVALUATION_PENDING`. Cấu hình mặc định M1/M2 không đổi. R02 đã chạy và freeze integrity được xác minh; independent evaluation và Lead acceptance còn pending.

## Checkpoint trước lần chạy R02 — 09/12/2026 (lịch sử)

**PR #69 còn mở không?** Không. GitHub xác nhận PR #69 đã merge vào `main` ngày 09/12/2026. Tại lần đồng bộ này, `origin/main` là `a5d4b3c`, branch tracking là `4a2d749`, còn `extension-build` là `7c5900d`. Các SHA chỉ mô tả trạng thái tại thời điểm kiểm tra.

**Bàn giao package R02 hiện ở trạng thái nào?** ZIP đã được upload và tải lại từ đúng folder Drive được Lead chỉ định; SHA-256 bản tải lại khớp giá trị local và kỳ vọng. Lead acceptance và việc chuyển cho evaluator vẫn pending.

**Bốn nghiên cứu nâng cao có thay đổi mặc định không?** Không. Conditional Photometric V2 cải thiện nhiều ca chiếu sáng nhưng trượt đầy đủ gate do giới hạn gain/bias kết hợp, bỏ sót kích hoạt, hồi quy thời gian và sai khác preregistration về ngưỡng 0.04. FB Refinement không kích hoạt lần nào trong 800 vị trí chẩn đoán nên chưa chứng minh được khả năng cứu điểm; điều đó không chứng minh retry vô dụng. Adaptive Reference V3 giảm NME 28.9%/29.7% ở ca tăng tốc/đảo chiều nhưng trượt bốn nhóm thử thách khác và có ca vượt ngân sách thời gian. Coarse Scratch Reuse cho dự đoán/diagnostic parity, nhưng không đạt ngưỡng tăng tốc; p95 trung bình tăng 10.5%/22.8%. Không candidate nào vượt toàn bộ gate.

**Có chạy R02 hoặc đánh giá độc lập chưa?** R02 đã chạy theo phê duyệt Lead; preflight và 15 prediction freeze được xác minh trong artifact private. Independent evaluation chưa bắt đầu; chưa có NME/PCK/gold coverage để báo cáo. Các mặc định M1/M2 vẫn giữ nguyên.

**Còn cần đánh giá độc lập nào?** Bàn giao seed đã duyệt và được cho phép, xác minh ACL/giấy phép, ánh xạ và hash; cấu hình nền đã khóa, được phê duyệt độc lập; đóng băng đầu ra trước khi người đánh giá tiếp cận; người rà soát không tạo seed/nhãn chuẩn; cùng các số liệu tổng hợp NME, độ bao phủ/PCK, điểm mất và số lần sửa/thời gian theo quy trình đã duyệt. Vai trò tracking không được tinh chỉnh theo nhãn chuẩn hoặc S03/S04/S05.
