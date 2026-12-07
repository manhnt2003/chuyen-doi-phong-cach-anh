import React, { useState, useEffect } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Star,
  Download,
  Copy,
  Check,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
  ArrowUpRight,
  RefreshCw,
  Columns2,
  Maximize2,
  Loader2,
  FileText,
} from 'lucide-react';
import type { GeneratedVersion } from '../types';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { getMediaRecord } from '../services/storage';
import { copyBlobToClipboard } from '../services/imageProcessing';

type ImageDetailModalProps = {
  versions: GeneratedVersion[];
  activeId: string;
  resolvedUrls: Record<string, string>;
  onSelectId: (id: string) => void;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onOpenExport: (ver: GeneratedVersion) => void;
  onUpscale2x: (ver: GeneratedVersion) => Promise<void>;
  onUseAsSource: (ver: GeneratedVersion) => void;
  onRegenerateVariation: (ver: GeneratedVersion) => void;
  onDelete: (id: string) => void;
};

function formatFullDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const ImageDetailModal: React.FC<ImageDetailModalProps> = ({
  versions,
  activeId,
  resolvedUrls,
  onSelectId,
  onClose,
  onToggleFavorite,
  onUpdateNote,
  onOpenExport,
  onUpscale2x,
  onUseAsSource,
  onRegenerateVariation,
  onDelete,
}) => {
  const rawIndex = versions.findIndex((v) => v.id === activeId);
  const index = rawIndex >= 0 ? rawIndex : 0;
  const version = versions[index];

  const [compareMode, setCompareMode] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [peekOriginal, setPeekOriginal] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);

  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < versions.length - 1;

  const imageUrl = version ? resolvedUrls[version.mediaId] : undefined;
  const sourceUrl = version ? resolvedUrls[version.sourceMediaId] : undefined;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) {
        onSelectId(versions[index - 1].id);
        setZoom(1);
      } else if (e.key === 'ArrowRight' && hasNext) {
        onSelectId(versions[index + 1].id);
        setZoom(1);
      } else if (e.key === ' ' && sourceUrl) {
        e.preventDefault();
        setPeekOriginal(true);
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
  }, [onClose, hasPrev, hasNext, index, versions, onSelectId, sourceUrl]);

  if (!version) return null;

  const handleCopyImage = async () => {
    try {
      const rec = await getMediaRecord(version.mediaId);
      if (!rec) return;
      await copyBlobToClipboard(rec.blob);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 1800);
    } catch {
      // Clipboard write unavailable
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(version.prompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleUpscaleClick = async () => {
    if (isUpscaling) return;
    setIsUpscaling(true);
    try {
      await onUpscale2x(version);
    } finally {
      setIsUpscaling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col lg:flex-row bg-black/90 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết tác phẩm ${version.styleName}`}
    >
      {/* Left/Center Full-Resolution Image Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Top Floating Lightbox Bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem chi tiết"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
            <span className="text-xs font-medium text-white/80 tabular-nums">
              {index + 1} / {versions.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {sourceUrl && (
              <button
                type="button"
                onClick={() => setCompareMode((c) => !c)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  compareMode
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-white/10 hover:bg-white/15 text-white/90'
                }`}
              >
                <Columns2 size={13} strokeWidth={1.75} />
                <span>So sánh Trước/Sau</span>
              </button>
            )}
            <div className="inline-flex items-center rounded-full bg-white/10 p-0.5 text-white">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                disabled={zoom <= 1}
                aria-label="Thu nhỏ"
                className="w-7 h-7 rounded-full hover:bg-white/10 disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <ZoomOut size={14} />
              </button>
              <span className="px-1.5 text-[11px] font-medium tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                disabled={zoom >= 3}
                aria-label="Phóng to"
                className="w-7 h-7 rounded-full hover:bg-white/10 disabled:opacity-35 flex items-center justify-center cursor-pointer"
              >
                <ZoomIn size={14} />
              </button>
            </div>
            {zoom > 1 && (
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Khớp màn hình"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <Maximize2 size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Center Artwork Stage */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center p-4 md:p-6 overflow-hidden">
          {!imageUrl ? (
            <Loader2 size={28} className="animate-spin text-white/60" />
          ) : compareMode && sourceUrl ? (
            <div className="w-full h-full">
              <BeforeAfterSlider
                beforeUrl={sourceUrl}
                afterUrl={imageUrl}
                beforeLabel="Ảnh gốc"
                afterLabel={version.styleName}
                sliderPos={sliderPos}
                onSliderChange={setSliderPos}
                zoom={zoom}
                peekOriginal={peekOriginal}
              />
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center overflow-auto">
              <img
                src={peekOriginal && sourceUrl ? sourceUrl : imageUrl}
                alt={version.styleName}
                style={{
                  transform: `scale(${zoom})`,
                  transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="max-w-full max-h-full object-contain rounded-xl select-none"
              />
              {peekOriginal && sourceUrl && (
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/70 text-white backdrop-blur-md">
                  Đang xem Ảnh gốc (thả phím Space)
                </span>
              )}
            </div>
          )}

          {/* Prev / Next Navigation Arrows */}
          {hasPrev && (
            <button
              type="button"
              onClick={() => {
                onSelectId(versions[index - 1].id);
                setZoom(1);
              }}
              aria-label="Ảnh trước"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          {hasNext && (
            <button
              type="button"
              onClick={() => {
                onSelectId(versions[index + 1].id);
                setZoom(1);
              }}
              aria-label="Ảnh tiếp theo"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight size={20} />
            </button>
          )}
        </div>

        {sourceUrl && (
          <div className="shrink-0 pb-2.5 text-center text-[11px] text-white/45 hidden sm:block">
            Phím tắt: ← / → chuyển ảnh • Giữ Space xem nhanh ảnh gốc • Esc để đóng
          </div>
        )}
      </div>

      {/* Right macOS Photos Info Inspector */}
      <aside className="w-full lg:w-[340px] shrink-0 max-h-[42vh] lg:max-h-none bg-[var(--bg-surface)] border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Title & Favorite */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  {version.styleName}
                </h2>
                {version.upscaled && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--accent)] text-white">
                    2× HD
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {formatFullDate(version.createdAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleFavorite(version.id)}
              aria-label={version.favorite ? 'Bỏ yêu thích' : 'Yêu thích'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                version.favorite
                  ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                  : 'bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)]'
              }`}
            >
              <Star
                size={16}
                strokeWidth={1.75}
                fill={version.favorite ? 'currentColor' : 'none'}
              />
            </button>
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenExport(version)}
              className="col-span-2 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download size={15} strokeWidth={1.75} />
              <span>Xuất ảnh chuyên nghiệp (PNG / 2× / Trước-Sau)</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors cursor-pointer"
            >
              {copiedImg ? (
                <>
                  <Check size={14} className="text-[var(--success)]" />
                  <span>Đã sao chép</span>
                </>
              ) : (
                <>
                  <Copy size={14} strokeWidth={1.75} />
                  <span>Copy ảnh</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isUpscaling}
              onClick={() => void handleUpscaleClick()}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isUpscaling ? (
                <>
                  <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
                  <span>Đang tăng nét...</span>
                </>
              ) : (
                <>
                  <Sparkles size={14} strokeWidth={1.75} className="text-[var(--accent)]" />
                  <span>Tăng nét 2× HD</span>
                </>
              )}
            </button>
          </div>

          {/* Workflow Multipliers */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onUseAsSource(version);
                onClose();
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>Dùng ảnh này làm ảnh nguồn (Chỉnh tiếp)</span>
              <ArrowUpRight size={14} className="text-[var(--text-secondary)]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onRegenerateVariation(version);
                onClose();
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>Tạo biến thể mới cùng phong cách</span>
              <RefreshCw size={14} className="text-[var(--text-secondary)]" />
            </button>
          </div>

          {/* Structured Metadata Specs */}
          <div className="rounded-xl bg-[var(--bg-control)] divide-y divide-[var(--border-hairline)] text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Model AI</span>
              <span className="font-medium text-[var(--text-primary)] truncate max-w-[175px]">
                {version.actualModelName || 'FLUX.2'}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Kích thước</span>
              <span className="font-medium text-[var(--text-primary)] tabular-nums">
                {version.width && version.height
                  ? `${version.width} × ${version.height} px`
                  : 'Chuẩn HD'}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Tỷ lệ khung hình</span>
              <span className="font-medium text-[var(--text-primary)] tabular-nums">
                {version.aspectRatio === 'original' ? 'Giữ nguyên' : version.aspectRatio}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Mức độ phong cách</span>
              <span className="font-medium text-[var(--text-primary)] tabular-nums">
                {version.intensityPercent ?? 65}%
              </span>
            </div>
          </div>

          {/* Original Source Mini-Preview */}
          {sourceUrl && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-control)]">
              <img
                src={sourceUrl}
                alt="Ảnh gốc"
                className="w-12 h-12 rounded-lg object-cover shrink-0 bg-[var(--bg-canvas)]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[var(--text-primary)]">Ảnh gốc ban đầu</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Bật &ldquo;So sánh Trước/Sau&rdquo; để kéo đối chiếu
                </div>
              </div>
            </div>
          )}

          {/* Personal Note */}
          <div className="space-y-1.5">
            <label
              htmlFor="detail-note"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Ghi chú cá nhân / Dự án
            </label>
            <input
              id="detail-note"
              type="text"
              value={version.note ?? ''}
              onChange={(e) => onUpdateNote(version.id, e.target.value)}
              placeholder="Ví dụ: Ảnh bìa chiến dịch tháng 12..."
              className="w-full rounded-xl bg-[var(--bg-control)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
            />
          </div>

          {/* Prompt Details */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                <FileText size={12} />
                <span>Câu lệnh Prompt đã dùng</span>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                {copiedPrompt ? 'Đã sao chép' : 'Sao chép'}
              </button>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-control)] text-[11px] text-[var(--text-secondary)] leading-relaxed max-h-28 overflow-y-auto select-text">
              {version.prompt}
            </div>
          </div>
        </div>

        {/* Bottom Danger Action */}
        <div className="shrink-0 p-4 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => {
              const nextTarget = versions[index + 1] ?? versions[index - 1] ?? null;
              onDelete(version.id);
              if (nextTarget) {
                onSelectId(nextTarget.id);
                setZoom(1);
              } else {
                onClose();
              }
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer"
          >
            <Trash2 size={14} strokeWidth={1.75} />
            <span>Xóa tác phẩm này</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
