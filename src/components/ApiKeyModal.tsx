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
    setTimeout(() => {
      onClose();
    }, 350);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 md:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt API Key"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131318] border border-[#2a2a35] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#26262e] bg-[#16161b] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <KeyRound size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Cài đặt API Key & Xoay vòng hạn mức
              </h2>
              <p className="text-[11px] text-zinc-400">
                Mặc định dùng miễn phí không cần key. Nhập nhiều key (mỗi dòng 1 key) để tự xoay vòng khi gặp 429.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg bg-[#1a1a22] hover:bg-[#26262e] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Auto-Fallback toggle + Visibility toggle */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#1a1a22] border border-[#26262e]">
            <div className="flex items-start gap-2.5 min-w-0">
              <RefreshCw size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-100">
                  Tự động dự phòng & xoay vòng key (Auto-Fallback)
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                  Khi Space quá tải, xếp hàng lâu hoặc key gặp lỗi 429/hết hạn mức, tự động xoay sang key tiếp theo hoặc nhảy sang nguồn Img2Img khả dụng kế tiếp.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.autoFallback}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  autoFallback: !prev.autoFallback,
                }))
              }
              className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${
                draft.autoFallback ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-zinc-950 transition-transform ${
                  draft.autoFallback ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>
                Tất cả API Key chỉ lưu cục bộ trong trình duyệt (<code className="text-zinc-300">localStorage</code>) trên máy bạn.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowKeys((s) => !s)}
              className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-amber-400 transition-colors shrink-0"
            >
              {showKeys ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>{showKeys ? 'Ẩn key' : 'Hiện key'}</span>
            </button>
          </div>

          {/* Provider Inputs */}
          <div className="space-y-3">
            {PROVIDER_ORDER.map((providerId) => {
              const meta = PROVIDER_META[providerId];
              const count = parseKeyList(draft.keys[providerId]).length;
              return (
                <div
                  key={providerId}
                  className="p-3.5 rounded-xl bg-[#16161b] border border-[#26262e] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-zinc-100">
                        {meta.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        {meta.badge}
                      </span>
                      {count > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {count} key{count > 1 ? ' • xoay vòng' : ''}
                        </span>
                      )}
                    </div>
                    <a
                      href={meta.signupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 transition-colors shrink-0"
                    >
                      <span>{meta.signupLabel}</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {meta.description}
                  </p>
                  <textarea
                    rows={2}
                    value={draft.keys[providerId]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        keys: {
                          ...prev.keys,
                          [providerId]: e.target.value,
                        },
                      }))
                    }
                    placeholder={meta.placeholder}
                    spellCheck={false}
                    style={
                      showKeys
                        ? undefined
                        : ({ WebkitTextSecurity: 'disc' } as React.CSSProperties)
                    }
                    className="w-full rounded-lg bg-[#0d0d10] border border-[#26262e] focus:border-amber-400 focus:outline-none px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 resize-y"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#26262e] bg-[#16161b] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-[#1a1a22] hover:bg-[#26262e] text-zinc-300 border border-[#26262e] transition-colors"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors"
          >
            <Check size={14} />
            <span>{savedToast ? 'Đã lưu!' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
