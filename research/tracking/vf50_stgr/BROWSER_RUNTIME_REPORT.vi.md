# Runtime và export

Custom JSON export **VERIFIED**, parity selected model max abs 5.46e-06 trên tensor8-frame; all10 architecture parity gồm padding đã test. Benchmark bổ sung tensor32-frame: max abs 5.68e-06, Node p50/p95 **30.22/34.69 ms**, cold 46.36ms. Chỉ neural inference, không gồm feature extraction/M2. 120/360 calls là lặp cửa sổ cố định để stress, không phải benchmark end-to-end video120 frame.

Tối ưu JavaScript sau model freeze chỉ thay dot-product reduce bằng vòng lặp, không đổi weights/threshold/output. Paired A/B30 cặp cùng process, thứ tự xen kẽ: reference p50 78.03ms, optimized 31.82ms, speedup 2.45x; max output difference 0. Parity10 architecture được chạy lại sau tối ưu. Không mở lại locked evaluation.

PyTorch CPU2-thread trên input24-frame: p50/p95 **1.99/2.49 ms**; process peak working set sau stress 486.82MiB gồm framework. Node peak RSS 130.45MiB. Heap snapshots có GC noise, chưa là bằng chứng không leak. CUDA peak allocated trong các main run: 138.41MiB; không suy latency GPU thành browser.

Matrix FLOPs theo kiến trúc/window32: 21196800; chỉ multiply/add của matrix operations, không full FLOPs/activation/feature cost. Asset text 245391bytes. Chưa quantize; FP32 tiny weights đủ cho spike, chưa chứng minh target latency sản phẩm.

**Browser measurement BLOCKED:** CUA không có Edge, `listBrowsers()` trả `[]`. Demo đã tạo nhưng chưa verify UI/browser CPU thực. Node không được coi là browser evidence. ONNX/ONNX Runtime/WebGPU/WASM: chưa cài hoặc duyệt dependency, không claim export ONNX. Không sửa extension/CSP/packaging. [Demo source](demo/index.html) cần generated assets local theo REPRODUCIBILITY.
