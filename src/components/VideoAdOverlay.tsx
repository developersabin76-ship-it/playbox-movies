import React, { useEffect, useState, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';
import {
  VideoAd,
  VideoAdCategory,
  subscribeActiveVideoAds,
  isAdOnCooldown,
  markAdShown,
} from '../services/videoAdsService';

interface VideoAdOverlayProps {
  category: VideoAdCategory;
  /** True while the video/trailer/stream is actively playing. */
  isPlaying: boolean;
  /** Optional external playback second (from HTML5 <video> currentTime). If omitted, uses elapsed playing seconds. */
  currentTimeSeconds?: number;
  /** Unique key per video/channel so ads reset cleanly when switching media. */
  mediaKey?: string;
  /** Offset from bottom so overlay stays cleanly above video player controls. */
  bottomOffsetClass?: string;
}

export const VideoAdOverlay: React.FC<VideoAdOverlayProps> = ({
  category,
  isPlaying,
  currentTimeSeconds,
  mediaKey,
  bottomOffsetClass = 'bottom-12 sm:bottom-14',
}) => {
  const [ads, setAds] = useState<VideoAd[]>([]);
  const [activeAd, setActiveAd] = useState<VideoAd | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const shownInSessionRef = useRef<Set<string>>(new Set());

  // Subscribe once to active VideoAds from Firestore
  useEffect(() => {
    const unsub = subscribeActiveVideoAds((list) => setAds(list));
    return () => unsub();
  }, []);

  // Reset playback clock when switching to a new video/channel
  useEffect(() => {
    setElapsedSec(0);
    setActiveAd(null);
    setRemainingMs(0);
    shownInSessionRef.current = new Set();
  }, [mediaKey, category]);

  // Internal elapsed second counter when parent doesn't supply <video> currentTime (e.g., YouTube iframe embeds)
  useEffect(() => {
    if (!isPlaying || typeof currentTimeSeconds === 'number') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTimeSeconds]);

  const effectiveSecond =
    typeof currentTimeSeconds === 'number' ? Math.floor(currentTimeSeconds) : elapsedSec;

  // Trigger matching ad when playback hits configured triggerSeconds
  useEffect(() => {
    if (!isPlaying || activeAd || ads.length === 0) return;
    const match = ads.find(
      (ad) =>
        ad.isActive &&
        ad.categories.includes(category) &&
        !shownInSessionRef.current.has(ad.id) &&
        !isAdOnCooldown(ad) &&
        effectiveSecond >= Number(ad.triggerSeconds || 0)
    );
    if (match) {
      shownInSessionRef.current.add(match.id);
      markAdShown(match.id);
      setActiveAd(match);
      setRemainingMs(Math.max(3, Number(match.durationSeconds || 8)) * 1000);
    }
  }, [ads, category, isPlaying, effectiveSecond, activeAd]);

  // Auto-dismiss countdown timer
  useEffect(() => {
    if (!activeAd) return;
    const totalMs = Math.max(3, Number(activeAd.durationSeconds || 8)) * 1000;
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      const left = Math.max(0, totalMs - (Date.now() - startedAt));
      setRemainingMs(left);
      if (left <= 0) {
        setActiveAd(null);
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [activeAd]);

  if (!activeAd) return null;

  const totalMs = Math.max(3, Number(activeAd.durationSeconds || 8)) * 1000;
  const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const safeImage =
    activeAd.imageUrl &&
    (activeAd.imageUrl.startsWith('https://') ||
      activeAd.imageUrl.startsWith('http://') ||
      activeAd.imageUrl.startsWith('/'))
      ? activeAd.imageUrl
      : '';
  const safeDest =
    activeAd.destinationUrl &&
    (activeAd.destinationUrl.startsWith('https://') || activeAd.destinationUrl.startsWith('http://'))
      ? activeAd.destinationUrl
      : '';

  return (
    <div
      className={`absolute left-2.5 right-2.5 sm:left-4 sm:right-4 ${bottomOffsetClass} z-30 flex justify-center pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-300`}
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto relative w-full max-w-2xl rounded-xl bg-slate-950/92 backdrop-blur-md border border-cyan-400/35 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5">
          {safeImage && (
            <img
              src={safeImage}
              alt=""
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-cover shrink-0 border border-white/10 bg-slate-900"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          )}

          <div className="min-w-0 flex-1">
            <span className="inline-block text-[9px] font-black uppercase tracking-wider text-cyan-300/90 mr-1.5">
              Sponsored
            </span>
            <p className="text-[11px] sm:text-xs font-medium text-white leading-snug line-clamp-2">
              {activeAd.text}
            </p>
          </div>

          {safeDest && (
            <a
              href={safeDest}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 hover:brightness-110 transition-all"
            >
              <span>{activeAd.ctaLabel || 'Open'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setActiveAd(null)}
            aria-label="Dismiss advertisement"
            className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Subtle auto-dismiss countdown progress */}
        <div className="h-[2px] w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-[width] duration-100 ease-linear"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
