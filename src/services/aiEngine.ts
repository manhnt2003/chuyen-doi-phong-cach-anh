import { Client, handle_file } from '@gradio/client';
import {
  AI_MODEL_CATALOG,
  getIntensityInstruction,
  type AiModelOption,
} from '../constants';
import {
  getRotatedKeys,
  markKeyRateLimited,
  type ApiKeyConfig,
  type ProviderId,
} from './apiKeys';
import {
  base64ToBlob,
  blobToBase64,
  blobToDataUrl,
  enforceAspectRatioNoDistort,
  normalizeImageBlob,
} from './storage';
import { runLocalStudioArtEngine } from './localArtEngine';
import { renderFinalExport } from './imageProcessing';

export class ZeroGpuQuotaError extends Error {
  readonly code = 'ZEROGPU_QUOTA';
  constructor(message: string) {
    super(message);
    this.name = 'ZeroGpuQuotaError';
  }
}

export type StylizeRequest = {
  sourceBlob: Blob;
  sourceMimeType: string;
  sourceWidth: number;
  sourceHeight: number;
  styleRefBlob?: Blob | null;
  styleId: string;
  stylePromptCore: string;
  customNote?: string;
  isCustomStyle?: boolean;
  identityLock: boolean;
  hdDetailBoost: boolean;
  intensityPercent: number; // 10..100
  aspectRatio: string; // 'original' | '1:1' | '16:9' | ...
  modelId: string;
  apiKeys: ApiKeyConfig;
  seed?: number;
  onStatus?: (message: string) => void;
};

export type StylizeResult = {
  blob: Blob;
  mimeType: string;
  actualModelId: string;
  actualModelName: string;
  usedFallback: boolean;
  fallbackNote?: string;
  finalPrompt: string;
};

// Target dimensions (multiples of 16) for all 9 aspect ratios
export function resolveTargetDimensions(
  aspectRatio: string,
  srcW: number,
  srcH: number,
): { width: number; height: number; ratioLabel: string } {
  const round16 = (n: number) => Math.max(512, Math.min(1280, Math.round(n / 16) * 16));

  const map: Record<string, [number, number]> = {
    '1:1': [1024, 1024],
    '16:9': [1280, 720],
    '9:16': [720, 1280],
    '4:3': [1152, 864],
    '3:4': [864, 1152],
    '3:2': [1200, 800],
    '2:3': [800, 1200],
    '21:9': [1280, 544],
  };

  if (aspectRatio !== 'original' && map[aspectRatio]) {
    const [w, h] = map[aspectRatio];
    return { width: w, height: h, ratioLabel: aspectRatio };
  }

  const safeW = srcW > 0 ? srcW : 1024;
  const safeH = srcH > 0 ? srcH : 1024;
  const scale = 1024 / Math.max(safeW, safeH);
  const w = round16(safeW * scale);
  const h = round16(safeH * scale);

  const target = safeW / safeH;
  const candidates: Array<{ label: string; val: number }> = [
    { label: '1:1', val: 1 },
    { label: '16:9', val: 16 / 9 },
    { label: '9:16', val: 9 / 16 },
    { label: '4:3', val: 4 / 3 },
    { label: '3:4', val: 3 / 4 },
    { label: '3:2', val: 3 / 2 },
    { label: '2:3', val: 2 / 3 },
    { label: '21:9', val: 21 / 9 },
  ];
  let best = candidates[0];
  for (const c of candidates) {
    if (Math.abs(c.val - target) < Math.abs(best.val - target)) {
      best = c;
    }
  }
  return { width: w, height: h, ratioLabel: best.label };
}

/**
 * Craft high-precision art-directed prompt with explicit Identity Lock, Style Reference
 * instructions, intensity calibration, and quality finish.
 */
export function buildCraftedPrompt(req: StylizeRequest): string {
  const parts: string[] = [];
  const hasStyleRef = Boolean(req.styleRefBlob);

  if (req.identityLock) {
    parts.push(
      hasStyleRef
        ? 'Strictly preserve the exact subject, facial features, eyes, expression, hair silhouette, pose, clothing, and spatial composition of the first image.'
        : 'Strictly preserve the exact subject, facial features, eyes, expression, hairstyle, pose, clothing structure, and spatial composition of the input image.',
    );
  } else {
    parts.push(
      'Keep the main subject, pose, and recognizable layout of the input image while creatively reinterpreting the scene.',
    );
  }

  if (hasStyleRef) {
    parts.push(
      'Transfer the exact artistic style, color palette, brushwork texture, lighting mood, and rendering technique from the second reference image onto the first image.',
    );
  }

  const styleCore = req.stylePromptCore.trim();
  if (req.isCustomStyle && styleCore) {
    parts.push(`Restyle the entire image into: ${styleCore}.`);
  } else if (styleCore) {
    parts.push(`Restyle the entire image into ${styleCore}.`);
  }

  const note = req.customNote?.trim();
  if (note) {
    parts.push(`Additional artistic direction: ${note}.`);
  }

  parts.push(getIntensityInstruction(req.intensityPercent));

  if (req.aspectRatio !== 'original') {
    parts.push(
      `Compose cleanly for a ${req.aspectRatio} frame without stretching, squashing, or cropping out the main subject.`,
    );
  }

  if (req.hdDetailBoost) {
    parts.push(
      'Masterpiece high-resolution finish, crisp fine textures, coherent natural lighting, accurate anatomy, clean edges, zero artifacts, no text or watermarks.',
    );
  }

  return parts.join(' ');
}

