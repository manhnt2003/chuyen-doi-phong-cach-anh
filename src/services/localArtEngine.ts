/**
 * Studio Art Engine — Instant Local Canvas Artistic Stylizer (0-second wait, 100% offline).
 * Preserves exact 100% subject geometry & face while applying tailored multi-pass painterly,
 * sketch, monochrome, filmic, neon, or pixel-art algorithms per style preset.
 */

export async function runLocalStudioArtEngine(params: {
  sourceBlob: Blob;
  styleId: string;
  intensityPercent: number;
}): Promise<{ blob: Blob; mimeType: string }> {
  const { sourceBlob, styleId, intensityPercent } = params;
  const strength = Math.max(0.15, Math.min(1, intensityPercent / 100));

  const url = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc ảnh nguồn'));
      el.src = url;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D không khả dụng');

    ctx.drawImage(img, 0, 0, w, h);
    const origImageData = ctx.getImageData(0, 0, w, h);
    const origData = new Uint8ClampedArray(origImageData.data);
    const outData = origImageData.data;

    // Dispatch style family algorithm
    if (styleId === 'pixel-art') {
      const pixelSize = Math.max(4, Math.round((Math.max(w, h) / 140) * (0.6 + strength * 0.8)));
      const sw = Math.max(24, Math.round(w / pixelSize));
      const sh = Math.max(24, Math.round(h / pixelSize));
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext('2d');
      if (tctx) {
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(img, 0, 0, sw, sh);
        const small = tctx.getImageData(0, 0, sw, sh);
        // Retro 16-bit palette quantization
        const levels = Math.max(5, Math.round(14 - strength * 7));
        const step = 255 / (levels - 1);
        for (let i = 0; i < small.data.length; i += 4) {
          small.data[i] = Math.round(Math.round(small.data[i] / step) * step);
          small.data[i + 1] = Math.round(Math.round(small.data[i + 1] / step) * step);
          small.data[i + 2] = Math.round(Math.round(small.data[i + 2] / step) * step);
        }
        tctx.putImageData(small, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, w, h);
      }
    } else if (styleId === 'pencil-sketch' || styleId === 'manga-ink' || styleId === 'ink-wash') {
      // Sobel edge + tonal paper sketch
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        gray[i] = 0.299 * origData[p] + 0.587 * origData[p + 1] + 0.114 * origData[p + 2];
      }
      const isWarmPaper = styleId === 'pencil-sketch' || styleId === 'ink-wash';
      const isHighContrast = styleId === 'manga-ink';
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const gx =
            -gray[idx - w - 1] + gray[idx - w + 1] -
            2 * gray[idx - 1] + 2 * gray[idx + 1] -
            gray[idx + w - 1] + gray[idx + w + 1];
          const gy =
            -gray[idx - w - 1] - 2 * gray[idx - w] - gray[idx - w + 1] +
            gray[idx + w - 1] + 2 * gray[idx + w] + gray[idx + w + 1];
          const edge = Math.min(255, Math.sqrt(gx * gx + gy * gy) * (isHighContrast ? 1.4 : 0.95));
          let tone = 255 - edge * 0.92;
          const lum = gray[idx];
          if (isHighContrast) {
            const hatched = ((x + y) % 4 === 0 && lum < 130) ? 70 : lum > 145 ? 250 : lum < 65 ? 20 : 185;
            tone = Math.min(tone, hatched);
          } else {
            tone = Math.min(255, tone * (0.58 + (lum / 255) * 0.52));
          }
          const p = idx * 4;
          const r = isWarmPaper ? Math.min(255, tone * 1.01) : tone;
          const g = isWarmPaper ? Math.min(255, tone * 0.99) : tone;
          const b = isWarmPaper ? Math.min(255, tone * 0.94) : tone;
          outData[p] = origData[p] * (1 - strength) + r * strength;
          outData[p + 1] = origData[p + 1] * (1 - strength) + g * strength;
          outData[p + 2] = origData[p + 2] * (1 - strength) + b * strength;
        }
      }
      ctx.putImageData(origImageData, 0, 0);
    } else if (
      styleId === 'film-noir' ||
      styleId === 'leica-monochrome' ||
      styleId === 'marble-sculpture'
    ) {
      const isNoir = styleId === 'film-noir';
      const isMarble = styleId === 'marble-sculpture';
      for (let i = 0; i < outData.length; i += 4) {
        const lum = 0.299 * origData[i] + 0.587 * origData[i + 1] + 0.114 * origData[i + 2];
        // S-curve contrast
        const norm = lum / 255;
        let curved = isNoir
          ? Math.pow(norm, 1.25) * 255
          : isMarble
            ? (0.18 + Math.pow(norm, 0.82) * 0.82) * 255
            : (norm < 0.5 ? 2 * norm * norm : 1 - Math.pow(-2 * norm + 2, 2) / 2) * 255;
        // Subtle organic film grain
        if (isNoir) {
          curved += (Math.random() - 0.5) * 18 * strength;
        }
        const c = Math.max(0, Math.min(255, curved));
        const r = isMarble ? Math.min(255, c * 1.01) : c;
        const g = c;
        const b = isMarble ? Math.min(255, c * 1.03) : c * 0.98;
        outData[i] = origData[i] * (1 - strength) + r * strength;
        outData[i + 1] = origData[i + 1] * (1 - strength) + g * strength;
        outData[i + 2] = origData[i + 2] * (1 - strength) + b * strength;
      }
      ctx.putImageData(origImageData, 0, 0);
      if (isNoir) applyVignette(ctx, w, h, 0.55 * strength);
    } else if (
      styleId === 'cyberpunk' ||
      styleId === 'vaporwave-80s' ||
      styleId === 'wong-kar-wai'
    ) {
      const isWkw = styleId === 'wong-kar-wai';
      const isVapor = styleId === 'vaporwave-80s';
      for (let i = 0; i < outData.length; i += 4) {
        const r0 = origData[i];
        const g0 = origData[i + 1];
        const b0 = origData[i + 2];
        const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
        let r = r0;
        let g = g0;
        let b = b0;
        if (isWkw) {
          // Moody emerald shadows + warm amber highlights
          r = r0 * (0.85 + lum * 0.42) + 8;
          g = g0 * (1.06 - lum * 0.08) + (1 - lum) * 18;
          b = b0 * 0.86 + (1 - lum) * 22;
        } else if (isVapor) {
          // Violet shadows + pink/cyan highlights
          r = r0 * 1.12 + lum * 32 + 12;
          g = g0 * 0.86 + lum * 14;
          b = b0 * 1.2 + (1 - lum) * 44;
        } else {
          // Cyberpunk cyan shadows + electric magenta highlights
          r = r0 * (0.75 + lum * 0.65) + lum * 28;
          g = g0 * (0.95 + (1 - lum) * 0.2) + (1 - lum) * 14;
          b = b0 * 1.22 + 24;
        }
        outData[i] = clamp(r0 * (1 - strength) + r * strength);
        outData[i + 1] = clamp(g0 * (1 - strength) + g * strength);
        outData[i + 2] = clamp(b0 * (1 - strength) + b * strength);
      }
      ctx.putImageData(origImageData, 0, 0);
      applyVignette(ctx, w, h, 0.35 * strength);
    } else if (
      styleId === 'vintage-kodak' ||
      styleId === 'polaroid-retro' ||
      styleId === 'golden-hour-cinema' ||
      styleId === 'linkedin-pro' ||
      styleId === 'vogue-editorial'
    ) {
      const isGolden = styleId === 'golden-hour-cinema';
      const isPolaroid = styleId === 'polaroid-retro';
      const isPro = styleId === 'linkedin-pro' || styleId === 'vogue-editorial';
      for (let i = 0; i < outData.length; i += 4) {
        const r0 = origData[i];
        const g0 = origData[i + 1];
        const b0 = origData[i + 2];
        const grain = isPro ? 0 : (Math.random() - 0.5) * 10 * strength;
        let r = r0;
        let g = g0;
        let b = b0;
        if (isGolden) {
          r = r0 * 1.14 + 16;
          g = g0 * 1.04 + 6;
          b = b0 * 0.84;
        } else if (isPolaroid) {
          r = r0 * 1.04 + 14;
          g = g0 * 1.02 + 10;
          b = b0 * 0.92 + 18;
        } else if (isPro) {
          // Clean editorial micro-contrast & balanced skin warmth
          r = (r0 - 128) * 1.1 + 131;
          g = (g0 - 128) * 1.08 + 129;
          b = (b0 - 128) * 1.07 + 127;
        } else {
          // Kodak Portra 400 warm film
          r = r0 * 1.08 + 10 + grain;
          g = g0 * 1.02 + 5 + grain;
          b = b0 * 0.91 + 9 + grain;
        }
        outData[i] = clamp(r0 * (1 - strength) + r * strength);
        outData[i + 1] = clamp(g0 * (1 - strength) + g * strength);
        outData[i + 2] = clamp(b0 * (1 - strength) + b * strength);
      }
      ctx.putImageData(origImageData, 0, 0);
      if (!isPro) applyVignette(ctx, w, h, 0.25 * strength);
    } else {
      // Painterly / Anime / Illustration: edge-preserving box quantization + crisp ink contours
      const levels = styleId.includes('anime') || styleId.includes('comic') || styleId === 'pop-art' ? 9 : 14;
      const step = 255 / (levels - 1);
      const isWarm =
        styleId === 'oil-painting' ||
        styleId === 'vietnamese-lacquer' ||
        styleId === 'starry-van-gogh' ||
        styleId === 'studio-ghibli';
      const addOutline =
        styleId.includes('anime') ||
        styleId.includes('comic') ||
        styleId === 'ukiyo-e' ||
        styleId === 'manhwa-webtoon';

      // Fast 3x3 smoothing pass for painterly brush coherence
      const sm = new Uint8ClampedArray(origData.length);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          let sr = 0, sg = 0, sb = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const p = ((y + dy) * w + (x + dx)) * 4;
              sr += origData[p];
              sg += origData[p + 1];
              sb += origData[p + 2];
            }
          }
          const idx = (y * w + x) * 4;
          sm[idx] = sr / 9;
          sm[idx + 1] = sg / 9;
          sm[idx + 2] = sb / 9;
          sm[idx + 3] = 255;
        }
      }

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = (y * w + x) * 4;
          let r = sm[p];
          let g = sm[p + 1];
          let b = sm[p + 2];

          // Color quantization blended softly
          const qr = Math.round(r / step) * step;
          const qg = Math.round(g / step) * step;
          const qb = Math.round(b / step) * step;
          r = r * 0.45 + qr * 0.55;
          g = g * 0.45 + qg * 0.55;
          b = b * 0.45 + qb * 0.55;

          // Boost saturation slightly for painterly vibrancy
          const avg = (r + g + b) / 3;
          const sat = 1.24;
          r = avg + (r - avg) * sat + (isWarm ? 8 : 0);
          g = avg + (g - avg) * sat + (isWarm ? 3 : 0);
          b = avg + (b - avg) * sat - (isWarm ? 5 : 0);

          if (addOutline) {
            const pR = (y * w + (x + 1)) * 4;
            const pD = ((y + 1) * w + x) * 4;
            const diff =
              Math.abs(origData[p] - origData[pR]) +
              Math.abs(origData[p + 1] - origData[pR + 1]) +
              Math.abs(origData[p] - origData[pD]) +
              Math.abs(origData[p + 1] - origData[pD + 1]);
            if (diff > 78) {
              const ink = Math.max(0.28, 1 - (diff - 78) / 180);
              r *= ink;
              g *= ink;
              b *= ink;
            }
          }

          outData[p] = clamp(origData[p] * (1 - strength) + r * strength);
          outData[p + 1] = clamp(origData[p + 1] * (1 - strength) + g * strength);
          outData[p + 2] = clamp(origData[p + 2] * (1 - strength) + b * strength);
        }
      }
      ctx.putImageData(origImageData, 0, 0);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Không thể xuất ảnh'))),
        'image/png',
      );
    });
    return { blob, mimeType: 'image/png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function applyVignette(ctx: CanvasRenderingContext2D, w: number, h: number, intensity: number): void {
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, intensity)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}
