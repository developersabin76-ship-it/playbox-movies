import React, { useEffect, useState, useRef } from 'react';
import {
  X,
  ArrowRight,
  Crown,
  Film,
  Tv,
  Radio,
  Sparkles,
  Megaphone,
  BadgePercent,
  Zap,
} from 'lucide-react';
import {
  VideoAd,
  VideoAdCategory,
  VIDEO_AD_TEMPLATES,
  subscribeActiveVideoAds,
  isAdOnCooldown,
  markAdShown,
  recordVideoAdImpression,
  recordVideoAdClick,
} from '../services/videoAdsService';
import {
  HEADER_AD_THEMES,
  HeaderAdButtonStyle,
  getAdCtaEffectClass,
  getAdTransitionClass,
} from '../services/headerAdsService';
import {
  subscribeLiveApprovedCampaigns,
  campaignToVideoAd,
  trackServerAdEvent,
} from '../services/advertiserService';

interface VideoAdOverlayProps {
  category: VideoAdCategory;
  /** True while the video/trailer/stream is actively playing. */
  isPlaying: boolean;
  /** Optional external playback second (from HTML5 <video> currentTime). If omitted, uses elapsed playing seconds. */
  currentTimeSeconds?: number;
  /** Unique key per video/channel so ads reset cleanly when switching media. */
  mediaKey?: string;
  /** Optional explicit ad for live preview inside Admin Video Ad Studio */
  previewAd?: VideoAd;
  /** Kept for backward compatibility; footer bar is now docked cleanly beneath video (never hovers over picture). */
  bottomOffsetClass?: string;
}

function getButtonStyleClass(style?: HeaderAdButtonStyle): string {
  switch (style) {
    case 'gold':
      return 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-slate-950 font-black shadow-[0_0_16px_rgba(250,204,21,0.45)]';
    case 'emerald':
      return 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black shadow-[0_0_16px_rgba(16,185,129,0.4)]';
    case 'ghost':
      return 'bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold backdrop-blur-sm';
    case 'cyan':
    default:
      return 'bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-black shadow-[0_0_16px_rgba(34,211,238,0.4)]';
  }
}

function renderTemplateIcon(ad: VideoAd, cls = 'w-4 h-4') {
  switch (ad.templateId) {
    case 'playbox_plus':
      return <Crown className={`${cls} text-amber-300 fill-amber-400/70`} />;
    case 'neon_cinema':
      return <Film className={`${cls} text-cyan-300`} />;
    case 'live_sports':
      return <Tv className={`${cls} text-emerald-300`} />;
    case 'sponsored_brand':
      return <BadgePercent className={`${cls} text-violet-300`} />;
    case 'flash_deal':
      return <Zap className={`${cls} text-amber-300 fill-amber-300/60`} />;
    case 'music_radio':
      return <Radio className={`${cls} text-cyan-300`} />;
    case 'app_promo':
      return <Sparkles className={`${cls} text-sky-300`} />;
    case 'announcement_bar':
    default:
      return <Megaphone className={`${cls} text-cyan-300`} />;
  }
}

/**
 * Docked Video Footer Ad Bar — renders cleanly BELOW the video player frame
 * so it NEVER hovers over or covers what viewers are watching.
 */
