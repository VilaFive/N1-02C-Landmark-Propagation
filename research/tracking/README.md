# Nghiên cứu tracking M0–M2

## Prototype nghiên cứu VF-046 — 11/12/2026

- [Geometry Recovery G1–G3, affine có điều kiện và benchmark synthetic](./GEOMETRY_RECOVERY_REPORT.vi.md): module tách khỏi M2/extension; không có accuracy DMD; ID 7 S01 còn chờ artifact diagnostic gốc có ACL để xác minh độc lập.
- [Phase 2 procedural benchmark protocol](./PHASE2_RECOVERY_PROTOCOL_20261211.md) và frozen result [JSON](./phase2-synthetic-results-20261211.json): 200 dev, 100 locked synthetic holdout, 120-frame stress path; G3 comparator và bốn proposal-only candidates. Không chọn candidate để tích hợp.
- Confusion audit hậu kiểm chỉ đọc frozen case rows: [JSON](./phase2-confusion-matrix-audit-20261211.json), `node research/tracking/audit-phase2-confusion.mjs`; không chạy candidate hay mở/tune holdout.
- Tái lập Phase 2: `node --test research/tracking/phase2-recovery.test.mjs` rồi `node research/tracking/run-phase2-synthetic.mjs` chỉ khi tạo experiment mới với protocol mới; runner hiện từ chối ghi đè frozen output.
- Tái lập prototype: `node --test research/tracking/geometry-recovery.test.mjs` và `node --test research/tracking/id7-diagnostic-fixture.test.mjs`; runner geometry synthetic chỉ chạy với output path mới. Không chạy lại R02.
- [Final handoff/Demo Day](./FINAL_TRACKING_HANDOFF_20261211.vi.md) và [pilot summary/chart templates](./PILOT_DEMO_SUMMARY_TEMPLATE.vi.md), [CSV](./PILOT_DEMO_CHART_TEMPLATE.csv); các template chưa chứa số liệu pilot.

## Trạng thái R02 — cập nhật theo checkpoint 11/12/2026

Theo checkpoint 11/12, R02 evaluator đã chạy trên 60 gold, exit 0 và final preflight PASS theo báo cáo Hạ/Claude. Aggregate NME/common NME/PCK/coverage đã được báo cáo; Hạ còn nghiệm thu độc lập. Không chạy lại, không đọc gold, không sửa freeze, không khẳng định M2 chính xác hơn M1. Quyền publication ngoài aggregate được Lead cho phép còn cần xác nhận riêng. Xem [báo cáo R02](./VF046_R02_REAL_DATA_REPORT.md), [báo cáo preflight](./R02_PREFLIGHT_REPORT.md) và [bàn giao evaluator](./FROZEN_REAL_EVALUATION_HANDOFF.vi.md).

## Các lần sửa audit — 08/12/2026

- [Audit hiệu chỉnh bộ chọn P3](./P3_SELECTOR_AUDIT.md): đầy đủ tiêu chí ứng viên đã khóa, xử lý chỉ số an toàn với null và giới hạn bằng chứng lịch sử.
- [Audit tổng hợp held-out theo cặp P3](./P3_HELDOUT_PAIRWISE_AGGREGATION_AUDIT.md): hiệu chỉnh cách tổng hợp pixel/thời gian theo độ khó cho các lượt chạy tương lai; không còn đầu ra thô lịch sử để hiệu chỉnh.
- [Audit chỉ số held-out 120 khung P3](./P3_HELDOUT120_METRIC_AUDIT.md): xác minh checksum được lưu và phân tích lại độ lệch theo dõi mà không chạy lại hoặc lựa chọn dựa trên dữ liệu held-out.

## Nguyên mẫu tiên nghiệm chuyển động

`motionPriorEnabled: true` là một thí nghiệm `StepTracker` tùy chọn. Phương pháp dùng trung vị bền vững theo từng thành phần của tối đa năm độ dịch chuyển gần đây đã được chấp nhận cho mỗi mặt/ID ngữ nghĩa, rồi dịch tâm tìm kiếm thô. Định danh thuật toán kết thúc bằng `motion-prior-v1`; cấu hình/hash hiệu lực ghi nhận tùy chọn này. Phương pháp không thay đổi API theo cặp, mặc định M1/M2, visibility, cách xử lý điểm mất hoặc lineage seed do con người tạo. Protocol phát triển là `MOTION_PRIOR_EXPERIMENT_PROTOCOL.json`; triển khai sẽ không trở thành ứng viên được chọn trừ khi thí nghiệm theo cặp đạt các tiêu chí đã định trước. Sau `npm run build`, dùng `node research/tracking/run-motion-prior-experiment.mjs <new-output.json>`; đầu ra là dữ liệu tổng hợp và runner từ chối ghi đè đường dẫn đã tồn tại.

Mẫu bộ nhớ tổng hợp Q7 ban đầu dùng một lượt làm nóng và bốn chuỗi 12 khung hình trong một tiến trình; kết quả vẫn được lưu trong `q7-memory-growth-results.json` cùng `P3_Q7_MEMORY_PROTOCOL.json`. Lượt tiếp nối `Q7-MEMORY-SYNTH-LONG-02` dùng một lượt làm nóng 120 khung hình và bốn chuỗi 120 khung hình trong cùng tiến trình; protocol ở `P3_Q7_MEMORY_LONG_PROTOCOL.json`, mẫu khung hình ở `q7-memory-long-growth-results.json`, checksum ở `P3_Q7_MEMORY_LONG_CHECKSUMS.sha256`. Tái lập lượt chạy dài bằng `npm run build`, sau đó `node --expose-gc research/tracking/run-q7-memory-growth.mjs <new-output.json>`. Mức giữ RSS/heap được báo cáo như bộ nhớ quan sát được, không kết luận là rò rỉ.

Thí nghiệm tham chiếu cố định/thích ứng được đăng ký trong `REFERENCE_STRATEGY_EXPERIMENT_PROTOCOL.json`. `trackReferencePairForResearch` và `run-reference-strategy-experiment.mjs` chỉ dùng ngoại tuyến và giữ đúng định danh khung neo/khung đích; không nới lỏng hợp đồng khung liền kề hiện hành của PairwiseTracker hoặc StepTracker. Phép so sánh dev trên hai seed không chọn ứng viên vì tham chiếu thích ứng làm giảm độ bao phủ. Đầu ra tổng hợp và theo từng khung hình nằm trong `reference-strategy-dev-results.json`.

## Phạm vi và khả năng tái lập

Đây là PoC browser-local bằng TypeScript thuần; benchmark ban đầu chạy bằng Node, không phải browser. Checkpoint 2026-12-02 bổ sung benchmark synthetic chạy trong browser tích hợp, không phải CVAT. Không cần model, weights hay dependency mới. Chỉ dùng synthetic pixels; không đọc video DMD, gold/hidden labels, dữ liệu trường học hoặc dữ liệu riêng tư. Kết quả không xác nhận chất lượng khuôn mặt thực.

Fixture khuôn mặt hiện hành dùng bố trí VF50-BP1 (`vf50-bp1-synthetic-v2`), tách khỏi dữ liệu đo lịch sử. `baseline-2026-12-02.json`, `generalization-results-2026-12-02.json`, `multiframe-results-2026-12-02.json` và `browser-results-2026-12-02.json` được giữ nguyên; không diễn giải lại chúng theo fixture BP1. Chạy lại generalization dùng `fixture_version` trong validation config; runner multi-frame dùng config BP1 có version/hash riêng.

Tái lập bằng:

```powershell
npm run build
npm test
python -m unittest discover -s scripts -p "test_*.py"
node research/tracking/run-synthetic.mjs
node research/tracking/run-generalization.mjs
node research/tracking/run-multiframe.mjs
node research/tracking/run-bp1-fixture-control.mjs
node research/tracking/run-steptracker-synthetic-120.mjs [output.json]
```

Runner StepTracker tạo chuỗi tổng hợp 120 khung hình và ghi báo cáo gọn vào đường dẫn được cung cấp, hoặc vào thư mục tạm của hệ điều hành nếu bỏ trống. Báo cáo gọn giữ hash protocol/cấu hình/mã nguồn, chỉ số, thời gian, seed tổng hợp và lineage theo từng khung hình; báo cáo lược bỏ các mảng dự đoán từng điểm bị lặp. Thêm `--full` để ghi mọi dự đoán từng điểm và chẩn đoán phục vụ kiểm tra chi tiết. Cả hai chế độ đều từ chối ghi đè đầu ra hiện có và in tóm tắt ngắn gồm kích thước báo cáo và SHA-256. Fixture tổng hợp được đánh dấu rõ `synthetic_fixture`, không có reviewer hay phê duyệt của con người; đường chạy này không thể cấp phép đầu vào DMD thực. Runner không đọc ảnh DMD hoặc nhãn gold. Báo cáo đầy đủ ngày 2026-12-03 (14,542,518 byte; SHA-256 `af2d399cfca8fb6e8258f9df76bfba2621169ca119886b95a92206a218620265`) được giữ nguyên trong lịch sử Git tại commit `8ada44314f31e526e62bfd79ae0494307d2310a7`; bản sao trong working tree được theo dõi đã bị lược khỏi branch này. Không viết lại lịch sử.

Theo mặc định, runner đa khung hình in tóm tắt tổng hợp ngắn gọn. Truyền đường dẫn đầu ra ở vị trí đối số thứ tư hiện có để lưu báo cáo dự đoán/lineage đầy đủ; stdout vẫn là bản tóm tắt và có kích thước cùng SHA-256. Thêm `--verbose` để in toàn bộ JSON nếu không cung cấp đường dẫn đầu ra. Ví dụ: `node research/tracking/run-multiframe.mjs translation-drift 884213 report.json` lưu báo cáo thô, còn `node research/tracking/run-multiframe.mjs translation-drift 884213 --verbose` in báo cáo đó.

#### Runner batch DMD cục bộ được cấp phép

Sau `npm run build`, lệnh `node research/tracking/run-dmd-offline.mjs --batch-root <04_tracking> --sequence S01 --dry-run` xác thực một chuỗi mà không chạy tracking hoặc ghi đầu ra. Chạy các phương pháp thực tế với `--out <new-output-folder>`; chọn đích ngang cấp nằm ngoài batch hoặc một revision mới trong thư mục `output/`. Thư mục đầu ra là bất biến và không được tồn tại từ trước. `--methods M0,M1,M2` là mặc định; `--abort-after-ms N` dùng để kiểm tra hủy. Runner chỉ mở `mapping.csv`, `annotation_status.csv`, `README.vi.md`, `input/reviewed_seed/<sequence>.json` và ảnh của chuỗi được chọn. Runner không quét/đọc gold hoặc thư mục ảnh của chuỗi khác.

