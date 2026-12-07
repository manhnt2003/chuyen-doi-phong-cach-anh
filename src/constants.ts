import type { ProviderId } from './services/apiKeys';

export type StylePreset = {
  id: string;
  label: string;
  description: string;
  prompt: string;
  accent: string;
};

export type ModelTier = 1 | 2 | 3 | 4;

export type AiModelOption = {
  id: string;
  label: string;
  shortName: string;
  tier: ModelTier;
  tierLabel: string;
  mode: 'img2img' | 't2i';
  modeTag: '[Img2Img chuẩn]' | '[Tái tạo từ mô tả]';
  requiresKey?: ProviderId;
  optionalKey?: ProviderId;
  freeZeroKey: boolean;
  description: string;
};

export const AI_MODEL_CATALOG: AiModelOption[] = [
  // Hạng 1 — Img2Img SOTA (Miễn phí không cần Key qua ZeroGPU + hỗ trợ Cloud Key)
  {
    id: 'flux-kontext-free',
    label: 'FLUX.1-Kontext-Dev (ZeroGPU Miễn phí) [Img2Img chuẩn]',
    shortName: 'FLUX.1-Kontext-Dev',
    tier: 1,
    tierLabel: 'Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'huggingface',
    freeZeroKey: true,
    description: 'Mặc định tốt nhất không cần API Key. Giữ nguyên gương mặt, tư thế, trang phục và bố cục ảnh gốc.',
  },
  {
    id: 'firered-edit-fast',
    label: 'FireRed-Image-Edit 1.0 Fast (ZeroGPU Miễn phí) [Img2Img chuẩn]',
    shortName: 'FireRed-Image-Edit Fast',
    tier: 1,
    tierLabel: 'Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'huggingface',
    freeZeroKey: true,
    description: 'Kiến trúc Qwen-Edit chưng cất 4 bước siêu tốc trên ZeroGPU, không cần API Key.',
  },
  {
    id: 'qwen-image-edit-2511',
    label: 'Qwen-Image-Edit-2511 (HF Token / Cloud) [Img2Img chuẩn]',
    shortName: 'Qwen-Image-Edit-2511',
    tier: 1,
    tierLabel: 'Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'huggingface',
    freeZeroKey: true,
    description: 'Phiên bản Qwen-Image-Edit mới nhất trên HF Space (tốt nhất khi có HF Token, SiliconFlow hoặc ModelScope Key).',
  },
  {
    id: 'qwen-image-edit-2509',
    label: 'Qwen-Image-Edit-2509 (HF Token / Cloud) [Img2Img chuẩn]',
    shortName: 'Qwen-Image-Edit-2509',
    tier: 1,
    tierLabel: 'Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'huggingface',
    freeZeroKey: true,
    description: 'Qwen-Image-Edit-2509 hỗ trợ chỉnh sửa & chuyển phong cách giữ chi tiết cao.',
  },
  {
    id: 'qwen-image-edit',
    label: 'Qwen-Image-Edit (SiliconFlow / ModelScope / HF) [Img2Img chuẩn]',
    shortName: 'Qwen-Image-Edit',
    tier: 1,
    tierLabel: 'Hạng 1 — Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    description: 'Tự ưu tiên SiliconFlow / ModelScope Cloud nếu có key, hoặc HF ZeroGPU.',
  },

  // Hạng 2 — Hiểu ảnh gốc thông minh hệ Google (tương tự Google Flow)
  {
    id: 'gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash Image • Nano Banana (Gemini Key) [Img2Img chuẩn]',
    shortName: 'Gemini 2.5 Flash Image',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    requiresKey: 'gemini',
    freeZeroKey: false,
    description: 'Gửi trực tiếp ảnh gốc inlineData tới Google AI Studio, hiểu ngữ cảnh cực tốt như Google Flow.',
  },
  {
    id: 'gemini-3.1-flash-image',
    label: 'Gemini 3.1 Flash Image (Gemini Key) [Img2Img chuẩn]',
    shortName: 'Gemini 3.1 Flash Image',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    requiresKey: 'gemini',
    freeZeroKey: false,
    description: 'Model tạo & chuyển đổi phong cách ảnh thế hệ mới của Google.',
  },
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Gemini Nano Banana 2.1 (Gemini Key) [Img2Img chuẩn]',
    shortName: 'Nano Banana 2.1',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    requiresKey: 'gemini',
    freeZeroKey: false,
    description: 'Nano Banana 2.1 chất lượng cao qua Gemini Interactions API.',
  },

  // Hạng 3 — Tốc độ cao & Free Tier rộng
  {
    id: 'siliconflow-kolors',
    label: 'Kwai-Kolors / Kolors (SiliconFlow Key) [Img2Img chuẩn]',
    shortName: 'Kwai-Kolors',
    tier: 3,
    tierLabel: 'Hạng 3 — Tốc độ cao & Free Tier rộng',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    requiresKey: 'siliconflow',
    freeZeroKey: false,
    description: 'Tốc độ cực nhanh trên SiliconFlow, hỗ trợ ảnh gốc và màu sắc nghệ thuật đẹp.',
  },
  {
    id: 'together-flux-schnell-free',
    label: 'FLUX.1-schnell-Free (Together Key) [Tái tạo từ mô tả]',
    shortName: 'FLUX.1-schnell-Free',
    tier: 3,
    tierLabel: 'Hạng 3 — Tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    requiresKey: 'together',
    freeZeroKey: false,
    description: 'Free tier rộng trên Together AI. Tự động dùng Gemini Vision đọc ảnh gốc nếu có Gemini Key.',
  },
  {
    id: 'hf-flux-schnell',
    label: 'FLUX.1-schnell (ZeroGPU / SiliconFlow) [Tái tạo từ mô tả]',
    shortName: 'FLUX.1-schnell',
    tier: 3,
    tierLabel: 'Hạng 3 — Tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    description: 'Tạo ảnh 4 bước cực nhanh, kết hợp Gemini Vision đọc chi tiết ảnh gốc nếu có key.',
  },
  {
    id: 'hf-qwen-image',
    label: 'Qwen-Image (ZeroGPU / SiliconFlow) [Tái tạo từ mô tả]',
    shortName: 'Qwen-Image',
    tier: 3,
    tierLabel: 'Hạng 3 — Tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    description: 'Model Qwen-Image chất lượng cao hỗ trợ đa tỷ lệ khung hình.',
  },

  // Hạng 4 — Dự phòng tức thì không cần API Key
  {
    id: 'pollinations-flux',
    label: 'Pollinations.ai • FLUX (Dự phòng tức thì) [Tái tạo từ mô tả]',
    shortName: 'Pollinations FLUX',
    tier: 4,
    tierLabel: 'Hạng 4 — Dự phòng tức thì (Không cần Key)',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    freeZeroKey: true,
    description: 'Hoạt động ngay không cần key và không xếp hàng. Sát ảnh gốc hơn khi có Gemini Key mô tả ảnh.',
  },
  {
    id: 'pollinations-kontext',
    label: 'Pollinations.ai • Kontext (Dự phòng) [Tái tạo từ mô tả]',
    shortName: 'Pollinations Kontext',
    tier: 4,
    tierLabel: 'Hạng 4 — Dự phòng tức thì (Không cần Key)',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    freeZeroKey: true,
    description: 'Kênh dự phòng tức thì không cần API Key từ Pollinations.ai.',
  },
];

