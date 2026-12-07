import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ImagePlus,
  Sparkles,
  Download,
  Trash2,
  RefreshCw,
  Layers,
  Wand2,
  AlertCircle,
  Loader2,
  Upload,
  ClipboardCopy,
  KeyRound,
  Cpu,
  Search,
  Star,
  Sun,
  Moon,
  SlidersHorizontal,
  Copy,
  Check,
  Eye,
  ArrowUpRight,
  X,
  Grid2x2,
  Palette,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
} from 'lucide-react';
import { useFlowState } from './hooks/useFlowState';
import {
  STYLE_PRESETS,
  STYLE_CATEGORIES,
  STYLE_INTENSITIES,
  ASPECT_RATIOS,
  AI_MODEL_CATALOG,
  DEFAULT_MODEL_ID,
  QUICK_PROMPT_CHIPS,
  type ModelTier,
  type StyleCategoryId,
} from './constants';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';
import { ApiKeyModal } from './components/ApiKeyModal';
import { GalleryView } from './components/GalleryView';
import { ImageDetailModal } from './components/ImageDetailModal';
import { ExportModal } from './components/ExportModal';
import {
  deleteMediaRecord,
  getMediaObjectUrl,
  getMediaRecord,
  normalizeImageBlob,
  saveMediaBlob,
} from './services/storage';
import {
  countConfiguredKeys,
  loadApiKeyConfig,
  parseKeyList,
  saveApiKeyConfig,
  type ApiKeyConfig,
} from './services/apiKeys';
import {
  stylizeImage,
  upscaleImage2xPro,
  ZeroGpuQuotaError,
} from './services/aiEngine';
import {
  copyBlobToClipboard,
  DEFAULT_ADJUSTMENTS,
  hasCustomAdjustments,
  renderFinalExport,
  type ImageAdjustments,
} from './services/imageProcessing';
import type { GeneratedVersion, MediaRef, ThemeMode, WorkspaceTab } from './types';
import demoSampleUrl from './assets/hero.png';

type AppState = {
  sourceImage: MediaRef | null;
  styleRefImage: MediaRef | null;
  versions: GeneratedVersion[];
  activeVersionId: string | null;
  selectedStyleId: string;
  selectedModel: string;
  customPrompt: string;
  aspectRatio: string;
  intensityPercent: number;
  identityLock: boolean;
  hdDetailBoost: boolean;
  favoriteStyleIds: string[];
  theme: ThemeMode;
};

const DEFAULT_STATE: AppState = {
  sourceImage: null,
  styleRefImage: null,
  versions: [],
  activeVersionId: null,
  selectedStyleId: STYLE_PRESETS[0].id,
  selectedModel: DEFAULT_MODEL_ID,
  customPrompt: '',
  aspectRatio: 'original',
  intensityPercent: 65,
  identityLock: true,
  hdDetailBoost: true,
  favoriteStyleIds: [],
  theme: 'dark',
};

const VALID_MODEL_IDS = new Set(AI_MODEL_CATALOG.map((m) => m.id));

function isValidAppState(raw: unknown): raw is AppState {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (
    obj.sourceImage !== null &&
    (typeof obj.sourceImage !== 'object' ||
      typeof (obj.sourceImage as MediaRef).mediaId !== 'string')
  ) {
    return false;
  }
  if (!Array.isArray(obj.versions)) return false;
  if (typeof obj.selectedStyleId !== 'string') return false;
  if (typeof obj.selectedModel !== 'string') return false;
  if (typeof obj.customPrompt !== 'string') return false;
  if (typeof obj.aspectRatio !== 'string') return false;
  if (typeof obj.intensityPercent !== 'number' || Number.isNaN(obj.intensityPercent)) {
    obj.intensityPercent = 65;
  }
  if (!VALID_MODEL_IDS.has(obj.selectedModel)) {
    obj.selectedModel = DEFAULT_MODEL_ID;
  }
  if (typeof obj.identityLock !== 'boolean') obj.identityLock = true;
  if (typeof obj.hdDetailBoost !== 'boolean') obj.hdDetailBoost = true;
  if (!Array.isArray(obj.favoriteStyleIds)) obj.favoriteStyleIds = [];
  if (obj.theme !== 'dark' && obj.theme !== 'light') obj.theme = 'dark';
  if (obj.styleRefImage === undefined) obj.styleRefImage = null;
  return true;
}

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function sanitizeFilename(name: string, mimeType: string): string {
  const ext = EXT_MAP[mimeType] ?? 'png';
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.[^.]*$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 32);
  return `${clean || 'atelier_artwork'}.${ext}`;
}

const MODEL_TIERS: Array<{ tier: ModelTier; label: string }> = [
  { tier: 1, label: 'Hạng 1 — FLUX.2 & Img2Img SOTA (ZeroGPU & Cloud)' },
  { tier: 2, label: 'Hạng 2 — Google Gemini / Nano Banana (Gemini Key)' },
  { tier: 3, label: 'Hạng 3 — Cloud tốc độ cao & Free Tier rộng' },
  { tier: 4, label: 'Hạng 4 — Chạy tức thì / Offline (Không tốn Quota)' },
];

