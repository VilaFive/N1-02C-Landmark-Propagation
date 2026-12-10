# Báo cáo sprint tracking VilaFive Q1–Q8

## Cập nhật R02 — 09/12/2026

Thực thi R02 đã hoàn tất theo phê duyệt Lead; preflight, freeze và kiểm tra toàn vẹn được xác minh trong artifact private. Chi tiết số lượng, coverage, runtime và checksum không đưa vào repository trước khi xác nhận quyền công bố. S05 được báo cáo evaluation-only, no-tune và riêng theo split đã khóa; tập đánh giá khóa không dùng để tune. ZIP đã upload và tải lại xác minh từ folder Drive được chỉ định. Chưa có NME/PCK/gold coverage R02; chưa nghiệm thu Lead hoặc đánh giá độc lập. Không đổi cấu hình mặc định M1/M2.


**Trạng thái:** `SPRINT_PARTIAL_WITH_VERIFIED_BLOCKERS`.

## Checkpoint trước lần chạy R02 — 09/12/2026 (lịch sử)

GitHub CLI xác nhận PR #69 đã merge. Sau khi fetch, `origin/main` ở `a5d4b3c`, `origin/extension-build` ở `7c5900d`; branch được giao `tracking/VF-046-optical-flow` ở `4a2d749`. Local `main` chưa được cập nhật và không được tự merge. Không có trình duyệt/tab mở để xác minh tài khoản Drive, nên quyền truy cập được ghi là `DRIVE_ACCESS_UNVERIFIED`; chưa đọc/tải file con và chưa nhận ZIP R02/checksum/approved-config. Không tuyên bố preflight PASS, không chạy 15 lượt và không tạo freeze dữ liệu thật. Q6.1/Q6.5 tiếp tục `BLOCKED_DATA_HANDOFF`.

Bốn nghiên cứu nâng cao đã có kết quả âm tính/giới hạn: Conditional Photometric V2 cải thiện nhiều ca sáng nhưng trượt gate tổng thể; FB Refinement không kích hoạt retry trong 800 vị trí và chưa chứng minh khả năng cứu điểm; Adaptive Reference V3 giảm NME 28.9%/29.7% ở hai ca nhưng trượt bốn nhóm khác và có hồi quy thời gian; Coarse Scratch Reuse giữ parity nhưng không đạt ngưỡng tốc độ, với p95 trung bình tăng 10.5%/22.8%. Không candidate nào vượt toàn bộ gate. Defaults M1/M2 không đổi. PR/status và R02 được cập nhật ở phần hiện hành này; các mốc lịch sử phía dưới được giữ nguyên.

Phần nghiên cứu dữ liệu tổng hợp và kiểm tra được phép đã tạo ra bằng chứng có thể xác minh. Các chiến lược tham chiếu Q5 được so sánh ngoại tuyến trong phạm vi dữ liệu tổng hợp đã ghi nhận; khả năng thực thi tổng quát Q6 và bàn giao R02 còn thiếu. Bộ nhớ chuỗi dài Q7.3 đã được đo nhưng chỉ trên một máy/tiến trình; một số bộ định thời nội bộ chưa được đo. Q4 có phép so sánh từng cặp trên tập kiểm thử giữ kín và một mốc kiểm tra chuỗi dài riêng, cả hai chỉ dùng đường cơ sở. Không tuyên bố sprint đã hoàn tất hoặc đạt Top 1.

## Tóm tắt điều hành

- Q1: đã gia cố bộ phân tích và kiểm tra chỉ đọc 24 bản đóng băng P2 lịch sử; 9 kiểm thử đột biến đạt; PR #67 đã merge. HEAD của nhánh kiểm tra vẫn được giữ trong branch/worktree cục bộ lịch sử.
- Q2: đã chạy phân tích lỗi và tái hiện 120 khung hình trên dữ liệu tổng hợp. Bảng chẩn đoán và biểu đồ suy ra từ DMD nằm trong đầu ra riêng tư; không đưa dữ liệu đó vào Git. Không suy luận nguyên nhân hình ảnh khi chưa xem ảnh.
- Q3: 17 thí nghiệm thay đổi từng yếu tố trên tập phát triển tổng hợp. Không ứng viên nào đạt toàn bộ tiêu chí đã đăng ký; giữ nguyên M1/M2 hiện hành. Khởi tạo bằng tiên nghiệm chuyển động vẫn được hoãn vì hợp đồng không nhận tiên nghiệm theo từng điểm và không dùng chuyển động ground truth để khởi tạo.
- Q4: các kiểm thử chỉ số đạt; đường cơ sở M0/M1/M2 được chạy một lần trên tập kiểm thử tổng hợp giữ kín theo cặp và trong mốc kiểm tra riêng 120 khung hình (seed 92003). Không có ứng viên để xác minh.
- Q5: đã ghi lại ba chiến lược tham chiếu và giới hạn hợp đồng; chưa benchmark tham chiếu cố định/thích ứng.
- Q6: không chạy R02 vì chưa có bàn giao seed/cấu hình R02 đã duyệt; thư mục hiện có batch R01 S01/S02 lịch sử nên không chạy lại P0/P1/P2. Tiền kiểm S03 tổng hợp xác minh toàn bộ payload PNG; so sánh cấu hình tin cậy đã có kiểm thử, nhưng vẫn thiếu thực thi/đóng băng tổng quát và phát hành nguyên tử.
- Q7: Đo đạc P3 chạy sáu ca tổng hợp, với hai lượt làm nóng và sáu lượt đo cho M1/M2; đã có các CSV về giai đoạn, kiểm tra tải, tài nguyên và biên Pareto. Lượt tiếp nối đo bốn chuỗi tổng hợp 120 khung hình trong một tiến trình; thời gian các giai đoạn nội bộ vẫn chưa được đo riêng.
- Q8: đã tạo hướng dẫn tiếng Việt, bài trình bày và tài liệu hỏi đáp bảo vệ.

