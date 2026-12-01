# VF-060 — mock preview (dev only)

Tất cả ở đây là MOCK: khung synthetic + `controls` giả (không phải tracker, không truy cập CVAT, không dùng ảnh DMD).

```
npm run build
node research/lead-ui/serve.mjs     # http://127.0.0.1:8765/research/lead-ui/preview.html  (?phase=ready|running|detecting|unsupported|no-seed|needs-seed|done)
node research/lead-ui/shoot.mjs <outDir> [msedge|chrome.exe]   # headless: ảnh + kiểm tra drag/click/resize/hit-test/idle rAF
```
Production `mountUi(root, adapter)` không có `controls` → nút chính bị disabled "Chưa có pipeline tracking" cho tới khi VF-048 cấp `TrackingControls` (xem `extension/src/ui/types.ts`).
