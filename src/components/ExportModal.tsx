import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  Loader2,
  Columns2,
  SplitSquareHorizontal,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import type { GeneratedVersion } from '../types';
import { downloadBlob, getMediaRecord } from '../services/storage';
import {
  copyBlobToClipboard,
  DEFAULT_ADJUSTMENTS,
  hasCustomAdjustments,
  renderComparisonCard,
  renderFinalExport,
  type ImageAdjustments,
} from '../services/imageProcessing';

type ExportModalProps = {
  version: GeneratedVersion;
  adjustments?: ImageAdjustments;
  onClose: () => void;
};

type ExportLayout = 'single' | 'side-by-side' | 'split-50';
type ExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export const ExportModal: React.FC<ExportModalProps> = ({
  version,
  adjustments = DEFAULT_ADJUSTMENTS,
  onClose,
}) => {
  const [layout, setLayout] = useState<ExportLayout>('single');
  const [format, setFormat] = useState<ExportFormat>('image/png');
  const [scale, setScale] = useState<1 | 2>(1);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const cleanBaseName = version.styleName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 28) || 'atelier_artwork';

  const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';

  const buildBlob = async (): Promise<Blob> => {
    const styledRec = await getMediaRecord(version.mediaId);
    if (!styledRec) throw new Error('Không tìm thấy dữ liệu ảnh trong bộ nhớ.');
    const sourceRec = version.sourceMediaId
      ? await getMediaRecord(version.sourceMediaId)
      : null;

    if (layout === 'single') {
      const res = await renderFinalExport({
        styledBlob: styledRec.blob,
        sourceBlob: sourceRec?.blob ?? null,
        adjustments,
        scale,
        mimeType: format,
        quality: format === 'image/jpeg' ? 0.95 : 0.92,
      });
      return res.blob;
    }

    if (!sourceRec) {
      throw new Error('Không tìm thấy ảnh gốc để ghép so sánh Trước/Sau.');
    }

    return await renderComparisonCard({
      sourceBlob: sourceRec.blob,
      styledBlob: styledRec.blob,
      styleName: version.styleName,
      mode: layout,
      adjustments,
      mimeType: format,
    });
  };

  const handleDownload = async () => {
    if (isExporting) return;
    setErr(null);
    setIsExporting(true);
    try {
      const blob = await buildBlob();
      const suffix =
        layout === 'side-by-side'
          ? '_before_after'
          : layout === 'split-50'
            ? '_split'
            : scale === 2
              ? '_2xHD'
              : '';
      downloadBlob(blob, `${cleanBaseName}${suffix}.${ext}`);
      setTimeout(() => onClose(), 300);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Xuất ảnh thất bại.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopy = async () => {
    if (isExporting) return;
    setErr(null);
    setIsExporting(true);
    try {
      const blob = await buildBlob();
      await copyBlobToClipboard(blob);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể sao chép vào bộ nhớ tạm.');
    } finally {
      setIsExporting(false);
    }
  };

  const estW = (version.width ?? 1024) * (layout === 'single' ? scale : 1);
  const estH = (version.height ?? 1024) * (layout === 'single' ? scale : 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xuất ảnh chuyên nghiệp"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              Xuất ảnh chuyên nghiệp
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate max-w-[280px]">
              {version.styleName}
              {hasCustomAdjustments(adjustments) ? ' • Kèm chỉnh sửa hậu kỳ' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Export Mode */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Kiểu xuất ảnh
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'single', label: 'Ảnh đơn', icon: ImageIcon },
                  { id: 'side-by-side', label: 'Trước / Sau', icon: Columns2 },
                  { id: 'split-50', label: 'Chia đôi 50/50', icon: SplitSquareHorizontal },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = layout === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLayout(id)}
                    className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                        : 'bg-[var(--bg-control)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon size={16} strokeWidth={1.75} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution (for Single Export) */}
          {layout === 'single' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Độ phân giải
                </span>
                <span className="text-[11px] text-[var(--text-tertiary)] tabular-nums">
                  ≈ {Math.min(3200, estW)} × {Math.min(3200, estH)} px
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScale(1)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    scale === 1
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                      : 'bg-[var(--bg-control)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Kích thước gốc (1×)
                </button>
                <button
                  type="button"
                  onClick={() => setScale(2)}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    scale === 2
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                      : 'bg-[var(--bg-control)] border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sparkles size={13} />
                  <span>Siêu nét 2× HD</span>
                </button>
              </div>
            </div>
          )}

          {/* File Format */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Định dạng tệp
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--bg-segmented)]">
              {(
                [
                  { id: 'image/png', label: 'PNG (Gốc)' },
                  { id: 'image/jpeg', label: 'JPG (95%)' },
                  { id: 'image/webp', label: 'WebP (Nhẹ)' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={`py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    format === item.id
                      ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {err && (
            <p className="text-xs text-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 rounded-xl">
              {err}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 px-5 py-4 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleCopy()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            {copied ? (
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
            disabled={isExporting}
            onClick={() => void handleDownload()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isExporting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Đang xuất...</span>
              </>
            ) : (
              <>
                <Download size={14} strokeWidth={1.75} />
                <span>Tải về .{ext.toUpperCase()}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