## Nhánh, nguồn gốc và PR

- Kho mã: `VilaFive/N1-02C-Landmark-Propagation`; tên đăng nhập GitHub đã xác minh là `ThanhQuangPK03714`.
- Commit đường cơ sở của nhánh chính lúc bắt đầu: `d1ae3fffe7f7f5592d0e15edcef247927ec91375`.
- Nhánh audit: `tracking/VF-046-p2-audit`, HEAD `697f80b06b86dfc1464b2470ef4cf7395bc7167c`, PR [#67](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/67). PR chưa merge; scope, backend, extension-core, thiết lập Windows và gói extension đều SUCCESS; publish SKIPPED theo workflow.
- Nhánh nghiên cứu: `tracking/VF-046-p3-dev-accuracy`; PR [#68](https://github.com/VilaFive/N1-02C-Landmark-Propagation/pull/68), head `ec61767cf2790f1c802bda41f21d064c803c02ac` tại checkpoint báo cáo này. PR vẫn mở; quyết định review đang chờ.
- Giữ nguyên mã nguồn P2 lịch sử; không chạy lại P0/P1/P2. Bằng chứng phát triển P3, tập kiểm thử giữ kín và gỡ lỗi Q5 đều được ghi rõ là dữ liệu tổng hợp.
- File `docs/METHODOLOGY.md` có thay đổi người dùng từ trước ở worktree gốc; được giữ nguyên và không thuộc nhánh P3.

## Q1 — Kiểm tra bộ phân tích P2

Analyzer kiểm tra effective numerical config và flags, config/source provenance, identity/state consistency, uniqueness của diagnostics, lineage/frame hop và reconciliation của timing. Negative tests bao gồm config tamper tự-consistent, source-head tamper, diagnostic trùng, mismatch state, timing âm, lineage identity mismatch và prediction artifact bị sửa nhưng recompute checksum. 9 focused analyzer tests pass; 24 historical freezes/15 artifacts được audit read-only. Báo cáo raw và finding matrix chứa DMD-derived details nên chỉ lưu private. PR #67 cần Lead review.

## Q2 — Phân tích lỗi

Full-sequence analysis tách first loss khỏi carried loss, diagnostic stage khỏi accuracy, và quan sát solver khỏi giả thuyết thị giác. Synthetic seed 46046 có 120 frame/119 step, được tách khỏi P3 dev/test. Q2 pack chứa bảng first loss, carry, vùng mặt, stage, eigen/convergence, drift offsets, survival, loss/runtime cùng SVG. Các artifact dựa trên DMD diagnostics vẫn ở private storage. Chúng không đo gold accuracy và không chứng minh blur/occlusion/lighting/head pose.

## Q3/Q4 — Nghiên cứu độ chính xác trên dữ liệu tổng hợp

Protocol khóa trước khi tuning; test seeds và schedules riêng dev. Normalizer là khoảng cách giữa midpoint góc mắt ground truth IDs 14/18 và 22/26. Lost giữ trong denominator coverage/PCK; empty support là N/A. Metric validation có 5 tests pass.

R3 dev có 318 lượt chạy phương pháp trong 17 thí nghiệm một yếu tố. Không yếu tố nào đồng thời đạt mức tăng NME trên hỗ trợ chung ≥5%, mức giảm độ bao phủ ≤1 điểm phần trăm, PCK không giảm, cùng ngân sách sai số p95 và thời gian xử lý. Ví dụ: cửa sổ 31 tăng độ bao phủ 4 điểm nhưng NME chỉ tăng khoảng 0.4% và thời gian p95 vượt ngân sách; cửa sổ 15 làm NME trên hỗ trợ chung xấu đi. Không có tổ hợp được kiểm soát nào đủ căn cứ; danh sách ứng viên rỗng.

Sau khi đóng băng mã nguồn/cấu hình và ghi hash manifest kiểm thử, đường cơ sở held-out được chạy đúng một lần trên 7 fixture × 3 seed, với 1,050 vị trí đủ điều kiện cho mỗi phương pháp:

| Phương pháp | Bằng chứng | Độ bao phủ | Trung bình pixel | Trung vị pixel | p95 pixel | NME vi mô | PCK@5 | Trung vị thời gian / p95 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| M0 | Kiểm thử tổng hợp | 100.00% | 4.199 px | 0.405 px | 14.866 px | 18.42% | 66.57% | 0.072 / 0.255 ms |
| M1 | Kiểm thử tổng hợp | 71.05% | 0.350 px | 0.055 px | 2.051 px | 1.46% | 70.29% | 236.4 / 5991.7 ms |
| M2 | Kiểm thử tổng hợp | 65.14% | 0.117 px | 0.040 px | 0.335 px | 0.43% | 65.14% | 314.8 / 5854.4 ms |

M0 luôn đưa ra đề xuất nên độ bao phủ cao nhưng sai số lớn. M2 có sai số thấp trên các đề xuất còn lại nhưng độ bao phủ ở ca khó thấp hơn M1. Thời gian p95 dao động mạnh trên một runtime Windows; đây không phải độ trễ sản phẩm. Đây là bằng chứng tổng hợp theo cặp, không phải khả năng tổng quát hóa sang khuôn mặt thật/DMD. Không có kết quả ứng viên held-out vì không chọn ứng viên nào.

### Mốc kiểm tra riêng cho chuỗi dài trên tập giữ kín

`P3_HELDOUT120_REPORT.md` ghi lượt chạy riêng đã khóa, chỉ dùng đường cơ sở, gồm 120 khung hình/119 bước. M0/M1/M2 lần lượt đạt độ bao phủ 100%, 82.02%, 82.00% và NME vi mô 16.7549%, 0.8219%, 0.8219%; M1/M2 đều mất 10 vị trí ngay ở bước chuyển đầu tiên, M2 mất thêm một vị trí. Đây là kiểm tra sai lệch tổng hợp, không phải xác minh ứng viên. Dự đoán/lineage thô nằm trong thư mục tạm riêng; báo cáo ghi SHA-256 của bản tổng hợp kết quả.

## Q5 — Chiến lược tham chiếu

LK liền kề là đường cơ sở hiện được hỗ trợ. Seed cố định và khung tham chiếu thích ứng cần tham chiếu không liền kề. Bước dùng chung/xác thực theo cặp yêu cầu các khung hình liền kề; không được giả vờ là khung liền kề hoặc thay đổi hợp đồng dùng chung trong nhiệm vụ này. Vì vậy, chưa chạy so sánh seed cố định/thích ứng hoặc nguyên mẫu ngoại tuyến. Báo cáo có ma trận chiến lược, đề xuất chính sách thích ứng dựa trên đầu vào mà tracker quan sát được, cùng đề xuất về trở ngại/giao diện. Không tạo seed do người gán nhãn xác nhận, không tạo phê duyệt hoặc khôi phục điểm mất.

## Q6 — Bộ chạy manifest / R02

Preflight status `BLOCKED_DATA_HANDOFF`: không có reviewed-seed/config R02 package đầy đủ. Chỉ được kiểm tra role folder 04_tracking; folder này có R01 S01/S02 và reviewed seeds đã được Lead cho phép nội bộ. Không truy cập role folder khác hoặc gold/evaluation; không chạy lại historical P0/P1/P2. `run-dmd-offline.mjs` hiện chỉ thực thi S01/S02 và giữ mapping/checksum, seed review, config/runtime provenance, path, cancellation, lock và atomic no-overwrite. Preflight S03 synthetic kiểm tra manifest tùy dải frame, full PNG payload, taxonomy/seed linkage và đường dẫn. Trusted-config hash/algorithm/method/candidate checks đã được thêm, gồm kiểm tra manifest tự đổi config rồi tự tính lại hash. Phần preflight này chưa chạy tracking hoặc publish manifest freeze; generalized execution, S01–S05 end-to-end compatibility và generalized atomic publishing vẫn chưa triển khai.

## Q7 — Lập hồ sơ hiệu năng và kiểm tra tải

`P3_PROFILING_REPORT.md` mô tả lượt đo P3 mới trên ma trận dev tổng hợp đã khóa (sáu ca, hai lượt làm nóng và sáu lần đo cho M1/M2). `stage_latency.csv`, `stress_test_results.csv`, `resource_usage.csv`, `pareto_frontier.csv` và `P3_Q7_PROFILE_CHECKSUMS.sha256` chứa các dòng đã đo. Độ bao phủ ở vùng ít kết cấu là 0% cho cả hai phương pháp; ở hoa văn lặp lại là 48% cho M1 và 0% cho M2. Dự đoán có tính xác định và đầu vào không đổi trong cả 72 lượt đo. p95 ở ca hoa văn lặp lại vượt 4.3 giây trên runtime Node Windows dùng chung này; đây là quan sát riêng cho ca đó, không phải ước lượng hiệu năng tổng quát.

Các bộ hẹn giờ hiện có tách riêng xác thực đầu vào, chuyển xám, kim tự tháp Gaussian, tìm kiếm thô, LK xuôi và xác thực đầu ra. Tính gradient, nội suy, cấp phát, LK ngược, xác thực FB, chuẩn hóa và chiến lược tham chiếu chưa được đo riêng. Các dòng tài nguyên là ảnh chụp ở từng lượt lặp. Lượt đo bộ nhớ tiếp nối dùng một lượt làm nóng 120 khung hình và bốn chuỗi tổng hợp 120 khung hình được đo trong cùng tiến trình; Q7.3 ở trạng thái `DONE_WITH_LIMITS`, vẫn cần lặp lại trên host/tiến trình khác và đo các bộ hẹn giờ nội bộ.

## Q8 — Bàn giao tài liệu học thuật toán

Đã tạo `TRACKING_ALGORITHM_GUIDE.md`, `TRACKING_MENTOR_PRESENTATION.txt` và `TRACKING_DEFENSE_QA.md`. Các file giải thích brightness constancy, optical-flow constraint, LK least squares, eigenvalue, pyramid, coarse patch matching, interpolation, fallback, forward-backward, drift, reference, NME/PCK/coverage và annotator trade-offs. Không có correction/frame hoặc time/sequence thật được tuyên bố.

## Kiểm thử, phạm vi, CI

- `npm test`: build và extension suite PASS, 324/324.
- Các bộ kiểm thử nghiên cứu chọn lọc kết hợp: analyzer 2/2, tiền kiểm manifest 5/5, metric P3 5/5, Pareto Q7 1/1 và runner ngoại tuyến 31/31; tổng cộng 44/44.
- Python scope unittest: 12/12 PASS.
- `git diff --check`, `python scripts/check_scope.py --layout` và kiểm tra scope từ base tới head của branch: PASS.
- CI PR #68 tại `ec61767cf2790f1c802bda41f21d064c803c02ac`: scope, backend, extension-core, windows-setup và extension-package SUCCESS; extension-publish SKIPPED theo workflow. CI PR #67 vẫn xanh tại `697f80b06b86dfc1464b2470ef4cf7395bc7167c`.

## Danh mục artifact

- `Q1_Q8_REQUIREMENT_TRACEABILITY_MATRIX.csv`: trạng thái từng yêu cầu và vấn đề còn lại.
- `P3_EXPERIMENT_PROTOCOL.md`, `P3_HELDOUT120_PROTOCOL.json`, `P3_HELDOUT120_REPORT.md`, `P3_Q7_STRESS_PROTOCOL.json`, `P3_PROFILING_REPORT.md`, bốn CSV Q7 và checksum tương ứng, manifest tổng hợp, bản đóng băng ứng viên, bản tóm tắt dev/kiểm thử và sáu biểu đồ SVG.
- `P3_DEV_RESULTS.md`, `P3_ACCURACY_RESEARCH_REPORT.md`, `metric_validation_report.md`.
- `REFERENCE_STRATEGY_REPORT.md`, `MANIFEST_DRIVEN_RUNNER.md`, `manifest-preflight.mjs` và các kiểm thử, `R02_PREFLIGHT_REPORT.md`, `P3_PROFILING_REPORT.md`.
- Hướng dẫn, bài trình bày và tài liệu hỏi đáp Q8.
- Báo cáo audit riêng và báo cáo thô Q2 không có trong repository; checksum và nhật ký thực thi cục bộ được giữ ở vùng riêng/Git bỏ qua.

## Việc tiếp theo

1. Lead xem xét PR #67, PR #68 và kết quả CI hiện tại.
2. Lead cung cấp batch R02 seed đã duyệt được cấp phép; evaluator xác nhận phạm vi bàn giao tổng hợp được phép.
3. Đặc tả API tham chiếu ngoại tuyến không liền kề trước khi kiểm thử seed cố định/thích ứng.
4. Đo mức tăng bộ nhớ qua nhiều chuỗi và mọi bộ hẹn giờ nội bộ Q7 bổ sung được yêu cầu.
5. Chỉ chạy kiểm thử held-out 120 khung hình còn chờ và ma trận tải Q7 mở rộng sau khi có protocol mới đã đóng băng.

## Cập nhật mốc kiểm tra — 08/12/2026

Checkpoint này thay thế các số liệu PR/kiểm thử cũ và các mục còn chờ bên trên khi có mâu thuẫn. Trong cập nhật 08/12, ma trận yêu cầu ghi nhận 30 `DONE`, 0 `IN_PROGRESS`, 2 `BLOCKED_DATA_HANDOFF`, 1 `COMPLETE_NO_CANDIDATE` và 8 `DONE_WITH_LIMITS` trên tổng 41 yêu cầu (73.17% ở trạng thái `DONE`). Q1.8 là `DONE`: PR #67 đã merge thành `ce6e7a9`; HEAD audit gốc sau đó được giữ bằng thẻ lưu trữ và gói riêng. Q6.2 và Q6.4 có bằng chứng thực thi tổng hợp và tương đương chính xác M1/M2 với đường chạy cũ. Q6.3 hiện có kiểm tra tiêm lỗi sau tiền kiểm và vẫn là `DONE_WITH_LIMITS` vì khóa hệ thống tệp chỉ điều phối các tiến trình cùng tuân thủ. Q6.1/Q6.5 vẫn bị chặn do R02. Không chạy lại lượt DMD lịch sử P0/P1/P2 nào.

Q7.3 hiện có phép đo tổng hợp chuỗi dài đã đăng ký trước: một lượt làm nóng 120 khung hình và bốn chuỗi 120 khung hình được đo (476 bước đo) trong một tiến trình Node v22.17.1. Thời gian mỗi chuỗi là 21.67–21.96 s; sau GC, RSS 74.36–78.50 MiB, heap 5.77–5.94 MiB, bộ nhớ ngoài 4.00–8.40 MiB và array buffer 1.26–5.50 MiB. Một lượt chạy trên một host/tiến trình này không xác định có hay không có rò rỉ bộ nhớ. Thời gian tính gradient, nội suy, cấp phát patch, LK ngược, xác thực FB, chuẩn hóa và chọn tham chiếu vẫn chưa được đo riêng.

Checkpoint Git/PR trước khi dọn dẹp (trước khi PR #69 merge): branch làm việc được cấp phép là `tracking/VF-046-optical-flow`; commit đã push `756005893bda3b870cb01f9f7daca3acb2c1d185` khớp origin và PR #69 đang mở tại thời điểm đó. Việc dọn dẹp lịch sử sau đó được cấp phép trong chỉ thị Lead do người dùng cung cấp và hoàn tất với việc bảo toàn mã nguồn. Xem phần tiếp nối bên dưới để biết ref chính xác và bằng chứng sao lưu.

Tại checkpoint trước đó, build TypeScript và `npm test` đạt (377/377); các xác minh sau được ghi trong phần tiếp nối bên dưới. Lệnh kiểm thử Python trong môi trường cục bộ không import được vì thiếu `pydantic`; kiểm thử backend trong CI đạt sau khi workflow cài dependency. Toàn bộ bằng chứng thực thi mới là dữ liệu tổng hợp. Không thực hiện merge.

## Mốc kiểm tra thực thi Q6 — 08/12/2026

Nội dung cập nhật này thay thế các đoạn Q6 trước đó. `run-manifest-tracking.mjs` hiện chạy tracking từ manifest có phiên bản và một tệp approved-config riêng. Runner dùng bộ đệm pixel PNG đã xác thực và engine tracking M0/M1/M2 hiện có, sau đó ghi dự đoán, lineage, tóm tắt lượt chạy, provenance đầu vào/mã nguồn/runtime và checksum vào vùng đóng băng dàn dựng. Runner kiểm tra hủy, khóa độc quyền có phối hợp, không ghi đè, dọn vùng dàn dựng, thay đổi đầu vào/manifest/mã nguồn/runtime và tập checksum đã phát hành. Runner S01/S02 cũ không bị thay thế; giá trị mặc định/hash cấu hình M1/M2 không bị sửa.

Nghiệm thu tổng hợp chạy 5 chuỗi độc lập × 120 khung hình × M0/M1/M2 qua CLI: 15 bản đóng băng, 119 bước đích và 5,950 vị trí danh nghĩa cho mỗi chuỗi/phương pháp; 29,750 vị trí mỗi phương pháp, tổng cộng 89,250. Bản tóm tắt và mọi đường dẫn đóng băng/digest tệp checksum nằm trên máy cục bộ tại `%TEMP%\vf046-q6-acceptance-20261208-head0b4cd20`; SHA-256 của `acceptance-report.json` là `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`. Điểm mất của M1/M2 vẫn là null/unknown. Đây là số vị trí danh nghĩa tổng hợp, không phải số liệu độ bao phủ, độ chính xác hay số điểm đủ điều kiện gold. Các bộ hồi quy mục tiêu đã đạt; kiểm thử Python bị chặn do thiếu gói `pydantic`.

Q6.1/Q6.5 vẫn ở trạng thái `BLOCKED_DATA_HANDOFF`; lượt chạy này không mở R02, gold hoặc dữ liệu đánh giá. Q6.4 là `DONE`: hồi quy S01/S02 cũ, nghiệm thu tổng quát S01–S05 và tính tương đương chính xác M1/M2 trên cùng đầu vào S01 tổng hợp đều đạt. Q6.3 là `DONE_WITH_LIMITS`: chưa tiêm lỗi sửa đổi mã nguồn/đầu vào giữa lượt chạy hoặc lỗi ghi vùng dàn dựng bắt buộc; khóa hệ thống tệp điều phối các lượt gọi cùng tuân thủ. Nghiệm thu năm chuỗi xác nhận CLI thực thi và tạo bản đóng băng, không xác nhận đã sẵn sàng cho DMD hoặc có độ chính xác.

### Mức sẵn sàng dọn dẹp branch

Không tìm thấy ủy quyền rõ ràng của Lead về việc xóa các branch tracking lịch sử trong tài liệu bàn giao, vì vậy không xóa ref hoặc worktree nào.

| Branch/ref | SHA cục bộ | SHA từ xa | Khả năng truy cập từ branch tracking | Commit riêng | Worktree/WIP | Sao lưu | Phê duyệt |
|---|---|---|---|---:|---|---|---|
| `main` | `e0de099` | không có | có thể truy cập | 0 | không checkout | không cần cho lịch sử riêng | giữ lại; chưa có phê duyệt xóa |
| `origin/main` | — | `cbb60e7` | tổ tiên | 0 | không áp dụng | không áp dụng | giữ lại |
| `tracking/VF-046-optical-flow` | HEAD hiện tại | cùng ref branch hiện tại | chính nó | — | worktree chính; sạch sau các commit triển khai/báo cáo | không áp dụng | branch đang hoạt động được cấp phép |
| Ref lịch sử trước khi dọn dẹp | `d7ace8c`, `697f80b`, `19fdc6a` | Remote P2 Ablation từng tồn tại | P2 Audit có 2 commit riêng, tương đương patch với squash merge PR #67; P3 có thể truy cập | 0 / 2 / 0 | worktree sạch, sau đó tách HEAD | đã lưu trữ trước khi xóa | chỉ thị người dùng xác nhận Lead cho phép |

## Tiếp nối — lưu trữ branch, Q6.3 và xác minh (08/12/2026)

Các branch cục bộ lịch sử `tracking/VF-046-p2-ablation`, `tracking/VF-046-p2-audit` và `tracking/VF-046-p3-dev-accuracy` đã bị xóa sau khi tách các worktree. Branch từ xa `tracking/VF-046-p2-ablation` đã bị xóa; remote P2 Audit và P3 vốn đã không tồn tại. Không thay đổi branch nào khác. Branch cục bộ và từ xa `tracking/VF-046-optical-flow` giữ ở `9cafeb49ee2e245eb0103486cf158e4003da359e` tại thời điểm dọn dẹp này. Ba thẻ có chú giải trỏ đến đúng các tip lịch sử: `archive/vf046-p2-ablation` → `d7ace8c52e8021161db779a9391b2b38e8f885bc`, `archive/vf046-p2-audit` → `697f80b06b86dfc1464b2470ef4cf7395bc7167c`, và `archive/vf046-p3-dev-accuracy` → `19fdc6a6df8a45bc23931095e04873b4ebdae68e`. Cây P2 Audit trùng với merge PR #67 `ce6e7a9`; hai commit của nó vẫn đọc được qua thẻ và bundle. Đã xác minh mười SHA mã nguồn tracking lịch sử, bao gồm mã nguồn benchmark P2 `893eab9455117daa367cb5a0036f796c159d21ca`, là các commit object hợp lệ.

Bundle riêng bị Git bỏ qua: `.local/backups/vf046-tracking-branch-cleanup-20261208.bundle`; `git bundle verify` đạt, một bare clone độc lập đã khôi phục cả bốn tip và mã nguồn benchmark P2; SHA-256 là `8B8E455CEA1D92DA1EA662D56350024E421B50893ECAEE739AED4A61292AB9AD`. Ba thẻ lưu trữ đã được push; branch từ xa duy nhất bị xóa là P2 Ablation đã được phê duyệt. Toàn bộ thư mục worktree lịch sử và artifact bị Git bỏ qua vẫn được giữ nguyên ở trạng thái tách HEAD.

SHA-256 của báo cáo nghiệm thu tổng hợp Q6 vẫn là `CD711AA31F25274A4B569E2260FAE0D3CB779D28EFB1345E138E801B38DCAC2B`; cả 60 mục checksum theo từng bản đóng băng đều đạt và toàn bộ thư mục artifact đã được sao chép từ TEMP sang `.local/backups/` bị Git bỏ qua mà không ghi đè. Checkpoint mã nguồn của bản đóng băng là `0b4cd2052a75207377585d3afe89d39d62c4b59d`, khác HEAD báo cáo `9cafeb49ee2e245eb0103486cf158e4003da359e`.

Tại checkpoint lịch sử trước khi PR #69 merge, Q6.3 đã kiểm thử sáu thay đổi sau tiền kiểm (mã nguồn, runtime, khung hình, seed, manifest, cấu hình đã duyệt), lỗi ghi vùng dàn dựng, hủy trước khi phát hành, đầu ra xuất hiện sau tiền kiểm và gọi đồng thời. Kiểm thử lỗi tập trung đạt 10/10; `npm test` đạt 377/377; toàn bộ bộ kiểm thử nghiên cứu tracking đạt 73/73. Các lượt chạy thất bại chỉ dọn vùng dàn dựng/khóa do chúng sở hữu; dấu đánh dấu đầu ra bên ngoài được giữ lại. Khóa có tính phối hợp và không ngăn được tranh chấp từ tiến trình bỏ qua khóa. Q6.1/Q6.5 vẫn `BLOCKED_DATA_HANDOFF`; không đọc gold, DMD hoặc seed held-out và không bổ sung ứng viên độ chính xác nào. PR #69 còn mở tại thời điểm checkpoint đó; trạng thái hiện hành đã MERGED như ghi ở phần đầu báo cáo.

Đo thời gian chi tiết Q7 chạy từ `c4b6d1ff9ae7035fe52ade86a28a45e094e7e6f8`; ba ca tổng hợp × M1/M2 × chín lượt đo cho mỗi chế độ thời gian tạo ra kết quả tương đương chính xác ở cả sáu cặp. Chi phí trung vị dao động −4.60% đến +6.69% và có nhiễu; 63–90% thời gian của bộ theo dõi được quy cho các giai đoạn. Phần thời gian còn lại chưa được quy nguyên nhân. Kết quả nằm trong `research/tracking/q7-detailed-stage-results-20261208.json`, SHA-256 `84D378FC806691AA21C2E84F2904BAE7A26DA796EDB8100B4ECF321FBA79F041`. Thời gian chọn tham chiếu và chuẩn hóa đầu ra riêng vẫn chưa được đo vì các thao tác đó không có trong đường xử lý từng bước Pairwise StepTracker. Không chọn ứng viên nào.

## Cập nhật mốc kiểm tra Adaptive Reference V2

Lượt chạy V2 cuối cùng đã khóa dùng mã nguồn đã commit `f4654e363dd175964f88b8cb6901f477b4ddfe66`. Trên seed phát triển tổng hợp 46501/46507, tham chiếu thích ứng giới hạn tuổi kết hợp phương án dự phòng cùng bước đạt tiêu chí phát triển đã đăng ký trước: độ bao phủ/PCK 100%, không có sai số lớn, NME trên hỗ trợ chung giảm 44.52%/35.88%, tỷ lệ thời gian xử lý trung vị 0.971×/1.003× so với M2 liền kề. Seed cố định vẫn là đối chứng âm. Các seed kiểm thử dành riêng vẫn chưa mở; không tuyên bố có ứng viên sản phẩm hay kết luận về dữ liệu thực. Giá trị mặc định M1/M2 không đổi và R02 vẫn bị chặn.

## Cập nhật mốc kiểm tra tinh chỉnh LK

Tùy chọn tinh chỉnh LK gain/bias affine độc lập đạt tiêu chí phát triển tổng hợp đã đăng ký trước trên seed 46601/46607: độ bao phủ ở điều kiện chiếu sáng tăng từ đường cơ sở 4–28% lên 100%, sai số trung bình giảm 96.8–99.6%, và mức tăng sai số đối chứng ảnh sạch/nhiễu dưới 0.01 px. Seed kiểm thử 46613/46619 vẫn chưa mở; đây không phải lựa chọn cho sản phẩm. Giảm chấn có giới hạn không đạt với vai trò khắc phục chiếu sáng. Không thay đổi giá trị mặc định M1/M2.

## Mốc kiểm tra cuối — 2026-12-08, sau cập nhật nghiên cứu nâng cao

- Tại mốc 08/12/2026, code và CI đạt trên `tracking/VF-046-optical-flow` tại `0e7d511effbbb0798d0db9d7f352e8dfbe19709f`; sau đó là commit chỉ cập nhật báo cáo cuối. Đây là branch Tracking cục bộ và từ xa duy nhất. Không thay đổi `main` cục bộ. PR #69 còn OPEN tại checkpoint này; trạng thái hiện hành đã MERGED (xem phần đầu báo cáo).
- Các branch cục bộ lịch sử đã xóa: `tracking/VF-046-p2-ablation`, `tracking/VF-046-p2-audit`, `tracking/VF-046-p3-dev-accuracy`. Remote P2 Ablation đã xóa; P2 Audit/P3 vốn đã vắng mặt. Thẻ lưu trữ tip chính xác cùng SHA được liệt kê bên trên. Bundle riêng hợp lệ và có thể khôi phục độc lập; SHA-256 `8B8E455CEA1D92DA1EA662D56350024E421B50893ECAEE739AED4A61292AB9AD`.
- Nghiên cứu nâng cao: tiên nghiệm chuyển động V1 khớp chất lượng đường cơ sở trên hai seed chuyển động tăng dần và không được chọn. Adaptive Reference V2 đạt tiêu chí dev tổng hợp hai seed (độ bao phủ/PCK 100%, NME trên hỗ trợ chung giảm −44.52%/−35.88%). Bù gain/bias affine LK đạt tiêu chí dev tổng hợp hai seed (độ bao phủ chiếu sáng 4–28% → 100%, sai số giảm 96.8–99.6%, chênh lệch đối chứng sạch/nhiễu ≤0.0092 px). Giảm chấn LK có giới hạn không được chọn. Phân tích loại bỏ khởi tạo ngược còn phụ thuộc ca; không chọn thử lại ngược có giới hạn. Tất cả seed kiểm thử dành riêng mới vẫn chưa mở và không đổi giá trị mặc định M1/M2.
- Hồ sơ chi tiết Q7: sáu cặp ca M1/M2 có dự đoán tương đương chính xác; chi phí đo −4.60% đến +6.69%; quy thời gian theo giai đoạn 63–90%; thời gian nội suy song tuyến tính lấy mẫu có giới hạn/ước lượng. Nghiên cứu bộ nhớ một lượt làm nóng + 4 × 120 khung hình và nghiệm thu Q6 năm chuỗi vẫn là artifact gốc đã xác minh checksum, không chạy lại.
- Xác minh cục bộ cuối: `npm test` 377/377; bộ kiểm thử nghiên cứu tracking 78/78; backend Python 7/7; tiêm lỗi Q6.3 mục tiêu 10/10; scope/layout, kiểm tra scope base-to-head, kiểm tra diff và checksum của hai artifact nghiên cứu mới đều đạt. CI PR trên code head đạt backend, extension-core, extension-package, scope và thiết lập Windows; extension-publish bị bỏ qua theo workflow.
- Q6.1/Q6.5 vẫn `BLOCKED_DATA_HANDOFF`. Không mở R02 hoặc dữ liệu gold/đánh giá. Tài liệu cho mentor đã được cập nhật; đây vẫn là bằng chứng tổng hợp, không phải tuyên bố Top 1 hay kết quả khuôn mặt thực.

## Audit ứng viên đã đóng băng VF-046 — 2026-12-09

Kiểm thử tổng hợp Adaptive Reference V2 đã đăng ký trước đạt trên seed 46513/46519: độ bao phủ/PCK 100%, không có sai số lớn hoặc điểm mất, NME trên hỗ trợ chung giảm 41.21%/45.07%, tỷ lệ thời gian xử lý trung vị 1.019×/0.848×. Trạng thái là `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS`; đây chỉ là bằng chứng ứng viên nghiên cứu ngoại tuyến cho fixture tăng tốc/đảo chiều.

Bù gain/bias affine LK không đạt kiểm thử đã khóa vì sai số ảnh sạch tăng 0.01041 px trên seed 46619, vượt ngân sách 0.01 px không đổi. Kết quả vẫn chỉ là bằng chứng một bước. Nghiên cứu phát triển tổng quát hóa V2 mới (xoay, biến dạng cục bộ, che khuất kéo dài, sai khác tham chiếu) không đạt tiêu chí NME 10% trong cả tám phép so sánh; một ca che khuất cũng vượt ngân sách thời gian xử lý. Các seed tổng quát hóa dành riêng 46713/46719 vẫn chưa mở. Không thay đổi mặc định; phê duyệt sản phẩm và đánh giá dữ liệu thực vẫn đang chờ. R02 vẫn bị chặn do thiếu bàn giao seed đã duyệt được cấp phép. Xem báo cáo tham chiếu/LK và manifest checksum đã đóng băng để biết đầy đủ kết quả.

Cập nhật ngắn cho Lead Hải tại checkpoint lịch sử trước khi PR #69 merge: đã hoàn tất dọn dẹp branch VF-046 và sao lưu provenance; PR #69 còn mở tại thời điểm soạn, CI đạt. Adaptive Reference V2 và tinh chỉnh quang trắc LK đạt tiêu chí dev tổng hợp, còn tiên nghiệm chuyển động và giảm chấn không được chọn. R02 vẫn bị chặn; các seed held-out không bị đụng tới; không đổi giá trị mặc định và chưa merge.

## Cập nhật audit ứng viên đã đóng băng VF-046 — 2026-12-09

Kiểm thử Adaptive Reference V2 đã đăng ký trước đạt một lần trên seed tổng hợp 46513/46519: độ bao phủ/PCK 100%, không có sai số lớn hoặc điểm mất, NME trên hỗ trợ chung giảm 41.21%/45.07%, tỷ lệ thời gian xử lý trung vị 1.019x/0.848x. Trạng thái: `DEV_GATE_PASS`, `SYNTHETIC_TEST_PASS` và bằng chứng `RESEARCH_CANDIDATE` ngoại tuyến chỉ cho fixture tăng tốc/đảo chiều.

Bù gain/bias affine LK không đạt kiểm thử đã khóa vì sai số ảnh sạch tăng 0.01041 px trên seed 46619, vượt ngân sách 0.01 px không đổi. Kết quả vẫn chỉ là bằng chứng một bước. Nghiên cứu dev tổng quát hóa V2 riêng (xoay, biến dạng cục bộ, che khuất kéo dài, sai khác tham chiếu) không đạt tiêu chí NME 10% ở cả tám so sánh; một ca che khuất vượt ngân sách thời gian xử lý. Các seed tổng quát hóa dành riêng 46713/46719 vẫn không mở. Giá trị mặc định M1/M2 không đổi; phê duyệt sản phẩm và đánh giá dữ liệu thực đang chờ. Ở checkpoint trước execution, R02 vẫn bị chặn do chưa có bàn giao seed đã duyệt được cấp phép. Báo cáo chi tiết và checksum nằm trong các artifact nghiên cứu được liên kết.

## Cập nhật trạng thái R02 — 09/12/2026, sau execution

Checkpoint R02 trước đó ghi `BLOCKED_DATA_HANDOFF`; artifact private hiện chứng minh trạng thái đã chuyển tiếp. Tracking execution đã hoàn tất theo phê duyệt Lead, local freeze integrity đã được xác minh và prediction ZIP đã được upload rồi tải lại xác minh từ folder Drive được chỉ định. Quang trực tiếp xác minh SHA-256 S05/M0 trên máy chứa artifact bằng PowerShell và đối chiếu khớp trường inventory; Codex không truy cập artifact để tự tính hash. Hash chi tiết và bằng chứng được lưu trong phụ lục private. Lead acceptance đang pending và independent evaluation chưa bắt đầu. Chưa có NME/PCK/gold coverage, nên đây là xác nhận execution và integrity, không phải kết luận accuracy. S05 được phân loại evaluation-only, no-tune và báo cáo riêng theo split đã khóa; không khẳng định độc lập subject/session. Các chi tiết khác vẫn ở vùng private.

Hash S05/M0 đã được đính chính theo xác minh trực tiếp của Quang. S05 R02 được phân loại evaluation-only, no-tune, báo cáo riêng theo split đã khóa. Không công bố provenance chi tiết hoặc tuyên bố độc lập subject/session. Không sửa manifest hoặc freeze.
