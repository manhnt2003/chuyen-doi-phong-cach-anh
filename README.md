# Atelier AI — Chuyển Đổi Phong Cách Ảnh Chuyên Nghiệp (Web & Windows Desktop)

Studio chuyển đổi phong cách ảnh gốc (**Image-to-Image Style Transfer**) thiết kế chuẩn ngôn ngữ thẩm mỹ **Apple macOS / Apple Photos** (theo tiêu chuẩn [Impeccable](https://github.com/pbakaus/impeccable) — giao diện Tối Pro Studio & Sáng Apple thanh lịch, trực quan, dễ dùng), chạy trên cả **Web (Vercel)** và **Desktop Windows (Tauri v2 `.exe`)**.

## Điểm nổi bật phiên bản thương mại (hiện mở miễn phí 100%)

- **Chất lượng Img2Img thế hệ mới (FLUX.2 & Identity Lock)**:
  - Mặc định sử dụng **FLUX.2-klein-9B** (`[Img2Img chuẩn]`, tiết kiệm 5× hạn mức ZeroGPU, giữ nét mặt & bố cục sắc nét) cùng **FLUX.1-Kontext-Dev (28 bước, guidance chuẩn 2.5)**, **FLUX.2-dev Pro**, **FireRed-Image-Edit 1.1 (8 bước)**, **FLUX Style Shaping**, **Qwen-Image-Edit-2511/2509**, và **Google Gemini Nano Banana 2.1 / 2.5 / 3.1**.
  - **Không bao giờ tự ý rơi xuống ảnh sai mặt**: chuỗi dự phòng chỉ chuyển giữa các model Img2Img thật; khi hết quota ZeroGPU ẩn danh theo IP sẽ gợi ý nhập HF Token / Gemini Key miễn phí hoặc chạy ngay bằng **Studio Art Engine (Offline 0 giây)**.
  - Bật mặc định **Bảo toàn khuôn mặt & bố cục (Identity Lock)** và **Tăng cường độ chi tiết HD**.
- **44 phong cách nghệ thuật chuyên sâu**: Chia 6 nhóm rõ ràng (*Hội họa*, *Anime & Truyện*, *3D & Mô hình*, *Điện ảnh & Phim*, *Thương mại Pro*, *Yêu thích*), kèm tìm kiếm nhanh, đánh dấu sao Yêu thích, Phong cách tùy chỉnh và các chip tinh chỉnh prompt nhanh.
- **Chuyển phong cách theo Ảnh mẫu (Style Reference)**: Tải thêm 1 ảnh mẫu nghệ thuật bất kỳ để chuyển trực tiếp bảng màu, ánh sáng và nét cọ sang ảnh gốc của bạn.
- **Chạy hàng loạt nhiều phong cách (Multi-Style Batch)**: Chọn tối đa **4 phong cách cùng lúc**, bấm 1 lần tạo trọn bộ phiên bản để so sánh & chọn lựa nhanh cho khách hàng hoặc mạng xã hội.
- **Kho ảnh đã tạo (Gallery) & Xem chi tiết toàn màn hình (Lightbox Inspector)**:
  - Duyệt toàn bộ tác phẩm lưu vĩnh viễn trên máy (IndexedDB), lọc theo Yêu thích / Phong cách / Tìm kiếm.
  - Chọn nhiều ảnh để tải hàng loạt hoặc ghép **Moodboard PNG** một chạm.
  - Bấm vào từng ảnh để xem chi tiết: **Phóng to 100%–300%**, **So sánh Trước/Sau ngay trong Lightbox**, giữ `Space` xem nhanh ảnh gốc, phím `←`/`→` lướt ảnh, xem đầy đủ kích thước pixel, model, prompt (kèm Copy Prompt) và ghi chú dự án.
- **Bộ công cụ Hậu kỳ & Xuất ảnh thương mại (Pro Workflow)**:
  - **Hậu kỳ 60fps & Trộn ảnh gốc (0%–85%)**: Tinh chỉnh độ sáng, tương phản, rực màu, sắc nét và hòa trộn lại chi tiết thật từ ảnh gốc mà không cần chờ AI vẽ lại.
  - **Tăng độ phân giải 2× HD**: Kết hợp AI **Real-ESRGAN 2×** và thuật toán **Smart HD 2×** (Progressive Lanczos + Unsharp Mask).
  - **Dùng kết quả làm ảnh nguồn (Chain Edit)** & **Tạo biến thể mới (Re-roll seed)**.
  - **Xuất ảnh chuyên nghiệp**: Chọn PNG / JPG / WebP, độ phân giải 1× hoặc 2× HD, **Xuất ảnh ghép Trước/Sau (Ngang hoặc Chia đôi 50/50)** sẵn sàng đăng mạng xã hội, và **Copy ảnh trực tiếp vào Clipboard**.
- **Xoay vòng đa API Key (Multi-Key Rotation)** + **Vercel CORS Proxy (`/api/proxy`)** + **Giao diện Sáng / Tối chuẩn Apple**.

## Cài đặt & Phát triển

```bash
pnpm install
pnpm run dev
pnpm run lint
pnpm run build
```

## Build ứng dụng Desktop Windows (Tauri `.exe`)

```bash
pnpm tauri build
```

Bộ cài đặt Windows NSIS (`Atelier AI_2.0.0_x64-setup.exe`) và bản chạy trực tiếp (`atelier-ai-portable.exe`) được sao chép sẵn ra thư mục `release/` ở gốc dự án, sau đó dọn sạch thư mục tạm `src-tauri/target` bằng `cargo clean`.
