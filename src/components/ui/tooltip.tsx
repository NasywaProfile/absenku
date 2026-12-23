import React, { useState, useRef, useLayoutEffect } from 'react';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delayMs?: number;
  className?: string;
  disabled?: boolean;
}

/**
 * Modern floating Tooltip component for in-Time
 * Memberikan penjelasan ringkas fungsi tombol atau fitur saat kursor diarahkan (hover)
 */
export function Tooltip({
  content,
  children,
  position = 'top',
  delayMs = 200,
  className = '',
  disabled = false,
}: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bubbleRef = useRef<HTMLDivElement>(null);
  const [shiftX, setShiftX] = useState(0);

  // Geser gelembung agar tidak terpotong tepi layar
  useLayoutEffect(() => {
    if (!isVisible || !bubbleRef.current) return;
    const margin = 8;
    const rect = bubbleRef.current.getBoundingClientRect();
    const left = rect.left - shiftX;
    const right = rect.right - shiftX;
    if (right > window.innerWidth - margin) setShiftX(window.innerWidth - margin - right);
    else if (left < margin) setShiftX(margin - left);
    else setShiftX(0);
  }, [isVisible, content]);

  if (!content || disabled) {
    return <>{children}</>;
  }

  const showTooltip = () => {
    // Layar sentuh tidak punya hover: tanpa ini tooltip tertinggal setelah tombol diketuk
    if (!window.matchMedia('(hover: hover)').matches) return;
    timeoutRef.current = setTimeout(() => {
      setIsVisible(true);
    }, delayMs);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsVisible(false);
  };

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2.5',
  };

  const arrowClasses = {
    top: 'top-full left-1/2 -translate-x-1/2 border-t-slate-900 border-x-transparent border-b-transparent',
    bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-slate-900 border-x-transparent border-t-transparent',
    left: 'left-full top-1/2 -translate-y-1/2 border-l-slate-900 border-y-transparent border-r-transparent',
    right: 'right-full top-1/2 -translate-y-1/2 border-r-slate-900 border-y-transparent border-l-transparent',
  };

  return (
    <div
      className={`relative ${className.includes('w-') || className.includes('flex') || className.includes('block') ? '' : 'inline-block'} ${className}`.trim()}
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
    >
      {children}
      {isVisible && (
        <div
          ref={bubbleRef}
          role="tooltip"
          style={shiftX ? { marginLeft: shiftX } : undefined}
          className={`absolute z-50 pointer-events-none w-max max-w-[240px] px-2.5 py-1.5 text-[11px] font-medium leading-snug rounded-xl bg-slate-900/95 text-slate-100  backdrop-blur-xs border border-slate-700/80 animate-in fade-in zoom-in-95 duration-150 select-none text-center whitespace-normal break-words ${positionClasses[position]}`}
        >
          {content}
          <div
            style={shiftX ? { marginLeft: -shiftX } : undefined}
            className={`absolute w-0 h-0 border-4 ${arrowClasses[position]}`}
          />
        </div>
      )}
    </div>
  );
}