Trình đọc bàn giao yêu cầu các cột mapping `sequence_id,cvat_frame_index,original_frame,filename,width,height,png_sha256` (cũng chấp nhận cột `sha256`); đúng 120 khung hình liền kề cho mỗi S01/S02 trong khoảng khung hình gốc của DATA_HANDOFF; seed BP1 đã duyệt có schema `vf50`, sequence/frame/image ID, driver object ID, kích thước, 50 điểm ngữ nghĩa, guideline, trạng thái review và revision; cùng một dòng seed tương ứng trong `annotation_status.csv` với `reviewer,reviewed_at,revision,seed_sha256`. Trình đọc từ chối review đang chờ, revision/hash không khớp, ID thiếu/trùng, tọa độ không hợp lệ, PNG không hỗ trợ hoặc lỗi định dạng, khoảng trống mapping và đường dẫn thoát khỏi gốc batch. Bộ giải mã PNG chấp nhận grayscale 8-bit không xen kẽ, grayscale-alpha, RGB và RGBA; các kiểu mã hóa khác bị từ chối. Mỗi bản đóng băng chứa JSON dự đoán, lineage theo khung hình, cấu hình runtime hiệu lực, hash cấu hình, hash mã nguồn và hash runtime đã biên dịch. Runner tạo vùng dàn dựng trong thư mục ngang cấp cô lập dưới khóa gọi độc quyền và phát hành nguyên tử sau khi dự đoán, lineage, tóm tắt và checksum hoàn tất. Nếu mã nguồn liên quan bị sửa cục bộ, `source_head` là null và các đường dẫn đã sửa được liệt kê thay vì quy về một commit. Xác thực taxonomy kiểm tra tên từng skeleton VF50-BP1 và các ID ngữ nghĩa tương ứng. Sao chép thư mục fixture ra ngoài repository để chạy tổng hợp đầu-cuối:

#### Ablation xuôi–ngược và độ mơ hồ P2

P2 dùng cùng nền Lucas–Kanade M1 cho bốn biến thể tùy chọn: `A00` (tắt FB, tắt độ mơ hồ), `A10` (bật FB, tắt độ mơ hồ), `A01` (tắt FB, bật độ mơ hồ) và `A11` (bật cả hai). Nếu không có `--ablation`, giá trị mặc định M1/M2 và hash cấu hình hiệu lực lịch sử vẫn giữ nguyên. `--ablation` chọn một biến thể cho mỗi lần gọi runner ngoại tuyến và chỉ chạy nền M1 dùng chung; lựa chọn phương pháp không hợp lệ hoặc trộn lẫn sẽ bị từ chối. Ví dụ tiền kiểm an toàn trên dữ liệu tổng hợp:

```powershell
npm run build
node research/tracking/run-p2-effective-config.mjs
node research/tracking/run-dmd-offline.mjs --batch-root <synthetic-04_tracking> --sequence S01 --ablation A10 --repeat-id r1 --run-order 1 --diagnostics --dry-run
```

Với batch dữ liệu thực được cấp phép, chỉ chạy từng chuỗi/biến thể vào thư mục đầu ra bất biến mới sau khi Lead chấp thuận báo cáo tiền DMD. Thêm `--diagnostics` để lưu bằng chứng thực thi theo từng điểm. Bản đóng băng ghi biến thể, cả hai cờ, cấu hình hiệu lực, hash cấu hình, provenance mã nguồn/runtime và checksum. Checkpoint này không cấp phép chạy cả batch DMD.

Công cụ báo cáo P2 chỉ nhận cây đóng băng `S01|S02/<A00|A10|A01|A11>/<repeat>/`. Trước khi ghi thư mục báo cáo mới, công cụ xác thực checksum từng bản đóng băng, định danh chuỗi/lần lặp, tính nhất quán seed đã duyệt và mapping, tính tương đương runtime/mã nguồn, tính đầy đủ của chẩn đoán và bảng chân trị factorial. Công cụ từ chối đầu vào gold/đánh giá, đầu ra bên trong repository và thao tác ghi đè. Công cụ chỉ đọc artifact đóng băng; không bao giờ mở ảnh, seed hoặc nhãn. Đầu ra gồm ma trận ablation/cấu hình hiệu lực, độ trễ lượt chạy và từng giai đoạn, độ bao phủ/điểm mất và khả năng duy trì landmark, sáu phép so sánh dự đoán theo cặp, hiệu ứng factorial, provenance và checksum. Lưu phân tích cạnh gốc bản đóng băng, không lưu bên trong:

```powershell
node research/tracking/analyze-p2-freezes.mjs --input-root <private-output>/P2-r01 --out <private-output>/P2-r01-reports
```

#### Hồ sơ mã nguồn P2 dài hạn và tái lập

Các thuật toán tracking, runner ngoại tuyến, bộ tạo cấu hình hiệu lực, analyzer và các kiểm thử được duy trì trong repository này. `.local/`, `dist/`, bộ dữ liệu cục bộ, bản đóng băng, log và gói evaluator không phải kho lưu mã nguồn, không được là bản sao duy nhất của phần triển khai. Không đưa ảnh DMD, seed, hash seed, đường dẫn riêng hoặc dự đoán vào Git. Khôi phục trên máy bắt đầu từ branch P2 đã push và commit mã nguồn được ghi trong từng bản đóng băng; không cần đầu ra thí nghiệm riêng để khôi phục thuật toán.

Mã nguồn benchmark P2-r01 chính thức là commit `893eab9455117daa367cb5a0036f796c159d21ca`. Phần triển khai tracking được đưa vào tại `ea0ef33127cf88415f1c27749e47cf044d6bae15`; `893eab9` bổ sung bản ghi tiền kiểm đã duyệt dùng cho benchmark. Bản sửa analyzer sau đó tại commit `0eb4a914f6cc1863de09b35174f24331bc7aea70`; thay đổi này không sửa mã nguồn tracking hoặc runtime đã biên dịch. Bảo toàn các commit và branch này; không viết lại lịch sử hoặc xóa branch. Với lượt chạy được duyệt khác, hãy chọn và ghi nhận commit mã nguồn sạch riêng trước khi thực thi.

P2 chạy trên Node.js 22 trở lên. Repository khai báo TypeScript `5.7.3` là dependency phát triển chính xác và Node là yêu cầu build/runtime (`package.json`). Build mã TypeScript được theo dõi bằng `npm run build`; CLI P2 dùng các thư viện tích hợp của Node và đầu ra biên dịch trong `dist`. Không dùng dependency runtime, model hoặc weights bổ sung. Ghi `node --version`, hệ điều hành/kiến trúc, commit mã nguồn chính xác, giá trị SHA-256 của runtime đã biên dịch và cấu hình/hash hiệu lực của từng biến thể từ bản đóng băng. Không benchmark trên cây mã tracking đang có thay đổi: runner ghi `source_head: null` khi mã runtime được theo dõi khác với Git và từ chối thay đổi mã nguồn/runtime trong khi chạy.

Cấu hình số hiệu lực đã duyệt cho P2-r01: cửa sổ 21, mức kim tự tháp tối đa 3, 30 vòng lặp, epsilon `0.01`, trị riêng tối thiểu `1e-5`, ngưỡng FB 2 px, bật tìm kiếm thô với bán kính 4 và biên tối thiểu `1e-5`, bật kim tự tháp dự phòng, bật khởi tạo ngược, tắt chuẩn hóa patch thô và tắt tái sử dụng kim tự tháp. Chỉ hai cờ factorial thay đổi: A00 = tắt FB/tắt độ mơ hồ; A10 = bật/tắt; A01 = tắt/bật; A11 = bật/bật. Dùng `node research/tracking/run-p2-effective-config.mjs` để tạo lại và so sánh bốn cấu hình đã chuẩn hóa. Không thay bằng `ablation-dev-config-2026-12-03.json`; tệp đó thuộc thí nghiệm tổng hợp cũ hơn.

Với batch cục bộ được cấp phép, cú pháp lượt chạy đã triển khai là:

```powershell
node research/tracking/run-dmd-offline.mjs --batch-root <authorized-private-batch> --sequence S01 --out <new-private-freeze> --ablation A00 --repeat-id r1 --run-order 1 --diagnostics
```

P2 yêu cầu `--repeat-id`, `--run-order` theo block từ 1 đến 4 và `--diagnostics`. Tái sử dụng kim tự tháp bị tắt trừ khi chỉ định rõ `--pyramid-reuse`; không truyền cờ đó trong protocol này. Mỗi thư mục `--out` phải là đường dẫn mới. Mỗi lần chỉ chạy một tiến trình, giữ lịch cân bằng đã khai báo trước trong manifest thực thi và xác thực từng bản đóng băng nguyên tử trước khi tiếp tục. Lịch P2-r01 đã duyệt được mã hóa trong `BALANCED_ORDER` của `analyze-p2-freezes.mjs`; analyzer từ chối thứ tự khác. Sau khi hoàn tất mọi bản đóng băng, chạy analyzer với thư mục báo cáo ngang cấp riêng đã nêu bên trên.

Trước và sau mỗi lần push được phép, ghi `git rev-parse HEAD` và so với `git ls-remote origin refs/heads/<branch>`. Giữ SHA mã nguồn benchmark tách biệt trong báo cáo với commit tài liệu hoặc analyzer được tạo sau này. Mọi manifest thí nghiệm tương lai phải có định danh lượt chạy, thứ tự dự kiến/thực tế, dấu thời gian, biến thể, hash cấu hình hiệu lực, commit mã nguồn, hash runtime biên dịch, trạng thái cache, định danh đầu ra và trạng thái. Bản đóng băng là căn cứ chính về provenance mã nguồn/cấu hình/runtime; bản đóng băng riêng và bàn giao evaluator tiếp tục nằm trong kho riêng được cấp phép, không tải lên GitHub.

