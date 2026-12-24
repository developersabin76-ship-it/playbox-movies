import React, { useEffect, useRef, useState } from 'react';
import { PlayBoxSymbol } from './PlayBoxLogo';

export interface MediaCoreLoadingProps {
  /** Callback fired once startup animation AND background content readiness finish */
  onComplete?: () => void;
  /** Whether the loading overlay is currently active */
  isOpen?: boolean;
  /** True once background movies, series, matches, channels & radios have loaded */
  isReady?: boolean;
  /** Minimum display duration so the logo reveal finishes cleanly (default: 1200ms) */
  minDuration?: number;
  /** Safety ceiling in ms so an offline network never traps the user forever (default: 12000ms) */
  maxWaitMs?: number;
  /** Kept for API compatibility */
  tagline?: string;
  /** Kept for API compatibility — Skip button is intentionally disabled */
  allowSkip?: boolean;
}

/**
 * Pure-black (#000000) PLAYBOX startup overlay.
 * Displays ONLY the PLAYBOX logo symbol and wordmark — no Skip button, no extra text.
 * Stays visible until background content (films, series, matches, radios) finishes loading,
 * then fades out smoothly directly onto real populated content.
 */
export const MediaCoreLoading: React.FC<MediaCoreLoadingProps> = ({
  onComplete,
  isOpen = true,
  isReady = true,
  minDuration = 1200,
  maxWaitMs = 12000,
}) => {
  const onCompleteRef = useRef(onComplete);
  const [minElapsed, setMinElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!isOpen) {
      setMinElapsed(false);
      setTimedOut(false);
      setIsFadingOut(false);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const minTimer = window.setTimeout(
      () => setMinElapsed(true),
      prefersReducedMotion ? 150 : Math.max(800, Math.min(minDuration, 2500))
    );

    const maxTimer = window.setTimeout(() => setTimedOut(true), Math.max(4000, maxWaitMs));

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [isOpen, minDuration, maxWaitMs]);

  useEffect(() => {
    if (!isOpen) return;
    if (!minElapsed) return;
    if (!isReady && !timedOut) return;

    setIsFadingOut(true);
    const fadeTimer = window.setTimeout(() => {
      onCompleteRef.current?.();
    }, 360);
    return () => window.clearTimeout(fadeTimer);
  }, [isOpen, minElapsed, isReady, timedOut]);

  if (!isOpen) return null;

  return (
    <div
      role="status"
      aria-label="PLAYBOX"
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-[#000000] text-white select-none transition-opacity duration-350 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="playbox-startup-lockup flex items-center justify-center gap-3 sm:gap-4 px-4">
        <div className="playbox-startup-symbol relative z-10 shrink-0">
          <PlayBoxSymbol className="w-14 h-14 sm:w-16 sm:h-16" idSuffix="startup" />
        </div>

        <div className="overflow-hidden relative z-0 py-1">
          <div className="playbox-startup-wordmark font-display text-4xl sm:text-5xl md:text-6xl font-black tracking-tight leading-none whitespace-nowrap">
            <span className="text-white">PLAY</span>
            <span className="text-cyan-400">BOX</span>
          </div>
        </div>
      </div>
    </div>
  );
};
