# Chuyển Đổi Phong Cách Ảnh AI (Web & Windows Desktop)

Ứng dụng chuyển đổi phong cách ảnh gốc (**Image-to-Image Style Transfer**) giữ trọn vẹn thẩm mỹ **Google Flow** (dark-mode + điểm nhấn vàng cam `amber/orange`, bố cục 2 cột chuyên nghiệp), chạy mượt cả trên **Web (Vercel)** và **Windows Desktop (Tauri .exe)**.

## Điểm nổi bật

- **Dùng miễn phí ngay không cần API Key**: Mặc định chọn sẵn **FLUX.1-Kontext-Dev** (ZeroGPU miễn phí `[Img2Img chuẩn]`) giữ chuẩn gương mặt, dáng người, trang phục và bố cục gốc — chỉ cần tải ảnh lên (chọn file, kéo thả hoặc dán `Ctrl+V`) và nhấn **Chuyển đổi phong cách**.
- **Hệ thống AI phân hạng 4 cấp + Auto-Fallback & Multi-Key Rotation**:
  1. **Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)**: `FLUX.1-Kontext-Dev`, `FireRed-Image-Edit 1.0 Fast`, `Qwen-Image-Edit-2511`, `Qwen-Image-Edit-2509`, `Qwen-Image-Edit` (hỗ trợ HF Token tăng hạn mức ZeroGPU + SiliconFlow / ModelScope Cloud).
  2. **Hạng 2 — Google Gemini / Nano Banana**: `gemini-2.5-flash-image`, `gemini-3.1-flash-image`, `gemini-nano-banana-2.1` qua Google AI Studio Key.
  3. **Hạng 3 — Tốc độ cao & Free Tier rộng**: `Kwai-Kolors/Kolors` (SiliconFlow), `FLUX.1-schnell-Free` (Together AI), `FLUX.1-schnell`, `Qwen-Image` (tự động dùng `gemini-2.5-flash` Vision mô tả chi tiết ảnh gốc nếu có Gemini Key).
  4. **Hạng 4 — Dự phòng tức thì không cần Key**: `Pollinations.ai` (`flux` / `kontext`).
  - Hỗ trợ nhập **nhiều API Key trên nhiều dòng** cho từng hãng để tự xoay vòng khi gặp `429` / hết hạn mức.
  - Có sẵn Vercel Serverless Proxy (`/api/proxy`) cho các REST API bị chặn CORS trên trình duyệt.
- **14 phong cách cài sẵn + Phong cách tùy chỉnh + Ghi chú thêm**.
- **Mức độ phong cách (10%–100%)**: Thanh trượt kéo mượt đồng bộ 2 chiều với 3 nút chọn nhanh (`Nhẹ 35%` | `Vừa 65%` | `Mạnh 90%`).
- **9 tỷ lệ khung hình**: `Giữ nguyên`, `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9` — xử lý khung hình chuẩn không làm méo chủ thể.
- **Lưu trữ chuẩn trình duyệt (không phụ thuộc SDK ngoài)**: Cấu hình & API Key lưu tại `localStorage`; toàn bộ ảnh gốc & lịch sử phiên bản lưu bằng **IndexedDB** (không gặp lỗi `QuotaExceededError` 5MB); tự động chuẩn hóa cạnh dài tối đa `1280px` trước khi gửi API.

## Công nghệ sử dụng

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, `@gradio/client`
- **Desktop**: Tauri v2 (Windows NSIS `.exe` installer)
- **Serverless Proxy**: Vercel Functions (`/api/proxy`)
- **Package Manager**: `pnpm`

## Chạy phát triển (Web)

```bash
pnpm install
pnpm run dev
```

Kiểm tra lint & build production:

```bash
pnpm run lint
pnpm run build
```

## Build ứng dụng Desktop Windows (Tauri `.exe`)

Yêu cầu trên Windows: Rust (`rustup`) và **Visual Studio C++ Build Tools (MSVC)** + Windows SDK.

Dự án đã cấu hình sẵn Cargo tiết kiệm bộ nhớ (`src-tauri/.cargo/config.toml` với `jobs = 2` và `[profile.release]` với `debug = false`, `strip = true`) để tránh lỗi thiếu bộ nhớ ảo khi biên dịch crate `windows`:

```bash
pnpm tauri build
```

Sau khi build xong, file cài đặt `.exe` nằm trong `src-tauri/target/release/bundle/nsis/` (hoặc đã được sao chép sẵn ra thư mục `release/` nếu build trên máy hiện tại). Có thể dọn sạch thư mục tạm >1GB bằng:

```bash
cd src-tauri && cargo clean
```