`--diagnostics` tùy chọn ghi artifact theo điểm và giai đoạn cho M1/M2. M0 báo `status: not_applicable` vì thao tác sao chép không có giai đoạn LK; `rows` rỗng không phải hồ sơ đo. Với M1/M2, `trackerMs` là thời gian thực mỗi bước, `stagesMs` là thời gian từng thành phần và `unattributedMs = trackerMs - sum(stagesMs)`. Giá trị nhường/chờ scheduler là quan sát nằm trong thời gian thực/giai đoạn này, không được cộng thêm vào tổng. Chẩn đoán theo điểm phân biệt `rawReason` của bước hiện tại và `sharedReason` đã chuẩn hóa với `lineageReason`, vốn giữ nguyên nguyên nhân gốc qua các lần mất kéo dài; runner xác thực quan hệ lý do giữa mất điểm lần đầu và mất kéo dài trước khi phát hành. `firstLossOriginalFrame` chỉ được đặt khi tracker làm mất điểm mới, không áp dụng cho seed nằm ngoài ảnh hoặc điểm đã mất. LK `failureUpdateStepMagnitude` là độ lớn Euclid tính bằng pixel của cập nhật vị trí cuối `(stepX, stepY)`; đây là đại lượng của bước dừng LK, không phải phần dư quang trắc.

```powershell
$batch = Join-Path $env:TEMP "vf046-synthetic-batch"
node research/tracking/make-dmd-synthetic-batch.mjs $batch
node research/tracking/run-dmd-offline.mjs --batch-root $batch --sequence S01 --dry-run
node research/tracking/run-dmd-offline.mjs --batch-root $batch --sequence S01 --out (Join-Path $env:TEMP "vf046-s01-freeze")
```

Batch được tạo chỉ gồm dữ liệu tổng hợp. Không thể dùng thay đầu vào DMD đã duyệt hoặc đánh giá chất lượng.

Benchmark trình duyệt: sau `npm run build`, chạy `node research/tracking/serve-browser-benchmark.mjs`, mở URL loopback được in ra và chờ JSON kết quả trên trang; dừng server bằng Ctrl+C. Server chỉ bind `127.0.0.1`, chỉ phục vụ nghiên cứu tracking và mã nguồn qc-core đã biên dịch trong allowlist; đây không phải server sản phẩm.

Benchmark cặp trước/sau dùng seed `42046`, ảnh `512×384`, 50 ID ngữ nghĩa, 2 lượt làm nóng và 30 phép đo cho mỗi phương pháp/tình huống; các phương pháp được chạy xen kẽ. Tám phép biến đổi là `(0,0)`, `(4,-3)`, `(20,10)`, `(24,12)`, `(-24,-12)`, `(32,-16)`, `(-12,7)` và `(1.5,-2.25)`. Môi trường đo: Node v22.17.1, Windows x64, Intel Core i5-12500H. Sai số tính bằng pixel trên các dự đoán còn tọa độ; điểm mất không được tính là sai số 0. `false >5px` là dự đoán có sai số Euclid lớn hơn 5 px; đây chỉ là thống kê tổng hợp, không phải ngưỡng được duyệt. Không tính NME từ fixture này.

## Đường cơ sở (24,12) và chẩn đoán

Khi tắt coarse search để tái lập thuật toán LK cũ:

| Phương pháp | Độ bao phủ | Sai số trung bình | Sai số trung vị | Sai số tối đa | Dự đoán sai >5 px |
|---|---:|---:|---:|---:|---:|
| M1 trước | 21/50 (42%) | 22.07829 | 0.00008 | 58.61705 | 10 |
| M2 trước | 12/50 (24%) | 15.34327 | 0.00005 | 58.61705 | 4 |

Trung vị gần 0 che khuất phần đuôi sai số lớn. M1 có 29 điểm bị mất; M2 có 38 điểm mất. Chẩn đoán cho thấy các điểm mất thường dừng với `not-converged` tại mức kim tự tháp 0, 1 hoặc 3; một số trả `target-window-out-of-bounds`. Với các ID sai nhưng vẫn được đề xuất, luồng xuôi/ngược có thể hội tụ theo vòng ở cùng một đặc trưng sai: sai số FB thấp không chứng minh correspondence ngữ nghĩa đúng. Các quan sát này phù hợp với giả thuyết LK cục bộ khởi tạo tại displacement 0 bị hút vào cực tiểu cục bộ hoặc không hội tụ khi chuyển động lớn; không thể giải thích lỗi chỉ bằng ngưỡng FB. Không có bằng chứng cho thấy riêng phép đổi tọa độ kim tự tháp gây lỗi: các match đúng sau khi khởi tạo tìm kiếm thô trả về tọa độ pixel ảnh gốc chính xác.

Bảng dưới ghi mọi ID bị mất hoặc có sai số lớn hơn 5 px ở ít nhất một phương pháp. Ground truth là tọa độ tổng hợp sau phép biến đổi. `L0..L3` là số vòng lặp ở từng mức kim tự tháp; ở M2, hai vector lần lượt là xuôi/ngược. `L—` ở trường hợp loại theo FB nghĩa là cả hai vết theo dõi đã chạy, rồi bị loại bởi ngưỡng FB 2 px.

| ID | Ground truth (x,y) | Đường cơ sở M1 | Đường cơ sở M2 |
|---:|---|---|---|
| 0 | 148.00,136.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 1 | 185.71,136.00 | lost: not-converged L1; n=62 [0,30,16,16] | lost: not-converged L1; n=62 [0,30,16,16]/[] |
| 2 | 223.43,136.00 | lost: not-converged L0; n=76 [30,9,11,26] | lost: not-converged L0; n=76 [30,9,11,26]/[] |
| 3 | 261.14,136.00 | lost: target-window-out-of-bounds L3; n=16 [0,0,0,16] | lost: target-window-out-of-bounds L3; n=16 [0,0,0,16]/[] |
| 5 | 336.57,136.00 | pred 281.53,156.17; e=58.62; n=57 [12,10,9,26] | pred 281.53,156.17; e=58.62; FB=0.718; n=96 [12,10,9,26]/[6,7,5,21] |
| 6 | 374.29,136.00 | lost: not-converged L0; n=76 [30,18,6,22] | lost: not-converged L0; n=76 [30,18,6,22]/[] |
| 7 | 412.00,136.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 8 | 148.00,158.67 | lost: not-converged L1; n=50 [0,30,12,8] | lost: not-converged L1; n=50 [0,30,12,8]/[] |
| 9 | 185.71,158.67 | lost: not-converged L1; n=48 [0,30,6,12] | lost: not-converged L1; n=48 [0,30,6,12]/[] |
| 10 | 223.43,158.67 | pred 194.67,134.64; e=37.48; n=59 [21,11,8,19] | lost: FB-inconsistent, FB=6.470; n=106 [21,11,8,19]/[16,9,8,14] |
| 11 | 261.14,158.67 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 12 | 298.86,158.67 | lost: not-converged L1; n=62 [0,30,3,29] | lost: not-converged L1; n=62 [0,30,3,29]/[] |
| 13 | 336.57,158.67 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 14 | 374.29,158.67 | lost: not-converged L1; n=68 [0,30,13,25] | lost: not-converged L1; n=68 [0,30,13,25]/[] |
| 16 | 148.00,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 17 | 185.71,181.33 | lost: not-converged L0; n=65 [30,13,7,15] | lost: not-converged L0; n=65 [30,13,7,15]/[] |
| 18 | 223.43,181.33 | pred 188.10,156.70; e=43.07; n=65 [19,20,11,15] | pred 188.10,156.70; e=43.07; FB=0.616; n=122 [19,20,11,15]/[18,14,14,11] |
| 19 | 261.14,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 20 | 298.86,181.33 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 24 | 148.00,204.00 | lost: not-converged L1; n=48 [0,30,7,11] | lost: not-converged L1; n=48 [0,30,7,11]/[] |
| 25 | 185.71,204.00 | lost: not-converged L0; n=59 [30,8,10,11] | lost: not-converged L0; n=59 [30,8,10,11]/[] |
| 26 | 223.43,204.00 | lost: not-converged L0; n=63 [30,17,7,9] | lost: not-converged L0; n=63 [30,17,7,9]/[] |
| 27 | 261.14,204.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 28 | 298.86,204.00 | lost: not-converged L3; n=30 [0,0,0,30] | lost: not-converged L3; n=30 [0,0,0,30]/[] |
| 32 | 148.00,226.67 | lost: not-converged L1; n=49 [0,30,6,13] | lost: not-converged L1; n=49 [0,30,6,13]/[] |
| 33 | 185.71,226.67 | pred 153.66,210.62; e=35.84; n=54 [26,11,6,11] | pred 153.66,210.62; e=35.84; FB=0.070; n=89 [26,11,6,11]/[7,9,6,13] |
| 34 | 223.43,226.67 | lost: not-converged L0; n=67 [30,26,3,8] | lost: not-converged L0; n=67 [30,26,3,8]/[] |
| 35 | 261.14,226.67 | lost: not-converged L1; n=58 [0,30,10,18] | lost: not-converged L1; n=58 [0,30,10,18]/[] |
| 36 | 298.86,226.67 | pred 273.63,174.84; e=57.64; n=54 [15,13,6,20] | lost: not-converged L3; n=84 [15,13,6,20]/[0,0,0,30] |
| 37 | 336.57,226.67 | pred 336.57,226.67; e=0.00; n=17 [1,1,2,13] | lost: not-converged L1; n=79 [1,1,2,13]/[0,30,18,14] |
| 38 | 374.29,226.67 | pred 374.29,226.67; e=0.00; n=18 [1,1,2,14] | lost: not-converged L0; n=91 [1,1,2,14]/[30,15,9,19] |
| 39 | 412.00,226.67 | pred 412.00,226.67; e=0.00; n=14 [1,1,2,10] | lost: target-window-out-of-bounds L3; n=33 [1,1,2,10]/[0,0,0,19] |
| 40 | 148.00,249.33 | lost: not-converged L1; n=49 [0,30,8,11] | lost: not-converged L1; n=49 [0,30,8,11]/[] |
| 41 | 185.71,249.33 | pred 139.65,223.58; e=52.77; n=38 [16,7,4,11] | lost: not-converged L0; n=97 [16,7,4,11]/[30,7,9,13] |
| 42 | 223.43,249.33 | pred 186.00,218.33; e=48.60; n=41 [11,15,4,11] | lost: not-converged L1; n=89 [11,15,4,11]/[0,30,6,12] |
| 43 | 261.14,249.33 | lost: not-converged L1; n=56 [0,30,10,16] | lost: not-converged L1; n=56 [0,30,10,16]/[] |
| 44 | 298.86,249.33 | pred 258.48,232.74; e=43.65; n=61 [11,27,6,17] | lost: FB-inconsistent, FB=3.409; n=109 [11,27,6,17]/[10,15,8,15] |
| 45 | 336.57,249.33 | lost: not-converged L0; n=65 [30,4,10,21] | lost: not-converged L0; n=65 [30,4,10,21]/[] |
| 46 | 374.29,249.33 | lost: not-converged L1; n=58 [0,30,14,14] | lost: not-converged L1; n=58 [0,30,14,14]/[] |
| 47 | 412.00,249.33 | lost: not-converged L0; n=90 [30,25,18,17] | lost: not-converged L0; n=90 [30,25,18,17]/[] |
| 48 | 148.00,272.00 | pred 113.88,252.34; e=39.38; n=53 [27,7,7,12] | lost: target-window-out-of-bounds L3; n=69 [27,7,7,12]/[0,0,0,16] |
| 49 | 185.71,272.00 | pred 145.68,248.17; e=46.59; n=35 [16,4,6,9] | pred 145.68,248.17; e=46.59; FB=0.750; n=78 [16,4,6,9]/[13,8,8,14] |

