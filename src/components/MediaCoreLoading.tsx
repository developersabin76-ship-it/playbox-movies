import React, { useEffect, useRef } from 'react';
import { PlayBoxSymbol } from './PlayBoxLogo';

export interface MediaCoreLoadingProps {
  /** Callback fired once startup animation finishes or is skipped */
  onComplete?: () => void;
  /** Whether the loading overlay is currently active */
  isOpen?: boolean;
  /** Target duration in milliseconds (default: 1650ms) */
  minDuration?: number;
  /** Kept for API compatibility */
  tagline?: string;
  /** Whether user can click to skip intro immediately */
  allowSkip?: boolean;
}

/**
 * Lightweight pure-black (#000000) PLAYBOX startup screen.
 * 3-stage pure CSS animation (no motion library, no circular rings, no particles):
 *   1. Fade in the 3D PLAYBOX play symbol
 *   2. Slide the PLAYBOX wordmark out from behind the symbol
 *   3. Hold the complete logo with a very subtle glow
 */
export const MediaCoreLoading: React.FC<MediaCoreLoadingProps> = ({
  onComplete,
  isOpen = true,
  minDuration = 1650,
  allowSkip = true,
}) => {
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!isOpen) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const duration = prefersReducedMotion ? 150 : Math.min(Math.max(minDuration, 1200), 2000);
    const timer = window.setTimeout(() => {
      onCompleteRef.current?.();
    }, duration);

    return () => window.clearTimeout(timer);
  }, [isOpen, minDuration]);

  if (!isOpen) return null;

  return (
    <div
      role="status"
      aria-label="Loading PLAYBOX"
      onClick={allowSkip ? () => onCompleteRef.current?.() : undefined}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#000000] text-white select-none"
    >
      <div className="playbox-startup-lockup flex items-center justify-center gap-3 sm:gap-4 px-4">
        {/* Stage 1: Fade in the 3D PLAYBOX play symbol */}
        <div className="playbox-startup-symbol relative z-10 shrink-0">
          <PlayBoxSymbol className="w-14 h-14 sm:w-16 sm:h-16" idSuffix="startup" />
        </div>

        {/* Stage 2: Slide the PLAYBOX wordmark out from behind the symbol */}
        <div className="overflow-hidden relative z-0 py-1">
          <div className="playbox-startup-wordmark font-display text-4xl sm:text-5xl md:text-6xl font-black tracking-tight leading-none whitespace-nowrap">
            <span className="text-white">PLAY</span>
            <span className="text-cyan-400">BOX</span>
          </div>
        </div>
      </div>

      {allowSkip && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCompleteRef.current?.();
          }}
          className="absolute bottom-6 right-6 px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          Skip
        </button>
      )}
    </div>
  );
};
