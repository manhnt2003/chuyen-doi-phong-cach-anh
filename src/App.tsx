import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Home,
  KeyRound,
  Cpu,
} from 'lucide-react';
import { useFlowState } from './hooks/useFlowState';
import {
  STYLE_PRESETS,
  STYLE_INTENSITIES,
  ASPECT_RATIOS,
  AI_MODEL_CATALOG,
  DEFAULT_MODEL_ID,
  getIntensityInstruction,
  type ModelTier,
} from './constants';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';
import { ApiKeyModal } from './components/ApiKeyModal';
import {
  deleteMediaRecord,
  downloadBlob,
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
import { stylizeImage } from './services/aiEngine';

type MediaRef = {
  mediaId: string;
  mimeType: string;
  name: string;
  width?: number;
  height?: number;
};

type GeneratedVersion = {
  id: string;
  mediaId: string;
  sourceMediaId: string;
  styleId: string;
  styleName: string;
  prompt: string;
  aspectRatio: string;
  intensityPercent?: number;
  actualModelName?: string;
  usedFallback?: boolean;
  createdAt: number;
};

type AppState = {
  sourceImage: MediaRef | null;
  versions: GeneratedVersion[];
  activeVersionId: string | null;
  selectedStyleId: string;
  selectedModel: string;
  customPrompt: string;
  aspectRatio: string;
  intensityPercent: number;
};

const DEFAULT_STATE: AppState = {
  sourceImage: null,
  versions: [],
  activeVersionId: null,
  selectedStyleId: STYLE_PRESETS[0].id,
  selectedModel: DEFAULT_MODEL_ID,
  customPrompt: '',
  aspectRatio: 'original',
  intensityPercent: 65,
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
  if (
    typeof obj.intensityPercent !== 'number' ||
    Number.isNaN(obj.intensityPercent)
  ) {
    obj.intensityPercent = 65;
  }
  if (!VALID_MODEL_IDS.has(obj.selectedModel)) {
    obj.selectedModel = DEFAULT_MODEL_ID;
  }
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
  return `${clean || 'style_transfer'}.${ext}`;
}

const MODEL_TIERS: Array<{ tier: ModelTier; label: string }> = [
  { tier: 1, label: 'Hạng 1 — Img2Img SOTA (ZeroGPU Miễn phí & Cloud)' },
  { tier: 2, label: 'Hạng 2 — Google Gemini / Nano Banana (Gemini Key)' },
  { tier: 3, label: 'Hạng 3 — Tốc độ cao & Free Tier rộng' },
  { tier: 4, label: 'Hạng 4 — Dự phòng tức thì (Không cần Key)' },
];

export function App() {
  const [app, setApp, hydrated] = useFlowState<AppState>(
    'style-transfer.v3',
    DEFAULT_STATE,
    isValidAppState,
  );
  const [apiKeys, setApiKeys] = useState<ApiKeyConfig>(() => loadApiKeyConfig());
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [sliderPos, setSliderPos] = useState<number>(50);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDropHovered, setIsDropHovered] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveApiKeys = useCallback((next: ApiKeyConfig) => {
    setApiKeys(next);
    saveApiKeyConfig(next);
  }, []);

  // Hydrate mediaId object URLs from IndexedDB whenever sourceImage or versions change
  useEffect(() => {
    const idsToResolve: string[] = [];
    if (app.sourceImage?.mediaId && !resolvedUrls[app.sourceImage.mediaId]) {
      idsToResolve.push(app.sourceImage.mediaId);
    }
    for (const v of app.versions) {
      if (v.mediaId && !resolvedUrls[v.mediaId]) {
        idsToResolve.push(v.mediaId);
      }
    }
    if (idsToResolve.length === 0) return;
    let cancelled = false;
    idsToResolve.forEach(async (mediaId) => {
      try {
        const url = await getMediaObjectUrl(mediaId);
        if (!cancelled && url) {
          setResolvedUrls((prev) => ({ ...prev, [mediaId]: url }));
        } else if (!cancelled && !url) {
          setApp((prev) => ({
            ...prev,
            sourceImage:
              prev.sourceImage?.mediaId === mediaId ? null : prev.sourceImage,
            versions: prev.versions.filter((v) => v.mediaId !== mediaId),
            activeVersionId:
              prev.versions.find((v) => v.id === prev.activeVersionId)
                ?.mediaId === mediaId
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
  }, [app.sourceImage, app.versions, resolvedUrls, setApp]);

  const uploadLocalImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP...).');
        return;
      }
      setErrorMsg(null);
      setInfoToast(null);
      setIsUploading(true);
      try {
        // Normalize very large images smoothly (max 1920px stored locally, 1280px sent to API)
        const normalized = await normalizeImageBlob(file, 1920, 0.94);
        const name = file.name || `anh_${Date.now()}.png`;
        const saved = await saveMediaBlob({
          blob: normalized.blob,
          mimeType: normalized.mimeType,
          name,
        });
        setResolvedUrls((prev) => ({ ...prev, [saved.mediaId]: saved.objectUrl }));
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
      } catch {
        setErrorMsg('Không thể đọc hoặc lưu ảnh tải lên. Vui lòng thử ảnh khác.');
      } finally {
        setIsUploading(false);
      }
    },
    [setApp],
  );

  const handleOpenFilePicker = useCallback(() => {
    setErrorMsg(null);
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        void uploadLocalImageFile(file);
      }
      e.target.value = '';
    },
    [uploadLocalImageFile],
  );

  // Native HTML5 Drag-and-Drop handlers (replaces Flow.media.registerDropTarget)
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
        void uploadLocalImageFile(file);
      } else {
        setErrorMsg('Vui lòng thả một tệp hình ảnh hợp lệ.');
      }
    },
    [uploadLocalImageFile],
  );

  const handlePasteButton = useCallback(async () => {
    setErrorMsg(null);
    if (!navigator.clipboard?.read) {
      setErrorMsg(
        'Trình duyệt chưa hỗ trợ nút dán trực tiếp. Hãy nhấn vào vùng ứng dụng rồi bấm Ctrl+V.',
      );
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
          await uploadLocalImageFile(file);
          return;
        }
      }
      setErrorMsg('Không tìm thấy hình ảnh nào trong bộ nhớ tạm.');
    } catch {
      setErrorMsg(
        'Không thể đọc bộ nhớ tạm. Hãy nhấn vào vùng ứng dụng rồi bấm Ctrl+V.',
      );
    }
  }, [uploadLocalImageFile]);

  // Support Ctrl+V / Cmd+V image paste anywhere
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') return;

      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        const imgFile = Array.from(files).find((f) =>
          f.type.startsWith('image/'),
        );
        if (imgFile) {
          e.preventDefault();
          void uploadLocalImageFile(imgFile);
          return;
        }
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void uploadLocalImageFile(file);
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
  const selectedPreset =
    STYLE_PRESETS.find((s) => s.id === app.selectedStyleId) ?? STYLE_PRESETS[0];
  const selectedModelMeta =
    AI_MODEL_CATALOG.find((m) => m.id === app.selectedModel) ?? AI_MODEL_CATALOG[0];

  const intensityPercent = Math.max(10, Math.min(100, app.intensityPercent || 65));

  const handleGenerate = async () => {
    if (!app.sourceImage || isGenerating) return;
    setErrorMsg(null);
    setInfoToast(null);
    setIsGenerating(true);
    setStatusMsg('Đang chuẩn bị ảnh gốc...');

    try {
      const sourceRecord = await getMediaRecord(app.sourceImage.mediaId);
      if (!sourceRecord) {
        throw new Error('Không tìm thấy dữ liệu ảnh gốc. Vui lòng tải lại ảnh.');
      }

      const custom = app.customPrompt.trim();
      const isCustomMode = app.selectedStyleId === 'custom';
      const intensityInstruction = getIntensityInstruction(intensityPercent);

      const basePrompt = isCustomMode
        ? `Transform this image into the following artistic style: ${custom}. Preserve the original subject, facial likeness, pose, clothing, and composition.`
        : custom
          ? `${selectedPreset.prompt} Additional direction: ${custom}`
          : selectedPreset.prompt;
      const finalPrompt = `${basePrompt} ${intensityInstruction}`;

      const styleName = isCustomMode
        ? custom.slice(0, 28) || 'Tùy chỉnh'
        : selectedPreset.label;

      const result = await stylizeImage({
        sourceBlob: sourceRecord.blob,
        sourceMimeType: sourceRecord.mimeType,
        sourceWidth: sourceRecord.width || app.sourceImage.width || 1024,
        sourceHeight: sourceRecord.height || app.sourceImage.height || 1024,
        prompt: finalPrompt,
        intensityPercent,
        aspectRatio: app.aspectRatio,
        modelId: app.selectedModel,
        apiKeys,
        onStatus: (msg) => setStatusMsg(msg),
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
        styleId: app.selectedStyleId,
        styleName,
        prompt: finalPrompt,
        aspectRatio: app.aspectRatio,
        intensityPercent,
        actualModelName: result.actualModelName,
        usedFallback: result.usedFallback,
        createdAt: Date.now(),
      };

      setApp((prev) => ({
        ...prev,
        versions: [newVersion, ...prev.versions].slice(0, 50),
        activeVersionId: newVersion.id,
      }));
      setSliderPos(50);

      if (result.usedFallback && result.fallbackNote) {
        setInfoToast(result.fallbackNote);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Quá trình chuyển đổi phong cách gặp lỗi. Vui lòng thử lại.';
      setErrorMsg(msg);
    } finally {
      setIsGenerating(false);
      setStatusMsg('');
    }
  };

  const handleDownloadActive = async () => {
    if (!activeVersion || isDownloading) return;
    setIsDownloading(true);
    setErrorMsg(null);
    try {
      const rec = await getMediaRecord(activeVersion.mediaId);
      if (!rec) {
        throw new Error('Không tìm thấy tệp ảnh để tải xuống.');
      }
      downloadBlob(
        rec.blob,
        sanitizeFilename(activeVersion.styleName, rec.mimeType),
      );
    } catch {
      setErrorMsg('Không thể tải ảnh xuống. Vui lòng thử lại.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDeleteVersion = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = app.versions.find((v) => v.id === id);
    if (target) {
      void deleteMediaRecord(target.mediaId);
    }
    setApp((prev) => {
      const remaining = prev.versions.filter((v) => v.id !== id);
      const nextActive =
        prev.activeVersionId === id
          ? (remaining[0]?.id ?? null)
          : prev.activeVersionId;
      return {
        ...prev,
        versions: remaining,
        activeVersionId: nextActive,
      };
    });
  };

  const sourceUrl = app.sourceImage
    ? resolvedUrls[app.sourceImage.mediaId]
    : null;
  const activeUrl = activeVersion
    ? resolvedUrls[activeVersion.mediaId]
    : null;
  const configuredKeyCount = countConfiguredKeys(apiKeys);
  const selectedModelMissingKey =
    Boolean(selectedModelMeta.requiresKey) &&
    parseKeyList(apiKeys.keys[selectedModelMeta.requiresKey!]).length === 0;

  if (!hydrated) {
    return (
      <div className="flex items-center justify-center h-full bg-[#0d0d10] text-zinc-400">
        <Loader2 className="animate-spin mr-2" size={18} />
        <span className="text-sm">Đang tải không gian làm việc...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full min-h-0 overflow-hidden bg-[#0d0d10] text-zinc-100">
      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Main Viewport: bounded top pane on <md, flex-1 on md+ */}
      <main className="order-1 md:order-2 shrink-0 min-h-[260px] max-h-[48vh] md:max-h-none md:min-h-0 md:flex-1 flex flex-col overflow-hidden p-3 md:p-4 gap-3 bg-[#0d0d10]">
        {/* Top Toolbar */}
        <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
          {app.sourceImage ? (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 bg-[#16161b] p-1 rounded-lg border border-[#26262e]">
                <button
                  type="button"
                  onClick={() => setSliderPos(100)}
                  disabled={!activeUrl}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    sliderPos >= 95
                      ? 'bg-zinc-700 text-white'
                      : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-40'
                  }`}
                >
                  Ảnh gốc
                </button>
                <button
                  type="button"
                  onClick={() => setSliderPos(50)}
                  disabled={!activeUrl}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    sliderPos > 5 && sliderPos < 95
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-40'
                  }`}
                >
                  So sánh 50/50
                </button>
                <button
                  type="button"
                  onClick={() => setSliderPos(0)}
                  disabled={!activeUrl}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    sliderPos <= 5
                      ? 'bg-zinc-700 text-white'
                      : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-40'
                  }`}
                >
                  Phong cách mới
                </button>
              </div>
              {activeVersion?.actualModelName && (
                <span
                  title={
                    activeVersion.usedFallback
                      ? 'Tự động chuyển sang nguồn dự phòng'
                      : 'Model thực tế đã tạo ảnh'
                  }
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#16161b] border border-[#26262e] text-zinc-300"
                >
                  <Cpu size={12} className="text-amber-400" />
                  <span>{activeVersion.actualModelName}</span>
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Sparkles size={14} className="text-amber-400" />
              <span className="font-medium text-zinc-200">
                Chuyển Đổi Phong Cách Ảnh AI
              </span>
              <span className="hidden sm:inline text-zinc-500">
                • Miễn phí ZeroGPU & Đa API Key
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16161b] hover:bg-[#1f1f26] text-zinc-200 border border-[#26262e] hover:border-amber-500/40 transition-colors"
            >
              <KeyRound size={14} className="text-amber-400" />
              <span>Cài đặt API Key</span>
              {configuredKeyCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300">
                  {configuredKeyCount}
                </span>
              )}
            </button>
            {app.sourceImage && activeVersion && activeUrl && (
              <button
                type="button"
                onClick={handleDownloadActive}
                disabled={isDownloading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16161b] hover:bg-[#1f1f26] text-zinc-200 border border-[#26262e] transition-colors disabled:opacity-50"
              >
                {isDownloading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>Tải xuống</span>
              </button>
            )}
            {app.sourceImage && (
              <button
                type="button"
                onClick={() =>
                  setApp((prev) => ({
                    ...prev,
                    sourceImage: null,
                    activeVersionId: null,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16161b] hover:bg-[#1f1f26] text-zinc-200 border border-[#26262e] transition-colors"
              >
                <Home size={14} />
                <span>Trang chủ</span>
              </button>
            )}
          </div>
        </div>

        {/* Fallback Info Notice */}
        {infoToast && (
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
            <span className="truncate">{infoToast}</span>
            <button
              type="button"
              onClick={() => setInfoToast(null)}
              className="text-amber-300 hover:text-white text-[11px] shrink-0"
            >
              Ẩn
            </button>
          </div>
        )}

        {/* Comparison / Preview Stage */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className="relative flex-1 min-h-0 flex items-center justify-center"
        >
          {!app.sourceImage ? (
            <div
              className={`w-full h-full min-h-[200px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-6 text-center transition-all ${
                isDropHovered
                  ? 'border-amber-400 bg-amber-500/10 scale-[0.99]'
                  : 'border-[#2a2a35] bg-[#131318]'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 pointer-events-none">
                <ImagePlus size={26} />
              </div>
              <h2 className="text-base font-semibold text-zinc-100 mb-1.5 pointer-events-none">
                Chọn, kéo thả hoặc dán ảnh (Ctrl+V)
              </h2>
              <p className="text-xs text-zinc-400 max-w-sm leading-relaxed mb-4 pointer-events-none">
                Tải ảnh từ máy tính, kéo thả trực tiếp vào đây hoặc dán từ bộ nhớ tạm — sẵn sàng chuyển đổi phong cách miễn phí ngay không cần API Key.
              </p>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenFilePicker();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Upload size={15} />
                  )}
                  <span>{isUploading ? 'Đang tải...' : 'Tải ảnh từ máy'}</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handlePasteButton();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1f1f27] hover:bg-[#2a2a35] text-zinc-100 border border-[#32323e] text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <ClipboardCopy size={15} />
                  <span>Dán ảnh (Ctrl+V)</span>
                </button>
              </div>
            </div>
          ) : !sourceUrl ? (
            <div className="flex flex-col items-center justify-center text-zinc-400 gap-2">
              <Loader2 size={24} className="animate-spin text-amber-400" />
              <span className="text-xs">Đang tải ảnh gốc...</span>
            </div>
          ) : activeVersion && activeUrl ? (
            <BeforeAfterSlider
              beforeUrl={sourceUrl}
              afterUrl={activeUrl}
              beforeLabel="Ảnh gốc"
              afterLabel={activeVersion.styleName}
              sliderPos={sliderPos}
              onSliderChange={setSliderPos}
            />
          ) : (
            <div className="relative w-full h-full rounded-xl bg-[#09090b] border border-[#26262e] overflow-hidden flex items-center justify-center">
              <img
                src={sourceUrl}
                alt={app.sourceImage.name}
                className="w-full h-full object-contain"
              />
              {isGenerating || (activeVersion && !activeUrl) ? (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
                  <Loader2 size={28} className="animate-spin text-amber-400" />
                  <p className="text-sm font-medium text-zinc-100">
                    {statusMsg || 'Đang vẽ lại theo phong cách mới...'}
                  </p>
                  <p className="text-[11px] text-zinc-400 max-w-xs">
                    Giữ nguyên gương mặt, tư thế và bố cục gốc dưới phong cách đã chọn
                  </p>
                </div>
              ) : (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/75 border border-white/10 text-xs text-zinc-300 backdrop-blur-md whitespace-nowrap">
                  Chọn phong cách và nhấn &ldquo;Chuyển đổi phong cách&rdquo;
                </div>
              )}
            </div>
          )}

          {/* Generating overlay when switching from an existing version */}
          {isGenerating && activeVersion && activeUrl && (
            <div className="absolute inset-0 z-30 rounded-xl bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center pointer-events-none">
              <Loader2 size={28} className="animate-spin text-amber-400" />
              <p className="text-sm font-medium text-zinc-100">
                {statusMsg || 'Đang tạo phiên bản mới...'}
              </p>
            </div>
          )}
        </div>

        {/* Version History Strip */}
        {app.versions.length > 0 && (
          <div className="shrink-0 bg-[#16161b] border border-[#26262e] rounded-xl p-2.5">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Layers size={14} className="text-amber-400" />
                <span>Các phiên bản đã tạo ({app.versions.length})</span>
              </div>
              <span className="text-[11px] text-zinc-500">
                Nhấn để chuyển đổi qua lại
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {app.versions.map((ver) => {
                const thumbUrl = resolvedUrls[ver.mediaId];
                const isActive = ver.id === app.activeVersionId;
                return (
                  <div
                    key={ver.id}
                    title={
                      ver.actualModelName
                        ? `${ver.styleName} • ${ver.actualModelName}`
                        : ver.styleName
                    }
                    onClick={() => {
                      setApp((prev) => ({ ...prev, activeVersionId: ver.id }));
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setApp((prev) => ({
                          ...prev,
                          activeVersionId: ver.id,
                        }));
                      }
                    }}
                    className={`group relative shrink-0 w-24 rounded-lg overflow-hidden border transition-all cursor-pointer ${
                      isActive
                        ? 'border-amber-400 ring-1 ring-amber-400/50 bg-amber-500/10'
                        : 'border-[#26262e] bg-[#0d0d10] hover:border-zinc-600'
                    }`}
                  >
                    <div className="w-full h-14 bg-[#09090b] flex items-center justify-center overflow-hidden">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={ver.styleName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Loader2
                          size={14}
                          className="animate-spin text-zinc-500"
                        />
                      )}
                    </div>
                    <div className="px-1.5 py-1 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-medium text-zinc-200 truncate min-w-0">
                        {ver.styleName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteVersion(ver.id, e)}
                      aria-label={`Xóa phiên bản ${ver.styleName}`}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-zinc-300 hover:text-rose-400 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Controls Sidebar: scrollable flex-1 pane on <md, fixed-width column on md+ */}
      <aside className="order-2 md:order-1 flex-1 min-h-0 overflow-y-auto w-full md:w-80 md:flex-none md:shrink-0 md:h-full bg-[#131318] border-t md:border-t-0 md:border-r border-[#26262e] flex flex-col">
        <div className="p-4 space-y-5 flex-1">
          {/* Source Image Card */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Ảnh nguồn
              </span>
              {app.sourceImage && (
                <button
                  type="button"
                  onClick={handleOpenFilePicker}
                  className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 font-medium"
                >
                  <RefreshCw size={12} />
                  <span>Đổi ảnh</span>
                </button>
              )}
            </div>
            {app.sourceImage ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleOpenFilePicker}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleOpenFilePicker();
                }}
                className={`flex items-center gap-3 p-2 rounded-xl border cursor-pointer transition-colors ${
                  isDropHovered
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-[#26262e] bg-[#1a1a22] hover:border-zinc-600'
                }`}
              >
                <div className="w-12 h-12 rounded-lg bg-[#09090b] overflow-hidden shrink-0 flex items-center justify-center">
                  {sourceUrl ? (
                    <img
                      src={sourceUrl}
                      alt={app.sourceImage.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Loader2 size={14} className="animate-spin text-zinc-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-zinc-100 truncate">
                    {app.sourceImage.name}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {app.sourceImage.width && app.sourceImage.height
                      ? `${app.sourceImage.width}×${app.sourceImage.height} • Nhấn hoặc thả ảnh khác`
                      : 'Nhấn hoặc thả ảnh khác để thay đổi'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleOpenFilePicker}
                  className="py-2.5 px-2.5 rounded-xl border border-dashed border-[#2e2e3a] bg-[#1a1a22] hover:border-amber-500/50 text-xs font-medium text-zinc-300 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 size={14} className="animate-spin text-amber-400 shrink-0" />
                  ) : (
                    <Upload size={14} className="text-amber-400 shrink-0" />
                  )}
                  <span>{isUploading ? 'Đang tải...' : 'Tải từ máy'}</span>
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => void handlePasteButton()}
                  className="py-2.5 px-2.5 rounded-xl border border-dashed border-[#2e2e3a] bg-[#1a1a22] hover:border-amber-500/50 text-xs font-medium text-zinc-300 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <ClipboardCopy size={14} className="text-amber-400 shrink-0" />
                  <span>Dán ảnh</span>
                </button>
              </div>
            )}
          </section>

          {/* Model Selector */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="model-select"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Mô hình AI
              </label>
              <span className="text-[10px] font-medium text-amber-400">
                {selectedModelMeta.modeTag}
              </span>
            </div>
            <select
              id="model-select"
              value={app.selectedModel}
              onChange={(e) =>
                setApp((prev) => ({ ...prev, selectedModel: e.target.value }))
              }
              className="w-full rounded-xl bg-[#1a1a22] border border-[#26262e] focus:border-amber-400 focus:outline-none px-3 py-2 text-xs font-medium text-zinc-100"
            >
              {MODEL_TIERS.map(({ tier, label }) => (
                <optgroup
                  key={tier}
                  label={label}
                  className="bg-[#131318] text-zinc-300"
                >
                  {AI_MODEL_CATALOG.filter((m) => m.tier === tier).map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                      className="bg-[#1a1a22] text-zinc-100"
                    >
                      {model.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {selectedModelMissingKey ? (
              <div className="flex items-center justify-between gap-2 text-[11px] text-amber-300/90 px-0.5">
                <span className="truncate">
                  Cần API Key ({selectedModelMeta.requiresKey}) hoặc tự dự phòng
                </span>
                <button
                  type="button"
                  onClick={() => setIsKeyModalOpen(true)}
                  className="text-amber-400 hover:text-amber-300 underline shrink-0"
                >
                  Nhập Key
                </button>
              </div>
            ) : (
              <p className="text-[10px] text-zinc-500 leading-snug px-0.5">
                {selectedModelMeta.description}
              </p>
            )}
          </section>

          {/* Style Presets */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Chọn phong cách
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {STYLE_PRESETS.map((preset) => {
                const isSelected = app.selectedStyleId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({
                        ...prev,
                        selectedStyleId: preset.id,
                      }))
                    }
                    className={`text-left p-2.5 rounded-xl border transition-all ${
                      isSelected
                        ? `bg-gradient-to-br ${preset.accent} text-white ring-1 ring-amber-400/50`
                        : 'bg-[#1a1a22] border-[#26262e] text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-snug">
                      {preset.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setApp((prev) => ({ ...prev, selectedStyleId: 'custom' }))
                }
                className={`col-span-2 text-left p-2.5 rounded-xl border transition-all flex items-center gap-2.5 ${
                  app.selectedStyleId === 'custom'
                    ? 'bg-amber-500/15 border-amber-400 text-white ring-1 ring-amber-400/40'
                    : 'bg-[#1a1a22] border-[#26262e] text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <Wand2 size={15} className="text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold">
                    Phong cách tùy chỉnh
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Tự mô tả phong cách nghệ thuật bạn muốn
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Custom Prompt */}
          <section className="space-y-1.5">
            <label
              htmlFor="custom-style-prompt"
              className="block text-xs font-medium text-zinc-300"
            >
              {app.selectedStyleId === 'custom'
                ? 'Mô tả phong cách của bạn'
                : 'Ghi chú thêm (tùy chọn)'}
            </label>
            <textarea
              id="custom-style-prompt"
              rows={2}
              value={app.customPrompt}
              onChange={(e) =>
                setApp((prev) => ({ ...prev, customPrompt: e.target.value }))
              }
              placeholder={
                app.selectedStyleId === 'custom'
                  ? 'Ví dụ: Tranh khảm gốm sứ cổ điển, ánh sáng vàng ấm...'
                  : 'Ví dụ: Thêm ánh nắng hoàng hôn, tông màu ấm hơn...'
              }
              className="w-full rounded-xl bg-[#1a1a22] border border-[#26262e] focus:border-amber-400 focus:outline-none px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 resize-none"
            />
          </section>

          {/* Style Intensity: Smooth Slider (10%-100%) synced 2-way with 3 quick buttons */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="intensity-slider"
                className="text-xs font-medium text-zinc-300"
              >
                Mức độ phong cách
              </label>
              <span className="text-xs font-mono font-semibold text-amber-400">
                {intensityPercent}%
              </span>
            </div>
            <div className="px-0.5">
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
                  background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${((intensityPercent - 10) / 90) * 100}%, #26262e ${((intensityPercent - 10) / 90) * 100}%, #26262e 100%)`,
                }}
                className="flow-slider w-full h-1.5 rounded-full"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {STYLE_INTENSITIES.map((item) => {
                const isMatched = intensityPercent === item.value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({
                        ...prev,
                        intensityPercent: item.value,
                      }))
                    }
                    className={`py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                      isMatched
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'bg-[#1a1a22] text-zinc-400 border-[#26262e] hover:text-zinc-200'
                    }`}
                  >
                    {item.label} {item.value}%
                  </button>
                );
              })}
            </div>
          </section>

          {/* Aspect Ratio (Full 9 Options) */}
          <section className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors border ${
                    app.aspectRatio === ratio.value
                      ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                      : 'bg-[#1a1a22] text-zinc-400 border-[#26262e] hover:text-zinc-200'
                  }`}
                >
                  {ratio.label}
                </button>
              ))}
            </div>
          </section>

          {errorMsg && (
            <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs leading-relaxed">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Sticky Primary CTA */}
        <div className="sticky bottom-0 p-4 bg-[#131318]/95 backdrop-blur-md border-t border-[#26262e]">
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={
              !app.sourceImage ||
              isGenerating ||
              (app.selectedStyleId === 'custom' && !app.customPrompt.trim())
            }
            className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/10 cursor-pointer disabled:cursor-not-allowed"
          >
            {isGenerating ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Đang chuyển đổi...</span>
              </>
            ) : (
              <>
                <Sparkles size={16} />
                <span>Chuyển đổi phong cách</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* API Key Modal */}
      {isKeyModalOpen && (
        <ApiKeyModal
          config={apiKeys}
          onSave={handleSaveApiKeys}
          onClose={() => setIsKeyModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