## Thay đổi và kiểm thử có kiểm soát

- Thêm khởi tạo patch thô dùng chung cho mọi điểm, không cần biết trước vector phép biến đổi. Nếu biên không đủ hoặc kết cấu lặp lại, M2 từ chối điểm mơ hồ; không dùng ngưỡng FB thay cho độ tin cậy.
- Nếu cửa sổ gradient không vừa ở mức thô nhất, tìm kiếm thô thử mức mịn hơn và mở rộng bán kính theo tỉ lệ mức để giữ nguyên phạm vi tìm kiếm tính theo pixel gốc. LK khởi đầu ở mức được chọn và đổi tỉ lệ dịch chuyển chính xác khi chuyển mức; LK ngược của M2 cũng dùng tỉ lệ tương ứng. Khi tắt tìm kiếm thô, vẫn giữ đường xử lý đường cơ sở, bao gồm khởi tạo ngược bằng zero.
- Tối ưu sau khi đo hiệu năng: bước giảm mẫu Gaussian chỉ tính các cột cần dùng khi giảm mẫu; tái sử dụng bộ đệm patch LK qua các mức kim tự tháp; dùng phép nội suy song tuyến tính không kiểm tra biên trong vòng lặp bên trong sau khi biên đã được xác thực; bỏ thao tác sao chép RGBA không cần thiết. Bán kính tìm kiếm thô mặc định 4 được chọn từ phép quét 4/6 trên các fixture kiểm tra; không mã hóa cứng vector đáp án.
- Kiểm thử hồi quy hiện có cho ghép sai với FB thấp, kết cấu checker lặp, chuyển động lớn và sát biên, dưới pixel, mất điểm/che khuất một phần, nhiều kích thước ảnh, hủy, ID ngữ nghĩa, tính bất biến, kết cấu yếu/aperture và tọa độ kim tự tháp kích thước lẻ. Trường hợp không đủ kết cấu hoặc không duy nhất phải chuyển sang lost; không kẹp tọa độ hoặc bịa điểm.

### Thử nghiệm quét một yếu tố tại (24,12)

Mỗi hàng chạy M1/M2 và giữ nguyên các tùy chọn khác; sai số được tính trên những ID mà phương pháp chấp nhận.

| Tham số | Giá trị | M1: độ bao phủ; trung bình/trung vị/tối đa px | M2: độ bao phủ; trung bình/trung vị/tối đa px |
|---|---:|---|---|
| Kích thước cửa sổ | 15 | 50/50; 0.00004576 / 0.00003889 / 0.00013011 | 50/50; 0.00004576 / 0.00003889 / 0.00013011 |
| Kích thước cửa sổ | 21 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Kích thước cửa sổ | 31 | 50/50; 0.00002660 / 0.00002292 / 0.00009789 | 50/50; 0.00002660 / 0.00002292 / 0.00009789 |
| maxLevel | 1 | 19/50; 24.35467 / 35.84288 / 52.77139 | 12/50; 14.12519 / 0.00006 / 46.59073 |
| maxLevel | 2 | 49/50; 0.95085 / 0.00002 / 46.59073 | 49/50; 0.95085 / 0.00002 / 46.59073 |
| maxLevel | 3 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Ngưỡng FB | 1 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Ngưỡng FB | 2 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Ngưỡng FB | 3 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |
| Ngưỡng FB | 5 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 | 50/50; 0.00003486 / 0.00003693 / 0.00010406 |

Trên fixture này, cần mức 3; mức 2 vẫn có một lần ghép sai lớn dù độ bao phủ là 49/50. Cửa sổ 31 giảm sai số nhưng chưa được đo độ trễ riêng nên không thay giá trị mặc định 21. Ngưỡng FB 1–5 không làm thay đổi kết quả, phù hợp với nhận định nguyên nhân không chỉ nằm ở ngưỡng FB. Đây là quan sát benchmark, không phải ngưỡng chính thức.

### So sánh trên tám phép biến đổi tổng hợp

| Phương pháp | Độ bao phủ trước | Độ bao phủ sau | Trước: trung bình / trung vị / tối đa px | Sau: trung bình / trung vị / tối đa px | Ghép sai >5 px: trước → sau |
|---|---:|---:|---|---|---:|
| M1 | 346/400 (86.5%) | 400/400 (100%) | 2.87812 / 0.000134 / 61.48520 | 0.00409 / 0.000054 / 0.05674 | 22 → 0 |
| M2 | 316/400 (79.0%) | 400/400 (100%) | 1.00580 / 0.000134 / 58.61705 | 0.00409 / 0.000054 / 0.05674 | 7 → 0 |

So sánh trên ID hợp lệ chung (M1: 346, M2: 316):

| Tập hỗ trợ chung | Trước: trung bình / trung vị / tối đa px | Sau: trung bình / trung vị / tối đa px |
|---|---|---|
| M1 | 2.87812 / 0.000134 / 61.48520 | 0.00472 / 0.000066 / 0.05674 |
| M2 | 1.00580 / 0.000134 / 58.61705 | 0.00517 / 0.000115 / 0.05674 |

Tại `(24,12)`, sau thay đổi M1 và M2 đều giữ 50/50; sai số trung bình/trung vị/tối đa là `0.00003486 / 0.00003693 / 0.00010406 px`, không còn lần ghép sai nào >5 px. Tại `(32,-16)`, sáu ID sát biên trước đây bị M2 từ chối vì cửa sổ gradient nguồn vượt biên ở mức 3; các ngưỡng FB 1/2/3/5 không làm thay đổi sáu điểm mất đó. Phương án dự phòng mức 2 với độ dịch chuyển/bán kính được đổi tỉ lệ chính xác giữ lại cả 50 ID trong fixture hiện tại. Điều này không chứng minh các chuyển động khác hoặc dữ liệu thực cũng sẽ thành công.

## Độ trễ và đo đạc hiệu năng

Độ trễ là thời gian đầu-cuối trên Node cho một cặp khung hình tổng hợp 512×384/50 điểm, chạy xen kẽ các phương pháp, gồm 2 lượt làm nóng và 30 phép đo mỗi ca. Bảng dưới là trung vị/p95 riêng của ca `(24,12)`:

| Phương pháp | Trước: trung vị / p95 ms | Sau: trung vị / p95 ms |
|---|---:|---:|
| M1 | 314.49 / 350.99 | 320.86 / 364.54 |
| M2 | 307.32 / 349.14 | 312.29 / 357.44 |

Trên tám ca, thống kê độ trễ là trung vị của tám trung vị theo ca và trung vị của tám p95 theo ca (mỗi ca có 30 mẫu), không phải phân vị gộp từ tất cả mẫu:

| Phương pháp | Trước: trung vị / p95 trung vị theo ca, ms | Sau: trung vị / p95 trung vị theo ca, ms |
|---|---:|---:|
| M1 | 288.16 / 345.65 | 293.80 / 350.66 |
| M2 | 287.24 / 347.46 | 298.40 / 351.98 |

Vì vậy, chưa có bằng chứng độ trễ được cải thiện: trung vị theo ca của M1 tăng khoảng 2.0%, M2 khoảng 3.9%; p95 trung vị theo ca của M1 tăng khoảng 1.4%, M2 khoảng 1.3%. Hồ sơ Node trước tối ưu cho thấy `estimateCoarseDisplacement` là đường xử lý nóng mới; hồ sơ cuối sau tối ưu trên toàn runner ghi nhận 8.89 s mẫu CPU ở bước tìm kiếm thô, 4.44 s ở LK (M2 gọi cùng hàm cho xuôi/ngược), 3.74 s ở kim tự tháp Gaussian, 2.15 s ở nội suy song tuyến tính và 0.63 s ở GC. Chuyển đổi RGBA mất khoảng 0.57 s; gradient được tính trực tiếp trong LK; FB không được đo riêng khỏi LK. Khoảng 59.64 s profiler ở trạng thái chờ gồm nhường lượt có phối hợp/bộ hẹn giờ, không phải công việc CPU. Hồ sơ cũ và hồ sơ cuối toàn runner không có cùng số lần gọi, vì vậy tổng mẫu này không dùng để so sánh tốc độ trực tiếp; phép so sánh độ trễ phía trên mới là cặp đo cùng dữ liệu/cấu hình/phần cứng. Không đếm riêng cấp phát; thời gian GC chỉ là chỉ báo, không phải lượng cấp phát.

Không tuyên bố Node là browser benchmark. Không gồm decode/capture/render, không đo CVAT và không chứng minh realtime.

## Kiểm thử, giới hạn và kết luận

Kết quả đường cơ sở trước kiểm tra tổng quát hóa: `npm run build` pass; `npm test` **106/106 pass**; `python -m unittest discover -s scripts -p "test_*.py"` **13/13 pass**; `node research/tracking/run-synthetic.mjs` hoàn tất đủ tám ca/30 lần đo; `git diff --check` pass. Kiểm tra scope `python scripts/check_scope.py --layout` pass.