export const DEFAULT_MODEL_ID = AI_MODEL_CATALOG[0].id;

export const IMAGE_MODELS = AI_MODEL_CATALOG.map((m) => m.id);
export const MODEL_DISPLAY_NAME = DEFAULT_MODEL_ID;

export const ASPECT_RATIOS = [
  { value: 'original', label: 'Giữ nguyên' },
  { value: '1:1', label: '1:1' },
  { value: '16:9', label: '16:9' },
  { value: '9:16', label: '9:16' },
  { value: '4:3', label: '4:3' },
  { value: '3:4', label: '3:4' },
  { value: '3:2', label: '3:2' },
  { value: '2:3', label: '2:3' },
  { value: '21:9', label: '21:9' },
] as const;

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'oil-painting',
    label: 'Tranh sơn dầu',
    description: 'Nét cọ dày, ánh sáng cổ điển',
    prompt:
      'Transform this image into a rich classical oil painting on canvas, featuring expressive impasto brushstrokes, warm chiaroscuro lighting, deep textures, and museum-quality fine art detail while preserving the original composition and subject.',
    accent: 'from-amber-500/20 to-orange-600/20 border-amber-500/40',
  },
  {
    id: 'anime',
    label: 'Hoạt hình Nhật Bản',
    description: 'Nét vẽ Anime rực rỡ, chi tiết',
    prompt:
      'Transform this image into high-quality Japanese anime illustration style, cel-shaded with crisp clean linework, luminous atmospheric lighting, vibrant colors, and cinematic Makoto Shinkai inspired background detail while keeping the exact subject and pose.',
    accent: 'from-rose-500/20 to-pink-600/20 border-rose-500/40',
  },
  {
    id: 'watercolor',
    label: 'Màu nước',
    description: 'Nhẹ nhàng, loang màu tự nhiên',
    prompt:
      'Transform this image into a delicate watercolor painting on textured cold-press paper, with soft pigment bleeds, translucent washes, gentle wet-on-wet edges, and airy natural light while preserving the subject.',
    accent: 'from-sky-500/20 to-cyan-600/20 border-sky-500/40',
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    description: 'Đèn neon tương lai, tương phản cao',
    prompt:
      'Transform this image into a futuristic cyberpunk scene bathed in electric neon magenta and cyan rim lighting, reflective wet surfaces, subtle holographic glow, and high-contrast sci-fi atmosphere while keeping the original subject.',
    accent: 'from-fuchsia-500/20 to-violet-600/20 border-fuchsia-500/40',
  },
  {
    id: 'ukiyo-e',
    label: 'Khắc gỗ Ukiyo-e',
    description: 'Nghệ thuật truyền thống Nhật Bản',
    prompt:
      'Transform this image into a traditional Japanese Ukiyo-e woodblock print, with bold sumi-ink outlines, flat mineral pigment fills, subtle woodgrain paper texture, and stylized waves or clouds while preserving the subject.',
    accent: 'from-red-500/20 to-amber-600/20 border-red-500/40',
  },
  {
    id: 'clay-3d',
    label: 'Đất sét 3D',
    description: 'Mô hình đất sét nặn thủ công',
    prompt:
      'Transform this image into a charming handcrafted stop-motion claymation 3D miniature, with soft matte polymer clay textures, subtle fingerprint details, rounded forms, and warm studio diorama lighting.',
    accent: 'from-emerald-500/20 to-teal-600/20 border-emerald-500/40',
  },
  {
    id: 'film-noir',
    label: 'Phim Noir',
    description: 'Đen trắng điện ảnh cổ điển',
    prompt:
      'Transform this image into a dramatic 1940s black-and-white Film Noir still, featuring high-contrast silver halide grain, deep venetian-blind shadows, moody rim lighting, and vintage cinema atmosphere.',
    accent: 'from-zinc-500/20 to-neutral-600/20 border-zinc-500/40',
  },
  {
    id: 'pixel-art',
    label: 'Pixel Art',
    description: 'Đồ họa 16-bit hoài cổ',
    prompt:
      'Transform this image into crisp 16-bit retro pixel art, with a curated nostalgic color palette, clean pixel clusters, subtle dithering, and classic arcade game charm while keeping the subject recognizable.',
    accent: 'from-lime-500/20 to-green-600/20 border-lime-500/40',
  },
  {
    id: 'comic-book',
    label: 'Truyện tranh',
    description: 'Nét mực đậm & chấm halftone',
    prompt:
      'Transform this image into a bold graphic novel comic book illustration, with dynamic black ink outlines, Ben-Day halftone dot shading, vivid pop-art colors, and dramatic contrast.',
    accent: 'from-yellow-500/20 to-red-600/20 border-yellow-500/40',
  },
  {
    id: 'stained-glass',
    label: 'Kính màu',
    description: 'Ghép mảnh kính rực rỡ ánh sáng',
    prompt:
      'Transform this image into an intricate luminous stained glass window artwork, with vibrant jewel-toned translucent glass segments separated by dark lead came lines and backlit by warm sunlight.',
    accent: 'from-indigo-500/20 to-blue-600/20 border-indigo-500/40',
  },
  {
    id: 'pencil-sketch',
    label: 'Phác thảo chì',
    description: 'Nét vẽ tay chi tiết trên giấy',
    prompt:
      'Transform this image into a finely detailed graphite pencil sketch on textured cream sketchbook paper, with expressive cross-hatching, delicate shading, and realistic hand-drawn linework.',
    accent: 'from-stone-500/20 to-zinc-600/20 border-stone-500/40',
  },
  {
    id: 'pop-art',
    label: 'Pop Art',
    description: 'Màu sắc rực rỡ kiểu Andy Warhol',
    prompt:
      'Transform this image into vibrant 1960s Pop Art screenprint style inspired by Andy Warhol, with bold graphic contrast, saturated neon color blocks, and crisp silkscreen textures.',
    accent: 'from-pink-500/20 to-yellow-500/20 border-pink-500/40',
  },
  {
    id: 'marble-sculpture',
    label: 'Tượng cẩm thạch',
    description: 'Điêu khắc đá trắng cổ điển',
    prompt:
      'Transform the subject of this image into a classical white Carrara marble sculpture, with smooth chiseled stone surfaces, subtle natural veining, and dramatic museum spotlighting.',
    accent: 'from-slate-400/20 to-zinc-500/20 border-slate-400/40',
  },
  {
    id: 'vintage-kodak',
    label: 'Phim Kodak cổ điển',
    description: 'Màu phim 35mm ấm áp hoài niệm',
    prompt:
      'Transform this image into a nostalgic 1970s 35mm Kodak Portra film photograph, with warm golden-hour tones, organic film grain, soft halation, and subtle vintage lens character.',
    accent: 'from-orange-500/20 to-amber-600/20 border-orange-500/40',
  },
];

