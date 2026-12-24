import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  Crown,
  ArrowRight,
  Sparkles,
  Tv,
  Radio,
  Film,
  Megaphone,
  BadgePercent,
} from 'lucide-react';
import {
  HeaderAd,
  HeaderAdButton,
  DEFAULT_HEADER_AD,
  HEADER_AD_THEMES,
  subscribeActiveHeaderAds,
  recordHeaderAdImpression,
  recordHeaderAdClick,
  isSafeAdDestination,
  getAdTransitionClass,
  getAdCtaEffectClass,
} from '../services/headerAdsService';
import {
  subscribeLiveApprovedCampaigns,
  campaignToHeaderAd,
  trackServerAdEvent,
} from '../services/advertiserService';

interface HeaderAdBannerProps {
  /** Optional explicit ad for live preview inside Admin Advertisement Studio */
  previewAd?: HeaderAd;
  /** Render mode: compact header strip, mobile strip, or 16:9 Full HD studio preview */
  variant?: 'desktop' | 'mobile' | 'fullhd';
  /** Callback when a real HTML CTA button is clicked */
  onAdAction?: (btn: HeaderAdButton, ad: HeaderAd) => void;
  className?: string;
}

function getButtonClass(style: HeaderAdButton['style'], compact: boolean): string {
  const pad = compact ? 'px-2.5 py-1 text-[10px]' : 'px-3.5 py-1.5 text-[11px]';
  switch (style) {
    case 'gold':
      return `${pad} rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 hover:from-amber-200 hover:to-yellow-400 text-slate-950 font-black shadow-[0_0_16px_rgba(250,204,21,0.45)]`;
    case 'emerald':
      return `${pad} rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 font-black shadow-[0_0_16px_rgba(16,185,129,0.4)]`;
    case 'cyan':
      return `${pad} rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-black shadow-[0_0_16px_rgba(34,211,238,0.4)]`;
    default:
      return `${pad} rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold backdrop-blur-sm`;
  }
}

function renderTemplateIcon(ad: HeaderAd, sizeCls: string) {
  switch (ad.templateId) {
    case 'playbox_premium':
      return <Crown className={`${sizeCls} text-amber-300 fill-amber-400/80 drop-shadow-[0_0_10px_rgba(250,204,21,0.65)]`} />;
    case 'neon_cinema':
      return <Film className={`${sizeCls} text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]`} />;
    case 'sponsored_business':
      return <BadgePercent className={`${sizeCls} text-emerald-300 drop-shadow-[0_0_10px_rgba(16,185,129,0.65)]`} />;
    case 'live_event':
      return <Tv className={`${sizeCls} text-emerald-300 drop-shadow-[0_0_10px_rgba(16,185,129,0.65)]`} />;
    case 'product_spotlight':
      return <Sparkles className={`${sizeCls} text-violet-300 drop-shadow-[0_0_10px_rgba(167,139,250,0.65)]`} />;
    case 'announcement_pulse':
    default:
      return ad.buttons?.[0]?.destination === 'radio'
        ? <Radio className={`${sizeCls} text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]`} />
        : <Megaphone className={`${sizeCls} text-sky-300 drop-shadow-[0_0_10px_rgba(56,189,248,0.65)]`} />;
  }
}

/** Decorative cinema/reel graphic accent for the right edge of default/template banners */
const CinemaReelGraphic: React.FC<{ variant: 'desktop' | 'mobile' | 'fullhd'; templateId: HeaderAd['templateId'] }> = ({
  variant,
  templateId,
}) => {
  if (variant === 'mobile') return null;
  if (templateId !== 'playbox_premium' && templateId !== 'neon_cinema') return null;
  const scale = variant === 'fullhd' ? 'w-32 h-24' : 'w-[86px] h-[52px]';
  return (
    <div
      aria-hidden="true"
      className={`hidden xl:flex items-center justify-center relative shrink-0 ${scale} opacity-90 pointer-events-none select-none`}
    >
      {/* Subtle pink/cyan aurora flare behind emblem */}
      <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-fuchsia-500/35 via-cyan-400/25 to-amber-300/25 blur-lg" />
      <svg viewBox="0 0 110 64" className="relative w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">
        {/* Stylized film reel */}
        <g transform="translate(68 32)">
          <circle r="21" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.5" />
          <circle r="17" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" opacity="0.65" />
          <circle cx="0" cy="-10" r="4" fill="#020617" />
          <circle cx="9.5" cy="-3" r="4" fill="#020617" />
          <circle cx="5.9" cy="8.1" r="4" fill="#020617" />
          <circle cx="-5.9" cy="8.1" r="4" fill="#020617" />
          <circle cx="-9.5" cy="-3" r="4" fill="#020617" />
          <circle r="3.5" fill="#cbd5e1" />
        </g>
        {/* Stylized striped cinema ticket / popcorn cup accent */}
        <g transform="translate(14 14)">
          <rect x="6" y="14" width="26" height="28" rx="4" fill="#f8fafc" />
          <rect x="11" y="14" width="5" height="28" fill="#ef4444" />
          <rect x="22" y="14" width="5" height="28" fill="#ef4444" />
          <circle cx="13" cy="11" r="5" fill="#fde047" />
          <circle cx="19" cy="8" r="5.5" fill="#fef08a" />
          <circle cx="25" cy="11" r="5" fill="#facc15" />
          <circle cx="16" cy="13" r="4" fill="#fde047" />
        </g>
      </svg>
    </div>
  );
};

