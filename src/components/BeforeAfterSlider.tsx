import React, { useRef, useState, useCallback } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { buildCssFilter, DEFAULT_ADJUSTMENTS, type ImageAdjustments } from '../services/imageProcessing';

type BeforeAfterSliderProps = {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
  sliderPos: number;
  onSliderChange: (pos: number) => void;
  adjustments?: ImageAdjustments;
  zoom?: number;
  peekOriginal?: boolean;
};

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  beforeUrl,
  afterUrl,
  beforeLabel = 'Ảnh gốc',
  afterLabel = 'Kết quả',
  sliderPos,
  onSliderChange,
  adjustments = DEFAULT_ADJUSTMENTS,
  zoom = 1,
  peekOriginal = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const effectivePos = peekOriginal ? 100 : sliderPos;
  const cssFilter = buildCssFilter(adjustments);
  const blendAlpha = Math.max(0, Math.min(1, adjustments.originalBlend / 100));

  const updatePosition = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const raw = ((clientX - rect.left) / rect.width) * 100;
      onSliderChange(Math.max(0, Math.min(100, raw)));
    },
    [onSliderChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  const zoomStyle: React.CSSProperties =
    zoom !== 1
      ? { transform: `scale(${zoom})`, transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)' }
      : { transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)' };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full h-full select-none touch-none overflow-hidden rounded-2xl bg-[var(--bg-canvas)] cursor-ew-resize group"
      role="slider"
      aria-label="Thanh trượt so sánh trước và sau"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(effectivePos)}
    >
      {/* Styled Result Layer (Underneath) */}
      <div className="absolute inset-0 w-full h-full" style={zoomStyle}>
        <img
          src={afterUrl}
          alt={afterLabel}
          draggable={false}
          style={{ filter: cssFilter }}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
        {/* Live Original-Blend Overlay (real-time facial/detail recovery) */}
        {blendAlpha > 0 && (
          <img
            src={beforeUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{ opacity: blendAlpha }}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          />
        )}
      </div>

      {/* Original Image Layer (On top, clipped left-to-right) */}
      <div
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ clipPath: `inset(0 ${100 - effectivePos}% 0 0)` }}
      >
        <div className="w-full h-full" style={zoomStyle}>
          <img
            src={beforeUrl}
            alt={beforeLabel}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />
        </div>
      </div>

      {/* Minimal Apple HUD Corner Badges */}
      {effectivePos > 8 && (
        <div className="absolute top-3.5 left-3.5 z-10 pointer-events-none">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/65 text-white/95 backdrop-blur-md">
            {beforeLabel}
          </span>
        </div>
      )}
      {effectivePos < 92 && (
        <div className="absolute top-3.5 right-3.5 z-10 pointer-events-none">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--accent)]/90 text-white backdrop-blur-md">
            {afterLabel}
          </span>
        </div>
      )}

      {/* Precision Divider Line & Circular Apple Handle */}
      {effectivePos > 0.5 && effectivePos < 99.5 && (
        <div
          style={{ left: `${effectivePos}%` }}
          className="absolute top-0 bottom-0 z-20 -translate-x-1/2 flex items-center justify-center pointer-events-none"
        >
          <div className="w-[1.5px] h-full bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.65)]" />
          <div
            className={`absolute w-9 h-9 rounded-full bg-white/95 text-neutral-900 shadow-[0_4px_16px_rgba(0,0,0,0.4)] flex items-center justify-center transition-transform duration-150 ${
              isDragging ? 'scale-110' : 'group-hover:scale-105'
            }`}
          >
            <MoveHorizontal size={16} strokeWidth={2} />
          </div>
        </div>
      )}
    </div>
  );
};