Biên patch thô hiện là heuristic thực nghiệm, không phải độ tin cậy đã hiệu chuẩn. SSD patch có thể nhạy với biến dạng, thay đổi chiếu sáng, nhòe và che khuất; M2 từ chối an toàn kết cấu lặp nhưng M1 vẫn chỉ đưa ra đề xuất theo luồng xuôi. Fixture tịnh tiến không đại diện chuyển động phi cứng của khuôn mặt, thay đổi biểu cảm, visibility hoặc chất lượng nhãn. Chưa có NME/độ bao phủ trên dữ liệu đã duyệt, số điểm cần sửa/khung hình hoặc thời gian/chuỗi của người dùng. Không tinh chỉnh trên gold/held-out. Kết quả chưa đủ để gọi sản phẩm sẵn sàng hoặc nâng phương pháp thành ứng viên.

## Mốc kiểm tra 2026-12-02 — kiểm định tổng quát hóa, ablation và đa khung hình

### Đường cơ sở đã khóa và giao thức

- HEAD dùng làm đường cơ sở và cho các lượt chạy đã khóa: `af88c51116d26b7b8ea26bbe59631c4328484632`; branch `tracking/VF-046-optical-flow`. Worktree đã có thay đổi trước checkpoint; không reset/stash và không sửa `VilaFive-Extension/`. Không stage/commit/push.
- Windows x64, Node `v22.17.1`, TypeScript `5.7.3`, Python `3.11.9`, Intel Core i5-12500H. Giá trị mặc định LK: cửa sổ `21×21`, mức tối đa `3`, 30 vòng lặp, epsilon `0.01`, trị riêng tối thiểu `1e-5`, ngưỡng FB `2 px`; bán kính tìm kiếm thô `4`, biên tối thiểu `1e-5`; ngân sách scheduler có phối hợp `8 ms`.
- Đường cơ sở theo cặp hiện có: seed `42046`, 8 phép biến đổi tổng hợp, 2 lượt làm nóng + 30 lần đo/ca, 50 ID, ảnh `512×384`. Tệp `baseline-2026-12-02.json`; ở `(24,12)`, kết quả hiện tại giữ `50/50`, sai số trung bình/trung vị/tối đa là `0.00003486 / 0.00003693 / 0.00010406 px`, không có dự đoán sai `>5 px`.
- Cấu hình tổng quát hóa được đóng băng trước khi chạy: 35 điều kiện × 3 seed kết cấu (`73149`, `146117`, `230209`) × 8 biến thể = **840 lượt chạy phương pháp**. SHA-256 cấu hình `fec86cdd26d382ca7c5e7399e553b93a001ba7d8e1bc083a278747faffa5abaa`; mỗi điều kiện/seed dùng cùng đầu vào tổng hợp cho các phương pháp. Không tinh chỉnh dựa trên kết quả này.
- Bao gồm tịnh tiến nhiều hướng/độ lớn và dưới pixel; xoay, co giãn, affine, phi cứng cục bộ; nhòe/nhiễu/chiếu sáng/độ tương phản/phơi sáng/che khuất; kết cấu yếu/lặp, aperture; biên/ngoài khung, kích thước lẻ/chẵn/nhỏ và 512×384, 640×480, 1280×720; mất landmark một phần/toàn bộ, tọa độ trùng, đảo thứ tự ID ngữ nghĩa; mô phỏng tổng hợp lông mày/mắt/miệng. Mô phỏng này không phải khuôn mặt thật hoặc đánh giá biểu cảm.
- Chỉ tính sai số trên dự đoán có tọa độ; không đổi điểm mất thành sai số 0. Độ bao phủ = dự đoán/đủ điều kiện; điểm không quan sát được không thuộc mẫu đủ điều kiện. `>5 px` là chỉ số đại diện định vị sai lớn trong thí nghiệm, không phải bộ phân loại ngữ nghĩa hoặc ngưỡng sản phẩm. p95 dùng nearest-rank; mọi tọa độ và sai số tính bằng pixel ảnh gốc.

### Tổng quát hóa trên dữ liệu tổng hợp và phân tích lỗi

| Biến thể | Có dự đoán / đủ điều kiện | Độ bao phủ | Sai số trung bình / p95 / tối đa (px) | Sai số lớn >5 px |
|---|---:|---:|---:|---:|
| M0 copy | 4284/4284 | 100% | 8.618 / 23.324 / 180.000 | 1005 |
| M1 nguyên bản | 3345/4284 | 78.1% | 1.932 / 2.653 / 204.601 | 106 |
| M1 coarse | 3337/4284 | 77.9% | 2.428 / 2.925 / 226.862 | 126 |
| M1 coarse + pyramid fallback | 3637/4284 | 84.9% | 2.236 / 2.846 / 226.862 | 129 |
| M1 + FB | 3363/4284 | 78.5% | 0.176 / 0.394 / 184.640 | 8 |
| M2 hiện tại | 3400/4284 | 79.4% | 0.364 / 0.382 / 226.862 | 16 |

Mọi phương pháp đều có cùng tập hợp lệ gồm 3043 quan sát; M2 trên tập này có sai số trung bình/trung vị/p95/tối đa `0.185 / 0.0023 / 0.398 / 184.640 px`. Sai số tối đa lớn là kết quả thật và không bị loại khỏi thống kê. Có 3 điều kiện seed không hợp lệ bị từ chối, không tính là điểm đủ điều kiện.

| Nhóm | M2 dự đoán / đủ điều kiện (mất) | Độ bao phủ | Trung bình / trung vị / p95 / tối đa (px) | Sai số lớn >5 px | Dự đoán không hỗ trợ |
|---|---:|---:|---:|---:|---:|
| Chuyển động | 1350/1350 (0) | 100% | 0.075 / 0.019 / 0.294 / 0.807 | 0 | 0 |
| Chất lượng ảnh | 622/1182 (560) | 52.6% | 0.842 / 0.120 / 2.358 / 53.343 | 13 | 0 |
| Hình học/dữ liệu | 1191/1302 (111) | 91.5% | 0.494 / 0.0008 / 0.0028 / 226.862 | 3 | 3 |
| Mô phỏng mặt tổng hợp | 237/450 (213) | 52.7% | 0.102 / 0.0012 / 0.665 / 0.967 | 0 | 0 |

Số liệu theo từng điều kiện × seed × phương pháp và số đủ điều kiện/được dự đoán/bị mất, độ bao phủ, trung bình/trung vị/p95/tối đa, sai số lớn và số không hỗ trợ của từng nhóm được lưu trong `generalization-results-2026-12-02.json`; bảng trên không thay thế các phân tầng đó.

#### Phân tích 16 lần ghép sai của M2

Bảng dưới trình bày từng dự đoán M2 có sai số Euclid >5 px. Đây là thống kê tổng hợp, không phải ngưỡng độ tin cậy hoặc hướng dẫn. `FB` và `margin` là giá trị chẩn đoán; cả hai chiều đều đạt vì các dự đoán này chưa bị FB từ chối.

| Tình huống | Seed | ID ngữ nghĩa | GT (x,y) | Dự đoán (x,y) | Sai số px | FB px | Biên tìm kiếm thô | Số vòng lặp xuôi/ngược |
|---|---:|---:|---|---|---:|---:|---:|---|
| quality-brightness | 73149 | 2 | 199.429,124.000 | 203.799,131.083 | 8.323 | 1.490 | 0.004635 | [14,8,2,1] / [16,5,3,5] |
| quality-brightness | 146117 | 4 | 274.857,124.000 | 269.080,122.958 | 5.871 | 1.455 | 0.002799 | [18,4,3,5] / [12,3,3,4] |
| quality-brightness | 146117 | 36 | 274.857,214.667 | 275.134,209.446 | 5.228 | 1.871 | 0.003241 | [15,3,3,4] / [13,3,3,5] |
| quality-brightness | 230209 | 30 | 350.286,192.000 | 357.356,192.347 | 7.079 | 1.728 | 0.004683 | [15,3,3,2] / [9,3,3,5] |
| quality-contrast | 146117 | 48 | 124.000,260.000 | 118.875,260.196 | 5.128 | 1.717 | 0.002759 | [30,3,3,2] / [11,4,4,10] |
| quality-contrast | 230209 | 15 | 388.000,146.667 | 385.602,142.068 | 5.186 | 0.130 | 0.002904 | [30,5,3,2] / [17,6,7,10] |
| quality-exposure | 73149 | 25 | 161.714,192.000 | 164.065,200.712 | 9.023 | 0.482 | 0.004296 | [20,5,6,5] / [26,5,4,4] |
| quality-partial-occlusion | 73149 | 45 | 312.571,237.333 | 351.571,260.424 | 45.323 | 0.376 | 0.006227 | [6,11,5,8] / [8,7,7,12] |
| quality-partial-occlusion | 73149 | 46 | 350.286,237.333 | 389.011,253.983 | 42.153 | 0.533 | 0.001438 | [24,8,5,11] / [23,8,5,5] |
| quality-partial-occlusion | 146117 | 46 | 350.286,237.333 | 392.824,254.342 | 45.813 | 0.989 | 0.001062 | [14,25,12,7] / [10,9,13,8] |
| quality-partial-occlusion | 230209 | 9 | 161.714,146.667 | 124.654,125.507 | 42.675 | 1.540 | 0.001175 | [11,9,7,13] / [21,10,7,5] |
| quality-partial-occlusion | 230209 | 17 | 161.714,169.333 | 121.481,157.344 | 41.982 | 0.664 | 0.001328 | [14,17,9,13] / [12,24,7,13] |
| quality-partial-occlusion | 230209 | 46 | 350.286,237.333 | 370.118,286.853 | 53.343 | 0.229 | 0.001949 | [11,4,5,11] / [15,12,7,15] |
| geometry-leaves-frame | 73149 | 20 | 454.857,169.333 | 272.016,143.620 | 184.640 | 1.596 | 0.000118 | [15,11,16,12] / [16,21,21,15] |
| geometry-leaves-frame | 146117 | 45 | 492.571,237.333 | 273.086,294.714 | 226.862 | 1.650 | 0.000651 | [13,7,5,12] / [11,6,7,0] |
| geometry-leaves-frame | 230209 | 21 | 492.571,169.333 | 324.287,219.335 | 175.556 | 0.892 | 0.000815 | [24,10,5,6] / [22,14,11,11] |

