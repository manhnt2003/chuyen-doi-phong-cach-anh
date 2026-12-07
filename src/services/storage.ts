/**
 * Browser-standard Media & State Storage (replaces flow-sdk completely).
 * - App settings & metadata -> localStorage
 * - Binary image blobs & history -> IndexedDB (no 5MB QuotaExceededError)
 */

const DB_NAME = 'style-transfer-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'media';

export type StoredMediaRecord = {
  mediaId: string;
  blob: Blob;
  mimeType: string;
  name: string;
  width: number;
  height: number;
  createdAt: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openMediaDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'mediaId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

export async function saveMediaBlob(params: {
  blob: Blob;
  mimeType?: string;
  name: string;
  mediaId?: string;
}): Promise<{ mediaId: string; mimeType: string; name: string; width: number; height: number; objectUrl: string }> {
  const mimeType = params.mimeType || params.blob.type || 'image/png';
  const mediaId =
    params.mediaId || `media_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const dims = await getBlobDimensions(params.blob).catch(() => ({ width: 1024, height: 1024 }));
  const record: StoredMediaRecord = {
    mediaId,
    blob: params.blob,
    mimeType,
    name: params.name,
    width: dims.width,
    height: dims.height,
    createdAt: Date.now(),
  };

  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    });
  } catch {
    // Fallback to in-memory cache if IndexedDB is blocked in private mode
    memoryFallback.set(mediaId, record);
  }

  const objectUrl = URL.createObjectURL(params.blob);
  urlCache.set(mediaId, objectUrl);
  return { mediaId, mimeType, name: params.name, width: dims.width, height: dims.height, objectUrl };
}

const memoryFallback = new Map<string, StoredMediaRecord>();
const urlCache = new Map<string, string>();

export async function getMediaRecord(mediaId: string): Promise<StoredMediaRecord | null> {
  if (memoryFallback.has(mediaId)) {
    return memoryFallback.get(mediaId) ?? null;
  }
  try {
    const db = await openMediaDB();
    return await new Promise<StoredMediaRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(mediaId);
      req.onsuccess = () => resolve((req.result as StoredMediaRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
  } catch {
    return null;
  }
}

export async function getMediaObjectUrl(mediaId: string): Promise<string | null> {
  const cached = urlCache.get(mediaId);
  if (cached) return cached;
  const record = await getMediaRecord(mediaId);
  if (!record) return null;
  const url = URL.createObjectURL(record.blob);
  urlCache.set(mediaId, url);
  return url;
}

export async function deleteMediaRecord(mediaId: string): Promise<void> {
  const existingUrl = urlCache.get(mediaId);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    urlCache.delete(mediaId);
  }
  memoryFallback.delete(mediaId);
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
  } catch {
    // Ignore cleanup errors
  }
}

export function getBlobDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width || 1024;
      const height = img.naturalHeight || img.height || 1024;
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc kích thước ảnh'));
    };
    img.src = url;
  });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh'));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const idx = dataUrl.indexOf(',');
      resolve(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl);
    };
    reader.readAsDataURL(blob);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType = 'image/png'): Blob {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Normalize & lightly compress oversized images so longest edge <= maxEdge (default 1280px).
 * Keeps fast API upload speeds and avoids payload-too-large / timeout errors.
 */
export async function normalizeImageBlob(
  input: Blob,
  maxEdge = 1280,
  jpegQuality = 0.96,
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  const url = URL.createObjectURL(input);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Ảnh không hợp lệ hoặc bị hỏng'));
      el.src = url;
    });

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    const longest = Math.max(origW, origH);

    // Compute target size
    let targetW = origW;
    let targetH = origH;
    if (longest > maxEdge) {
      const scale = maxEdge / longest;
      targetW = Math.max(64, Math.round(origW * scale));
      targetH = Math.max(64, Math.round(origH * scale));
    }

    const isStandardType = input.type === 'image/jpeg' || input.type === 'image/png';
    if (longest <= maxEdge && isStandardType && input.size <= 2.5 * 1024 * 1024) {
      return { blob: input, mimeType: input.type, width: origW, height: origH };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: input, mimeType: input.type || 'image/png', width: origW, height: origH };
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime = input.type === 'image/png' && input.size < 1.5 * 1024 * 1024
      ? 'image/png'
      : 'image/jpeg';

    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Không thể nén ảnh'))),
        outMime,
        outMime === 'image/jpeg' ? jpegQuality : undefined,
      );
    });

    return { blob: outBlob, mimeType: outMime, width: targetW, height: targetH };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Center-crop an image blob to match a requested aspect ratio WITHOUT stretching/distorting the subject.
 * Only crops if the image aspect ratio differs from target by more than 4%.
 */
export async function enforceAspectRatioNoDistort(
  input: Blob,
  targetRatioStr: string,
): Promise<Blob> {
  if (!targetRatioStr || targetRatioStr === 'original') return input;
  const parts = targetRatioStr.split(':').map(Number);
  if (parts.length !== 2 || !parts[0] || !parts[1]) return input;
  const targetRatio = parts[0] / parts[1];

  const url = URL.createObjectURL(input);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const currentRatio = w / h;

    if (Math.abs(currentRatio - targetRatio) / targetRatio < 0.04) {
      return input;
    }

    let cropW = w;
    let cropH = h;
    let sx = 0;
    let sy = 0;

    if (currentRatio > targetRatio) {
      cropW = Math.round(h * targetRatio);
      sx = Math.round((w - cropW) / 2);
    } else {
      cropH = Math.round(w / targetRatio);
      sy = Math.round((h - cropH) / 2);
    }

    const canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return input;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

    const outMime = input.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    return await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b ?? input),
        outMime,
        outMime === 'image/jpeg' ? 0.94 : undefined,
      );
    });
  } catch {
    return input;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Trigger standard browser download via Blob URL + <a download>.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}