export const HeaderAdBanner: React.FC<HeaderAdBannerProps> = ({
  previewAd,
  variant = 'desktop',
  onAdAction,
  className = '',
}) => {
  const [liveAds, setLiveAds] = useState<HeaderAd[]>([]);
  const [advertiserAds, setAdvertiserAds] = useState<HeaderAd[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isDocHidden, setIsDocHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [videoFailedMap, setVideoFailedMap] = useState<Record<string, boolean>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Subscribe to active scheduled ads + approved advertiser campaigns (skip in preview mode)
  useEffect(() => {
    if (previewAd) return;
    const unsubHeader = subscribeActiveHeaderAds((ads) => {
      setLiveAds(ads);
    });
    const unsubCampaigns = subscribeLiveApprovedCampaigns('header_banner', (campaigns) => {
      setAdvertiserAds(campaigns.map(campaignToHeaderAd));
    });
    return () => {
      unsubHeader();
      unsubCampaigns();
    };
  }, [previewAd]);

  // Track tab visibility to pause video decoding when hidden
  useEffect(() => {
    const onVis = () => setIsDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const pool = useMemo(() => {
    if (previewAd) return [previewAd];
    const combined = [...advertiserAds, ...liveAds].sort(
      (a, b) => (a.priority || 10) - (b.priority || 10)
    );
    return combined.length > 0 ? combined : [DEFAULT_HEADER_AD];
  }, [previewAd, liveAds, advertiserAds]);

  const currentAd = pool[activeIndex % pool.length] || DEFAULT_HEADER_AD;
  const theme = HEADER_AD_THEMES[currentAd.accentTheme] || HEADER_AD_THEMES.cyan_blue;
  const transitionCls = getAdTransitionClass(currentAd.transitionStyle);
  const ctaEffectCls = getAdCtaEffectClass(currentAd.ctaEffect);
  const currentDurationSec = Math.max(
    4,
    Math.min(120, Number(currentAd.rotationSeconds || currentAd.durationSeconds || 8))
  );

  // Auto-rotate ALL active ads continuously in a loop honoring each ad's exact duration
  useEffect(() => {
    if (previewAd || pool.length <= 1 || isHovered || isDocHidden) return;
    const delayMs = currentDurationSec * 1000;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % pool.length);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [previewAd, pool.length, activeIndex, isHovered, isDocHidden, currentDurationSec]);

  // Pause/resume background HTML5 video smoothly with tab visibility & hover
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isDocHidden) {
      el.pause();
    } else {
      el.play().catch(() => {
        // Autoplay may be blocked by user policy; fallback poster remains visible
      });
    }
  }, [isDocHidden, currentAd.id, currentAd.videoUrl]);

  // Record impression (Firestore counter for studio HeaderAds + tamper-proof server event for advertiser campaigns)
  useEffect(() => {
    if (previewAd) return;
    const meta = currentAd as any;
    if (meta?._sourceCampaignId) {
      trackServerAdEvent({
        campaignId: meta._sourceCampaignId,
        advertiserUid: meta._advertiserUid || '',
        eventType: 'impression',
        placement: 'header_banner',
        isTestData: Boolean(meta._isTestCampaign),
      });
    } else {
      recordHeaderAdImpression(currentAd.id);
    }
  }, [previewAd, currentAd]);

  const hasVideo =
    Boolean(currentAd.videoUrl && currentAd.videoUrl.trim()) &&
    !videoFailedMap[currentAd.id];

  const handleButtonClick = (e: React.MouseEvent, btn: HeaderAdButton) => {
    e.stopPropagation();
    const meta = currentAd as any;
    if (!previewAd) {
      if (meta?._sourceCampaignId) {
        trackServerAdEvent({
          campaignId: meta._sourceCampaignId,
          advertiserUid: meta._advertiserUid || '',
          eventType: 'click',
          placement: 'header_banner',
          isTestData: Boolean(meta._isTestCampaign),
        });
      } else {
        recordHeaderAdClick(currentAd.id);
      }
    }
    if (btn.actionType === 'url' && btn.destination && isSafeAdDestination(btn.destination)) {
      return;
    }
    if (onAdAction) {
      onAdAction(btn, currentAd);
    }
  };

  const isFullHd = variant === 'fullhd';
  const isMobile = variant === 'mobile';

  const containerSize = isFullHd
    ? 'w-full aspect-video rounded-2xl'
    : isMobile
    ? 'w-full h-[46px] rounded-xl'
    : 'w-full h-[48px] rounded-xl';

  const visibleButtons = (currentAd.buttons || []).slice(0, isMobile ? 1 : isFullHd ? 3 : 2);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative overflow-hidden border ${theme.border} ${theme.glow} bg-gradient-to-r ${theme.gradient} ${containerSize} ${className}`}
      role="region"
      aria-label={`Featured Promotion: ${currentAd.title}`}
    >
      {/* Animated aurora gradient layer */}
      <div
        aria-hidden="true"
        className={`pb-ad-aurora-bg bg-gradient-to-r ${theme.gradient} opacity-85`}
      />

      {/* Full HD Video Background (muted, lazy metadata, error fallback) */}
      {hasVideo && (
        <video
          ref={videoRef}
          key={`vid_${currentAd.id}_${currentAd.videoUrl}`}
          src={currentAd.videoUrl}
          poster={currentAd.posterUrl || undefined}
          muted
          playsInline
          loop
          autoPlay
          preload="metadata"
          onError={() =>
            setVideoFailedMap((prev) => ({ ...prev, [currentAd.id]: true }))
          }
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      )}

      {/* Fallback Poster Image with gentle Ken Burns zoom when no video or video errored */}
      {!hasVideo && currentAd.posterUrl && (
        <img
          src={currentAd.posterUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover opacity-45 pb-ad-kenburns"
        />
      )}

      {/* Readability scrim so text & HTML buttons stay crisp */}
      <div
        aria-hidden="true"
        className={
          isFullHd
            ? 'absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/25'
            : 'absolute inset-0 bg-gradient-to-r from-[#030712]/80 via-[#040d21]/55 to-[#050b1f]/80'
        }
      />

      {/* Light streak & subtle floating particles */}
      <div aria-hidden="true" className="pb-ad-streak" />
      {!isMobile && (
        <>
          <span
            aria-hidden="true"
            className="pb-ad-particle left-[14%] top-[72%] w-1 h-1 bg-cyan-300/70"
            style={{ animationDuration: '5.5s', animationDelay: '0s' }}
          />
          <span
            aria-hidden="true"
            className="pb-ad-particle left-[44%] top-[78%] w-1.5 h-1.5 bg-amber-300/60"
            style={{ animationDuration: '6.8s', animationDelay: '1.4s' }}
          />
          <span
            aria-hidden="true"
            className="pb-ad-particle left-[76%] top-[68%] w-1 h-1 bg-emerald-300/70"
            style={{ animationDuration: '5.9s', animationDelay: '0.8s' }}
          />
        </>
      )}

      {/* Foreground Content + Interactive Real HTML CTA Buttons */}
      <div
        key={`content_${currentAd.id}_${activeIndex}`}
        className={`relative z-10 h-full w-full ${transitionCls} ${
          isFullHd
            ? 'flex flex-col justify-end p-6 sm:p-10 gap-4'
            : isMobile
            ? 'flex items-center justify-between gap-2 px-2.5'
            : 'flex items-center justify-between gap-2.5 lg:gap-4 px-3 lg:px-4'
        }`}
      >
        {/* Left: Logo / Icon + Copy */}
        <div
          className={
            isFullHd
              ? 'flex flex-col gap-2 max-w-2xl'
              : 'flex items-center gap-2 lg:gap-3 min-w-0 flex-1'
          }
        >
          {/* Brand Logo or Template Emblem */}
          <div
            className={`shrink-0 flex items-center justify-center rounded-lg overflow-hidden ${
              isFullHd
                ? 'w-14 h-14 bg-black/40 border border-white/20 backdrop-blur-md'
                : isMobile
                ? 'w-7 h-7 bg-black/30'
                : 'w-8 h-8 lg:w-9 lg:h-9 bg-black/25'
            }`}
          >
            {currentAd.logoUrl ? (
              <img
                src={currentAd.logoUrl}
                alt={currentAd.advertiser || currentAd.campaignName}
                className="w-full h-full object-contain p-0.5"
              />
            ) : (
              renderTemplateIcon(
                currentAd,
                isFullHd ? 'w-8 h-8' : isMobile ? 'w-4 h-4' : 'w-6 h-6'
              )
            )}
          </div>

          <div className="min-w-0">
            {isFullHd && (
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${theme.badgeCls}`}>
                  {currentAd.advertiser || 'SPONSORED'}
                </span>
                <span className="text-[11px] font-semibold text-white/70">1920 × 1080 Preview</span>
              </div>
            )}
            <p
              className={`font-black leading-tight truncate pb-ad-glow-text ${
                isFullHd
                  ? 'text-2xl sm:text-4xl text-white'
                  : isMobile
                  ? 'text-[11px] text-white'
                  : 'text-xs lg:text-[13.5px] text-white'
              }`}
            >
              {currentAd.title}
            </p>
            {(currentAd.promoMessage || currentAd.description) && (
              <p
                className={`leading-tight truncate ${
                  isFullHd
                    ? 'text-sm sm:text-base text-slate-200 max-w-xl whitespace-normal line-clamp-2'
                    : isMobile
                    ? 'text-[10px] text-cyan-100/85'
                    : 'text-[10px] lg:text-[11px] text-slate-200/90'
                }`}
              >
                {isFullHd
                  ? currentAd.description || currentAd.promoMessage
                  : currentAd.promoMessage || currentAd.description}
              </p>
            )}
          </div>
        </div>

        {/* Center/Right: Interactive Clickable HTML Buttons */}
        <div
          className={`flex items-center shrink-0 ${
            isFullHd ? 'gap-3 pt-1 flex-wrap' : 'gap-1.5 lg:gap-2'
          }`}
        >
          {visibleButtons.map((btn) => {
            const isExternalLink =
              btn.actionType === 'url' &&
              Boolean(btn.destination) &&
              isSafeAdDestination(btn.destination) &&
              (btn.destination!.startsWith('http://') || btn.destination!.startsWith('https://'));

            if (isExternalLink) {
              return (
                <a
                  key={btn.id}
                  href={btn.destination}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleButtonClick(e, btn)}
                  className={`${getButtonClass(btn.style, !isFullHd)} ${ctaEffectCls} inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98]`}
                >
                  <span>{btn.label}</span>
                  <ArrowRight className={isFullHd ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
                </a>
              );
            }

            return (
              <button
                key={btn.id}
                type="button"
                onClick={(e) => handleButtonClick(e, btn)}
                className={`${getButtonClass(btn.style, !isFullHd)} ${ctaEffectCls} inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98]`}
              >
                <span>{btn.label}</span>
                <ArrowRight className={isFullHd ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
              </button>
            );
          })}
        </div>

        {/* Optional Decorative Cinema Reel Accent (wide desktop only) */}
        <CinemaReelGraphic variant={variant} templateId={currentAd.templateId} />
      </div>

      {/* Live timing progress bar + dot indicators when multiple active ads loop */}
      {!previewAd && pool.length > 1 && (
        <>
          <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-white/10 z-20 overflow-hidden">
            <div
              key={`prog_${currentAd.id}_${activeIndex}_${currentDurationSec}`}
              className="h-full w-full bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-400 pb-ad-progress-bar"
              style={{
                animationDuration: `${currentDurationSec}s`,
                animationPlayState: isHovered || isDocHidden ? 'paused' : 'running',
              }}
            />
          </div>
          {!isMobile && (
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1">
              {pool.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Show promotion ${idx + 1} of ${pool.length}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className={`h-1 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex % pool.length
                      ? 'w-3.5 bg-cyan-300'
                      : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
