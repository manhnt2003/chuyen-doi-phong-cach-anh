/**
 * API Keys storage & Multi-Key Rotation manager.
 * Supports entering multiple API keys per provider (1 key per line)
 * and automatically rotating when a key encounters 429 / quota limits.
 */

export type ProviderId =
  | 'huggingface'
  | 'gemini'
  | 'siliconflow'
  | 'modelscope'
  | 'together';

export type ApiKeyConfig = {
  keys: Record<ProviderId, string>;
  autoFallback: boolean;
};

export const PROVIDER_META: Record<
  ProviderId,
  {
    name: string;
    badge: string;
    placeholder: string;
    signupUrl: string;
    signupLabel: string;
    description: string;
  }
> = {
  huggingface: {
    name: 'Hugging Face Token (ZeroGPU + HF Router)',
    badge: 'Tăng hạn mức ZeroGPU',
    placeholder: 'hf_xxxxxxxxxxxxxxxxxxxxxxxxxxxx\n(Mỗi dòng 1 token để tự xoay vòng)',
    signupUrl: 'https://huggingface.co/settings/tokens',
    signupLabel: 'Lấy HF Token miễn phí',
    description:
      'Không bắt buộc. Nhập Token miễn phí (Read) sẽ nhân nhiều lần hạn mức ZeroGPU cho Qwen-Image-Edit & FLUX.1-Kontext.',
  },
  gemini: {
    name: 'Google AI Studio (Gemini Image / Nano Banana)',
    badge: 'Hạng 2 • Hiểu ảnh gốc',
    placeholder: 'AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxx\n(Mỗi dòng 1 key để tự xoay vòng khi hết quota)',
    signupUrl: 'https://aistudio.google.com/apikey',
    signupLabel: 'Lấy Gemini Key miễn phí',
    description:
      'Hỗ trợ gemini-2.5-flash-image, gemini-3.1-flash-image, gemini-nano-banana-2.1 và tự động mô tả ảnh gốc cho các model T2I.',
  },
  siliconflow: {
    name: 'SiliconFlow (Kolors, Qwen-Image-Edit, FLUX)',
    badge: 'Hạng 1 & 3 • Tốc độ cao',
    placeholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxx\n(Mỗi dòng 1 key)',
    signupUrl: 'https://cloud.siliconflow.cn/account/ak',
    signupLabel: 'Lấy SiliconFlow Key',
    description:
      'Chạy cực nhanh Kwai-Kolors/Kolors (miễn phí/rẻ), Qwen-Image-Edit và FLUX.1-schnell.',
  },
  modelscope: {
    name: 'ModelScope (Qwen-Image-Edit Cloud)',
    badge: 'Hạng 1 • Miễn phí hàng ngày',
    placeholder: 'ms-xxxxxxxxxxxxxxxxxxxxxxxxxxxx\n(Mỗi dòng 1 token)',
    signupUrl: 'https://modelscope.cn/my/myaccesstoken',
    signupLabel: 'Lấy ModelScope Token',
    description:
      'API suy luận đám mây chính chủ Alibaba cho dòng Qwen-Image-Edit / Qwen-Image.',
  },
  together: {
    name: 'Together AI (FLUX.1-schnell-Free)',
    badge: 'Hạng 3 • Free Tier rộng',
    placeholder: 'tgp_v1_xxxxxxxxxxxxxxxxxxxxxxxx\n(Mỗi dòng 1 key)',
    signupUrl: 'https://api.together.xyz/settings/api-keys',
    signupLabel: 'Lấy Together AI Key',
    description:
      'Cung cấp FLUX.1-schnell-Free và FLUX.1-Kontext với tốc độ phản hồi cực nhanh.',
  },
};

const STORAGE_KEY = 'style-transfer.api-keys.v1';

const DEFAULT_CONFIG: ApiKeyConfig = {
  keys: {
    huggingface: '',
    gemini: '',
    siliconflow: '',
    modelscope: '',
    together: '',
  },
  autoFallback: true,
};

export function loadApiKeyConfig(): ApiKeyConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw) as Partial<ApiKeyConfig>;
    return {
      keys: {
        ...DEFAULT_CONFIG.keys,
        ...(parsed.keys ?? {}),
      },
      autoFallback:
        typeof parsed.autoFallback === 'boolean' ? parsed.autoFallback : true,
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveApiKeyConfig(config: ApiKeyConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage failures
  }
}

export function parseKeyList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

// Track round-robin offset & rate-limited cooldowns in memory
const rrCursor = new Map<ProviderId, number>();
const cooldownUntil = new Map<string, number>();

export function getRotatedKeys(provider: ProviderId, config: ApiKeyConfig): string[] {
  const all = parseKeyList(config.keys[provider]);
  if (all.length === 0) return [];

  const now = Date.now();
  const start = (rrCursor.get(provider) ?? 0) % all.length;
  const ordered: string[] = [];
  for (let i = 0; i < all.length; i++) {
    ordered.push(all[(start + i) % all.length]);
  }

  // Advance cursor for next request so load distributes evenly
  rrCursor.set(provider, (start + 1) % all.length);

  // Put non-rate-limited keys first, rate-limited keys last (in case cooldown just lifted)
  const fresh = ordered.filter((k) => (cooldownUntil.get(`${provider}:${k}`) ?? 0) <= now);
  const cooling = ordered.filter((k) => (cooldownUntil.get(`${provider}:${k}`) ?? 0) > now);
  return [...fresh, ...cooling];
}

export function markKeyRateLimited(provider: ProviderId, key: string, cooldownMs = 65_000): void {
  cooldownUntil.set(`${provider}:${key}`, Date.now() + cooldownMs);
}

export function countConfiguredKeys(config: ApiKeyConfig): number {
  let total = 0;
  for (const p of Object.keys(config.keys) as ProviderId[]) {
    total += parseKeyList(config.keys[p]).length;
  }
  return total;
}
