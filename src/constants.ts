import type { ProviderId } from './services/apiKeys';

export type StyleCategoryId =
  | 'all'
  | 'favorites'
  | 'fine-art'
  | 'anime-illustration'
  | '3d-stylized'
  | 'cinema-photo'
  | 'commercial';

export type StylePreset = {
  id: string;
  label: string;
  description: string;
  category: Exclude<StyleCategoryId, 'all' | 'favorites'>;
  prompt: string;
  swatch: string; // clean subtle hex dot for Apple-restrained style tile
  popular?: boolean;
};

export type ModelTier = 1 | 2 | 3 | 4;

export type AiModelOption = {
  id: string;
  label: string;
  shortName: string;
  tier: ModelTier;
  tierLabel: string;
  mode: 'img2img' | 't2i' | 'offline';
  modeTag: '[Img2Img chuẩn]' | '[Tái tạo từ mô tả]' | '[Offline tức thì]';
  supportsStyleRef?: boolean;
  requiresKey?: ProviderId;
  optionalKey?: ProviderId;
  freeZeroKey: boolean;
  isZeroGpu?: boolean;
  description: string;
};

export const STYLE_CATEGORIES: Array<{ id: StyleCategoryId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'favorites', label: 'Yêu thích' },
  { id: 'fine-art', label: 'Hội họa' },
  { id: 'anime-illustration', label: 'Anime & Truyện' },
  { id: '3d-stylized', label: '3D & Mô hình' },
  { id: 'cinema-photo', label: 'Điện ảnh & Phim' },
  { id: 'commercial', label: 'Thương mại Pro' },
];

export const QUICK_PROMPT_CHIPS: Array<{ label: string; addition: string }> = [
  { label: 'Giờ vàng ấm áp', addition: 'warm golden hour sunlight with soft rim lighting' },
  { label: 'Giữ nét mặt tối đa', addition: 'ultra-faithful facial likeness, crisp eye detail, natural skin structure' },
  { label: 'Ánh sáng studio', addition: 'clean editorial studio key light, soft fill, subtle depth of field' },
  { label: 'Nét cọ sắc sảo', addition: 'visible tactile brushwork, museum-grade texture richness' },
  { label: 'Nền xóa phông', addition: 'creamy cinematic bokeh background, sharp subject separation' },
  { label: 'Tông màu điện ảnh', addition: 'rich filmic color grading, balanced shadows and luminous highlights' },
];

