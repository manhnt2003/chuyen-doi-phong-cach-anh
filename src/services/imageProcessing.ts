/**
 * Pro Image Processing Suite:
 * - Post-generation Adjustments (Original Blend, Exposure, Contrast, Saturation, Sharpness)
 * - Smart 2x HD Upscaler (Progressive 2-stage Lanczos/Bicubic + Unsharp Mask)
 * - Pro Before/After Comparison Card Renderer (Side-by-Side & 50/50 Split)
 * - Multi-Image Contact Sheet / Moodboard Renderer
 * - One-click Clipboard Copy
 */

export type ImageAdjustments = {
  originalBlend: number; // 0..100 (% of original image blended back in)
  brightness: number; // 70..130 (default 100)
  contrast: number; // 70..130 (default 100)
  saturation: number; // 0..160 (default 100)
  sharpness: number; // 0..100 (default 0)
};

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  originalBlend: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sharpness: 0,
};

export function hasCustomAdjustments(adj: ImageAdjustments): boolean {
  return (
    adj.originalBlend !== 0 ||
    adj.brightness !== 100 ||
    adj.contrast !== 100 ||
    adj.saturation !== 100 ||
    adj.sharpness !== 0
  );
}

export function buildCssFilter(adj: ImageAdjustments): string {
  const parts: string[] = [];
  if (adj.brightness !== 100) parts.push(`brightness(${adj.brightness}%)`);
  if (adj.contrast !== 100) parts.push(`contrast(${adj.contrast}%)`);
  if (adj.saturation !== 100) parts.push(`saturate(${adj.saturation}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Không thể giải mã ảnh'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Unsharp Mask convolution on canvas for crisp HD detail restoration.
 */
function applyUnsharpMask(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number): void {
  if (amount <= 0) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;
  const k = Math.min(1.2, amount / 100);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4;
      const pU = ((y - 1) * w + x) * 4;
      const pD = ((y + 1) * w + x) * 4;
      const pL = (y * w + (x - 1)) * 4;
      const pR = (y * w + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const blur = (src[pU + c] + src[pD + c] + src[pL + c] + src[pR + c]) * 0.25;
        const val = src[p + c] + (src[p + c] - blur) * k;
        dst[p + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Render final stylized image with baked adjustments, original-image blend,
 * optional 2x HD upscale, and chosen export format (PNG / JPEG / WebP).
 */
export async function renderFinalExport(params: {
  styledBlob: Blob;
  sourceBlob?: Blob | null;
  adjustments?: ImageAdjustments;
  scale?: 1 | 2;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
}): Promise<{ blob: Blob; width: number; height: number }> {
  const {
    styledBlob,
    sourceBlob,
    adjustments = DEFAULT_ADJUSTMENTS,
    scale = 1,
    mimeType,
    quality = 0.94,
  } = params;

  const styledImg = await loadImageFromBlob(styledBlob);
  const baseW = styledImg.naturalWidth || styledImg.width;
  const baseH = styledImg.naturalHeight || styledImg.height;

  // Cap 2x upscale at 3200px longest edge to keep memory safe
  const maxAllowed = 3200;
  let targetW = baseW * scale;
  let targetH = baseH * scale;
  if (Math.max(targetW, targetH) > maxAllowed) {
    const ratio = maxAllowed / Math.max(targetW, targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  // Progressive 2-step scaling when upscaling 2x for cleaner edges
  let drawSource: HTMLImageElement | HTMLCanvasElement = styledImg;
  if (scale === 2 && targetW > baseW * 1.4) {
    const mid = document.createElement('canvas');
    mid.width = Math.round((baseW + targetW) / 2);
    mid.height = Math.round((baseH + targetH) / 2);
    const mctx = mid.getContext('2d');
    if (mctx) {
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = 'high';
      mctx.drawImage(styledImg, 0, 0, mid.width, mid.height);
      drawSource = mid;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas không khả dụng');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const filterStr = buildCssFilter(adjustments);
  ctx.filter = filterStr;
  ctx.drawImage(drawSource, 0, 0, targetW, targetH);
  ctx.filter = 'none';

  // Blend original image back on top if originalBlend > 0
  if (sourceBlob && adjustments.originalBlend > 0) {
    const srcImg = await loadImageFromBlob(sourceBlob);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, adjustments.originalBlend / 100));
    // Cover-fit original onto target frame without distortion
    const srcRatio = (srcImg.naturalWidth || 1) / (srcImg.naturalHeight || 1);
    const dstRatio = targetW / targetH;
    let sx = 0, sy = 0, sw = srcImg.naturalWidth, sh = srcImg.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = Math.round(srcImg.naturalHeight * dstRatio);
      sx = Math.round((srcImg.naturalWidth - sw) / 2);
    } else if (srcRatio < dstRatio) {
      sh = Math.round(srcImg.naturalWidth / dstRatio);
      sy = Math.round((srcImg.naturalHeight - sh) / 2);
    }
    ctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, targetW, targetH);
    ctx.restore();
  }

  // Apply crisp detail sharpening (automatic light pass on 2x upscale + user sharpness)
  const sharpenTotal = adjustments.sharpness + (scale === 2 ? 32 : 0);
  if (sharpenTotal > 0) {
    applyUnsharpMask(ctx, targetW, targetH, sharpenTotal);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể tạo tệp xuất'))),
      mimeType,
      mimeType === 'image/png' ? undefined : quality,
    );
  });

  return { blob, width: targetW, height: targetH };
}

/**
 * Render an Apple-clean Before/After Showcase Card ready to share on social media or send to clients.
 */
export async function renderComparisonCard(params: {
  sourceBlob: Blob;
  styledBlob: Blob;
  styleName: string;
  mode: 'side-by-side' | 'split-50';
  adjustments?: ImageAdjustments;
  mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}): Promise<Blob> {
  const {
    sourceBlob,
    styledBlob,
    styleName,
    mode,
    adjustments = DEFAULT_ADJUSTMENTS,
    mimeType = 'image/png',
  } = params;

  const processedStyled = hasCustomAdjustments(adjustments)
    ? (
        await renderFinalExport({
          styledBlob,
          sourceBlob,
          adjustments,
          scale: 1,
          mimeType: 'image/png',
        })
      ).blob
    : styledBlob;

  const [beforeImg, afterImg] = await Promise.all([
    loadImageFromBlob(sourceBlob),
    loadImageFromBlob(processedStyled),
  ]);

  const panelW = Math.min(1200, afterImg.naturalWidth || 1024);
  const panelH = Math.round(panelW * ((afterImg.naturalHeight || 1024) / (afterImg.naturalWidth || 1024)));
  const pad = Math.round(panelW * 0.035);
  const gap = Math.round(panelW * 0.02);

  const canvas = document.createElement('canvas');
  if (mode === 'side-by-side') {
    canvas.width = panelW * 2 + pad * 2 + gap;
    canvas.height = panelH + pad * 2;
  } else {
    canvas.width = panelW + pad * 2;
    canvas.height = panelH + pad * 2;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas không khả dụng');

  // Crisp neutral dark gallery mat
  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const drawCover = (img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) => {
    const ir = img.naturalWidth / img.naturalHeight;
    const dr = dw / dh;
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (ir > dr) {
      sw = img.naturalHeight * dr;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / dr;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  };

  const drawPill = (text: string, x: number, y: number, alignRight = false, accent = false) => {
    const fontSize = Math.max(16, Math.round(panelW * 0.022));
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const metrics = ctx.measureText(text);
    const px = fontSize * 0.9;
    const py = fontSize * 0.48;
    const boxW = metrics.width + px * 2;
    const boxH = fontSize + py * 2;
    const bx = alignRight ? x - boxW : x;
    const r = boxH / 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, y, boxW, boxH, r);
    ctx.fillStyle = accent ? 'rgba(10, 132, 255, 0.92)' : 'rgba(20, 20, 24, 0.78)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + px, y + boxH / 2 + 1);
    ctx.restore();
  };

  const radius = Math.round(panelW * 0.018);

  if (mode === 'side-by-side') {
    // Left: Before
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, panelW, panelH, radius);
    ctx.clip();
    drawCover(beforeImg, pad, pad, panelW, panelH);
    ctx.restore();

    // Right: After
    const rx = pad + panelW + gap;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rx, pad, panelW, panelH, radius);
    ctx.clip();
    drawCover(afterImg, rx, pad, panelW, panelH);
    ctx.restore();

    const inset = Math.round(panelW * 0.028);
    drawPill('Ảnh gốc', pad + inset, pad + inset, false, false);
    drawPill(styleName, rx + inset, pad + inset, false, true);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, panelW, panelH, radius);
    ctx.clip();
    drawCover(afterImg, pad, pad, panelW, panelH);

    // Clip left 50% for Before image
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, panelW / 2, panelH);
    ctx.clip();
    drawCover(beforeImg, pad, pad, panelW, panelH);
    ctx.restore();

    // Clean vertical divider line
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(pad + panelW / 2 - 2, pad, 4, panelH);
    ctx.restore();

    const inset = Math.round(panelW * 0.028);
    drawPill('Ảnh gốc', pad + inset, pad + inset, false, false);
    drawPill(styleName, pad + panelW - inset, pad + inset, true, true);
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể xuất ảnh so sánh'))),
      mimeType,
      mimeType === 'image/png' ? undefined : 0.94,
    );
  });
}

/**
 * Render a clean multi-panel Contact Sheet / Moodboard PNG from multiple Gallery artworks.
 */
export async function renderContactSheet(
  items: Array<{ blob: Blob; label: string }>,
): Promise<Blob> {
  const count = items.length;
  const cols = count <= 2 ? count : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const cellW = 640;
  const cellH = 640;
  const labelH = 44;
  const gap = 24;
  const pad = 36;

  const canvas = document.createElement('canvas');
  canvas.width = pad * 2 + cols * cellW + (cols - 1) * gap;
  canvas.height = pad * 2 + rows * (cellH + labelH) + (rows - 1) * gap;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas không khả dụng');

  ctx.fillStyle = '#0B0B0D';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const imgs = await Promise.all(items.map((it) => loadImageFromBlob(it.blob)));

  imgs.forEach((img, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cellW + gap);
    const y = pad + row * (cellH + labelH + gap);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH, 18);
    ctx.clip();

    const ir = img.naturalWidth / img.naturalHeight;
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (ir > 1) {
      sw = img.naturalHeight;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
    ctx.restore();

    ctx.fillStyle = '#F5F5F7';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(items[idx].label, x + 6, y + cellH + labelH / 2 + 2);
  });

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Không thể xuất bảng tổng hợp'))),
      'image/png',
    );
  });
}

/**
 * Copy any image Blob directly to the OS clipboard (always encodes PNG for max compatibility).
 */
export async function copyBlobToClipboard(blob: Blob): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ sao chép ảnh trực tiếp vào bộ nhớ tạm.');
  }
  let pngBlob = blob;
  if (blob.type !== 'image/png') {
    const img = await loadImageFromBlob(blob);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas không khả dụng');
    ctx.drawImage(img, 0, 0);
    pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Không thể chuyển đổi PNG để sao chép'))),
        'image/png',
      );
    });
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
}