function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function smartFetch(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    useProxyOnWeb?: boolean;
    timeoutMs?: number;
  },
): Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
  blob: () => Promise<Blob>;
}> {
  const {
    method = 'POST',
    headers = {},
    body,
    useProxyOnWeb = false,
    timeoutMs = 95_000,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const canUseVercelProxy =
    useProxyOnWeb &&
    !isTauriDesktop() &&
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    !window.location.hostname.includes('localhost') &&
    window.location.hostname !== '127.0.0.1';

  try {
    if (canUseVercelProxy) {
      const proxyRes = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, method, headers, body }),
        signal: controller.signal,
      });
      const ct = proxyRes.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const cloned = await proxyRes.text();
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(cloned) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
        if (
          parsed &&
          parsed._proxiedImage === true &&
          typeof parsed.base64 === 'string'
        ) {
          const mime =
            typeof parsed.mimeType === 'string' ? parsed.mimeType : 'image/png';
          const imgBlob = base64ToBlob(parsed.base64, mime);
          return {
            ok: proxyRes.ok,
            status: proxyRes.status,
            json: async () => parsed,
            text: async () => cloned,
            blob: async () => imgBlob,
          };
        }
        return {
          ok: proxyRes.ok,
          status: proxyRes.status,
          json: async () => parsed ?? JSON.parse(cloned),
          text: async () => cloned,
          blob: async () => new Blob([cloned], { type: ct }),
        };
      }
      const txt = await proxyRes.text();
      return {
        ok: proxyRes.ok,
        status: proxyRes.status,
        json: async () => JSON.parse(txt),
        text: async () => txt,
        blob: async () => new Blob([txt], { type: ct }),
      };
    }

    return await fetch(url, {
      method,
      headers,
      body:
        method !== 'GET' && body !== undefined
          ? typeof body === 'string'
            ? body
            : JSON.stringify(body)
          : undefined,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function isRateLimitError(status: number, message: string): boolean {
  if (status === 429 || status === 402 || status === 503) return true;
  const low = message.toLowerCase();
  return (
    low.includes('429') ||
    low.includes('quota') ||
    low.includes('rate limit') ||
    low.includes('resource_exhausted') ||
    low.includes('too many requests') ||
    low.includes('exceeded your zerogpu')
  );
}

function isZeroGpuQuotaText(message: string): boolean {
  const low = message.toLowerCase();
  return (
    low.includes('exceeded your zerogpu') ||
    low.includes('zerogpu runs limit') ||
    low.includes('zerogpu quota')
  );
}

async function withKeyRotation<T>(
  provider: ProviderId,
  apiKeys: ApiKeyConfig,
  onStatus: ((msg: string) => void) | undefined,
  fn: (apiKey: string, index: number, total: number) => Promise<T>,
): Promise<T> {
  const keys = getRotatedKeys(provider, apiKeys);
  if (keys.length === 0) {
    throw new Error(`Chưa nhập API Key cho ${provider}.`);
  }

  let lastErr: unknown = null;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    try {
      return await fn(key, i, keys.length);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number })?.status ?? 0;
      if (isRateLimitError(status, msg)) {
        markKeyRateLimited(provider, key);
        if (i + 1 < keys.length) {
          onStatus?.(`Key #${i + 1} (${provider}) chạm hạn mức, tự xoay sang Key #${i + 2}...`);
          continue;
        }
      }
      if (
        (status === 401 || status === 403 || msg.includes('401') || msg.includes('API key')) &&
        i + 1 < keys.length
      ) {
        onStatus?.(`Key #${i + 1} (${provider}) không hợp lệ, thử Key #${i + 2}...`);
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Tất cả API key của ${provider} đều gặp lỗi.`);
}

async function extractGradioImageBlob(
  rawData: unknown,
): Promise<{ blob: Blob; mimeType: string }> {
  const resolveVal = async (
    val: unknown,
  ): Promise<{ blob: Blob; mimeType: string } | null> => {
    if (!val) return null;
    if (typeof val === 'string') {
      if (val.startsWith('data:image/')) {
        const mimeMatch = val.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/png';
        return { blob: base64ToBlob(val, mime), mimeType: mime };
      }
      if (val.startsWith('http://') || val.startsWith('https://')) {
        const res = await fetch(val);
        if (!res.ok) throw new Error(`Không tải được ảnh kết quả (HTTP ${res.status})`);
        const blob = await res.blob();
        return { blob, mimeType: blob.type || 'image/png' };
      }
      if (val.length > 200 && !val.includes(' ')) {
        return { blob: base64ToBlob(val, 'image/png'), mimeType: 'image/png' };
      }
      return null;
    }

    if (Array.isArray(val)) {
      for (const item of val) {
        const found = await resolveVal(item);
        if (found) return found;
      }
      return null;
    }

    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      if (obj.url) {
        const found = await resolveVal(obj.url);
        if (found) return found;
      }
      if (obj.image) {
        const found = await resolveVal(obj.image);
        if (found) return found;
      }
      if (obj.data) {
        const found = await resolveVal(obj.data);
        if (found) return found;
      }
    }
    return null;
  };

  const extracted = await resolveVal(rawData);
  if (!extracted || extracted.blob.size < 512) {
    throw new Error('Space không trả về dữ liệu ảnh hợp lệ.');
  }
  return extracted;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`${label} quá thời gian chờ (${Math.round(ms / 1000)}s).`)),
        ms,
      ),
    ),
  ]);
}

function firstGradioOutput(result: { data?: unknown }): unknown {
  return Array.isArray(result.data) ? result.data[0] : result.data;
}

async function connectGradioWithOptionalTokens(
  spaceId: string,
  apiKeys: ApiKeyConfig,
  onStatus: ((msg: string) => void) | undefined,
  runPredict: (client: Client) => Promise<unknown>,
): Promise<{ blob: Blob; mimeType: string }> {
  const hfTokens = getRotatedKeys('huggingface', apiKeys);
  const attempts: Array<string | undefined> = hfTokens.length > 0 ? hfTokens : [undefined];

  let lastErr: unknown = null;
  for (let i = 0; i < attempts.length; i++) {
    const token = attempts[i];
    try {
      const client = await withTimeout(
        token
          ? Client.connect(spaceId, { token: token as `hf_${string}` })
          : Client.connect(spaceId),
        25_000,
        `Kết nối ${spaceId}`,
      );
      const raw = await withTimeout(runPredict(client), 110_000, `Xử lý ${spaceId}`);
      return await extractGradioImageBlob(raw);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (token && isRateLimitError(0, msg)) {
        markKeyRateLimited('huggingface', token);
        if (i + 1 < attempts.length) {
          onStatus?.(`HF Token #${i + 1} hết hạn mức ZeroGPU, tự xoay sang Token #${i + 2}...`);
          continue;
        }
      }
      if (isZeroGpuQuotaText(msg)) {
        throw new ZeroGpuQuotaError(msg);
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Lỗi kết nối ${spaceId}`);
}

async function describeSourceImageWithGemini(
  sourceBlob: Blob,
  sourceMimeType: string,
  apiKeys: ApiKeyConfig,
  onStatus?: (msg: string) => void,
): Promise<string | null> {
  const geminiKeys = getRotatedKeys('gemini', apiKeys);
  if (geminiKeys.length === 0) return null;

  try {
    onStatus?.('Đang dùng Gemini Vision phân tích chi tiết chủ thể & ánh sáng...');
    const base64 = await blobToBase64(sourceBlob);
    return await withKeyRotation('gemini', apiKeys, onStatus, async (apiKey) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await smartFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          contents: [
            {
              parts: [
                {
                  text: 'Describe this image in concise, vivid English (max 95 words) so an AI generator can recreate the exact same subject: include person/object details, facial features, expression, hairstyle, clothing, pose, camera framing, background elements, and lighting direction. Do not add artistic style words.',
                },
                {
                  inlineData: {
                    mimeType: sourceMimeType || 'image/jpeg',
                    data: base64,
                  },
                },
              ],
            },
          ],
        },
        timeoutMs: 25_000,
      });

      if (!res.ok) {
        const errText = await res.text();
        const err = new Error(`Gemini Vision HTTP ${res.status}: ${errText.slice(0, 140)}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return (
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join(' ')
          .trim() || null
      );
    });
  } catch {
    return null;
  }
}