export const AI_MODEL_CATALOG: AiModelOption[] = [
  // Hạng 1 — FLUX.2 & Img2Img SOTA (Miễn phí ZeroGPU & Cloud)
  {
    id: 'flux2-klein-9b',
    label: 'FLUX.2-klein-9B • Mặc định (Nhanh) [Img2Img]',
    shortName: 'FLUX.2-klein-9B',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Thế hệ FLUX.2 mới nhất: tiết kiệm 5× quota ZeroGPU, giữ nét mặt chuẩn, hỗ trợ chuyển theo ảnh mẫu & tỷ lệ tùy chọn.',
  },
  {
    id: 'flux-kontext-free',
    label: 'FLUX.1-Kontext-Dev • Giữ mặt (28b) [Img2Img]',
    shortName: 'FLUX.1-Kontext-Dev',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Tinh chỉnh chuẩn 28 bước & guidance tối ưu (2.5–3.2), bảo toàn gương mặt, trang phục và bố cục rất chặt.',
  },
  {
    id: 'flux2-dev',
    label: 'FLUX.2-dev Pro • Chất lượng cao [Img2Img]',
    shortName: 'FLUX.2-dev Pro',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Flagship FLUX.2-dev độ chi tiết siêu cao, ánh sáng chân thực, hỗ trợ truyền trực tiếp ảnh mẫu phong cách.',
  },
  {
    id: 'firered-edit-fast',
    label: 'FireRed-Image-Edit 1.1 • 8 bước [Img2Img]',
    shortName: 'FireRed-Edit 1.1',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Kiến trúc Qwen-Edit chưng cất 8 bước chất lượng cao, bám sát bố cục gốc và hỗ trợ nhiều ảnh tham chiếu.',
  },
  {
    id: 'flux-style-shaping',
    label: 'FLUX Style Shaping • Theo ảnh mẫu [Img2Img]',
    shortName: 'FLUX Style Shaping',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Chuyên dụng tách cấu trúc ảnh gốc (Depth) và áp phong cách từ ảnh mẫu bạn tải lên.',
  },
  {
    id: 'qwen-image-edit-2511',
    label: 'Qwen-Image-Edit-2511 (HF / Cloud) [Img2Img]',
    shortName: 'Qwen-Image-Edit-2511',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'huggingface',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Qwen-Image-Edit bản mới nhất trên HF Space / ModelScope (khuyên dùng cùng HF Token miễn phí).',
  },
  {
    id: 'qwen-image-edit-2509',
    label: 'Qwen-Image-Edit-2509 (HF / Cloud) [Img2Img]',
    shortName: 'Qwen-Image-Edit-2509',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Chuyển phong cách sắc nét, tự ưu tiên Cloud SiliconFlow / ModelScope nếu đã cấu hình Key.',
  },
  {
    id: 'qwen-image-edit',
    label: 'Qwen-Image-Edit (SiliconFlow / HF) [Img2Img]',
    shortName: 'Qwen-Image-Edit',
    tier: 1,
    tierLabel: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Tự chọn SiliconFlow / ModelScope Cloud khi có Key hoặc ZeroGPU.',
  },

  // Hạng 2 — Google Gemini / Nano Banana (Hiểu ảnh gốc đỉnh cao)
  {
    id: 'gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash • Nano Banana [Img2Img]',
    shortName: 'Gemini 2.5 Flash Image',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana (Không giới hạn ZeroGPU)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    requiresKey: 'gemini',
    freeZeroKey: false,
    description:
      'Hiểu ảnh gốc thông minh như Google Flow, tốc độ cao, hỗ trợ ảnh mẫu phong cách và xoay vòng nhiều Gemini Key.',
  },
  {
    id: 'gemini-3.1-flash-image',
    label: 'Gemini 3.1 Flash Image (Key) [Img2Img]',
    shortName: 'Gemini 3.1 Flash Image',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana (Không giới hạn ZeroGPU)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    requiresKey: 'gemini',
    freeZeroKey: false,
    description:
      'Thế hệ tạo & biên tập ảnh mới nhất của Google với độ chi tiết và nhất quán vượt trội.',
  },
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Gemini Nano Banana 2.1 (Key) [Img2Img]',
    shortName: 'Nano Banana 2.1',
    tier: 2,
    tierLabel: 'Hạng 2 — Google Gemini / Nano Banana (Không giới hạn ZeroGPU)',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    supportsStyleRef: true,
    requiresKey: 'gemini',
    freeZeroKey: false,
    description:
      'Model Nano Banana 2.1 chất lượng thương mại qua Google Gemini Interactions API.',
  },

  // Hạng 3 — Tốc độ cao & Free Tier rộng
  {
    id: 'siliconflow-kolors',
    label: 'Kwai-Kolors (SiliconFlow Key) [Img2Img]',
    shortName: 'Kwai-Kolors',
    tier: 3,
    tierLabel: 'Hạng 3 — Cloud tốc độ cao & Free Tier rộng',
    mode: 'img2img',
    modeTag: '[Img2Img chuẩn]',
    requiresKey: 'siliconflow',
    freeZeroKey: false,
    description:
      'Nhanh, đẹp đặc biệt với chân dung Á Đông & hội họa màu sắc rực rỡ trên SiliconFlow.',
  },
  {
    id: 'together-flux-schnell-free',
    label: 'FLUX.1-schnell-Free (Together) [Mô tả]',
    shortName: 'FLUX.1-schnell-Free',
    tier: 3,
    tierLabel: 'Hạng 3 — Cloud tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    requiresKey: 'together',
    freeZeroKey: false,
    description:
      'Tốc độ cao trên Together AI. Tự kết hợp Gemini Vision đọc ảnh gốc nếu có Gemini Key.',
  },
  {
    id: 'hf-flux-schnell',
    label: 'FLUX.1-schnell (ZeroGPU / SF) [Mô tả]',
    shortName: 'FLUX.1-schnell',
    tier: 3,
    tierLabel: 'Hạng 3 — Cloud tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Tạo ảnh 4 bước siêu tốc từ mô tả ảnh gốc (tốt nhất khi có kèm Gemini Key phân tích ảnh).',
  },
  {
    id: 'hf-qwen-image',
    label: 'Qwen-Image (ZeroGPU / SF) [Mô tả]',
    shortName: 'Qwen-Image',
    tier: 3,
    tierLabel: 'Hạng 3 — Cloud tốc độ cao & Free Tier rộng',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    optionalKey: 'siliconflow',
    freeZeroKey: true,
    isZeroGpu: true,
    description:
      'Model Qwen-Image chất lượng cao hỗ trợ đa tỷ lệ khung hình.',
  },

  // Hạng 4 — Tức thì / Offline không cần Key & không tốn Quota
  {
    id: 'local-art-engine',
    label: 'Studio Art Engine • 0s Không Quota [Offline]',
    shortName: 'Studio Art Engine',
    tier: 4,
    tierLabel: 'Hạng 4 — Chạy tức thì không cần Key & không tốn Quota',
    mode: 'offline',
    modeTag: '[Offline tức thì]',
    freeZeroKey: true,
    description:
      'Xử lý trực tiếp trên máy trong <1 giây, giữ 100% bố cục và khuôn mặt gốc, không giới hạn lượt và hoạt động cả khi offline.',
  },
  {
    id: 'pollinations-flux',
    label: 'Pollinations.ai • FLUX [Tái tạo từ mô tả]',
    shortName: 'Pollinations FLUX',
    tier: 4,
    tierLabel: 'Hạng 4 — Chạy tức thì không cần Key & không tốn Quota',
    mode: 't2i',
    modeTag: '[Tái tạo từ mô tả]',
    freeZeroKey: true,
    description:
      'Tạo ảnh mới dựa trên mô tả (khuyên dùng kèm Gemini Key để đọc nội dung ảnh gốc trước khi vẽ).',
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
  // ======================== HỘI HỌA & MỸ THUẬT (12) ========================
  {
    id: 'oil-painting',
    label: 'Tranh sơn dầu cổ điển',
    description: 'Nét cọ dày impasto, ánh sáng bảo tàng',
    category: 'fine-art',
    popular: true,
    swatch: '#D97706',
    prompt:
      'a museum-grade classical oil painting on primed linen canvas, expressive sculpted impasto brushstrokes, rich Renaissance chiaroscuro lighting, luminous warm glazes, and fine canvas weave texture',
  },
  {
    id: 'watercolor',
    label: 'Màu nước Cold-Press',
    description: 'Loang màu trong trẻo trên giấy bông',
    category: 'fine-art',
    popular: true,
    swatch: '#0EA5E9',
    prompt:
      'a luminous fine-art watercolor painting on cold-press cotton paper, translucent layered pigment washes, delicate wet-on-wet blooms, organic pigment granulation, subtle pencil underdrawing, and airy white paper highlights',
  },
  {
    id: 'vietnamese-lacquer',
    label: 'Sơn mài Việt Nam',
    description: 'Son then, thếp vàng bạc & vỏ trứng',
    category: 'fine-art',
    popular: true,
    swatch: '#B91C1C',
    prompt:
      'a traditional Vietnamese fine-art lacquer painting (tranh sơn mài), deep glossy cinnabar red, obsidian black, and warm ochre resin layers enriched with subtle burnished gold leaf accents and delicate eggshell inlay texture',
  },
  {
    id: 'silk-painting',
    label: 'Tranh lụa Á Đông',
    description: 'Mềm mại, thanh tao trên nền lụa tơ tằm',
    category: 'fine-art',
    swatch: '#D4A373',
    prompt:
      'an exquisite East Asian fine-art silk painting on woven mulberry silk, ultra-soft translucent mineral washes, graceful calligraphic ink contours, muted poetic earthy tones, and refined museum delicacy',
  },
  {
    id: 'ink-wash',
    label: 'Tranh thủy mặc',
    description: 'Mực tàu chấm phá trên giấy xuyến chỉ',
    category: 'fine-art',
    swatch: '#52525B',
    prompt:
      'a masterful traditional East Asian sumi-e ink wash painting on textured rice paper, expressive dry-brush and wet-ink tonal gradations, misty negative space, fluid calligraphic brushwork, and a tiny traditional vermilion seal accent',
  },
  {
    id: 'impressionism-monet',
    label: 'Ấn tượng Monet',
    description: 'Chấm màu rực rỡ bắt trọn ánh sáng',
    category: 'fine-art',
    swatch: '#38BDF8',
    prompt:
      'a French Impressionist oil painting in the spirit of Claude Monet, broken dappled color brushstrokes, shimmering plein-air daylight, soft pastel atmospheric depth, and vibrant optical color harmony',
  },
  {
    id: 'starry-van-gogh',
    label: 'Xoáy màu Van Gogh',
    description: 'Nét cọ xoắn dày, xanh coban & vàng rực',
    category: 'fine-art',
    swatch: '#2563EB',
    prompt:
      'a Post-Impressionist oil painting inspired by Vincent van Gogh, rhythmic swirling thick impasto ridges, radiant cobalt blue and golden ochre interplay, emotional kinetic brushstrokes, and rich painted vitality',
  },
  {
    id: 'ukiyo-e',
    label: 'Khắc gỗ Ukiyo-e',
    description: 'Nghệ thuật mộc bản Edo Nhật Bản',
    category: 'fine-art',
    swatch: '#DC2626',
    prompt:
      'an authentic Edo-period Japanese Ukiyo-e woodblock print on handmade washi paper, crisp carved sumi-ink keylines, harmonious flat Prussian blue, vermilion, and ochre mineral pigments with subtle woodgrain texture',
  },
  {
    id: 'pencil-sketch',
    label: 'Phác thảo chì than',
    description: 'Nét đánh bóng tay sắc sảo trên giấy vẽ',
    category: 'fine-art',
    popular: true,
    swatch: '#71717A',
    prompt:
      'an atelier-level graphite and charcoal pencil portrait sketch on cream cotton sketchbook paper, precise anatomical shading, expressive directional cross-hatching, velvety dark charcoal accents, and crisp white chalk highlights',
  },
  {
    id: 'soft-pastel',
    label: 'Phấn tiên Soft Pastel',
    description: 'Chất phấn mịn màng, gam màu dịu ấm',
    category: 'fine-art',
    swatch: '#F472B6',
    prompt:
      'a refined soft-pastel artwork on fine-tooth tinted paper, velvety blended chalk pigment transitions, delicate powdery highlights, warm luminous skin tones, and painterly hand-drawn strokes',
  },
  {
    id: 'stained-glass',
    label: 'Kính màu nhà thờ',
    description: 'Mảnh kính ngọc xuyên sáng viền chì',
    category: 'fine-art',
    swatch: '#6366F1',
    prompt:
      'an intricate cathedral stained-glass artwork composed of luminous jewel-toned translucent glass facets joined by dark sculpted lead cames, backlit by glowing sunlight with subtle glass ripples',
  },
  {
    id: 'byzantine-mosaic',
    label: 'Tranh khảm Mosaic',
    description: 'Ghép hàng ngàn viên gốm & đá màu',
    category: 'fine-art',
    swatch: '#0D9488',
    prompt:
      'a handcrafted Mediterranean ceramic and glass tile mosaic artwork made of thousands of finely cut tesserae, subtle mortar grooves, shimmering gold-leaf accents, and richly structured classical color tiling',
  },

  // ======================== ANIME & MINH HỌA (10) ========================
  {
    id: 'anime-shinkai',
    label: 'Anime Điện ảnh',
    description: 'Ánh sáng rực rỡ kiểu Makoto Shinkai',
    category: 'anime-illustration',
    popular: true,
    swatch: '#EC4899',
    prompt:
      'a theatrical high-budget Japanese anime film still in the visual richness of Makoto Shinkai, razor-clean delicate lineart, luminous sky reflections, cinematic lens flare, lush atmospheric light rays, and finely shaded expressive eyes',
  },
  {
    id: 'studio-ghibli',
    label: 'Hoạt hình Ghibli',
    description: 'Nét vẽ tay ấm áp, cổ tích, trong trẻo',
    category: 'anime-illustration',
    popular: true,
    swatch: '#22C55E',
    prompt:
      'a heartwarming hand-painted Studio Ghibli animated film frame, gouache painted backgrounds, gentle organic pencil outlines, nostalgic warm afternoon sunlight, breezy pastoral palette, and charming storybook warmth',
  },
  {
    id: 'manhwa-webtoon',
    label: 'Manhwa Webtoon',
    description: 'Nét vẽ Hàn Quốc thanh tú, lung linh',
    category: 'anime-illustration',
    swatch: '#A855F7',
    prompt:
      'a premium Korean Manhwa Webtoon full-color digital illustration, sleek refined lineart, luminous airbrushed skin shading, sparkling expressive eyes, crisp hair strands, and polished modern editorial color harmony',
  },
  {
    id: 'manga-ink',
    label: 'Manga đen trắng',
    description: 'Mực G-pen sắc nét & chấm screentone',
    category: 'anime-illustration',
    swatch: '#3F3F46',
    prompt:
      'an authentic Japanese black-and-white Manga panel drawn with G-pen dip ink, sharp dynamic line weights, classic halftone screentone shading, dramatic speed lines, and crisp high-contrast ink shadows',
  },
  {
    id: 'comic-book',
    label: 'Truyện tranh Comic',
    description: 'Nét mực đậm Âu-Mỹ & chấm halftone',
    category: 'anime-illustration',
    swatch: '#EF4444',
    prompt:
      'a bold modern graphic novel comic book illustration, confident black ink outlines, cel-shaded dramatic shadows, subtle vintage Ben-Day halftone dot texture, and vibrant punchy print colors',
  },
  {
    id: 'chibi-cute',
    label: 'Chibi Dễ thương',
    description: 'Nhân vật nhỏ nhắn, đáng yêu, tươi sáng',
    category: 'anime-illustration',
    swatch: '#FB7185',
    prompt:
      'an adorable polished Japanese Chibi character illustration with cute stylized proportions, glossy expressive eyes, clean soft cel-shading, pastel highlights, and charming sticker-ready finish while keeping recognizable hair, outfit, and vibe',
  },
  {
    id: 'storybook-gouache',
    label: 'Minh họa sách thiếu nhi',
    description: 'Màu bột gouache ấm áp, mộc mạc',
    category: 'anime-illustration',
    swatch: '#F59E0B',
    prompt:
      'a whimsical children’s picture-book illustration painted in matte gouache and colored pencil on textured cream paper, cozy warm palette, gentle tactile brushwork, and timeless fairytale charm',
  },
  {
    id: 'editorial-vector',
    label: 'Minh họa Vector Editorial',
    description: 'Đồ họa phẳng tối giản kiểu New Yorker',
    category: 'anime-illustration',
    swatch: '#14B8A6',
    prompt:
      'a sophisticated modern editorial vector illustration with clean geometric silhouettes, curated matte mid-century color blocking, subtle risograph grain, and crisp publication-grade graphic poise',
  },
  {
    id: 'pop-art',
    label: 'Pop Art Andy Warhol',
    description: 'In lụa rực rỡ tương phản thập niên 60',
    category: 'anime-illustration',
    swatch: '#F43F5E',
    prompt:
      'a 1960s silkscreen Pop Art print inspired by Andy Warhol, bold high-contrast graphic ink shadows, punchy saturated complementary color blocks, and subtle vintage screenprint registration texture',
  },
  {
    id: 'pixel-art',
    label: 'Pixel Art 16-bit',
    description: 'Đồ họa game retro sắc nét hoài cổ',
    category: 'anime-illustration',
    swatch: '#84CC16',
    prompt:
      'crisp 16-bit retro pixel art illustration with deliberate pixel clusters, hand-placed dithering, rich nostalgic console palette, clean anti-aliased edges, and charming classic RPG portrait clarity',
  },

  // ======================== 3D & MÔ HÌNH (8) ========================
  {
    id: 'pixar-3d',
    label: 'Hoạt hình 3D Pixar',
    description: 'Ánh sáng 3D điện ảnh, mịn mượt sống động',
    category: '3d-stylized',
    popular: true,
    swatch: '#3B82F6',
    prompt:
      'a feature-film 3D animated character still in Pixar and Disney animation quality, soft subsurface scattering on skin, finely groomed hair strands, expressive cinematic lighting, tactile fabric weave, and shallow film depth of field',
  },
  {
    id: 'clay-3d',
    label: 'Đất sét Stop-Motion',
    description: 'Mô hình đất sét nặn thủ công tinh xảo',
    category: '3d-stylized',
    popular: true,
    swatch: '#10B981',
    prompt:
      'a handcrafted Aardman-style stop-motion polymer clay miniature sculpture, soft matte clay textures with subtle artisan thumbprints, gently rounded forms, warm miniature studio set lighting, and tilt-shift macro depth',
  },
  {
    id: 'vinyl-blindbox',
    label: 'Mô hình Blind Box 3D',
    description: 'Đồ chơi sưu tầm kiểu Pop Mart bóng mịn',
    category: '3d-stylized',
    swatch: '#F97316',
    prompt:
      'a collectible designer vinyl art toy figure (Pop Mart Blind Box aesthetic) rendered in Octane 3D, smooth satin-matte PVC finish with glossy accents, studio softbox reflections, clean minimalist display lighting',
  },
  {
    id: 'lego-bricks',
    label: 'Lắp ghép LEGO 3D',
    description: 'Tái dựng bằng các mảnh ghép nhựa bóng',
    category: '3d-stylized',
    swatch: '#EAB308',
    prompt:
      'a photorealistic studio macro photograph of the scene rebuilt entirely from glossy molded plastic LEGO bricks and minifigures, authentic brick seams, subtle plastic specular highlights, and crisp tabletop studio lighting',
  },
  {
    id: 'isometric-diorama',
    label: 'Mô hình 3D Isometric',
    description: 'Tiểu cảnh 3D góc nghiêng siêu gọn đẹp',
    category: '3d-stylized',
    swatch: '#06B6D4',
    prompt:
      'a charming clean 3D isometric miniature diorama rendered in Blender Cycles, tactile matte materials, soft global illumination, subtle ambient occlusion, and spotless Apple-level industrial craftsmanship',
  },
  {
    id: 'marble-sculpture',
    label: 'Tượng cẩm thạch cổ điển',
    description: 'Điêu khắc đá trắng Carrara ánh bảo tàng',
    category: '3d-stylized',
    swatch: '#94A3B8',
    prompt:
      'a classical museum sculpture carved from pure white Italian Carrara marble, subtle natural gray mineral veining, masterful chiseled drapery and facial anatomy, dramatic gallery directional spotlighting',
  },
  {
    id: 'bronze-statue',
    label: 'Điêu khắc đồng cổ',
    description: 'Tượng đồng đúc patina ánh kim sang trọng',
    category: '3d-stylized',
    swatch: '#B45309',
    prompt:
      'a museum-quality cast bronze sculpture with rich aged dark patina and subtle burnished golden-copper highlights on raised contours, dramatic warm gallery rim lighting',
  },
  {
    id: 'crystal-glass-3d',
    label: 'Pha lê & Thủy tinh 3D',
    description: 'Khúc xạ ánh sáng cầu vồng tinh khiết',
    category: '3d-stylized',
    swatch: '#67E8F9',
    prompt:
      'a breathtaking 3D optical glass and sculpted crystal artwork, crisp light refraction, delicate prismatic caustics, smooth blown-glass translucency, and pristine studio reflections',
  },

  // ======================== ĐIỆN ẢNH & NHIẾP ẢNH (8) ========================
  {
    id: 'vintage-kodak',
    label: 'Phim Kodak Portra 35mm',
    description: 'Màu phim nhựa ấm áp, hạt mịn hoài niệm',
    category: 'cinema-photo',
    popular: true,
    swatch: '#EA580C',
    prompt:
      'an authentic 35mm medium-format Kodak Portra 400 analog film photograph, creamy warm skin tones, organic fine silver grain, gentle highlight halation, natural golden light, and subtle classic rangefinder lens character',
  },
  {
    id: 'wong-kar-wai',
    label: 'Điện ảnh Hồng Kông 90s',
    description: 'Ánh đèn đêm xanh ngọc & đỏ hổ phách',
    category: 'cinema-photo',
    popular: true,
    swatch: '#059669',
    prompt:
      'a poetic 1990s Hong Kong cinema 35mm film still in the cinematography of Wong Kar-wai and Christopher Doyle, moody emerald-teal and warm amber neon glow, lush anamorphic bokeh, atmospheric step-printed romance, and delicate film grain',
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk Neon 2077',
    description: 'Ánh đèn tương lai xanh lam & tím hồng',
    category: 'cinema-photo',
    swatch: '#D946EF',
    prompt:
      'a cinematic high-budget cyberpunk sci-fi film still bathed in sculpted electric cyan and magenta neon rim lighting, rain-slick reflective atmospheric depth, crisp detail, and realistic Hollywood color grading',
  },
  {
    id: 'film-noir',
    label: 'Phim Noir 1940s',
    description: 'Đen trắng tương phản cao đầy kịch tính',
    category: 'cinema-photo',
    swatch: '#52525B',
    prompt:
      'a dramatic 1940s Hollywood Film Noir black-and-white silver-gelatin film still, deep sculptural shadows, crisp rim light cutting through subtle atmospheric haze, rich monochrome tonal range, and authentic classic 35mm grain',
  },
  {
    id: 'leica-monochrome',
    label: 'Đen trắng Leica',
    description: 'Nghệ thuật đơn sắc sắc nét, sâu lắng',
    category: 'cinema-photo',
    swatch: '#A1A1AA',
    prompt:
      'a fine-art monochrome photograph shot on Leica M11 Monochrom, razor-sharp micro-contrast, luminous silvery midtones, velvety true blacks, refined gallery print tonal elegance',
  },
  {
    id: 'golden-hour-cinema',
    label: 'Nắng Giờ Vàng điện ảnh',
    description: 'Ánh hoàng hôn rực ấm, dịu mắt tự nhiên',
    category: 'cinema-photo',
    swatch: '#FBBF24',
    prompt:
      'a luminous cinema-grade golden hour photograph drenched in low-angle warm sunset light, glowing amber hair rim light, soft honeyed lens flare, rich natural tones, and silky shallow depth of field',
  },
  {
    id: 'polaroid-retro',
    label: 'Ảnh Polaroid cổ điển',
    description: 'Màu ảnh lấy liền nhẹ nhàng, hoài cổ',
    category: 'cinema-photo',
    swatch: '#FB923C',
    prompt:
      'an authentic vintage Polaroid SX-70 instant film photograph, soft dreamy lifted shadows, nostalgic creamy teal-and-amber color shift, subtle chemical edge warmth, and natural candid charm',
  },
  {
    id: 'vaporwave-80s',
    label: 'Retro Synthwave 80s',
    description: 'Ánh hoàng hôn tím hồng thập niên 80',
    category: 'cinema-photo',
    swatch: '#C084FC',
    prompt:
      'a polished 1980s retro-futuristic synthwave aesthetic with glowing sunset violet, coral pink, and electric turquoise lighting, subtle vintage chrome reflections, and crisp airbrushed 80s poster polish',
  },

  // ======================== THƯƠNG MẠI & ỨNG DỤNG PRO (6) ========================
  {
    id: 'linkedin-pro',
    label: 'Chân dung Doanh nhân Pro',
    description: 'Ánh sáng studio chuẩn LinkedIn / Profile',
    category: 'commercial',
    popular: true,
    swatch: '#0A84FF',
    prompt:
      'an executive corporate studio portrait photographed on medium-format Hasselblad, soft flattering Rembrandt studio key light, clean softly blurred modern architectural office backdrop, crisp sharp focus on eyes, natural refined color grading',
  },
  {
    id: 'vogue-editorial',
    label: 'Tạp chí Thời trang Vogue',
    description: 'Ánh sáng bìa tạp chí cao cấp, sang trọng',
    category: 'commercial',
    popular: true,
    swatch: '#E11D48',
    prompt:
      'a luxury high-fashion editorial portrait for Vogue magazine, sculpted dramatic studio lighting, ultra-crisp fabric and skin micro-detail, sophisticated muted luxury color palette, and commanding cover-ready elegance',
  },
  {
    id: 'product-luxury',
    label: 'Ảnh Sản phẩm Cao cấp',
    description: 'Ánh sáng quảng cáo studio sạch, sắc nét',
    category: 'commercial',
    swatch: '#0284C7',
    prompt:
      'an ultra-clean Apple-style commercial studio photograph with precision softbox specular highlights, spotless minimalist neutral backdrop, subtle grounded contact shadows, and razor-sharp commercial clarity',
  },
  {
    id: 'arch-render',
    label: 'Render Kiến trúc 3D',
    description: 'Ánh sáng tự nhiên chuẩn V-Ray / Unreal',
    category: 'commercial',
    swatch: '#0F766E',
    prompt:
      'a photorealistic architectural visualization render in V-Ray and Unreal Engine 5, physically accurate natural daylight, warm wood and travertine stone textures, crisp perspective geometry, and Scandinavian magazine polish',
  },
  {
    id: 'magazine-poster',
    label: 'Poster Nghệ thuật Cao cấp',
    description: 'Đồ họa áp phích điện ảnh hiện đại',
    category: 'commercial',
    swatch: '#EA580C',
    prompt:
      'a bold art-house cinema poster artwork featuring dramatic screen-printed painterly texture, masterful color blocking, strong iconic contrast, and collectible limited-edition print finish',
  },
  {
    id: 'street-graffiti',
    label: 'Tranh tường Graffiti',
    description: 'Sơn xịt nghệ thuật đường phố sống động',
    category: 'commercial',
    swatch: '#22C55E',
    prompt:
      'a vibrant contemporary urban mural painted with layered spray-paint fades, crisp stencil edges, dynamic street-art color bursts, and subtle textured concrete wall grain',
  },
];

export const STYLE_INTENSITIES = [
  { id: 'subtle', label: 'Nhẹ', value: 35 },
  { id: 'balanced', label: 'Vừa', value: 65 },
  { id: 'strong', label: 'Mạnh', value: 90 },
] as const;

export function getIntensityInstruction(intensityPercent: number): string {
  const clamped = Math.max(10, Math.min(100, Math.round(intensityPercent)));
  if (clamped <= 40) {
    return `Subtle transformation (${clamped}% strength): keep almost all original photographic structure, natural facial skin details, clothing folds, and lighting faithful, applying only a delicate artistic finish.`;
  }
  if (clamped <= 75) {
    return `Balanced transformation (${clamped}% strength): unmistakably render the scene in the target artistic medium with rich texture and color harmony while faithfully preserving facial identity, expression, pose, clothing, and layout.`;
  }
  return `Bold expressive transformation (${clamped}% strength): fully commit every surface, brushstroke, and lighting cue to the artistic medium while keeping the core subject, face, and composition immediately recognizable.`;
}
