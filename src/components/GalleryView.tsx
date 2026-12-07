import React, { useState, useMemo } from 'react';
import {
  Search,
  Star,
  Download,
  Trash2,
  Eye,
  CheckSquare,
  Square,
  LayoutGrid,
  Sparkles,
  ArrowUpRight,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';
import type { GeneratedVersion } from '../types';
import { getMediaRecord, downloadBlob } from '../services/storage';
import { renderContactSheet } from '../services/imageProcessing';

type GalleryViewProps = {
  versions: GeneratedVersion[];
  resolvedUrls: Record<string, string>;
  onOpenDetail: (versionId: string) => void;
  onToggleFavorite: (versionId: string) => void;
  onUseAsSource: (version: GeneratedVersion) => void;
  onDeleteVersions: (ids: string[]) => void;
  onGoToStudio: () => void;
};

function formatShortDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  versions,
  resolvedUrls,
  onOpenDetail,
  onToggleFavorite,
  onUseAsSource,
  onDeleteVersions,
  onGoToStudio,
}) => {
  const [filterTab, setFilterTab] = useState<'all' | 'favorites'>('all');
  const [styleFilter, setStyleFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isExportingBatch, setIsExportingBatch] = useState(false);

  const uniqueStyles = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of versions) {
      if (!map.has(v.styleName)) map.set(v.styleName, v.styleName);
    }
    return Array.from(map.values());
  }, [versions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return versions.filter((v) => {
      if (filterTab === 'favorites' && !v.favorite) return false;
      if (styleFilter !== 'all' && v.styleName !== styleFilter) return false;
      if (q) {
        const hay = `${v.styleName} ${v.actualModelName ?? ''} ${v.prompt} ${v.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [versions, filterTab, styleFilter, query]);

  const favCount = useMemo(() => versions.filter((v) => v.favorite).length, [versions]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleQuickDownload = async (ver: GeneratedVersion, e: React.MouseEvent) => {
    e.stopPropagation();
    const rec = await getMediaRecord(ver.mediaId);
    if (!rec) return;
    const ext = rec.mimeType === 'image/jpeg' ? 'jpg' : rec.mimeType === 'image/webp' ? 'webp' : 'png';
    const clean = ver.styleName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 28);
    downloadBlob(rec.blob, `${clean || 'artwork'}_${ver.id.slice(-4)}.${ext}`);
  };

  const handleBatchDownloadAll = async () => {
    if (selectedIds.size === 0 || isExportingBatch) return;
    setIsExportingBatch(true);
    try {
      const targets = versions.filter((v) => selectedIds.has(v.id));
      for (const ver of targets) {
        const rec = await getMediaRecord(ver.mediaId);
        if (rec) {
          const ext = rec.mimeType === 'image/jpeg' ? 'jpg' : rec.mimeType === 'image/webp' ? 'webp' : 'png';
          const clean = ver.styleName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 24);
          downloadBlob(rec.blob, `${clean}_${ver.id.slice(-4)}.${ext}`);
          await new Promise((r) => setTimeout(r, 180));
        }
      }
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleExportMoodboard = async () => {
    if (selectedIds.size === 0 || isExportingBatch) return;
    setIsExportingBatch(true);
    try {
      const targets = versions.filter((v) => selectedIds.has(v.id)).slice(0, 9);
      const loaded: Array<{ blob: Blob; label: string }> = [];
      for (const ver of targets) {
        const rec = await getMediaRecord(ver.mediaId);
        if (rec) loaded.push({ blob: rec.blob, label: ver.styleName });
      }
      if (loaded.length > 0) {
        const sheet = await renderContactSheet(loaded);
        downloadBlob(sheet, `atelier_moodboard_${loaded.length}_anh.png`);
      }
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleBatchDelete = () => {
    if (selectedIds.size === 0) return;
    onDeleteVersions(Array.from(selectedIds));
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-canvas)] overflow-hidden">
      {/* Gallery Header Toolbar */}
      <div className="shrink-0 px-5 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Apple Segmented Filter */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-segmented)]">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`px-3 py-1 rounded-[7px] text-xs font-medium transition-all cursor-pointer tabular-nums ${
                filterTab === 'all'
                  ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Tất cả ({versions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('favorites')}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-[7px] text-xs font-medium transition-all cursor-pointer tabular-nums ${
                filterTab === 'favorites'
                  ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Star size={12} strokeWidth={1.75} className={favCount > 0 ? 'text-[var(--warning)]' : ''} />
              <span>Yêu thích ({favCount})</span>
            </button>
          </div>

          {uniqueStyles.length > 1 && (
            <select
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value)}
              aria-label="Lọc theo phong cách"
              className="rounded-lg bg-[var(--bg-control)] border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">Mọi phong cách</option>
              {uniqueStyles.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Search Input */}
          <div className="relative">
            <Search
              size={14}
              strokeWidth={1.75}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm phong cách, model, ghi chú..."
              className="w-52 sm:w-64 rounded-lg bg-[var(--bg-control)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none pl-8 pr-7 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Batch Select Toggle */}
          {versions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectMode((m) => !m);
                setSelectedIds(new Set());
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                selectMode
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)]'
              }`}
            >
              <CheckSquare size={13} strokeWidth={1.75} />
              <span>{selectMode ? 'Xong' : 'Chọn nhiều'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Batch Action Bar */}
      {selectMode && (
        <div className="shrink-0 px-5 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
              Đã chọn {selectedIds.size} / {filtered.length} ảnh
            </span>
            <button
              type="button"
              onClick={() => {
                if (selectedIds.size === filtered.length) {
                  setSelectedIds(new Set());
                } else {
                  setSelectedIds(new Set(filtered.map((v) => v.id)));
                }
              }}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {selectedIds.size === filtered.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={selectedIds.size === 0 || isExportingBatch}
              onClick={() => void handleExportMoodboard()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
            >
              {isExportingBatch ? <Loader2 size={13} className="animate-spin" /> : <LayoutGrid size={13} />}
              <span>Ghép Moodboard PNG</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0 || isExportingBatch}
              onClick={() => void handleBatchDownloadAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-40 cursor-pointer"
            >
              <Download size={13} />
              <span>Tải xuống ({selectedIds.size})</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleBatchDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--danger)]/15 hover:bg-[var(--danger)]/25 text-[var(--danger)] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Xóa</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Responsive Gallery Grid */}
      <div className="flex-1 overflow-y-auto p-5">
        {versions.length === 0 ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center max-w-sm mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[var(--bg-control)] flex items-center justify-center text-[var(--text-tertiary)] mb-4">
              <ImageIcon size={26} strokeWidth={1.5} />
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)] mb-1">
              Kho ảnh của bạn đang trống
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-5">
              Mọi tác phẩm bạn chuyển đổi trong Studio đều tự động lưu an toàn trên máy tại đây để xem chi tiết, so sánh hoặc tải lại bất cứ lúc nào.
            </p>
            <button
              type="button"
              onClick={onGoToStudio}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
            >
              <Sparkles size={14} strokeWidth={1.75} />
              <span>Quay lại Studio tạo ảnh đầu tiên</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-[var(--text-primary)] mb-1">
              Không tìm thấy tác phẩm phù hợp
            </p>
            <p className="text-xs text-[var(--text-secondary)] mb-3">
              Thử xóa từ khóa hoặc chuyển về mục Tất cả.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setStyleFilter('all');
                setQuery('');
              }}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filtered.map((ver) => {
              const url = resolvedUrls[ver.mediaId];
              const isChecked = selectedIds.has(ver.id);
              return (
                <div
                  key={ver.id}
                  onClick={() => {
                    if (selectMode) toggleSelect(ver.id);
                    else onOpenDetail(ver.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (selectMode) toggleSelect(ver.id);
                      else onOpenDetail(ver.id);
                    }
                  }}
                  className={`group relative rounded-2xl overflow-hidden bg-[var(--bg-surface)] border transition-all cursor-pointer ${
                    isChecked
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                      : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {/* Image Thumbnail */}
                  <div className="relative aspect-[4/3] bg-[var(--bg-canvas)] overflow-hidden">
                    {url ? (
                      <img
                        src={url}
                        alt={ver.styleName}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Loader2 size={18} className="animate-spin text-[var(--text-tertiary)]" />
                      </div>
                    )}

                    {/* Top Left Badges */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      {selectMode && (
                        <span className="w-6 h-6 rounded-lg bg-black/65 backdrop-blur-md flex items-center justify-center text-white">
                          {isChecked ? (
                            <CheckSquare size={15} className="text-[var(--accent)]" />
                          ) : (
                            <Square size={15} />
                          )}
                        </span>
                      )}
                      {ver.upscaled && (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--accent)] text-white tabular-nums">
                          2× HD
                        </span>
                      )}
                    </div>

                    {/* Top Right Favorite Toggle */}
                    {!selectMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(ver.id);
                        }}
                        aria-label={ver.favorite ? 'Bỏ yêu thích' : 'Đánh dấu yêu thích'}
                        className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-all cursor-pointer ${
                          ver.favorite
                            ? 'bg-black/60 text-[var(--warning)] opacity-100'
                            : 'bg-black/50 text-white/80 opacity-0 group-hover:opacity-100 hover:text-white'
                        }`}
                      >
                        <Star
                          size={14}
                          strokeWidth={1.75}
                          fill={ver.favorite ? 'currentColor' : 'none'}
                        />
                      </button>
                    )}

                    {/* Bottom Hover Action Bar */}
                    {!selectMode && (
                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDetail(ver.id);
                          }}
                          title="Xem chi tiết & so sánh"
                          className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Eye size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUseAsSource(ver);
                          }}
                          title="Dùng làm ảnh nguồn trong Studio"
                          className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ArrowUpRight size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => void handleQuickDownload(ver, e)}
                          title="Tải nhanh"
                          className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Download size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteVersions([ver.id]);
                          }}
                          title="Xóa ảnh"
                          className="w-7 h-7 rounded-full bg-white/15 hover:bg-[var(--danger)] text-white backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} strokeWidth={1.75} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Metadata Footer */}
                  <div className="px-3 py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {ver.styleName}
                      </span>
                      <span className="text-[10px] text-[var(--text-tertiary)] shrink-0 tabular-nums">
                        {formatShortDate(ver.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span className="truncate">{ver.actualModelName || 'AI Model'}</span>
                      {ver.width && ver.height && (
                        <span className="shrink-0 tabular-nums text-[10px] text-[var(--text-tertiary)]">
                          {ver.width}×{ver.height}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
