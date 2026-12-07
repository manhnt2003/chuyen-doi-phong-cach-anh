import React, { useState, useEffect } from 'react';
import {
  X,
  KeyRound,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  PROVIDER_META,
  parseKeyList,
  type ApiKeyConfig,
  type ProviderId,
} from '../services/apiKeys';

type ApiKeyModalProps = {
  config: ApiKeyConfig;
  onSave: (next: ApiKeyConfig) => void;
  onClose: () => void;
};

const PROVIDER_ORDER: ProviderId[] = [
  'huggingface',
  'gemini',
  'siliconflow',
  'modelscope',
  'together',
];

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  config,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ApiKeyConfig>(() => structuredClone(config));
  const [showKeys, setShowKeys] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = () => {
    onSave(draft);
    setSavedToast(true);
    setTimeout(() => onClose(), 280);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt API Key"
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-sheet)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent)]">
              <KeyRound size={18} strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Cài đặt API Key & Mở rộng hạn mức
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Dán nhiều key (mỗi dòng 1 key) để tự động xoay vòng khi chạm giới hạn 429.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Auto-Fallback Switch Row */}
          <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[var(--bg-control)]">
            <div className="flex items-start gap-2.5 min-w-0">
              <RefreshCw
                size={16}
                strokeWidth={1.75}
                className="text-[var(--accent)] shrink-0 mt-0.5"
              />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--text-primary)]">
                  Tự động dự phòng giữa các nguồn Img2Img
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  Tự xoay key tiếp theo hoặc chuyển sang model Img2Img khả dụng kế tiếp nếu nguồn chính quá tải. Không bao giờ âm thầm chuyển sang tạo ảnh sai mặt.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.autoFallback}
              onClick={() =>
                setDraft((prev) => ({ ...prev, autoFallback: !prev.autoFallback }))
              }
              className={`relative shrink-0 w-11 h-6 rounded-full transition-colors cursor-pointer ${
                draft.autoFallback ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  draft.autoFallback ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck size={14} strokeWidth={1.75} className="text-[var(--success)]" />
              <span>Khóa chỉ lưu cục bộ trên máy bạn, không gửi lên máy chủ bên thứ ba.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowKeys((s) => !s)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline shrink-0 cursor-pointer"
            >
              {showKeys ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>{showKeys ? 'Ẩn key' : 'Hiện key'}</span>
            </button>
          </div>

          {/* Providers */}
          <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] overflow-hidden">
            {PROVIDER_ORDER.map((providerId) => {
              const meta = PROVIDER_META[providerId];
              const count = parseKeyList(draft.keys[providerId]).length;
              return (
                <div key={providerId} className="p-3.5 bg-[var(--bg-surface)] space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                        {meta.name}
                      </span>
                      {count > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
                          {count} key{count > 1 ? ' • xoay vòng' : ''}
                        </span>
                      )}
                    </div>
                    <a
                      href={meta.signupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline shrink-0"
                    >
                      <span>{meta.signupLabel}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {meta.description}
                  </p>
                  <textarea
                    rows={2}
                    value={draft.keys[providerId]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        keys: { ...prev.keys, [providerId]: e.target.value },
                      }))
                    }
                    placeholder={meta.placeholder}
                    spellCheck={false}
                    style={
                      showKeys
                        ? undefined
                        : ({ WebkitTextSecurity: 'disc' } as React.CSSProperties)
                    }
                    className="w-full rounded-lg bg-[var(--bg-control)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none px-3 py-2 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] resize-y"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-hairline)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors cursor-pointer"
          >
            <Check size={14} strokeWidth={2.2} />
            <span>{savedToast ? 'Đã lưu' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