export const VideoAdOverlay: React.FC<VideoAdOverlayProps> = ({
  category,
  isPlaying,
  currentTimeSeconds,
  mediaKey,
  previewAd,
}) => {
  const [studioAds, setStudioAds] = useState<VideoAd[]>([]);
  const [advertiserVideoAds, setAdvertiserVideoAds] = useState<VideoAd[]>([]);
  const [activeAd, setActiveAd] = useState<VideoAd | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [nextAllowedAtMs, setNextAllowedAtMs] = useState<number>(0);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const shownInCycleRef = useRef<Set<string>>(new Set());

  const ads = React.useMemo(
    () => [...advertiserVideoAds, ...studioAds].sort((a, b) => (a.priority || 10) - (b.priority || 10)),
    [advertiserVideoAds, studioAds]
  );

  // Subscribe once to active VideoAds + approved advertiser campaigns (skip in preview mode)
  useEffect(() => {
    if (previewAd) return;
    const unsubStudio = subscribeActiveVideoAds((list) => setStudioAds(list));
    const unsubCampaigns = subscribeLiveApprovedCampaigns('video_footer', (campaigns) => {
      setAdvertiserVideoAds(campaigns.map(campaignToVideoAd));
    });
    return () => {
      unsubStudio();
      unsubCampaigns();
    };
  }, [previewAd]);

  // Reset queue & timer cleanly when switching media
  useEffect(() => {
    if (previewAd) return;
    setElapsedSec(0);
    setActiveAd(null);
    setRemainingMs(0);
    setNextAllowedAtMs(0);
    setDismissedIds(new Set());
    shownInCycleRef.current = new Set();
  }, [mediaKey, category, previewAd]);

  // Elapsed playing second counter when parent doesn't supply HTML5 video currentTime
  useEffect(() => {
    if (previewAd || !isPlaying || typeof currentTimeSeconds === 'number') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTimeSeconds, previewAd]);

  const effectiveSecond =
    typeof currentTimeSeconds === 'number' ? Math.floor(currentTimeSeconds) : elapsedSec;

  // Trigger / rotate matching active ads according to triggerSeconds, durationSeconds & intervalSeconds
  useEffect(() => {
    if (previewAd || !isPlaying || activeAd || ads.length === 0) return;
    if (Date.now() < nextAllowedAtMs) return;

    const eligiblePool = ads.filter(
      (ad) =>
        ad.isActive &&
        ad.categories.includes(category) &&
        !dismissedIds.has(ad.id) &&
        !isAdOnCooldown(ad)
    );
    if (eligiblePool.length === 0) return;

    // Try ads not yet shown in this cycle first
    let candidate = eligiblePool.find(
      (ad) =>
        !shownInCycleRef.current.has(ad.id) &&
        effectiveSecond >= Number(ad.triggerSeconds || 0)
    );

    // If all eligible ads cycled through and the interval elapsed, start the next rotation cycle
    if (!candidate && shownInCycleRef.current.size > 0) {
      const readyToRepeat = eligiblePool.find(
        (ad) => effectiveSecond >= Number(ad.triggerSeconds || 0)
      );
      if (readyToRepeat && !readyToRepeat.cooldownMinutes) {
        shownInCycleRef.current.clear();
        candidate = readyToRepeat;
      }
    }

    if (candidate) {
      shownInCycleRef.current.add(candidate.id);
      markAdShown(candidate.id);
      const meta = candidate as any;
      if (meta?._sourceCampaignId) {
        trackServerAdEvent({
          campaignId: meta._sourceCampaignId,
          advertiserUid: meta._advertiserUid || '',
          eventType: 'impression',
          placement: 'video_footer',
          isTestData: Boolean(meta._isTestCampaign),
        });
      } else {
        recordVideoAdImpression(candidate.id);
      }
      setActiveAd(candidate);
      setRemainingMs(Math.max(3, Number(candidate.durationSeconds || 10)) * 1000);
    }
  }, [previewAd, ads, category, isPlaying, effectiveSecond, activeAd, nextAllowedAtMs, dismissedIds]);

  // Countdown timer honoring exact configured durationSeconds, then waiting intervalSeconds before next ad
  useEffect(() => {
    if (previewAd || !activeAd) return;
    const totalMs = Math.max(3, Number(activeAd.durationSeconds || 10)) * 1000;
    const gapMs = Math.max(0, Number(activeAd.intervalSeconds ?? 8)) * 1000;
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      const left = Math.max(0, totalMs - (Date.now() - startedAt));
      setRemainingMs(left);
      if (left <= 0) {
        setActiveAd(null);
        setNextAllowedAtMs(Date.now() + gapMs);
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [activeAd, previewAd]);

  const displayAd = previewAd || activeAd;
  if (!displayAd) return null;

  const theme = HEADER_AD_THEMES[displayAd.accentTheme || 'cyan_blue'] || HEADER_AD_THEMES.cyan_blue;
  const tplMeta = VIDEO_AD_TEMPLATES.find((t) => t.id === displayAd.templateId);
  const transitionCls = getAdTransitionClass(displayAd.transitionStyle || 'slide_up');
  const ctaEffectCls = getAdCtaEffectClass(displayAd.ctaEffect || 'pop');
  const displayStyle = displayAd.displayStyle || 'slim_bar';

  const totalMs = Math.max(3, Number(displayAd.durationSeconds || 10)) * 1000;
  const pct = previewAd ? 68 : Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  const safeImage =
    displayAd.imageUrl &&
    (displayAd.imageUrl.startsWith('https://') ||
      displayAd.imageUrl.startsWith('http://') ||
      displayAd.imageUrl.startsWith('/'))
      ? displayAd.imageUrl
      : '';
  const safeDest =
    displayAd.destinationUrl &&
    (displayAd.destinationUrl.startsWith('https://') || displayAd.destinationUrl.startsWith('http://'))
      ? displayAd.destinationUrl
      : '';

  const handleCtaClick = () => {
    if (previewAd) return;
    const meta = displayAd as any;
    if (meta?._sourceCampaignId) {
      trackServerAdEvent({
        campaignId: meta._sourceCampaignId,
        advertiserUid: meta._advertiserUid || '',
        eventType: 'click',
        placement: 'video_footer',
        isTestData: Boolean(meta._isTestCampaign),
      });
    } else {
      recordVideoAdClick(displayAd.id);
    }
  };

  const handleDismiss = () => {
    if (previewAd) return;
    const gapMs = Math.max(0, Number(displayAd.intervalSeconds ?? 8)) * 1000;
    setDismissedIds((prev) => new Set(prev).add(displayAd.id));
    setActiveAd(null);
    setNextAllowedAtMs(Date.now() + gapMs);
  };

  const ctaElement = safeDest ? (
    <a
      href={safeDest}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleCtaClick}
      className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap transition-transform hover:scale-105 ${getButtonStyleClass(
        displayAd.ctaStyle
      )} ${ctaEffectCls}`}
    >
      <span>{displayAd.ctaLabel || 'Learn More'}</span>
      <ArrowRight className="w-3.5 h-3.5" />
    </a>
  ) : previewAd ? (
    <span
      className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap ${getButtonStyleClass(
        displayAd.ctaStyle
      )} ${ctaEffectCls}`}
    >
      <span>{displayAd.ctaLabel || 'Learn More'}</span>
      <ArrowRight className="w-3.5 h-3.5" />
    </span>
  ) : null;

  return (
    <div
      key={`footer_ad_${displayAd.id}_${displayAd.transitionStyle}_${displayAd.displayStyle}`}
      className={`w-full shrink-0 border-t ${theme.border} bg-gradient-to-r ${theme.gradient} relative overflow-hidden ${transitionCls}`}
      role="region"
      aria-label={`Sponsored Promotion: ${displayAd.title}`}
    >
      {/* Subtle animated aurora sweep behind footer bar */}
      <div
        aria-hidden="true"
        className={`pb-ad-aurora-bg absolute inset-0 bg-gradient-to-r ${theme.gradient} opacity-85 pointer-events-none`}
      />
      <div aria-hidden="true" className="pb-ad-streak pointer-events-none" />

      {/* DISPLAY STYLE 1: TICKER STRIP */}
      {displayStyle === 'ticker_strip' ? (
        <div className="relative z-10 flex items-center gap-3 px-3 py-2.5 sm:px-4">
          <span className={`shrink-0 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${theme.badgeCls}`}>
            {tplMeta?.badge || 'SPONSORED'}
          </span>
          <div className="flex-1 min-w-0 overflow-hidden">
            <div className="pb-ad-ticker-track text-xs font-semibold text-white">
              <span className="pr-10">
                <strong className={theme.titleAccent}>{displayAd.title}</strong> — {displayAd.text}
              </span>
              <span className="pr-10" aria-hidden="true">
                <strong className={theme.titleAccent}>{displayAd.title}</strong> — {displayAd.text}
              </span>
            </div>
          </div>
          {ctaElement}
          {!previewAd && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Hide promotion"
              className="shrink-0 p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : displayStyle === 'split_cta' ? (
        /* DISPLAY STYLE 2: SPLIT SPOTLIGHT */
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {safeImage ? (
              <img
                src={safeImage}
                alt=""
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/15 bg-black/40"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-black/35 border border-white/15 flex items-center justify-center shrink-0">
                {renderTemplateIcon(displayAd, 'w-5 h-5')}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${theme.badgeCls}`}>
                  {tplMeta?.badge || 'AD'}
                </span>
                <p className="text-xs sm:text-sm font-black text-white truncate pb-ad-glow-text">
                  {displayAd.title}
                </p>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-200/90 line-clamp-1 mt-0.5">
                {displayAd.text}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {ctaElement}
            {!previewAd && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Hide promotion"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : displayStyle === 'neon_card' ? (
        /* DISPLAY STYLE 3: NEON BANNER CARD */
        <div className="relative z-10 flex items-center gap-3 px-3.5 py-3 sm:px-5">
          {safeImage ? (
            <img
              src={safeImage}
              alt=""
              className="w-12 h-10 sm:w-14 sm:h-11 rounded-xl object-cover shrink-0 border border-white/20 shadow-lg bg-black/40"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-black/35 border border-white/20 flex items-center justify-center shrink-0">
              {renderTemplateIcon(displayAd, 'w-5 h-5')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${theme.badgeCls}`}>
                {tplMeta?.badge || 'SPONSORED'}
              </span>
              <span className="text-xs sm:text-sm font-black text-white truncate pb-ad-glow-text">
                {displayAd.title}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-200 line-clamp-1 mt-0.5">
              {displayAd.text}
            </p>
          </div>
          {ctaElement}
          {!previewAd && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Hide promotion"
              className="shrink-0 p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        /* DISPLAY STYLE 4 (DEFAULT): SLIM BAR */
        <div className="relative z-10 flex items-center gap-2.5 px-3 py-2 sm:px-4 sm:py-2.5">
          {safeImage ? (
            <img
              src={safeImage}
              alt=""
              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/15 bg-black/40"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-black/30 border border-white/10 flex items-center justify-center shrink-0">
              {renderTemplateIcon(displayAd, 'w-4 h-4')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] sm:text-xs text-white leading-snug truncate">
              <span className={`inline-block text-[9px] font-black uppercase tracking-wider mr-1.5 ${theme.titleAccent}`}>
                {tplMeta?.badge || 'SPONSORED'}
              </span>
              <span className="font-semibold">{displayAd.text}</span>
            </p>
          </div>
          {ctaElement}
          {!previewAd && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Hide promotion"
              className="shrink-0 p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Subtle countdown progress bar along the bottom edge */}
      <div className="relative z-10 h-[2px] w-full bg-white/10">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-[width] duration-100 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