export const STYLE_INTENSITIES = [
  {
    id: 'subtle',
    label: 'Nhẹ',
    value: 35,
    instruction:
      'Apply the style subtly (~35% strength) while keeping almost all original facial features, textures, clothing, and details tightly intact.',
  },
  {
    id: 'balanced',
    label: 'Vừa',
    value: 65,
    instruction:
      'Apply the style in a balanced way (~65% strength), blending rich artistic transformation with clear subject fidelity, pose, and identity.',
  },
  {
    id: 'strong',
    label: 'Mạnh',
    value: 90,
    instruction:
      'Apply the style boldly and expressively (~90% strength), fully embracing the artistic medium while keeping the core subject and composition recognizable.',
  },
] as const;

export function getIntensityInstruction(intensityPercent: number): string {
  const clamped = Math.max(10, Math.min(100, Math.round(intensityPercent)));
  if (clamped <= 40) {
    return `Apply the artistic style lightly (${clamped}% intensity): preserve nearly all original facial likeness, clothing details, pose, and natural structure with only a gentle stylistic overlay.`;
  }
  if (clamped <= 75) {
    return `Apply the artistic style at balanced medium-high strength (${clamped}% intensity): clearly transform textures, lighting, and brushwork into the target art style while strictly preserving the person's identity, pose, outfit, and overall composition.`;
  }
  return `Apply the artistic style strongly and expressively (${clamped}% intensity): fully re-render every surface, color, and contour in the target artistic medium while keeping the subject's identity, pose, and composition recognizable.`;
}
