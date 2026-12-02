# VF-060 — bản xem thử mô phỏng (chỉ phát triển)

Tất cả ở đây là MOCK: khung tổng hợp + `controls` giả (không phải tracker, không truy cập CVAT, không dùng ảnh DMD).

```
npm run build
node research/lead-ui/serve.mjs     # http://127.0.0.1:8765/research/lead-ui/preview.html  (?phase=ready|running|detecting|unsupported|no-seed|needs-seed|done)
node research/lead-ui/shoot.mjs <outDir> [msedge|chrome.exe]   # không giao diện: ảnh + kiểm tra kéo/bấm/resize/hit-test/rAF khi rảnh
```
Bản thật `mountUi(root, adapter)` không có `controls` → nút chính bị vô hiệu hóa "Chưa có pipeline tracking" tới khi VF-048 cấp `TrackingControls` (xem `extension/src/ui/types.ts`).