**Sai số tối đa `226.862 px` — seed 146117, ID ngữ nghĩa 45.** Ground truth gần cạnh phải `(492.571,237.333)`; dự đoán lệch sang `(273.086,294.714)`, tức chưa ra ngoài khung hình đích nhưng nằm gần biên. Cả luồng xuôi và ngược đều đạt FB (`1.650 px`), biên tìm kiếm thô rất nhỏ (`0.000651`) và LK thực hiện 61 vòng lặp xuôi/ngược. Fixture ủng hộ nguyên nhân là ghép tương ứng sai ở giai đoạn tìm kiếm thô/kim tự tháp trong kết cấu ngẫu nhiên và vùng biên, không phải lỗi ground truth hoặc chỉ số. Tính nhất quán theo vòng thấp vẫn có thể đạt trong LK hai bước vì cả hai quỹ đạo hội tụ về cùng một đặc trưng sai. Không sửa tọa độ/visibility để che lỗi; với cấu hình hiện tại chưa đủ bằng chứng để thay ngưỡng FB hoặc coi biên tìm kiếm thô này là độ tin cậy.

Nhóm 7 lần ghép sai ở điều kiện sáng/độ tương phản/phơi sáng có sai số đuôi nhỏ 5.128–9.023 px. Chúng đạt FB 0.130–1.871 px; giả thuyết chính là giả định độ sáng không đổi cùng độ tương phản giảm khiến LK chọn cực tiểu cục bộ, trong khi chu kỳ ngược vẫn khớp. Nhóm 6 ca che khuất một phần có sai số đuôi 41.982–53.343 px; patch bị che khiến vùng tương ứng đích không còn quan sát được, trong khi FB 0.229–1.540 px vẫn đạt. Ba trường hợp `leaves-frame` có sai số đuôi 175.556–226.862 px và biên tìm kiếm thô rất thấp; đây là ghép sai gần biên mà tính nhất quán chu kỳ không phát hiện.

Diễn giải kết quả: khởi tạo tìm kiếm thô loại bỏ 19 sai số lớn của M1 trong nhóm chuyển động và đạt 1350/1350, nhưng không thắng trên toàn bộ tập; nhóm chất lượng ảnh vẫn có 92 sai số lớn với M1 tìm kiếm thô. Phương án dự phòng kim tự tháp tăng độ bao phủ tổng từ 77.9% lên 84.9% (thêm 300 điểm), nhưng không giảm tổng số sai số lớn; trong nhóm hình học/dữ liệu vẫn có một số dự đoán lệch xa. Kiểm tra xuôi–ngược làm số sai số lớn giảm mạnh từ 106 xuống 8, đổi lại độ bao phủ chỉ còn 78.5%; đây là sự đánh đổi giữa từ chối đề xuất và độ bao phủ, không phải cải thiện mọi trường hợp. Với kết cấu lặp, M2 từ chối cả 50/50 điểm bằng `ambiguous-coarse-match`; ablation tắt từ chối độ mơ hồ cũng làm mất 50/50 điểm do `low-texture-or-singular-gradient`. Vì vậy, không thấy chênh lệch tổng độ chính xác trên ma trận này, nhưng lý do từ chối an toàn thay đổi rõ rệt.

Khởi tạo ngược được kiểm tra độc lập trong các đối chứng nghiên cứu; ở ca che khuất một phần, biến thể bật khởi tạo giữ 15/44 điểm thay vì 13/44 của `M1+FB`, nhưng có 2 sai số lớn (tối đa `45.32 px`) so với 0; M2 tổng thể giữ 3400/4284 điểm nhưng sai số tối đa là `226.86 px`. Không đủ căn cứ để nâng lựa chọn này. Ca hình học `leaves-frame` có 1 định vị sai lớn ở mỗi seed kết cấu của M2 (tối đa `184.64–226.86 px`) dù nhiều điểm đúng bị mất; phải xem đó là lỗi, không che bằng trung bình thấp hoặc độ bao phủ. Vùng ít kết cấu/aperture và kết cấu lặp có trường hợp không quan sát được; từ chối đề xuất hợp lệ hơn ép tăng độ bao phủ. Mô phỏng tổng hợp chỉ đạt 237/450; 23 điểm bị mất, chủ yếu do gradient/kết cấu không đủ.

### Ablation — kết luận theo từng thành phần

- **M0 sao chép:** giữ 100% dự đoán nhưng có 1005 sai số lớn trên tập tổng hợp held-out; minh họa vì sao chỉ số độ bao phủ là chưa đủ.
- **M1 → khởi tạo tìm kiếm thô:** cải thiện rõ khi chuyển động lớn (0 sai số lớn trong nhóm chuyển động so với 19 của M1), nhưng độ bao phủ toàn cục là 77.9% và có 126 sai số lớn; đây không phải cải thiện phổ quát.
- **Tìm kiếm thô → dự phòng kim tự tháp:** độ bao phủ toàn cục tăng 7.0 điểm phần trăm; giữ nguyên 129 sai số lớn. Phương án dự phòng hữu ích để khôi phục đề xuất ở mức kim tự tháp phù hợp, nhưng không chứng minh match là đúng.
- **Xuôi–ngược:** biến thể `M1+FB` có 8 sai số lớn và độ bao phủ 78.5%. Tổ hợp M2 hiện tại có 16 sai số lớn và độ bao phủ 79.4%. Không kết luận cấu hình nào thắng tuyệt đối; vẫn còn phần đuôi ghép sai.
- **Từ chối độ mơ hồ:** bật/tắt không làm thay đổi kết quả tổng hợp trên tập này; ca kết cấu lặp cho thấy lý do lỗi chuyển từ singular-gradient thành từ chối độ mơ hồ tường minh, không biến điểm mất thành dự đoán.
- **Khởi tạo ngược:** tác động tùy ca, nhưng đánh đổi ở ca che khuất trong fixture này không thuận lợi; chưa đủ bằng chứng để đổi giá trị mặc định.

Các đối chứng nghiên cứu chỉ thêm cờ ablation cho phương án dự phòng, từ chối độ mơ hồ và khởi tạo ngược; tracker mặc định vẫn giữ nguyên hành vi. Fixture xác minh các công tắc thực sự làm thay đổi đường thực thi, không chỉ đổi tên phương pháp.

### Đa khung hình và sai lệch

Kết quả đa khung hình trong `multiframe-results-2026-12-02.json` là snapshot lịch sử của runner/cấu hình cũ, được giữ nguyên không sửa. Snapshot đó dùng fixture và cách biểu diễn lineage cũ; không dùng làm bằng chứng cho runner BP1 hiện tại.

Runner đa khung hình hiện tại nạp `multiframe-config-bp1-v2.json`, tái sử dụng các thành phần ảnh/LK nhưng không đổi trạng thái draft thành `seed`. Seed gốc đã duyệt được giữ riêng; mỗi draft khung hình giữ frame key, ID ngữ nghĩa, trạng thái `proposed`/`lost`, tọa độ hoặc `null`, key của draft nguồn, chỉ số khung nguồn và image ID. Reader phải cung cấp các khung liên tiếp, kích thước gốc, RGBA, chỉ số nguồn và image ID duy nhất. Runner không nhận ground truth đích; evaluator chỉ đọc fixture đích sau khi tracking kết thúc. PairwiseTracker và validator nghiêm ngặt không thay đổi.

Lượt chạy BP1 đã kiểm tra đầu ra: 2 seed ngẫu nhiên × 4 chuỗi × 20 khung đích × 50 ID = 160 bước chuyển/phương pháp, 8.000 vị trí/phương pháp và tổng cộng 24.000 vị trí. SHA-256 cấu hình `9a0f6d8a95e62031b14fd08205520162bdfeb0062f726c14b5c6295711d10e74`; SHA-256 phần triển khai `a3b8699e5ddf8aa164ff200664fa0198086c1a472d7e6ce9692be8f2535e56da`.

| Phương pháp | Dự đoán | Mất điểm | Độ bao phủ tổng hợp | Sai số trên dự đoán | >5 px | Thời gian trung bình/khung hình |
|---|---:|---:|---:|---|---:|---:|
| M0-copy | 8.000/8.000 | 0 | 100% | mean 5,847; p95 21,836; max 27,295 px | 3.016 | 0,030 ms |
| M1-open-loop | 4.480/8.000 | 3.520 | 56% | mean 0,157; p95 0,781; max 1,708 px | 0 | 68,248 ms |
| M2-open-loop | 4.480/8.000 | 3.520 | 56% | mean 0,157; p95 0,781; max 1,708 px | 0 | 86,616 ms |

M1/M2 giống nhau về dự đoán/điểm mất/sai số trên fixture này; FB làm tăng độ trễ nhưng không đổi kết quả đo. Thời gian lấy từ lượt chạy đầy đủ mới nhất; runtime dao động theo tải máy. Ngưỡng `>5 px` chỉ là thống kê tổng hợp, không phải tiêu chí nghiệm thu chính thức. Runtime tính từ Node trên máy hiện tại, gồm xử lý pixel/kim tự tháp của khung đích và tracking, không gồm tạo fixture/evaluator/trình duyệt/CVAT. Đây không phải NME, benchmark DMD, độ bao phủ gold chính thức hoặc căn cứ nâng phương pháp thành ứng viên. Độ bao phủ thấp và giới hạn ghép sai vẫn được báo cáo; không che giấu điểm mất.

#### Phân tích fixture BP1 và lineage

Thí nghiệm đối chứng `run-bp1-fixture-control.mjs` giữ seed ngẫu nhiên, bốn quỹ đạo, cấu hình LK và runner không đổi; chỉ hoán đổi riêng cách bố trí điểm (mô phỏng mặt VF50 hoặc lưới cũ) và kết cấu (mô phỏng mặt hoặc ngẫu nhiên). Mỗi ô gồm 8 cặp khung hình đầu (4 chuỗi × 2 seed), 400 vị trí điểm/phương pháp. Ở cặp BP1, 22 ID bị mất ngay tại khung 1 với `low-texture-or-singular-gradient`: `0,1,3,6,8,9,11,12,14,15,21,25,26,27,30,31,32,34,35,36,37,41`. M1 và M2 khớp nhau vì các điểm này bị loại trước bước FB; ở các khung sau chúng tiếp tục ở trạng thái `source-point-lost`. Trong lượt chạy đa khung hình đầy đủ, đây là 22/50 điểm đầu tiên của mỗi chuỗi/seed, tạo thành 3.520 điểm mất / 8.000 vị trí (44%) và 4.480 dự đoán (56%). Không có điểm mới mất trên quỹ đạo đã chạy; đây là độ bao phủ của mô phỏng tổng hợp, không phải dữ liệu DMD.