// ---------- Tier 1: FLUX.2 & SOTA Img2Img Providers ----------

async function runFlux2Klein9B(
  req: StylizeRequest,
  normBlob: Blob,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.('Đang chuyển đổi sắc nét bằng FLUX.2-klein-9B (ZeroGPU)...');
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const gallery = [{ image: handle_file(normBlob), caption: null }];
  if (normStyleRef) {
    gallery.push({ image: handle_file(normStyleRef), caption: null });
  }

  return await connectGradioWithOptionalTokens(
    'black-forest-labs/FLUX.2-klein-9B',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/generate', {
        prompt: craftedPrompt,
        input_images: gallery,
        mode_choice: 'Distilled (4 steps)',
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        width: dims.width,
        height: dims.height,
        num_inference_steps: 4,
        guidance_scale: 1,
        prompt_upsampling: false,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runFlux2Dev(
  req: StylizeRequest,
  normBlob: Blob,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.('Đang xử lý độ phân giải cao bằng FLUX.2-dev Pro (28 bước)...');
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const gallery = [{ image: handle_file(normBlob), caption: null }];
  if (normStyleRef) {
    gallery.push({ image: handle_file(normStyleRef), caption: null });
  }
  const guidance = Number((3.2 + ((req.intensityPercent - 10) / 90) * 1.6).toFixed(2));

  return await connectGradioWithOptionalTokens(
    'black-forest-labs/FLUX.2-dev',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/infer', {
        prompt: craftedPrompt,
        input_images: gallery,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        width: dims.width,
        height: dims.height,
        num_inference_steps: 28,
        guidance_scale: guidance,
        prompt_upsampling: false,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runFluxKontextZeroGPU(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.('Đang giữ nét gốc & vẽ lại bằng FLUX.1-Kontext-Dev (28 bước)...');
  // Calibrated to official BFL sweet spot (default 2.5, range 2.1..3.3 avoids overcooking faces)
  const guidanceScale = Number((2.1 + ((req.intensityPercent - 10) / 90) * 1.2).toFixed(2));

  return await connectGradioWithOptionalTokens(
    'black-forest-labs/FLUX.1-Kontext-Dev',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/infer', {
        input_image: handle_file(normBlob),
        prompt: craftedPrompt,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        guidance_scale: guidanceScale,
        steps: 28,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runFireRedFastZeroGPU(
  req: StylizeRequest,
  normBlob: Blob,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.('Đang xử lý ảnh gốc với FireRed-Image-Edit 1.1 (8 bước sắc nét)...');
  const srcUrl = await blobToDataUrl(normBlob);
  const images = [srcUrl];
  if (normStyleRef) {
    images.push(await blobToDataUrl(normStyleRef));
  }
  const guidanceScale = Number((1.0 + ((req.intensityPercent - 10) / 90) * 0.6).toFixed(2));

  return await connectGradioWithOptionalTokens(
    'prithivMLmods/FireRed-Image-Edit-1.0-Fast',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/edit_image', {
        images_b64_json: JSON.stringify(images),
        prompt: craftedPrompt,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        guidance_scale: guidanceScale,
        steps: 8,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runFluxStyleShaping(
  req: StylizeRequest,
  normBlob: Blob,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.('Đang tách cấu trúc & áp phong cách bằng FLUX Style Shaping...');
  const styleStrength = Number((0.25 + ((req.intensityPercent - 10) / 90) * 0.65).toFixed(2));
  const depthStrength = req.identityLock ? 18 : 12;

  return await connectGradioWithOptionalTokens(
    'multimodalart/flux-style-shaping',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/generate_image', {
        prompt: craftedPrompt,
        structure_image: handle_file(normBlob),
        style_image: handle_file(normStyleRef ?? normBlob),
        depth_strength: depthStrength,
        style_strength: styleStrength,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runQwenImageEditGallerySpace(
  spaceId: 'Qwen/Qwen-Image-Edit-2511' | 'Qwen/Qwen-Image-Edit-2509',
  req: StylizeRequest,
  normBlob: Blob,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  if (
    getRotatedKeys('siliconflow', req.apiKeys).length > 0 &&
    spaceId === 'Qwen/Qwen-Image-Edit-2509'
  ) {
    try {
      return await runSiliconFlowImage('Qwen/Qwen-Image-Edit-2509', req, normBlob, craftedPrompt, true);
    } catch {
      // Fall through
    }
  }
  if (getRotatedKeys('modelscope', req.apiKeys).length > 0) {
    try {
      return await runModelScopeQwenEdit(spaceId, req, normBlob, craftedPrompt);
    } catch {
      // Fall through
    }
  }

  req.onStatus?.(`Đang xử lý ảnh gốc với ${spaceId} (ZeroGPU)...`);
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const trueGuidance = Number((2.8 + ((req.intensityPercent - 10) / 90) * 2.4).toFixed(2));
  const gallery = [{ image: handle_file(normBlob), caption: null }];
  if (normStyleRef) {
    gallery.push({ image: handle_file(normStyleRef), caption: null });
  }

  return await connectGradioWithOptionalTokens(spaceId, req.apiKeys, req.onStatus, async (client) => {
    const result = await client.predict('/infer', {
      images: gallery,
      prompt: craftedPrompt,
      seed: req.seed ?? 0,
      randomize_seed: req.seed === undefined,
      true_guidance_scale: trueGuidance,
      num_inference_steps: 32,
      height: dims.height,
      width: dims.width,
      rewrite_prompt: false,
    });
    return firstGradioOutput(result);
  });
}

async function runQwenImageEditClassic(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  if (getRotatedKeys('siliconflow', req.apiKeys).length > 0) {
    try {
      return await runSiliconFlowImage('Qwen/Qwen-Image-Edit', req, normBlob, craftedPrompt, true);
    } catch {
      // Fall through
    }
  }
  if (getRotatedKeys('modelscope', req.apiKeys).length > 0) {
    try {
      return await runModelScopeQwenEdit('Qwen/Qwen-Image-Edit', req, normBlob, craftedPrompt);
    } catch {
      // Fall through
    }
  }

  req.onStatus?.('Đang xử lý ảnh gốc với Qwen/Qwen-Image-Edit (ZeroGPU)...');
  const trueGuidance = Number((2.8 + ((req.intensityPercent - 10) / 90) * 2.4).toFixed(2));
  return await connectGradioWithOptionalTokens(
    'Qwen/Qwen-Image-Edit',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/infer', {
        image: handle_file(normBlob),
        prompt: craftedPrompt,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        true_guidance_scale: trueGuidance,
        num_inference_steps: 32,
        rewrite_prompt: false,
      });
      return firstGradioOutput(result);
    },
  );
}

// ---------- Tier 2: Google Gemini / Nano Banana ----------

async function runGeminiImage(
  modelName: 'gemini-2.5-flash-image' | 'gemini-3.1-flash-image' | 'gemini-nano-banana-2.1',
  req: StylizeRequest,
  normBlob: Blob,
  normMime: string,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.(`Đang gửi ảnh gốc tới Google ${modelName}...`);
  const base64 = await blobToBase64(normBlob);
  const styleRefB64 = normStyleRef ? await blobToBase64(normStyleRef) : null;
  const styleRefMime = normStyleRef?.type || 'image/jpeg';
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);

  return await withKeyRotation('gemini', req.apiKeys, req.onStatus, async (apiKey) => {
    const callInteractions = async (): Promise<{ blob: Blob; mimeType: string }> => {
      const inputItems: Array<Record<string, unknown>> = [
        { type: 'text', text: craftedPrompt },
        { type: 'image', mime_type: normMime, data: base64 },
      ];
      if (styleRefB64) {
        inputItems.push({ type: 'image', mime_type: styleRefMime, data: styleRefB64 });
      }
      const payload: Record<string, unknown> = {
        model: modelName,
        input: inputItems,
        response_format: {
          type: 'image',
          ...(req.aspectRatio !== 'original' ? { aspect_ratio: dims.ratioLabel } : {}),
        },
      };
      const res = await smartFetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: payload,
        timeoutMs: 90_000,
      });
      if (!res.ok) {
        const txt = await res.text();
        const err = new Error(`Gemini Interactions HTTP ${res.status}: ${txt.slice(0, 180)}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      const data = (await res.json()) as {
        output_image?: { data?: string; mime_type?: string };
        outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
      };
      const imgData =
        data.output_image?.data ??
        data.outputs?.find((o) => o.type === 'image' && o.data)?.data;
      const mime =
        data.output_image?.mime_type ??
        data.outputs?.find((o) => o.type === 'image')?.mime_type ??
        'image/png';
      if (!imgData) throw new Error('Gemini Interactions không trả về ảnh.');
      return { blob: base64ToBlob(imgData, mime), mimeType: mime };
    };

    const callGenerateContent = async (): Promise<{ blob: Blob; mimeType: string }> => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const generationConfig: Record<string, unknown> = {
        responseModalities: ['IMAGE', 'TEXT'],
      };
      if (req.aspectRatio !== 'original') {
        generationConfig.imageConfig = { aspectRatio: dims.ratioLabel };
      }

      const contentParts: Array<Record<string, unknown>> = [
        { text: craftedPrompt },
        { inlineData: { mimeType: normMime, data: base64 } },
      ];
      if (styleRefB64) {
        contentParts.push({ inlineData: { mimeType: styleRefMime, data: styleRefB64 } });
      }

      const res = await smartFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: {
          contents: [{ parts: contentParts }],
          generationConfig,
        },
        timeoutMs: 90_000,
      });

      if (!res.ok) {
        const txt = await res.text();
        const err = new Error(`Gemini HTTP ${res.status}: ${txt.slice(0, 180)}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { data?: string; mimeType?: string };
              inline_data?: { data?: string; mime_type?: string };
            }>;
          };
        }>;
      };

      const parts = data.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) {
        const inline = p.inlineData ?? p.inline_data;
        if (inline?.data) {
          const mime =
            ('mimeType' in inline && inline.mimeType) ||
            ('mime_type' in inline && inline.mime_type) ||
            'image/png';
          return { blob: base64ToBlob(inline.data, mime), mimeType: mime };
        }
      }
      throw new Error(`Model ${modelName} không trả về dữ liệu ảnh.`);
    };

    if (modelName === 'gemini-nano-banana-2.1') {
      try {
        return await callInteractions();
      } catch (err) {
        const status = (err as { status?: number })?.status ?? 0;
        if (status === 429 || status === 401 || status === 403) throw err;
        return await callGenerateContent();
      }
    }
    try {
      return await callGenerateContent();
    } catch (err) {
      const status = (err as { status?: number })?.status ?? 0;
      if (status === 429 || status === 401 || status === 403) throw err;
      if (modelName === 'gemini-3.1-flash-image') {
        return await callInteractions();
      }
      throw err;
    }
  });
}

// ---------- Tier 3 & 4 Cloud / Offline Providers ----------

async function runSiliconFlowImage(
  model: string,
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
  supportsImageInput: boolean,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.(`Đang tạo ảnh tốc độ cao qua SiliconFlow (${model})...`);
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const dataUrl = supportsImageInput ? await blobToDataUrl(normBlob) : undefined;
  let promptToUse = craftedPrompt;

  if (!supportsImageInput) {
    const desc = await describeSourceImageWithGemini(
      normBlob,
      normBlob.type || 'image/jpeg',
      req.apiKeys,
      req.onStatus,
    );
    if (desc) {
      promptToUse = `Subject from original photo: ${desc}. Artistic transformation: ${craftedPrompt}`;
    }
  }

  return await withKeyRotation('siliconflow', req.apiKeys, req.onStatus, async (apiKey) => {
    const body: Record<string, unknown> = {
      model,
      prompt: promptToUse,
      image_size: `${dims.width}x${dims.height}`,
      batch_size: 1,
      num_inference_steps: model.includes('schnell') ? 4 : 25,
      guidance_scale: Number((4.0 + ((req.intensityPercent - 10) / 90) * 3.5).toFixed(1)),
    };
    if (dataUrl) body.image = dataUrl;

    const res = await smartFetch('https://api.siliconflow.cn/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body,
      useProxyOnWeb: true,
      timeoutMs: 90_000,
    });

    if (!res.ok) {
      const txt = await res.text();
      const err = new Error(`SiliconFlow HTTP ${res.status}: ${txt.slice(0, 180)}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    const data = (await res.json()) as {
      images?: Array<{ url?: string; b64_json?: string }>;
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const item = data.images?.[0] ?? data.data?.[0];
    if (item?.b64_json) {
      return { blob: base64ToBlob(item.b64_json, 'image/png'), mimeType: 'image/png' };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      if (!imgRes.ok) throw new Error('Không tải được ảnh từ SiliconFlow URL.');
      const blob = await imgRes.blob();
      return { blob, mimeType: blob.type || 'image/png' };
    }
    throw new Error('SiliconFlow không trả về ảnh hợp lệ.');
  });
}

async function runModelScopeQwenEdit(
  model: string,
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  req.onStatus?.(`Đang xử lý ảnh gốc qua ModelScope (${model})...`);
  const dataUrl = await blobToDataUrl(normBlob);
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);

  return await withKeyRotation('modelscope', req.apiKeys, req.onStatus, async (apiKey) => {
    const res = await smartFetch('https://api-inference.modelscope.cn/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: {
        model,
        prompt: craftedPrompt,
        image: dataUrl,
        size: `${dims.width}x${dims.height}`,
      },
      useProxyOnWeb: true,
      timeoutMs: 90_000,
    });

    if (!res.ok) {
      const txt = await res.text();
      const err = new Error(`ModelScope HTTP ${res.status}: ${txt.slice(0, 180)}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const data = (await res.json()) as {
      images?: Array<{ url?: string; b64_json?: string }>;
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const item = data.images?.[0] ?? data.data?.[0];
    if (item?.b64_json) {
      return { blob: base64ToBlob(item.b64_json, 'image/png'), mimeType: 'image/png' };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      if (!imgRes.ok) throw new Error('Không tải được ảnh từ ModelScope.');
      const blob = await imgRes.blob();
      return { blob, mimeType: blob.type || 'image/png' };
    }
    throw new Error('ModelScope không trả về ảnh.');
  });
}

async function runTogetherFluxFree(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const desc = await describeSourceImageWithGemini(
    normBlob,
    normBlob.type || 'image/jpeg',
    req.apiKeys,
    req.onStatus,
  );
  const fullPrompt = desc
    ? `Recreate this exact scene and subject (${desc}) transformed into: ${craftedPrompt}`
    : craftedPrompt;

  req.onStatus?.('Đang tạo ảnh nhanh qua Together AI (FLUX.1-schnell-Free)...');
  return await withKeyRotation('together', req.apiKeys, req.onStatus, async (apiKey) => {
    const res = await smartFetch('https://api.together.xyz/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: {
        model: 'black-forest-labs/FLUX.1-schnell-Free',
        prompt: fullPrompt,
        width: dims.width,
        height: dims.height,
        steps: 4,
        n: 1,
        response_format: 'b64_json',
      },
      useProxyOnWeb: true,
      timeoutMs: 60_000,
    });

    if (!res.ok) {
      const txt = await res.text();
      const err = new Error(`Together AI HTTP ${res.status}: ${txt.slice(0, 180)}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const item = data.data?.[0];
    if (item?.b64_json) {
      return { blob: base64ToBlob(item.b64_json, 'image/png'), mimeType: 'image/png' };
    }
    if (item?.url) {
      const imgRes = await fetch(item.url);
      if (!imgRes.ok) throw new Error('Không tải được ảnh từ Together AI.');
      const blob = await imgRes.blob();
      return { blob, mimeType: blob.type || 'image/png' };
    }
    throw new Error('Together AI không trả về ảnh.');
  });
}

async function runHfFluxSchnell(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  if (getRotatedKeys('siliconflow', req.apiKeys).length > 0) {
    try {
      return await runSiliconFlowImage('black-forest-labs/FLUX.1-schnell', req, normBlob, craftedPrompt, false);
    } catch {
      // Fall through
    }
  }
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const desc = await describeSourceImageWithGemini(
    normBlob,
    normBlob.type || 'image/jpeg',
    req.apiKeys,
    req.onStatus,
  );
  const fullPrompt = desc ? `Subject and scene: ${desc}. ${craftedPrompt}` : craftedPrompt;

  req.onStatus?.('Đang tạo ảnh nhanh với FLUX.1-schnell (ZeroGPU)...');
  return await connectGradioWithOptionalTokens(
    'black-forest-labs/FLUX.1-schnell',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/infer', {
        prompt: fullPrompt,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        width: dims.width,
        height: dims.height,
        num_inference_steps: 4,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runHfQwenImage(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  if (getRotatedKeys('siliconflow', req.apiKeys).length > 0) {
    try {
      return await runSiliconFlowImage('Qwen/Qwen-Image', req, normBlob, craftedPrompt, false);
    } catch {
      // Fall through
    }
  }
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const supportedRatios = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3'];
  const qwenRatio = supportedRatios.includes(dims.ratioLabel) ? dims.ratioLabel : '1:1';
  const desc = await describeSourceImageWithGemini(
    normBlob,
    normBlob.type || 'image/jpeg',
    req.apiKeys,
    req.onStatus,
  );
  const fullPrompt = desc ? `Subject and scene: ${desc}. ${craftedPrompt}` : craftedPrompt;

  req.onStatus?.('Đang tạo ảnh với Qwen/Qwen-Image (ZeroGPU)...');
  return await connectGradioWithOptionalTokens(
    'Qwen/Qwen-Image',
    req.apiKeys,
    req.onStatus,
    async (client) => {
      const result = await client.predict('/infer', {
        prompt: fullPrompt,
        seed: req.seed ?? 0,
        randomize_seed: req.seed === undefined,
        aspect_ratio: qwenRatio,
        guidance_scale: Number((2.8 + ((req.intensityPercent - 10) / 90) * 3.0).toFixed(1)),
        num_inference_steps: 30,
        prompt_enhance: true,
      });
      return firstGradioOutput(result);
    },
  );
}

async function runPollinations(
  req: StylizeRequest,
  normBlob: Blob,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  const dims = resolveTargetDimensions(req.aspectRatio, req.sourceWidth, req.sourceHeight);
  const desc = await describeSourceImageWithGemini(
    normBlob,
    normBlob.type || 'image/jpeg',
    req.apiKeys,
    req.onStatus,
  );
  const fullPrompt = desc ? `${desc}. ${craftedPrompt}` : craftedPrompt;

  req.onStatus?.('Đang tạo ảnh qua Pollinations.ai (FLUX)...');
  const seed = req.seed ?? Math.floor(Math.random() * 1_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt.slice(0, 900))}?width=${dims.width}&height=${dims.height}&model=flux&nologo=true&seed=${seed}`;
  const res = await smartFetch(url, { method: 'GET', timeoutMs: 45_000 });

  if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
  const blob = await res.blob();
  if (!blob.type.startsWith('image/') || blob.size < 1024) {
    throw new Error('Pollinations không trả về ảnh hợp lệ.');
  }
  return { blob, mimeType: blob.type || 'image/jpeg' };
}

// ---------- Dispatch & Quality-Preserving Fallback Orchestrator ----------

async function executeSingleModel(
  modelId: string,
  req: StylizeRequest,
  normBlob: Blob,
  normMime: string,
  normStyleRef: Blob | null,
  craftedPrompt: string,
): Promise<{ blob: Blob; mimeType: string }> {
  switch (modelId) {
    case 'flux2-klein-9b':
      return runFlux2Klein9B(req, normBlob, normStyleRef, craftedPrompt);
    case 'flux-kontext-free':
      return runFluxKontextZeroGPU(req, normBlob, craftedPrompt);
    case 'flux2-dev':
      return runFlux2Dev(req, normBlob, normStyleRef, craftedPrompt);
    case 'firered-edit-fast':
      return runFireRedFastZeroGPU(req, normBlob, normStyleRef, craftedPrompt);
    case 'flux-style-shaping':
      return runFluxStyleShaping(req, normBlob, normStyleRef, craftedPrompt);
    case 'qwen-image-edit-2511':
      return runQwenImageEditGallerySpace(
        'Qwen/Qwen-Image-Edit-2511',
        req,
        normBlob,
        normStyleRef,
        craftedPrompt,
      );
    case 'qwen-image-edit-2509':
      return runQwenImageEditGallerySpace(
        'Qwen/Qwen-Image-Edit-2509',
        req,
        normBlob,
        normStyleRef,
        craftedPrompt,
      );
    case 'qwen-image-edit':
      return runQwenImageEditClassic(req, normBlob, craftedPrompt);
    case 'gemini-2.5-flash-image':
      return runGeminiImage(
        'gemini-2.5-flash-image',
        req,
        normBlob,
        normMime,
        normStyleRef,
        craftedPrompt,
      );
    case 'gemini-3.1-flash-image':
      return runGeminiImage(
        'gemini-3.1-flash-image',
        req,
        normBlob,
        normMime,
        normStyleRef,
        craftedPrompt,
      );
    case 'gemini-nano-banana-2.1':
      return runGeminiImage(
        'gemini-nano-banana-2.1',
        req,
        normBlob,
        normMime,
        normStyleRef,
        craftedPrompt,
      );
    case 'siliconflow-kolors':
      return runSiliconFlowImage('Kwai-Kolors/Kolors', req, normBlob, craftedPrompt, true);
    case 'together-flux-schnell-free':
      return runTogetherFluxFree(req, normBlob, craftedPrompt);
    case 'hf-flux-schnell':
      return runHfFluxSchnell(req, normBlob, craftedPrompt);
    case 'hf-qwen-image':
      return runHfQwenImage(req, normBlob, craftedPrompt);
    case 'local-art-engine':
      req.onStatus?.('Đang xử lý ngay trên máy bằng Studio Art Engine...');
      return runLocalStudioArtEngine({
        sourceBlob: normBlob,
        styleId: req.styleId,
        intensityPercent: req.intensityPercent,
      });
    case 'pollinations-flux':
      return runPollinations(req, normBlob, craftedPrompt);
    default:
      return runFlux2Klein9B(req, normBlob, normStyleRef, craftedPrompt);
  }
}

function getModelMeta(id: string): AiModelOption {
  return AI_MODEL_CATALOG.find((m) => m.id === id) ?? AI_MODEL_CATALOG[0];
}

function buildImg2ImgSafeFallbackChain(
  selectedId: string,
  apiKeys: ApiKeyConfig,
  hasStyleRef: boolean,
): string[] {
  const chain: string[] = [selectedId];
  const pushUnique = (id: string) => {
    if (!chain.includes(id)) chain.push(id);
  };

  const primary = getModelMeta(selectedId);
  if (!apiKeys.autoFallback || primary.mode === 'offline') {
    return chain;
  }

  // Always prefer user's own high-quality Cloud Img2Img keys first on fallback
  if (getRotatedKeys('gemini', apiKeys).length > 0) {
    pushUnique('gemini-2.5-flash-image');
    pushUnique('gemini-3.1-flash-image');
  }
  if (getRotatedKeys('siliconflow', apiKeys).length > 0) {
    pushUnique('siliconflow-kolors');
  }

  // True SOTA Img2Img ZeroGPU Spaces (prioritize multi-image spaces if Style Ref is attached)
  if (hasStyleRef) {
    pushUnique('flux2-klein-9b');
    pushUnique('firered-edit-fast');
    pushUnique('flux-style-shaping');
    pushUnique('flux2-dev');
  } else {
    pushUnique('flux2-klein-9b');
    pushUnique('flux-kontext-free');
    pushUnique('firered-edit-fast');
    pushUnique('flux2-dev');
  }

  if (getRotatedKeys('huggingface', apiKeys).length > 0) {
    pushUnique('qwen-image-edit');
  }

  // Note: NEVER silently fall back from [Img2Img chuẩn] to blind text-only Pollinations!
  // Only allow T2I fallback when primary itself is T2I.
  if (primary.mode === 't2i') {
    pushUnique('pollinations-flux');
  }

  return chain;
}

export async function stylizeImage(req: StylizeRequest): Promise<StylizeResult> {
  req.onStatus?.('Đang chuẩn hóa ảnh chất lượng cao...');
  const normalized = await normalizeImageBlob(req.sourceBlob, 1280, 0.96);
  const normStyleRef = req.styleRefBlob
    ? (await normalizeImageBlob(req.styleRefBlob, 1024, 0.94)).blob
    : null;

  const craftedPrompt = buildCraftedPrompt(req);

  const primaryId = AI_MODEL_CATALOG.some((m) => m.id === req.modelId)
    ? req.modelId
    : AI_MODEL_CATALOG[0].id;

  const chain = buildImg2ImgSafeFallbackChain(
    primaryId,
    req.apiKeys,
    Boolean(normStyleRef),
  );

  const errors: string[] = [];
  let zeroGpuExhausted = false;

  for (let i = 0; i < chain.length; i++) {
    const candidateId = chain[i];
    const meta = getModelMeta(candidateId);

    // If ZeroGPU quota already hit on this IP/tokens, skip other ZeroGPU spaces cleanly
    if (zeroGpuExhausted && meta.isZeroGpu) {
      continue;
    }

    if (meta.requiresKey && getRotatedKeys(meta.requiresKey, req.apiKeys).length === 0) {
      if (i === 0 && !req.apiKeys.autoFallback) {
        throw new Error(
          `Model "${meta.shortName}" cần nhập API Key (${meta.requiresKey}). Nhấn "API Key" ở thanh trên để cấu hình miễn phí.`,
        );
      }
      errors.push(`${meta.shortName}: chưa nhập API Key`);
      continue;
    }

    try {
      if (i > 0) {
        req.onStatus?.(`Đang chuyển dự phòng sang ${meta.shortName}...`);
      }
      const raw = await executeSingleModel(
        candidateId,
        req,
        normalized.blob,
        normalized.mimeType,
        normStyleRef,
        craftedPrompt,
      );
      const finalBlob = await enforceAspectRatioNoDistort(raw.blob, req.aspectRatio);
      return {
        blob: finalBlob,
        mimeType: finalBlob.type || raw.mimeType || 'image/png',
        actualModelId: candidateId,
        actualModelName: meta.shortName,
        usedFallback: i > 0,
        fallbackNote:
          i > 0
            ? `Đã chuyển sang ${meta.shortName} do nguồn chính tạm bận`
            : undefined,
        finalPrompt: craftedPrompt,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof ZeroGpuQuotaError || isZeroGpuQuotaText(msg)) {
        zeroGpuExhausted = true;
        errors.push(`${meta.shortName}: hết hạn mức ZeroGPU theo IP`);
        if (!req.apiKeys.autoFallback) {
          throw new ZeroGpuQuotaError(
            'Hạn mức ZeroGPU miễn phí theo IP hiện đã hết. Hãy dán 1 Hugging Face Token (hf_...) hoặc Google Gemini Key miễn phí để tiếp tục Img2Img chất lượng cao, hoặc dùng Studio Art Engine (Offline tức thì).',
          );
        }
        continue;
      }
      errors.push(`${meta.shortName}: ${msg}`);
      if (!req.apiKeys.autoFallback) {
        throw new Error(msg);
      }
    }
  }

  if (zeroGpuExhausted) {
    throw new ZeroGpuQuotaError(
      'Hạn mức ZeroGPU miễn phí theo IP đã hết và bạn chưa cấu hình Gemini / SiliconFlow Key. Dán miễn phí 1 HF Token (hf_...) hoặc Gemini Key để mở khóa không giới hạn, hoặc chạy ngay bằng Studio Art Engine.',
    );
  }

  throw new Error(
    `Chưa thể chuyển đổi ảnh sau khi thử các nguồn Img2Img khả dụng. Chi tiết: ${errors.slice(0, 2).join(' • ')}`,
  );
}

/**
 * 2x HD Super-Resolution Upscaler:
 * Tries Real-ESRGAN AI on ZeroGPU first, and seamlessly falls back to local
 * 2-stage Lanczos + Luminance Unsharp Mask so 2x HD Upscale ALWAYS works reliably.
 */
export async function upscaleImage2xPro(
  inputBlob: Blob,
  apiKeys: ApiKeyConfig,
  onStatus?: (msg: string) => void,
): Promise<{ blob: Blob; mimeType: string; method: string }> {
  try {
    onStatus?.('Đang tăng độ phân giải 2× bằng AI Real-ESRGAN...');
    const aiRes = await connectGradioWithOptionalTokens(
      'Nick088/Real-ESRGAN_Pytorch',
      apiKeys,
      onStatus,
      async (client) => {
        const result = await client.predict('/predict', {
          img: handle_file(inputBlob),
          size_modifier: '2',
        });
        return firstGradioOutput(result);
      },
    );
    return { ...aiRes, method: 'AI Real-ESRGAN 2×' };
  } catch {
    onStatus?.('Đang tái tạo chi tiết 2× HD trực tiếp trên máy...');
    const smart = await renderFinalExport({
      styledBlob: inputBlob,
      scale: 2,
      mimeType: 'image/png',
    });
    return {
      blob: smart.blob,
      mimeType: 'image/png',
      method: 'Smart HD 2×',
    };
  }
}
