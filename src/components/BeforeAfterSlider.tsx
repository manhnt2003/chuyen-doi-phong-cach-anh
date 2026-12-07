import React, { useRef, useState, useCallback } from 'react';
import { GripVertical } from 'lucide-react';
type BeforeAfterSliderProps = {
    beforeUrl: string;
    afterUrl: string;
    beforeLabel?: string;
    afterLabel?: string;
    sliderPos: number;
    onSliderChange: (pos: number) => void;
};
export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
    beforeUrl,
    afterUrl,
    beforeLabel = 'Ảnh gốc',
    afterLabel = 'Phong cách mới',
    sliderPos,
    onSliderChange,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const updatePosition = useCallback(
        (clientX: number) => {
            const el = containerRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0) return;
            const raw = ((clientX - rect.left) / rect.width) * 100;
            const clamped = Math.max(0, Math.min(100, raw));
            onSliderChange(clamped);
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
    return (
        <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full h-full select-none touch-none overflow-hidden rounded-xl bg-[#09090b] border border-[#26262e] cursor-ew-resize group"
            role="slider"
            aria-label="Thanh trượt so sánh trước và sau"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(sliderPos)}
        >
            {/* New Styled Image (Underneath) */}
            <img
                src={afterUrl}
                alt={afterLabel}
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
            {/* Original Image (On top, clipped to reveal the styled image underneath) */}
            <img
                src={beforeUrl}
                alt={beforeLabel}
                draggable={false}
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
            {/* Corner Labels */}
            <div className="absolute top-3 left-3 z-10 pointer-events-none">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/70 text-zinc-200 backdrop-blur-md border border-white/10">
                    {beforeLabel}
                </span>
            </div>
            <div className="absolute top-3 right-3 z-10 pointer-events-none">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/90 text-zinc-950 backdrop-blur-md shadow-sm">
                    {afterLabel}
                </span>
            </div>
            {/* Divider Line & Handle */}
            <div
                style={{ left: `${sliderPos}%` }}
                className="absolute top-0 bottom-0 z-20 -translate-x-1/2 flex items-center justify-center pointer-events-none"
            >
                <div className="w-0.5 h-full bg-white/90 shadow-[0_0_10px_rgba(0,0,0,0.8)]" />
                <div
                    className={`absolute w-11 h-11 rounded-full bg-white text-zinc-900 shadow-[0_4px_16px_rgba(0,0,0,0.5)] border-2 border-amber-400 flex items-center justify-center transition-transform ${isDragging ? 'scale-110' : 'group-hover:scale-105'
                        }`}
                >
                    <GripVertical size={18} strokeWidth={2.2} />
                </div>
            </div>
        </div>
    );
};