| Cách bố trí landmark | Kết cấu | Dự đoán M1/M2 ở cặp đầu | Độ bao phủ |
|---|---|---:|---:|
| Mô phỏng mặt VF50 | Mô phỏng mặt | 224/400 | 56% |
| Mô phỏng mặt VF50 | Ngẫu nhiên | 400/400 | 100% |
| Lưới cũ | Mô phỏng mặt | 48/400 | 12% |
| Lưới cũ | Ngẫu nhiên | 400/400 | 100% |

Kết cấu ngẫu nhiên là đối chứng dễ và không đại diện cho ảnh khuôn mặt; kết quả không phải lý do để thay fixture hoặc tinh chỉnh ngưỡng. Phân tích cho thấy kết cấu/gradient tổng hợp là yếu tố chính; cách bố trí điểm cũng ảnh hưởng khi điểm nằm trên vùng phẳng. Tất cả cặp đầu tiên (8 cặp chuỗi/seed × M1/M2) được so sánh trực tiếp với runtime PairwiseTracker: vị trí, ID ngữ nghĩa, trạng thái, visibility và chẩn đoán khớp chính xác. Vì mất điểm xảy ra ngay ở cặp đầu từ seed đã duyệt, lineage của draft trung gian không thể là nguyên nhân của mức 56%; không có ablation nào biến draft thành seed đã duyệt. Tính tương đương này chỉ được xác nhận cho bước chuyển theo cặp; không tuyên bố API runtime hiện hỗ trợ nối draft qua nhiều khung hình.

### Benchmark trên trình duyệt

Chạy trang `browser-benchmark.html` trong trình duyệt tích hợp (Electron 43.8.10/Chrome 150), chỉ với RGBA tổng hợp; 2 lượt làm nóng + 8 lần đo/phương pháp/ca, 50 điểm mỗi cặp (44 ở ca che khuất), trung vị số học thông thường và p95 nearest-rank. Với 8 mẫu, p95 bằng giá trị tối đa. Không gồm giải mã, dựng hình, CVAT hoặc DMD.

| Ca | M1: trung vị / p95 (ms) | M2: trung vị / p95 (ms) |
|---|---:|---:|
| Tịnh tiến 512×384 | 237.05 / 251.5 | 290.65 / 301.5 |
| Che khuất một phần 512×384 | 339.95 / 364.3 | 393.90 / 404.7 |
| 1280×720 | 814.80 / 844.3 | 873.15 / 1607.8 |

Trung vị M0 thấp hơn độ phân giải của bộ hẹn giờ (`0 ms`, p95 tối đa `0.1 ms`). Thiết bị báo 16 lõi logic/16 GB, viewport `1084×593`; đây là thông tin môi trường do trình duyệt báo cáo, không phải benchmark phần cứng độc lập. Một lượt đo khi tab chạy nền ghi M2 `598399.2 ms` và bị loại khỏi thống kê; lượt chạy nền trước hoàn tất được trình bày trong bảng. Điều này cho thấy scheduler/trình duyệt có thể làm nhiễu độ trễ; với 8 mẫu, p95 nhạy với một ngoại lệ. Lượt chạy thô đạt và quan sát bị loại được lưu trong `browser-results-2026-12-02.json`. Server chỉ bind loopback và chỉ cho phép truy cập các tệp nghiên cứu cùng qc-core đã biên dịch trong allowlist.

Đo lại ở chế độ tiền cảnh ngày 2026-12-03 bằng cách tải lại trang benchmark sau `npm test` (build TypeScript trong cùng worktree), giữ nguyên seed/cấu hình, với 2 lượt làm nóng và 8 lần đo xen kẽ. JSON thô và SHA-256 của các đầu vào được lưu trong [browser-results-2026-12-03.json](./browser-results-2026-12-03.json); đây là lần đo trình duyệt mới nhất, không gộp với bảng lịch sử ngày 2026-12-02 ở trên.

| Ca | M1: trung vị / p95 (ms) | M2: trung vị / p95 (ms) |
|---|---:|---:|
| Tịnh tiến 512×384 | 239,45 / 261,70 | 296,50 / 321,00 |
| Che khuất một phần 512×384 | 336,20 / 340,80 | 398,85 / 412,50 |
| 1280×720 | 1.555,60 / 1.846,70 | 1.718,85 / 2.230,80 |

Ở 1280×720, trung vị khoảng 1,56 s (M1) và 1,72 s (M2), không đạt thời gian thực. Với 8 mẫu, p95 nearest-rank bằng giá trị tối đa. M0 thấp hơn độ phân giải bộ hẹn giờ. Đây vẫn là tracking cục bộ trên trình duyệt với RGBA tổng hợp; không đo giải mã, dựng hình, CVAT, dữ liệu DMD hoặc cache tái sử dụng kim tự tháp của StepTracker.

### Mốc kiểm tra tổng hợp 2026-12-03 — đo lại, ablation và cache kim tự tháp

Runner 120 khung hình khóa seed `46046`, 256×192, stride 1, 119 bước chuyển, 50 ID/bước, cửa sổ 15, mức kim tự tháp tối đa 2, 30 vòng lặp, FB 2 px và `coarseSearchEnabled=false`. M0/M1/M2 nhận cùng RGBA ở từng khung hình; SHA-256 pixel được so giữa các phương pháp. Bộ chấm tổng hợp chỉ đọc ground truth sau khi tracking hoàn tất. Tổng số vị trí và số đủ điều kiện đều là 5.950; không có đề xuất cho điểm không quan sát được. Đối chứng lịch sử được tái lập chính xác:

| Phương pháp | Đúng ≤5 px / đủ điều kiện | Được đề xuất / mất | Sai >5 px | p95 / sai số tối đa trên đề xuất (px) | Trung vị / p95 mỗi bước (ms) |
|---|---:|---:|---:|---:|---:|
| M0 | 1.100/5.950 (18,49%) | 5.950 / 0 | 4.850 | 25,491 / 26,609 | 0,05 / 0,12 |
| M1 | 3.576/5.950 (60,10%) | 3.576 / 2.374 | 0 | 0,221 / 0,421 | 17,97 / 20,46 |
| M2 | 3.573/5.950 (60,05%) | 3.573 / 2.377 | 0 | 0,220 / 0,367 | 26,93 / 40,47 |
| M1, bật tùy chọn tái sử dụng kim tự tháp | 3.576/5.950 (60,10%) | 3.576 / 2.374 | 0 | 0,221 / 0,421 | 12,57 / 15,40 |
| M2, bật tùy chọn tái sử dụng kim tự tháp | 3.573/5.950 (60,05%) | 3.573 / 2.377 | 0 | 0,220 / 0,367 | 23,39 / 33,83 |

Độ bao phủ theo khung hình được giữ nguyên trong JSON: M0 100%; M1/M2 từ 58% đến 64%. Các biến thể cache cho kết quả dự đoán/trạng thái/sai số giống hệt phương pháp gốc. Trong 119 bước, mỗi phương pháp dùng cache có 118 hit, 120 miss và tốn tổng cộng khoảng 94–103 ms cho SHA-256. Một lượt chạy tuần tự chỉ giữ tối đa một khung RGBA trong bộ nhớ đệm reader (196.608 byte), nhưng giá trị đỉnh lấy mẫu của `process.memoryUsage().arrayBuffers` dao động mạnh giữa phương pháp/lượt chạy; chưa có đủ bằng chứng để tuyên bố giảm working set hoặc RSS. Độ trễ 120 khung hình chỉ từ một lượt chạy, không phải ước lượng thống kê độc lập.

Hồ sơ độ phân giải cao theo cặp dùng cùng máy/bản build và fixture 1280×720, ba khung hình, hai lượt làm nóng + sáu lần đo xen kẽ tắt/bật cache, seed theo `validation-config.json`. Kết quả chuỗi StepTracker:

| Phương pháp | Trung vị / p95 toàn chuỗi: tắt → bật (ms) | Trung vị / p95 một bước: tắt → bật (ms) | Trung vị hash mỗi chuỗi | Cache hit / miss |
|---|---:|---:|---:|---:|
| M1 | 893,93 / 941,30 → 743,10 / 758,66 | 445,16 / 469,99 → 360,95 / 483,80 | 11,33 ms | 1 / 3 |
| M2 | 975,47 / 1.021,87 → 856,62 / 963,45 | 482,70 / 542,98 → 427,17 / 641,25 | 11,36 ms | 1 / 3 |

#### Bản sửa hồ sơ cache theo cặp 2026-12-06

Lượt chạy lại mới chỉ dùng dữ liệu tổng hợp tại mã nguồn `2810976`, fixture 1280×720, ba khung hình/hai bước tracking, seed `73149`, hai lượt làm nóng và sáu chuỗi đo cho mỗi chế độ cache, luân phiên thứ tự chế độ. Đầu ra tương đương chính xác về vị trí/trạng thái/visibility landmark. Trung vị thời gian thực mỗi chuỗi (tắt → bật) là M1 `1485,63 → 1087,80 ms` và M2 `1442,74 → 1186,58 ms`; p95 mỗi chuỗi là M1 `1788,22 → 1191,90 ms` và M2 `1883,78 → 1282,37 ms`. Mỗi chuỗi bật cache có trung vị 1 hit/3 miss và chi phí hash nội dung SHA-256 `12,63 ms` (M1) / `13,35 ms` (M2). Đây là một lượt chạy tổng hợp trên một máy với sáu chuỗi đo; kết quả không xác lập hiệu năng DMD hoặc mức tiết kiệm bộ nhớ đáng tin cậy, vì vậy tái sử dụng kim tự tháp vẫn là tùy chọn. Báo cáo đầy đủ: [node-profile-cache-p1-final-2026-12-06.json](./node-profile-cache-p1-final-2026-12-06.json), SHA-256 `28612b4cb6e52789b7500d253181efd063b54cdebfe359802f010849682ad4eb`; SHA-256 mã nguồn triển khai `414ac43a2f23d589a6ad80fe36bf01be79f0e6b6e3e5876121914f4e8aafb60f`.

Trong hồ sơ 2026-12-03, trung vị chuỗi giảm nhưng p95 của một bước tăng (đặc biệt M2); M1 ở lượt 120 khung hình và ArrayBuffers cũng dao động. Vì vậy, tái sử dụng chỉ là tùy chọn của `StepTracker`, mặc định tắt và không áp dụng cho `PairwiseTracker`. Cache gắn với tracker/cấu hình bất biến; để đạt hit cần khớp chuỗi/khung hình/revision/kích thước và SHA-256 nội dung RGBA. Hash cấu hình phân biệt bật/tắt tái sử dụng. Kiểm thử bao phủ thay đổi chuỗi/revision, sửa byte trong cùng bộ đệm, hủy trước/trong lúc tính hash và so sánh tương đương đầu ra.