export function App() {
  const [app, setApp] = useFlowState<AppState>(
    'atelier-style-studio.v4',
    DEFAULT_STATE,
    isValidAppState,
  );
  const [apiKeys, setApiKeys] = useState<ApiKeyConfig>(() => loadApiKeyConfig());

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [detailVersionId, setDetailVersionId] = useState<string | null>(null);
  const [exportTarget, setExportTarget] = useState<GeneratedVersion | null>(null);

  // Style Catalog UI state
  const [styleCategory, setStyleCategory] = useState<StyleCategoryId>('all');
  const [styleSearch, setStyleSearch] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [batchStyleIds, setBatchStyleIds] = useState<string[]>([]);

  // Studio Canvas state
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [sliderPos, setSliderPos] = useState<number>(50);
  const [zoom, setZoom] = useState<number>(1);
  const [peekOriginal, setPeekOriginal] = useState(false);
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [adjustments, setAdjustments] = useState<ImageAdjustments>(DEFAULT_ADJUSTMENTS);

  // Operation status
  const [isGenerating, setIsGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [copiedCanvas, setCopiedCanvas] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [isDropHovered, setIsDropHovered] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const styleRefInputRef = useRef<HTMLInputElement>(null);

  // Sync HTML data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', app.theme);
  }, [app.theme]);

  const handleSaveApiKeys = useCallback((next: ApiKeyConfig) => {
    setApiKeys(next);
    saveApiKeyConfig(next);
    setIsQuotaError(false);
    setErrorMsg(null);
  }, []);

  // Hydrate all mediaIds from IndexedDB (source, styleRef, versions, and their sources)
  useEffect(() => {
    const ids = new Set<string>();
    if (app.sourceImage?.mediaId && !resolvedUrls[app.sourceImage.mediaId]) {
      ids.add(app.sourceImage.mediaId);
    }
    if (app.styleRefImage?.mediaId && !resolvedUrls[app.styleRefImage.mediaId]) {
      ids.add(app.styleRefImage.mediaId);
    }
    for (const v of app.versions) {
      if (v.mediaId && !resolvedUrls[v.mediaId]) ids.add(v.mediaId);
      if (v.sourceMediaId && !resolvedUrls[v.sourceMediaId]) ids.add(v.sourceMediaId);
    }
    if (ids.size === 0) return;

    let cancelled = false;
    ids.forEach(async (mediaId) => {
      try {
        const url = await getMediaObjectUrl(mediaId);
        if (!cancelled && url) {
          setResolvedUrls((prev) => ({ ...prev, [mediaId]: url }));
        } else if (!cancelled && !url) {
          setApp((prev) => ({
            ...prev,
            sourceImage: prev.sourceImage?.mediaId === mediaId ? null : prev.sourceImage,
            styleRefImage: prev.styleRefImage?.mediaId === mediaId ? null : prev.styleRefImage,
            versions: prev.versions.filter((v) => v.mediaId !== mediaId),
            activeVersionId:
              prev.versions.find((v) => v.id === prev.activeVersionId)?.mediaId === mediaId
                ? null
                : prev.activeVersionId,
          }));
        }
      } catch {
        // Ignore transient read error
      }
    });
    return () => {
      cancelled = true;
    };
  }, [app.sourceImage, app.styleRefImage, app.versions, resolvedUrls, setApp]);

  const uploadLocalImageFile = useCallback(
    async (file: File, target: 'source' | 'styleRef' = 'source') => {
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP...).');
        return;
      }
      setErrorMsg(null);
      setIsQuotaError(false);
      setInfoToast(null);
      setIsUploading(true);
      try {
        const normalized = await normalizeImageBlob(file, 1920, 0.96);
        const name = file.name || `anh_${Date.now()}.png`;
        const saved = await saveMediaBlob({
          blob: normalized.blob,
          mimeType: normalized.mimeType,
          name,
        });
        setResolvedUrls((prev) => ({ ...prev, [saved.mediaId]: saved.objectUrl }));
        if (target === 'styleRef') {
          setApp((prev) => ({
            ...prev,
            styleRefImage: {
              mediaId: saved.mediaId,
              mimeType: saved.mimeType,
              name: saved.name,
              width: saved.width,
              height: saved.height,
            },
          }));
        } else {
          setAdjustments(DEFAULT_ADJUSTMENTS);
          setZoom(1);
          setApp((prev) => ({
            ...prev,
            sourceImage: {
              mediaId: saved.mediaId,
              mimeType: saved.mimeType,
              name: saved.name,
              width: saved.width,
              height: saved.height,
            },
            activeVersionId: null,
          }));
          setActiveTab('studio');
        }
      } catch {
        setErrorMsg('Không thể đọc hoặc lưu ảnh tải lên. Vui lòng thử lại.');
      } finally {
        setIsUploading(false);
      }
    },
    [setApp],
  );

  const handleLoadDemoSample = useCallback(async () => {
    setIsUploading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(demoSampleUrl);
      const blob = await res.blob();
      const file = new File([blob], 'anh_mau_atelier.png', {
        type: blob.type || 'image/png',
      });
      await uploadLocalImageFile(file, 'source');
    } catch {
      setErrorMsg('Không thể tải ảnh mẫu.');
      setIsUploading(false);
    }
  }, [uploadLocalImageFile]);

  const handlePasteButton = useCallback(async () => {
    setErrorMsg(null);
    if (!navigator.clipboard?.read) {
      setErrorMsg('Trình duyệt chưa hỗ trợ nút dán trực tiếp. Hãy bấm Ctrl+V.');
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1] || 'png';
          const file = new File([blob], `pasted_${Date.now()}.${ext}`, {
            type: imageType,
          });
          await uploadLocalImageFile(file, 'source');
          return;
        }
      }
      setErrorMsg('Không tìm thấy hình ảnh nào trong bộ nhớ tạm.');
    } catch {
      setErrorMsg('Không thể đọc bộ nhớ tạm. Hãy nhấn vào vùng ứng dụng rồi bấm Ctrl+V.');
    }
  }, [uploadLocalImageFile]);

  // Drag & Drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropHovered(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropHovered(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDropHovered(false);
      const file = Array.from(e.dataTransfer.files).find((f) =>
        f.type.startsWith('image/'),
      );
      if (file) {
        void uploadLocalImageFile(file, 'source');
      } else {
        setErrorMsg('Vui lòng thả tệp hình ảnh hợp lệ.');
      }
    },
    [uploadLocalImageFile],
  );

  // Paste anywhere
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') return;
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        const imgFile = Array.from(files).find((f) => f.type.startsWith('image/'));
        if (imgFile) {
          e.preventDefault();
          void uploadLocalImageFile(imgFile, 'source');
          return;
        }
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            void uploadLocalImageFile(file, 'source');
            break;
          }
        }
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [uploadLocalImageFile]);

  const activeVersion =
    app.versions.find((v) => v.id === app.activeVersionId) ?? null;
  const selectedModelMeta =
    AI_MODEL_CATALOG.find((m) => m.id === app.selectedModel) ?? AI_MODEL_CATALOG[0];
  const intensityPercent = Math.max(10, Math.min(100, app.intensityPercent || 65));

  // Filtered 44 styles list
  const filteredStyles = useMemo(() => {
    const q = styleSearch.trim().toLowerCase();
    return STYLE_PRESETS.filter((s) => {
      if (styleCategory === 'favorites' && !app.favoriteStyleIds.includes(s.id)) {
        return false;
      }
      if (
        styleCategory !== 'all' &&
        styleCategory !== 'favorites' &&
        s.category !== styleCategory
      ) {
        return false;
      }
      if (q) {
        return `${s.label} ${s.description}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [styleCategory, styleSearch, app.favoriteStyleIds]);

  const toggleFavoriteStyle = useCallback(
    (styleId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setApp((prev) => {
        const exists = prev.favoriteStyleIds.includes(styleId);
        return {
          ...prev,
          favoriteStyleIds: exists
            ? prev.favoriteStyleIds.filter((id) => id !== styleId)
            : [styleId, ...prev.favoriteStyleIds],
        };
      });
    },
    [setApp],
  );

  const handleStyleTileClick = useCallback(
    (styleId: string) => {
      if (batchMode) {
        setBatchStyleIds((prev) => {
          if (prev.includes(styleId)) return prev.filter((id) => id !== styleId);
          if (prev.length >= 4) return [...prev.slice(1), styleId];
          return [...prev, styleId];
        });
      } else {
        setApp((prev) => ({ ...prev, selectedStyleId: styleId }));
      }
    },
    [batchMode, setApp],
  );

  // Core Generation Runner (supports Single, Batch Multi-Style, Re-roll, and Offline Override)
  const executeStylize = useCallback(
    async (opts?: {
      overrideModelId?: string;
      overrideStyleIds?: string[];
      overrideSeed?: number;
      overrideCustomPrompt?: string;
      overrideIntensity?: number;
      overrideAspectRatio?: string;
    }) => {
      if (!app.sourceImage || isGenerating) return;
      setErrorMsg(null);
      setIsQuotaError(false);
      setInfoToast(null);
      setIsGenerating(true);

      const styleIdsToRun =
        opts?.overrideStyleIds && opts.overrideStyleIds.length > 0
          ? opts.overrideStyleIds
          : batchMode && batchStyleIds.length > 0
            ? batchStyleIds
            : [app.selectedStyleId];

      const total = styleIdsToRun.length;
      if (total > 1) setBatchProgress({ current: 1, total });

      try {
        const sourceRecord = await getMediaRecord(app.sourceImage.mediaId);
        if (!sourceRecord) {
          throw new Error('Không tìm thấy dữ liệu ảnh gốc. Vui lòng tải lại ảnh.');
        }

        const styleRefRecord = app.styleRefImage
          ? await getMediaRecord(app.styleRefImage.mediaId)
          : null;

        const customText = (opts?.overrideCustomPrompt ?? app.customPrompt).trim();
        const usedModelId = opts?.overrideModelId ?? app.selectedModel;
        const usedIntensity = opts?.overrideIntensity ?? intensityPercent;
        const usedRatio = opts?.overrideAspectRatio ?? app.aspectRatio;

        let createdCount = 0;
        let lastFallbackNote: string | undefined;

        for (let idx = 0; idx < total; idx++) {
          const sid = styleIdsToRun[idx];
          const isCustomMode = sid === 'custom';
          const preset = STYLE_PRESETS.find((s) => s.id === sid) ?? STYLE_PRESETS[0];
          const styleName = isCustomMode
            ? customText.slice(0, 28) || 'Phong cách tùy chỉnh'
            : preset.label;

          if (total > 1) {
            setBatchProgress({ current: idx + 1, total });
          }

          const result = await stylizeImage({
            sourceBlob: sourceRecord.blob,
            sourceMimeType: sourceRecord.mimeType,
            sourceWidth: sourceRecord.width || app.sourceImage.width || 1024,
            sourceHeight: sourceRecord.height || app.sourceImage.height || 1024,
            styleRefBlob: styleRefRecord?.blob ?? null,
            styleId: sid,
            stylePromptCore: isCustomMode ? customText : preset.prompt,
            customNote: isCustomMode ? undefined : customText,
            isCustomStyle: isCustomMode,
            identityLock: app.identityLock,
            hdDetailBoost: app.hdDetailBoost,
            intensityPercent: usedIntensity,
            aspectRatio: usedRatio,
            modelId: usedModelId,
            apiKeys,
            seed: opts?.overrideSeed,
            onStatus: (msg) =>
              setStatusMsg(total > 1 ? `[${idx + 1}/${total} • ${styleName}] ${msg}` : msg),
          });

          const saved = await saveMediaBlob({
            blob: result.blob,
            mimeType: result.mimeType,
            name: sanitizeFilename(styleName, result.mimeType),
          });

          setResolvedUrls((prev) => ({ ...prev, [saved.mediaId]: saved.objectUrl }));

          const newVersion: GeneratedVersion = {
            id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            mediaId: saved.mediaId,
            sourceMediaId: app.sourceImage.mediaId,
            styleId: sid,
            styleName,
            prompt: result.finalPrompt,
            aspectRatio: usedRatio,
            intensityPercent: usedIntensity,
            actualModelName: result.actualModelName,
            actualModelId: result.actualModelId,
            usedFallback: result.usedFallback,
            width: saved.width,
            height: saved.height,
            createdAt: Date.now(),
          };

          setApp((prev) => ({
            ...prev,
            versions: [newVersion, ...prev.versions].slice(0, 80),
            activeVersionId: newVersion.id,
          }));
          setAdjustments(DEFAULT_ADJUSTMENTS);
          setSliderPos(50);
          createdCount++;
          if (result.fallbackNote) lastFallbackNote = result.fallbackNote;
        }

        if (total > 1) {
          setInfoToast(`Hoàn tất tạo ${createdCount} phiên bản phong cách! Xem toàn bộ trong Kho ảnh.`);
        } else if (lastFallbackNote) {
          setInfoToast(lastFallbackNote);
        }
      } catch (err) {
        if (err instanceof ZeroGpuQuotaError) {
          setIsQuotaError(true);
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Quá trình chuyển đổi phong cách gặp lỗi. Vui lòng thử lại.',
          );
        }
      } finally {
        setIsGenerating(false);
        setBatchProgress(null);
        setStatusMsg('');
      }
    },
    [app, apiKeys, batchMode, batchStyleIds, intensityPercent, isGenerating, setApp],
  );

  // 2x HD Upscale handler (works from both Studio HUD & Detail Lightbox)
  const handleUpscaleVersion = useCallback(
    async (target: GeneratedVersion) => {
      if (isUpscaling) return;
      setIsUpscaling(true);
      setErrorMsg(null);
      setStatusMsg('Đang tăng độ phân giải 2× HD...');
      try {
        const rec = await getMediaRecord(target.mediaId);
        if (!rec) throw new Error('Không tìm thấy ảnh để tăng nét.');
        const up = await upscaleImage2xPro(rec.blob, apiKeys, (m) => setStatusMsg(m));
        const saved = await saveMediaBlob({
          blob: up.blob,
          mimeType: up.mimeType,
          name: sanitizeFilename(`${target.styleName}_2xHD`, up.mimeType),
        });
        setResolvedUrls((prev) => ({ ...prev, [saved.mediaId]: saved.objectUrl }));
        const hdVer: GeneratedVersion = {
          ...target,
          id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          mediaId: saved.mediaId,
          styleName: target.styleName.includes('2×') ? target.styleName : `${target.styleName} (2× HD)`,
          actualModelName: `${target.actualModelName || 'AI'} + ${up.method}`,
          width: saved.width,
          height: saved.height,
          upscaled: true,
          createdAt: Date.now(),
        };
        setApp((prev) => ({
          ...prev,
          versions: [hdVer, ...prev.versions].slice(0, 80),
          activeVersionId: hdVer.id,
        }));
        if (detailVersionId === target.id) {
          setDetailVersionId(hdVer.id);
        }
        setInfoToast(`Đã tăng nét thành công (${saved.width} × ${saved.height} px • ${up.method}).`);
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : 'Tăng nét 2× thất bại.');
      } finally {
        setIsUpscaling(false);
        setStatusMsg('');
      }
    },
    [apiKeys, detailVersionId, isUpscaling, setApp],
  );

  // Feed a generated result back into Source slot (Chained Stylization)
  const handleUseVersionAsSource = useCallback(
    (ver: GeneratedVersion) => {
      setApp((prev) => ({
        ...prev,
        sourceImage: {
          mediaId: ver.mediaId,
          mimeType: 'image/png',
          name: `${ver.styleName}.png`,
          width: ver.width,
          height: ver.height,
        },
        activeVersionId: null,
      }));
      setAdjustments(DEFAULT_ADJUSTMENTS);
      setZoom(1);
      setActiveTab('studio');
      setInfoToast(`Đã đưa "${ver.styleName}" làm ảnh nguồn để tiếp tục biến hóa.`);
    },
    [setApp],
  );

  const handleRegenerateVariation = useCallback(
    (ver: GeneratedVersion) => {
      setActiveTab('studio');
      const randomSeed = Math.floor(Math.random() * 999_999) + 1;
      void executeStylize({
        overrideStyleIds: [ver.styleId],
        overrideIntensity: ver.intensityPercent ?? intensityPercent,
        overrideAspectRatio: ver.aspectRatio || app.aspectRatio,
        overrideSeed: randomSeed,
      });
    },
    [app.aspectRatio, executeStylize, intensityPercent],
  );

  const handleToggleFavoriteVersion = useCallback(
    (id: string) => {
      setApp((prev) => ({
        ...prev,
        versions: prev.versions.map((v) =>
          v.id === id ? { ...v, favorite: !v.favorite } : v,
        ),
      }));
    },
    [setApp],
  );

  const handleUpdateVersionNote = useCallback(
    (id: string, note: string) => {
      setApp((prev) => ({
        ...prev,
        versions: prev.versions.map((v) => (v.id === id ? { ...v, note } : v)),
      }));
    },
    [setApp],
  );

  const handleDeleteVersions = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      setApp((prev) => {
        for (const v of prev.versions) {
          if (idSet.has(v.id) && prev.sourceImage?.mediaId !== v.mediaId) {
            void deleteMediaRecord(v.mediaId);
          }
        }
        const remaining = prev.versions.filter((v) => !idSet.has(v.id));
        const nextActive =
          prev.activeVersionId && idSet.has(prev.activeVersionId)
            ? (remaining[0]?.id ?? null)
            : prev.activeVersionId;
        return {
          ...prev,
          versions: remaining,
          activeVersionId: nextActive,
        };
      });
    },
    [setApp],
  );

  const handleCopyActiveCanvas = useCallback(async () => {
    if (!activeVersion) return;
    try {
      const rec = await getMediaRecord(activeVersion.mediaId);
      if (!rec) return;
      let blobToCopy = rec.blob;
      if (hasCustomAdjustments(adjustments)) {
        const srcRec = activeVersion.sourceMediaId
          ? await getMediaRecord(activeVersion.sourceMediaId)
          : null;
        const baked = await renderFinalExport({
          styledBlob: rec.blob,
          sourceBlob: srcRec?.blob ?? null,
          adjustments,
          scale: 1,
          mimeType: 'image/png',
        });
        blobToCopy = baked.blob;
      }
      await copyBlobToClipboard(blobToCopy);
      setCopiedCanvas(true);
      setTimeout(() => setCopiedCanvas(false), 1800);
    } catch {
      setErrorMsg('Không thể sao chép ảnh vào bộ nhớ tạm trên trình duyệt này.');
    }
  }, [activeVersion, adjustments]);

  // Global keyboard shortcuts (Cmd/Ctrl+Enter, Space peek, G gallery, Arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (detailVersionId || isKeyModalOpen || exportTarget) return;
      const tag = document.activeElement?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void executeStylize();
        return;
      }
      if (isInput) return;

      if (e.key === ' ' && activeTab === 'studio' && activeVersion) {
        e.preventDefault();
        setPeekOriginal(true);
      } else if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setActiveTab((t) => (t === 'studio' ? 'gallery' : 'studio'));
      } else if (activeTab === 'studio' && app.versions.length > 1 && activeVersion) {
        const curIdx = app.versions.findIndex((v) => v.id === activeVersion.id);
        if (e.key === 'ArrowLeft' && curIdx > 0) {
          setApp((prev) => ({ ...prev, activeVersionId: prev.versions[curIdx - 1].id }));
        } else if (e.key === 'ArrowRight' && curIdx >= 0 && curIdx < app.versions.length - 1) {
          setApp((prev) => ({ ...prev, activeVersionId: prev.versions[curIdx + 1].id }));
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setPeekOriginal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTab,
    activeVersion,
    app.versions,
    detailVersionId,
    executeStylize,
    exportTarget,
    isKeyModalOpen,
    setApp,
  ]);

  const sourceUrl = app.sourceImage ? resolvedUrls[app.sourceImage.mediaId] : null;
  const styleRefUrl = app.styleRefImage ? resolvedUrls[app.styleRefImage.mediaId] : null;
  const activeUrl = activeVersion ? resolvedUrls[activeVersion.mediaId] : null;
  const configuredKeyCount = countConfiguredKeys(apiKeys);
  const selectedModelMissingKey =
    Boolean(selectedModelMeta.requiresKey) &&
    parseKeyList(apiKeys.keys[selectedModelMeta.requiresKey!]).length === 0;

  const canGenerate =
    Boolean(app.sourceImage) &&
    !isGenerating &&
    (batchMode
      ? batchStyleIds.length > 0
      : app.selectedStyleId !== 'custom' || Boolean(app.customPrompt.trim()));

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadLocalImageFile(file, 'source');
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={styleRefInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadLocalImageFile(file, 'styleRef');
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* ======================== UNIFIED APPLE TITLEBAR ======================== */}
      <header className="shrink-0 h-[52px] px-3 sm:px-4 apple-hud border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 z-30 min-w-0">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-7 h-7 rounded-[8px] bg-[var(--accent)] flex items-center justify-center text-white shrink-0">
            <Sparkles size={15} strokeWidth={2} />
          </div>
          <div className="hidden sm:flex items-baseline gap-2 min-w-0">
            <span className="text-[14px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
              Atelier AI
            </span>
            <span className="hidden lg:inline text-[11px] text-[var(--text-tertiary)] truncate">
              Studio Chuyển Phong Cách
            </span>
          </div>
        </div>

        {/* Center: Authentic Apple Segmented Control */}
        <nav
          aria-label="Chuyển không gian làm việc"
          className="inline-flex items-center p-0.5 rounded-[10px] bg-[var(--bg-segmented)] shrink-0"
        >
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-[8px] text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'studio'
                ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette size={13} strokeWidth={1.75} />
            <span>Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-[8px] text-xs font-medium transition-all cursor-pointer tabular-nums ${
              activeTab === 'gallery'
                ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Grid2x2 size={13} strokeWidth={1.75} />
            <span>Kho ảnh</span>
            {app.versions.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)]">
                {app.versions.length}
              </span>
            )}
          </button>
        </nav>

        {/* Right: Utility Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setApp((prev) => ({
                ...prev,
                theme: prev.theme === 'dark' ? 'light' : 'dark',
              }))
            }
            title={app.theme === 'dark' ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'}
            aria-label="Đổi giao diện Sáng Tối"
            className="w-8 h-8 rounded-lg bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          >
            {app.theme === 'dark' ? (
              <Sun size={15} strokeWidth={1.75} />
            ) : (
              <Moon size={15} strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsKeyModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <KeyRound size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
            <span className="hidden sm:inline">API Key</span>
            {configuredKeyCount > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 rounded-full text-[10px] font-semibold bg-[var(--success)]/15 text-[var(--success)] tabular-nums">
                {configuredKeyCount}
              </span>
            )}
          </button>

          {activeTab === 'studio' && activeVersion && activeUrl && (
            <button
              type="button"
              onClick={() => setExportTarget(activeVersion)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
            >
              <Download size={13} strokeWidth={2} />
              <span className="hidden sm:inline">Xuất ảnh</span>
            </button>
          )}
        </div>
      </header>

      {/* ======================== MAIN BODY ======================== */}
      {activeTab === 'gallery' ? (
        <GalleryView
          versions={app.versions}
          resolvedUrls={resolvedUrls}
          onOpenDetail={(id) => setDetailVersionId(id)}
          onToggleFavorite={handleToggleFavoriteVersion}
          onUseAsSource={handleUseVersionAsSource}
          onDeleteVersions={handleDeleteVersions}
          onGoToStudio={() => setActiveTab('studio')}
        />
      ) : (
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* ======================== LEFT APPLE INSPECTOR SIDEBAR ======================== */}
          <aside className="order-2 md:order-1 flex-1 md:flex-none md:w-[348px] min-h-0 overflow-y-auto bg-[var(--bg-surface)] border-t md:border-t-0 md:border-r border-[var(--border-hairline)] flex flex-col">
            <div className="p-4 space-y-5 flex-1">
              {/* 1. Source Image & Style Reference */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
                    Ảnh nguồn
                  </h2>
                  {app.sourceImage && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePasteButton()}
                        className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Dán
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        <RefreshCw size={11} />
                        <span>Đổi ảnh</span>
                      </button>
                    </div>
                  )}
                </div>

                {app.sourceImage ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                    }}
                    className={`flex items-center gap-3 p-2 rounded-xl border transition-colors cursor-pointer ${
                      isDropHovered
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-lg bg-[var(--bg-canvas)] overflow-hidden shrink-0 flex items-center justify-center">
                      {sourceUrl ? (
                        <img
                          src={sourceUrl}
                          alt={app.sourceImage.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Loader2 size={14} className="animate-spin text-[var(--text-tertiary)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {app.sourceImage.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {app.sourceImage.width && app.sourceImage.height
                          ? `${app.sourceImage.width} × ${app.sourceImage.height} px`
                          : 'Nhấn hoặc thả ảnh khác'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isUploading ? (
                        <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
                      ) : (
                        <Upload size={14} strokeWidth={1.75} className="text-[var(--accent)]" />
                      )}
                      <span>Tải từ máy</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => void handlePasteButton()}
                      className="py-2.5 px-3 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ClipboardCopy size={14} strokeWidth={1.75} className="text-[var(--accent)]" />
                      <span>Dán ảnh</span>
                    </button>
                  </div>
                )}

                {/* Optional Style Reference Image (Copy style from ANY reference artwork) */}
                {app.styleRefImage ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30">
                      <div className="w-9 h-9 rounded-lg bg-[var(--bg-canvas)] overflow-hidden shrink-0">
                        {styleRefUrl && (
                          <img
                            src={styleRefUrl}
                            alt="Ảnh mẫu phong cách"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[var(--accent-text)] truncate">
                          Ảnh mẫu phong cách đang bật
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)] truncate">
                          {app.styleRefImage.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, styleRefImage: null }))
                        }
                        aria-label="Xóa ảnh mẫu phong cách"
                        className="w-6 h-6 rounded-full hover:bg-black/20 flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                    {!selectedModelMeta.supportsStyleRef && (
                      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[var(--warning)]/10 text-[10px] text-[var(--warning)]">
                        <span>Model đang chọn chưa hỗ trợ Ảnh mẫu</span>
                        <button
                          type="button"
                          onClick={() =>
                            setApp((prev) => ({ ...prev, selectedModel: 'flux2-klein-9b' }))
                          }
                          className="font-semibold underline shrink-0 cursor-pointer"
                        >
                          Dùng FLUX.2
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => styleRefInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-xl border border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ImagePlus size={13} strokeWidth={1.75} />
                    <span>+ Thêm ảnh mẫu phong cách (Style Reference)</span>
                  </button>
                )}
              </section>

              {/* 2. Curated 44 Styles Catalog */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                    Phong cách ({STYLE_PRESETS.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchMode((m) => {
                        const next = !m;
                        if (next && batchStyleIds.length === 0 && app.selectedStyleId !== 'custom') {
                          setBatchStyleIds([app.selectedStyleId]);
                        }
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                      batchMode
                        ? 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Layers size={11} />
                    <span>
                      {batchMode ? `Đang chọn ${batchStyleIds.length}/4` : 'Chạy nhiều (Batch)'}
                    </span>
                  </button>
                </div>

                {/* Apple Search Input */}
                <div className="relative">
                  <Search
                    size={13}
                    strokeWidth={1.75}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none"
                  />
                  <input
                    type="text"
                    value={styleSearch}
                    onChange={(e) => setStyleSearch(e.target.value)}
                    placeholder="Tìm Ghibli, sơn mài, Pixar, Vogue..."
                    className="w-full rounded-lg bg-[var(--bg-control)] border border-transparent focus:border-[var(--accent)] focus:outline-none pl-8 pr-7 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
                  />
                  {styleSearch && (
                    <button
                      type="button"
                      onClick={() => setStyleSearch('')}
                      aria-label="Xóa từ khóa"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Category Filter Pills (clean wrapped 2 rows — zero clipping or horizontal scrollbar) */}
                <div className="flex flex-wrap items-center gap-1">
                  {STYLE_CATEGORIES.map((cat) => {
                    const active = styleCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setStyleCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* 2-Column Clean Style Grid (Scrollable bounded window so settings stay reachable) */}
                <div className="max-h-[252px] overflow-y-auto pr-0.5 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {filteredStyles.map((preset) => {
                      const batchIndex = batchStyleIds.indexOf(preset.id);
                      const isSelected = batchMode
                        ? batchIndex >= 0
                        : app.selectedStyleId === preset.id;
                      const isFav = app.favoriteStyleIds.includes(preset.id);

                      return (
                        <div
                          key={preset.id}
                          onClick={() => handleStyleTileClick(preset.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleStyleTileClick(preset.id);
                            }
                          }}
                          className={`group relative text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                              : 'bg-[var(--bg-control)] border-transparent hover:bg-[var(--bg-control-hover)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 mb-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: preset.swatch }}
                            />
                            {batchMode && batchIndex >= 0 ? (
                              <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                                {batchIndex + 1}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => toggleFavoriteStyle(preset.id, e)}
                                aria-label="Yêu thích phong cách"
                                className={`transition-opacity cursor-pointer ${
                                  isFav
                                    ? 'text-[var(--warning)] opacity-100'
                                    : 'text-[var(--text-tertiary)] opacity-0 group-hover:opacity-100 hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <Star
                                  size={12}
                                  fill={isFav ? 'currentColor' : 'none'}
                                />
                              </button>
                            )}
                          </div>
                          <div className="text-[12px] font-semibold leading-snug text-[var(--text-primary)] truncate">
                            {preset.label}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)] mt-0.5 line-clamp-2 leading-tight">
                            {preset.description}
                          </div>
                        </div>
                      );
                    })}

                    {/* Custom Style Option */}
                    {!batchMode && (
                      <button
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, selectedStyleId: 'custom' }))
                        }
                        className={`col-span-2 text-left p-2.5 rounded-xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                          app.selectedStyleId === 'custom'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                            : 'bg-[var(--bg-control)] border-transparent hover:bg-[var(--bg-control-hover)]'
                        }`}
                      >
                        <Wand2 size={15} strokeWidth={1.75} className="text-[var(--accent)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            Phong cách tùy chỉnh
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            Tự nhập mô tả nghệ thuật bạn muốn
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* 3. Custom Prompt & Quick Boost Chips */}
              <section className="space-y-2">
                <label
                  htmlFor="custom-style-prompt"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  {app.selectedStyleId === 'custom' && !batchMode
                    ? 'Mô tả phong cách của bạn'
                    : 'Tinh chỉnh thêm (tùy chọn)'}
                </label>
                <textarea
                  id="custom-style-prompt"
                  rows={2}
                  value={app.customPrompt}
                  onChange={(e) =>
                    setApp((prev) => ({ ...prev, customPrompt: e.target.value }))
                  }
                  placeholder={
                    app.selectedStyleId === 'custom' && !batchMode
                      ? 'Ví dụ: Tranh khảm gốm sứ cổ điển, ánh sáng vàng ấm...'
                      : 'Ví dụ: Giữ áo dài đỏ, thêm ánh nắng chiều dịu...'
                  }
                  className="w-full rounded-xl bg-[var(--bg-control)] border border-transparent focus:border-[var(--accent)] focus:outline-none px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-none"
                />
                <div className="flex flex-wrap gap-1">
                  {QUICK_PROMPT_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() =>
                        setApp((prev) => ({
                          ...prev,
                          customPrompt: prev.customPrompt.trim()
                            ? `${prev.customPrompt.trim()}, ${chip.addition}`
                            : chip.addition,
                        }))
                      }
                      className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 4. AI Model & Precision Controls */}
              <section className="space-y-3.5 pt-1 border-t border-[var(--border-hairline)]">
                {/* Model Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="model-select"
                      className="text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Mô hình AI
                    </label>
                    <span className="text-[10px] font-medium text-[var(--accent-text)]">
                      {selectedModelMeta.modeTag}
                    </span>
                  </div>
                  <select
                    id="model-select"
                    value={app.selectedModel}
                    onChange={(e) =>
                      setApp((prev) => ({ ...prev, selectedModel: e.target.value }))
                    }
                    className="w-full rounded-xl bg-[var(--bg-control)] border border-transparent focus:border-[var(--accent)] focus:outline-none px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {MODEL_TIERS.map(({ tier, label }) => (
                      <optgroup key={tier} label={label}>
                        {AI_MODEL_CATALOG.filter((m) => m.tier === tier).map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {selectedModelMissingKey ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--warning)]">
                      <span className="truncate">
                        Cần API Key ({selectedModelMeta.requiresKey})
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsKeyModalOpen(true)}
                        className="font-medium underline shrink-0 cursor-pointer"
                      >
                        Nhập Key
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--text-tertiary)] leading-snug">
                      {selectedModelMeta.description}
                    </p>
                  )}
                </div>

                {/* Intensity Slider (10%-100%) synced 2-way with 3 quick pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="intensity-slider"
                      className="text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Mức độ phong cách
                    </label>
                    <span className="text-xs font-semibold text-[var(--accent-text)] tabular-nums">
                      {intensityPercent}%
                    </span>
                  </div>
                  <input
                    id="intensity-slider"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={intensityPercent}
                    onChange={(e) =>
                      setApp((prev) => ({
                        ...prev,
                        intensityPercent: Number(e.target.value),
                      }))
                    }
                    style={{
                      background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${((intensityPercent - 10) / 90) * 100}%, var(--bg-control-hover) ${((intensityPercent - 10) / 90) * 100}%, var(--bg-control-hover) 100%)`,
                    }}
                    className="apple-slider w-full"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {STYLE_INTENSITIES.map((item) => {
                      const active = intensityPercent === item.value;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setApp((prev) => ({ ...prev, intensityPercent: item.value }))
                          }
                          className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                            active
                              ? 'bg-[var(--accent)] text-white font-semibold'
                              : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {item.label} {item.value}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quality Switches (Identity Lock & HD Detail) */}
                <div className="rounded-xl bg-[var(--bg-control)] divide-y divide-[var(--border-hairline)]">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Bảo toàn khuôn mặt & bố cục
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={app.identityLock}
                      onClick={() =>
                        setApp((prev) => ({ ...prev, identityLock: !prev.identityLock }))
                      }
                      className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                        app.identityLock ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          app.identityLock ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Tăng cường độ chi tiết HD
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={app.hdDetailBoost}
                      onClick={() =>
                        setApp((prev) => ({ ...prev, hdDetailBoost: !prev.hdDetailBoost }))
                      }
                      className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                        app.hdDetailBoost ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          app.hdDetailBoost ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Aspect Ratio (9 options) */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Tỷ lệ khung hình
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ASPECT_RATIOS.map((ratio) => (
                      <button
                        key={ratio.value}
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, aspectRatio: ratio.value }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                          app.aspectRatio === ratio.value
                            ? 'bg-[var(--accent)] text-white font-semibold'
                            : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Error & Quota Recovery Card */}
              {errorMsg && (
                <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/25 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[var(--danger)] leading-relaxed">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                  {isQuotaError && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsKeyModalOpen(true)}
                        className="w-full py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Nhập HF Token / Gemini Key miễn phí
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void executeStylize({ overrideModelId: 'local-art-engine' })
                        }
                        className="w-full py-2 px-3 rounded-lg bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                      >
                        Chạy ngay bằng Studio Art Engine (Offline 0 giây)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Primary CTA */}
            <div className="sticky bottom-0 p-4 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => void executeStylize()}
                disabled={!canGenerate}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white font-semibold text-[13px] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span className="tabular-nums">
                      {batchProgress
                        ? `Đang tạo ${batchProgress.current}/${batchProgress.total}...`
                        : 'Đang chuyển đổi...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles size={15} strokeWidth={2} />
                    <span>
                      {batchMode && batchStyleIds.length > 1
                        ? `Chuyển đổi ${batchStyleIds.length} phong cách`
                        : 'Chuyển đổi phong cách'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </aside>

          {/* ======================== RIGHT PHOTOGRAPHIC CANVAS STAGE ======================== */}
          <main className="order-1 md:order-2 shrink-0 min-h-[280px] max-h-[50vh] md:max-h-none md:min-h-0 md:flex-1 flex flex-col overflow-hidden p-3 md:p-4 gap-3 bg-[var(--bg-canvas)]">
            {/* Active Canvas HUD Bar */}
            {app.sourceImage && (
              <div className="shrink-0 flex items-center justify-between gap-2 flex-wrap">
                {/* View Mode Segmented Control */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center p-0.5 rounded-[10px] bg-[var(--bg-segmented)]">
                    <button
                      type="button"
                      onClick={() => setSliderPos(100)}
                      disabled={!activeUrl}
                      className={`px-2.5 py-1 rounded-[8px] text-xs font-medium transition-all cursor-pointer disabled:opacity-40 ${
                        sliderPos >= 95
                          ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Ảnh gốc
                    </button>
                    <button
                      type="button"
                      onClick={() => setSliderPos(50)}
                      disabled={!activeUrl}
                      className={`px-2.5 py-1 rounded-[8px] text-xs font-medium transition-all cursor-pointer disabled:opacity-40 ${
                        sliderPos > 5 && sliderPos < 95
                          ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      So sánh
                    </button>
                    <button
                      type="button"
                      onClick={() => setSliderPos(0)}
                      disabled={!activeUrl}
                      className={`px-2.5 py-1 rounded-[8px] text-xs font-medium transition-all cursor-pointer disabled:opacity-40 ${
                        sliderPos <= 5
                          ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Kết quả
                    </button>
                  </div>

                  {activeVersion?.actualModelName && (
                    <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-secondary)] tabular-nums">
                      <Cpu size={12} className="text-[var(--accent)]" />
                      <span>{activeVersion.actualModelName}</span>
                      {activeVersion.width && activeVersion.height && (
                        <span className="text-[var(--text-tertiary)]">
                          • {activeVersion.width}×{activeVersion.height}
                        </span>
                      )}
                    </span>
                  )}
                </div>

                {/* Pro Canvas Action Buttons */}
                {activeVersion && activeUrl && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowAdjustments((s) => !s)}
                      title="Hậu kỳ nhanh & Trộn ảnh gốc (0 giây)"
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        showAdjustments || hasCustomAdjustments(adjustments)
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      <SlidersHorizontal size={13} strokeWidth={1.75} />
                      <span className="hidden sm:inline">Hậu kỳ</span>
                    </button>

                    <button
                      type="button"
                      disabled={isUpscaling || isGenerating}
                      onClick={() => void handleUpscaleVersion(activeVersion)}
                      title="Tăng độ phân giải 2× HD"
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      {isUpscaling ? (
                        <Loader2 size={13} className="animate-spin text-[var(--accent)]" />
                      ) : (
                        <Sparkles size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
                      )}
                      <span className="hidden sm:inline">2× HD</span>
                    </button>

                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => handleRegenerateVariation(activeVersion)}
                      title="Tạo biến thể mới cùng phong cách"
                      className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] flex items-center justify-center transition-colors disabled:opacity-45 cursor-pointer"
                    >
                      <RefreshCw size={13} strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUseVersionAsSource(activeVersion)}
                      title="Dùng ảnh kết quả này làm ảnh nguồn để chỉnh tiếp"
                      className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ArrowUpRight size={14} strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyActiveCanvas()}
                      title="Sao chép ảnh vào Clipboard"
                      className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {copiedCanvas ? (
                        <Check size={14} className="text-[var(--success)]" />
                      ) : (
                        <Copy size={13} strokeWidth={1.75} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFavoriteVersion(activeVersion.id)}
                      title={activeVersion.favorite ? 'Bỏ yêu thích' : 'Đánh dấu yêu thích'}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                        activeVersion.favorite
                          ? 'bg-[var(--warning)]/15 border-[var(--warning)]/30 text-[var(--warning)]'
                          : 'bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Star
                        size={13}
                        strokeWidth={1.75}
                        fill={activeVersion.favorite ? 'currentColor' : 'none'}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailVersionId(activeVersion.id)}
                      title="Xem chi tiết toàn màn hình & thông số"
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
                    >
                      <Eye size={13} strokeWidth={1.75} />
                      <span className="hidden lg:inline">Chi tiết</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Info Toast */}
            {infoToast && (
              <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-medium">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span className="truncate">{infoToast}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoToast(null)}
                  className="text-xs opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* Floating Live Post-Finish Adjustments Panel */}
            {showAdjustments && activeVersion && activeUrl && (
              <div className="shrink-0 p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Hậu kỳ nhanh & Trộn nét ảnh gốc (tự áp dụng khi xuất ảnh)
                  </span>
                  <div className="flex items-center gap-2">
                    {hasCustomAdjustments(adjustments) && (
                      <button
                        type="button"
                        onClick={() => setAdjustments(DEFAULT_ADJUSTMENTS)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        <RotateCcw size={11} />
                        <span>Đặt lại</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAdjustments(false)}
                      aria-label="Đóng hậu kỳ"
                      className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(
                    [
                      { key: 'originalBlend', label: 'Trộn ảnh gốc', min: 0, max: 85, unit: '%' },
                      { key: 'brightness', label: 'Độ sáng', min: 70, max: 130, unit: '%' },
                      { key: 'contrast', label: 'Tương phản', min: 70, max: 135, unit: '%' },
                      { key: 'saturation', label: 'Màu sắc', min: 0, max: 160, unit: '%' },
                      { key: 'sharpness', label: 'Độ sắc nét', min: 0, max: 80, unit: '%' },
                    ] as const
                  ).map((ctrl) => {
                    const val = adjustments[ctrl.key];
                    const pct = ((val - ctrl.min) / (ctrl.max - ctrl.min)) * 100;
                    return (
                      <div key={ctrl.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{ctrl.label}</span>
                          <span className="font-medium text-[var(--text-primary)] tabular-nums">
                            {val}{ctrl.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          value={val}
                          onChange={(e) =>
                            setAdjustments((prev) => ({
                              ...prev,
                              [ctrl.key]: Number(e.target.value),
                            }))
                          }
                          style={{
                            background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pct}%, var(--bg-control-hover) ${pct}%, var(--bg-control-hover) 100%)`,
                          }}
                          className="apple-slider w-full"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Main Photographic Viewport */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className="relative flex-1 min-h-0 flex items-center justify-center"
            >
              {!app.sourceImage ? (
                <div
                  className={`w-full h-full min-h-[210px] rounded-2xl border border-dashed flex flex-col items-center justify-center p-5 sm:p-8 text-center transition-all ${
                    isDropHovered
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent)] mb-3.5">
                    <ImagePlus size={24} strokeWidth={1.6} />
                  </div>
                  <h1 className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] mb-1.5">
                    Kéo thả, chọn hoặc dán ảnh để bắt đầu
                  </h1>
                  <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] max-w-md leading-relaxed mb-5">
                    44 phong cách nghệ thuật chuyên sâu, bảo toàn khuôn mặt chuẩn xác bằng FLUX.2, hỗ trợ Ảnh mẫu phong cách, Chạy hàng loạt và Kho lưu trữ chi tiết.
                  </p>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {isUploading ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Upload size={15} strokeWidth={1.75} />
                      )}
                      <span>Chọn ảnh từ máy</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => void handlePasteButton()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                    >
                      <ClipboardCopy size={14} strokeWidth={1.75} />
                      <span>Dán ảnh (Ctrl+V)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => void handleLoadDemoSample()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Sparkles size={14} strokeWidth={1.75} />
                      <span>Thử ảnh mẫu</span>
                    </button>
                  </div>
                  <div className="hidden md:flex items-center justify-center gap-5 mt-7 pt-5 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-tertiary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Layers size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
                      Chạy 4 phong cách 1 chạm
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
                      Hậu kỳ 60fps & Trộn ảnh gốc
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Download size={13} strokeWidth={1.75} className="text-[var(--accent)]" />
                      Xuất 2× HD & Ghép Trước/Sau
                    </span>
                  </div>
                </div>
              ) : !sourceUrl ? (
                <div className="flex flex-col items-center justify-center text-[var(--text-secondary)] gap-2">
                  <Loader2 size={22} className="animate-spin text-[var(--accent)]" />
                  <span className="text-xs">Đang tải ảnh gốc...</span>
                </div>
              ) : activeVersion && activeUrl ? (
                <>
                  <BeforeAfterSlider
                    beforeUrl={sourceUrl}
                    afterUrl={activeUrl}
                    beforeLabel="Ảnh gốc"
                    afterLabel={activeVersion.styleName}
                    sliderPos={sliderPos}
                    onSliderChange={setSliderPos}
                    adjustments={adjustments}
                    zoom={zoom}
                    peekOriginal={peekOriginal}
                  />
                  {/* Bottom-Right Subtle Zoom HUD */}
                  <div className="absolute bottom-3.5 right-3.5 z-20 inline-flex items-center gap-0.5 p-0.5 rounded-full apple-hud border border-[var(--border-hairline)]">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                      disabled={zoom <= 1}
                      aria-label="Thu nhỏ"
                      className="w-7 h-7 rounded-full hover:bg-[var(--bg-control-hover)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ZoomOut size={13} />
                    </button>
                    <span className="px-1.5 text-[11px] font-medium tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                      disabled={zoom >= 2.5}
                      aria-label="Phóng to"
                      className="w-7 h-7 rounded-full hover:bg-[var(--bg-control-hover)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="relative w-full h-full rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center">
                  <img
                    src={sourceUrl}
                    alt={app.sourceImage.name}
                    className="w-full h-full object-contain"
                  />
                  {!isGenerating && (
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full apple-hud border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] whitespace-nowrap">
                      Chọn phong cách bên trái rồi nhấn &ldquo;Chuyển đổi phong cách&rdquo; (Ctrl+Enter)
                    </div>
                  )}
                </div>
              )}

              {/* Unified Translucent Loading Overlay */}
              {(isGenerating || isUpscaling) && (
                <div className="absolute inset-0 z-30 rounded-2xl bg-black/65 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <Loader2 size={28} className="animate-spin text-[var(--accent)]" />
                  <p className="text-sm font-medium text-white max-w-md">
                    {statusMsg || 'Đang xử lý ảnh chất lượng cao...'}
                  </p>
                  {batchProgress && (
                    <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-300"
                        style={{
                          width: `${(batchProgress.current / batchProgress.total) * 100}%`,
                        }}
                      />
                    </div>
                  )}
                  <p className="text-[11px] text-white/60">
                    Đang bảo toàn gương mặt, dáng người và ánh sáng gốc
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Compact Filmstrip + Quick Jump to Full Gallery */}
            {app.versions.length > 0 && (
              <div className="shrink-0 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-2xl p-2.5">
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                    <span>Phiên bản gần đây ({app.versions.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('gallery')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    <span>Mở toàn bộ Kho ảnh</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {app.versions.slice(0, 20).map((ver) => {
                    const thumbUrl = resolvedUrls[ver.mediaId];
                    const isActive = ver.id === app.activeVersionId;
                    return (
                      <div
                        key={ver.id}
                        onClick={() => {
                          setAdjustments(DEFAULT_ADJUSTMENTS);
                          setApp((prev) => ({ ...prev, activeVersionId: ver.id }));
                        }}
                        onDoubleClick={() => setDetailVersionId(ver.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            setApp((prev) => ({ ...prev, activeVersionId: ver.id }));
                          }
                        }}
                        title={`${ver.styleName} • Nhấp đúp để xem chi tiết`}
                        className={`group relative shrink-0 w-24 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                          isActive
                            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40'
                            : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="w-full h-14 bg-[var(--bg-canvas)] flex items-center justify-center overflow-hidden">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={ver.styleName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Loader2 size={13} className="animate-spin text-[var(--text-tertiary)]" />
                          )}
                        </div>
                        <div className="px-1.5 py-1 bg-[var(--bg-elevated)] flex items-center justify-between gap-1">
                          <span className="text-[10px] font-medium text-[var(--text-primary)] truncate">
                            {ver.styleName}
                          </span>
                        </div>
                        {/* Hover Inspect & Delete */}
                        <div className="absolute top-1 right-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailVersionId(ver.id);
                            }}
                            aria-label={`Xem chi tiết ${ver.styleName}`}
                            className="w-5 h-5 rounded-full bg-black/70 text-white hover:bg-[var(--accent)] flex items-center justify-center cursor-pointer"
                          >
                            <Eye size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteVersions([ver.id]);
                            }}
                            aria-label={`Xóa ${ver.styleName}`}
                            className="w-5 h-5 rounded-full bg-black/70 text-white hover:bg-[var(--danger)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* ======================== MODALS & SHEETS ======================== */}
      {isKeyModalOpen && (
        <ApiKeyModal
          config={apiKeys}
          onSave={handleSaveApiKeys}
          onClose={() => setIsKeyModalOpen(false)}
        />
      )}

      {detailVersionId && (
        <ImageDetailModal
          versions={app.versions}
          activeId={detailVersionId}
          resolvedUrls={resolvedUrls}
          onSelectId={(id) => setDetailVersionId(id)}
          onClose={() => setDetailVersionId(null)}
          onToggleFavorite={handleToggleFavoriteVersion}
          onUpdateNote={handleUpdateVersionNote}
          onOpenExport={(ver) => setExportTarget(ver)}
          onUpscale2x={handleUpscaleVersion}
          onUseAsSource={handleUseVersionAsSource}
          onRegenerateVariation={handleRegenerateVariation}
          onDelete={(id) => handleDeleteVersions([id])}
        />
      )}

      {exportTarget && (
        <ExportModal
          version={exportTarget}
          adjustments={
            exportTarget.id === activeVersion?.id ? adjustments : DEFAULT_ADJUSTMENTS
          }
          onClose={() => setExportTarget(null)}
        />
      )}
    </div>
  );
}

export default App;