Đo riêng các thành phần Node của PairwiseTracker 1280×720 (hai ảnh đầu vào, sáu lượt, trung vị/p95):

| Giai đoạn | M1 (ms) | M2 (ms) |
|---|---:|---:|
| RGBA → thang xám | 174,9 / 197,4 | 169,6 / 191,9 |
| Kim tự tháp Gaussian | 190,5 / 206,4 | 190,3 / 204,2 |
| Tìm kiếm thô | 28,0 / 29,0 | 28,7 / 29,2 |
| LK xuôi | 29,2 / 29,8 | 29,8 / 30,7 |
| LK ngược | — | 25,7 / 26,8 |
| So sánh xuôi/ngược | — | 0,028 / 0,035 |
| Toàn bước đo trực tiếp | 468,6 / 506,5 | 491,2 / 528,5 |

Trong hai bước StepTracker, trung vị scheduler là 12 lần nhường / 70,38 ms chờ (M1 tắt cache) và 12 / 69,18 ms (bật cache); M2 lần lượt là 18 / 106,96 ms và 19 / 115,02 ms. Hủy M2 sau khi bắt đầu có trung vị/p95 thời gian từ lúc hủy đến khi không còn khả dụng là 4,16/6,40 ms ở PairwiseTracker và 1,56/4,20 ms ở StepTracker bật cache, mỗi phép đo có 5 mẫu; không xem hai đường chạy là phép so sánh trực tiếp. Hồ sơ ArrayBuffers không ép GC và không đo working set còn giữ lại. Kết quả trình duyệt ở bảng phía trên là benchmark PairwiseTracker riêng; không đo cache StepTracker. Không gộp độ trễ Node và trình duyệt.

#### Chẩn đoán chất lượng và quyết định ablation

- **M2 `leaves-frame` (ra khỏi khung hình), seed `146117`, ID45:** fixture chuẩn, 38 điểm đủ điều kiện. M2 hiện tại đề xuất 1 điểm, đúng 0, sai >5 px 1; ID45 ở `(273,086; 294,714)` so với nhãn chuẩn `(492,571; 237,333)`, sai số `226,862 px`, FB `1,650 px`. Ghép thô ở mức 3: dịch chuyển tốt nhất `(-4,4)`, điểm số `0,007123`; ứng viên thứ hai `(-3,2)`, điểm số `0,007773`, biên `0,000651`. Chỉ tắt khởi tạo ngược khiến ID45 thành `lost/not-converged`, đồng thời tổng đề xuất giảm từ 1 xuống 0; số điểm đúng vẫn là 0/38 ở cả hai cấu hình. Biến thể loại một trường hợp ghép sai nhưng không tăng số điểm đúng/đủ điều kiện và làm giảm độ bao phủ, vì vậy giữ mặc định.
- **Chuẩn hóa patch sáng/tương phản:** cấu hình dev được khóa trước, 9 ca × 2 seed `330146/630146` (18 cặp); không chạy seed held-out `990146/1260146`. Đường cơ sở và ứng viên đều đúng 300/778 điểm, có 310 đề xuất, 468 điểm mất, 10 sai số lớn; sai số ở các điểm chung không đổi. Trung vị thời gian xử lý một cặp `295,8→302,3 ms` (+2,2% trong lượt chạy này), không cải thiện chất lượng; không nâng thành ứng viên.
- **Cửa sổ LK 21→31:** tập dev được khóa trước, 8 ca × 2 seed `430146/730146`; không chạy held-out `990147/1260147`. Tổng điểm đúng giảm `362/602→224/602`, điểm mất tăng `240→378`, sai số lớn giữ ở 0. Ở cặp đầu, mỗi seed giảm từ `27/50→18/50`; 16 điểm chung tăng sai số trung bình từ `0,0330→0,0512 px` và `0,0335→0,0511 px`. Nhòe Gaussian/nhòe chuyển động làm mất thêm 20 điểm mỗi ca (50 đề xuất → 30) dù sai số chung giảm; nhắm mắt làm số điểm giảm `27→16` và sai số trung bình chung tăng khoảng `0,0835→0,1518 px`; mở miệng làm số điểm giảm `27→18` và sai số tăng khoảng `0,0319→0,0387 px`. Kết cấu lặp làm mất cả 50 điểm ở cả hai cửa sổ; ca ít kết cấu có 0 điểm đủ điều kiện quan sát được. Không nới ngưỡng gradient.

ID ngữ nghĩa mất ở cặp đầu và lý do mất đầu tiên, cùng kết quả trên cả hai seed:

| Cửa sổ | Vùng / semantic ID mất | Lý do đầu tiên |
|---|---|---|
| 21 | Lông mày trái `0,1,3`; lông mày phải `6,8,9`; mũi `11,12`; mắt trái `14,15,21`; mắt phải `25,26,27`; môi ngoài `30,31,32,34,35,36,37,41` | `low-texture-or-singular-gradient` (22 điểm; level 0/1) |
| 21 | Môi ngoài `39` | `source-window-out-of-bounds` (level 3) |
| 31 | Lông mày `0,1,3,6,8,9`; mũi `11,12`; mắt `14,21,26,27` | `low-texture-or-singular-gradient` (12 điểm; level 0/1) |
| 31 | Mũi `13`; môi ngoài `30,31,32,34,35,36,37,38,39,40,41`; môi trong `42–49` | `source-window-out-of-bounds` (20 điểm; level 3) |

Điểm `low-texture-or-singular-gradient` bị loại trước LK convergence và FB; cửa sổ 31 làm patch chạm biên ở level thô và tăng loss, không khắc phục được gradient phẳng. Kết quả ủng hộ giữ cửa sổ 21 và ngưỡng texture hiện hành; không kết luận có thể khôi phục điểm thật từ synthetic proxy.

Báo cáo thô và cấu hình đã khóa (chỉ dữ liệu tổng hợp): [đầu ra 120 khung hình](https://github.com/VilaFive/N1-02C-Landmark-Propagation/blob/8ada44314f31e526e62bfd79ae0494307d2310a7/research/tracking/steptracker-120-pyramid-reuse-with-scheduler-2026-12-03.json), [hồ sơ Node](./node-profile-cache-with-scheduler-2026-12-03.json), [chẩn đoán leaves-frame](./leaves-frame-diagnostic-current-2026-12-03.json), [ablation chuẩn hóa patch](./normalized-patch-dev-current-2026-12-03.json), [ablation cửa sổ](./window-dev-current-2026-12-03.json). Các báo cáo kèm hash mã nguồn/cấu hình; script từ chối ghi đè tệp đầu ra đã tồn tại.

### Tái lập, artifact và giới hạn

Đầu ra thô lịch sử: `baseline-2026-12-02.json`, `generalization-results-2026-12-02.json`, `multiframe-results-2026-12-02.json` và `browser-results-2026-12-02.json`. Không ghi lại các tệp này; hash cấu hình và seed của snapshot vẫn gắn với giao thức tại thời điểm đo. Các lượt chạy mới ghi phiên bản/hash vào stdout. Chỉ lưu dữ liệu tổng hợp.

Batch cục bộ `04_tracking` không có tại đường dẫn được cung cấp trong lần chạy này; vì vậy không thể kiểm tra README/mapping/checksum, số lượng/thứ tự ảnh, guideline/phiên bản, seed đã duyệt hoặc thư mục đầu ra. Không đọc ảnh thực, không chạy dự đoán DMD, không tạo snapshot/checksum DMD và không tuyên bố NME, số lần sửa/khung hình, thời gian/chuỗi hoặc chất lượng so với nhãn do người tạo. Kết quả tổng hợp cũng chưa đủ để nâng phương pháp thành ứng viên hoặc gọi tracker là sẵn sàng cho sản phẩm.

### Xác minh lịch sử (snapshot trước BP1)

- `npm test` — PASS, build TypeScript và 108/108 kiểm thử tại checkpoint trước đó.
- `python -m unittest discover -s scripts -p "test_*.py"` — PASS, 13/13.
- `python scripts/check_scope.py --layout` — PASS (`Layout OK: Git index`); không stage tệp để buộc checker nhận artifact chưa được theo dõi.
- `git diff --check` — PASS trên diff được Git theo dõi; artifact JSON đã phân tích lại thành công sau khi chuẩn hóa UTF-8.
- `run-generalization.mjs` — hoàn tất 840 lượt chạy phương pháp; `run-multiframe.mjs` — hoàn tất 480 lượt chạy phương pháp theo cặp; trang trình duyệt — lượt chạy tiền cảnh hoàn tất 3 ca. Toàn bộ bằng chứng là dữ liệu tổng hợp.

### Xác minh cập nhật BP1/lineage

- `npm run build` — PASS.
- `npm test` — PASS, build TypeScript và 113/113 tests.
- `python -m unittest discover -s scripts -p "test_*.py"` — PASS, 13/13.
- `node --test packages/qc-core/tests/tracking/tracker.test.mjs` — PASS, 29/29; gồm BP1 semantic layout, draft lineage, runtime parity, lost/null, frame order và validator nghiêm ngặt.
- `node research/tracking/run-synthetic.mjs` — PASS; 8 tình huống tổng hợp, JSON đầu ra phân tích được.
- `node research/tracking/run-generalization.mjs` — PASS; 35 ca × 3 seed × 8 phương pháp = 840 lượt chạy, fixture `vf50-bp1-synthetic-v2`.
- `node research/tracking/run-multiframe.mjs` — PASS; 24 dòng chuỗi/phương pháp, 24.000 vị trí đã kiểm tra ID/trạng thái/tọa độ/lineage khung hình; M1/M2: 4.480 dự đoán, 3.520 điểm mất mỗi phương pháp.
- `node research/tracking/run-bp1-fixture-control.mjs` — PASS; 4 ô factorial, 8 cặp/phương pháp/ô và tính tương đương runtime-nghiên cứu chính xác ở cặp đầu.
- `git diff --check` — PASS.
- Kiểm tra allowlist `.github/scope.json` — PASS cho 9 đường dẫn dự kiến thuộc scope tracking.
- `python scripts/check_scope.py --layout` — PASS cho Git index hiện tại; chưa staging nên checker chưa bao phủ các sửa đổi chưa commit.
- Không tạo PR/commit/push/merge; `VilaFive-Extension/` giữ nguyên và không được đưa vào danh sách stage.
