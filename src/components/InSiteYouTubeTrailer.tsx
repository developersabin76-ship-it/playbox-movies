import React, { useEffect, useState, useMemo } from 'react';
import { PlayBoxLoader } from './PlayBoxLoader';
import { RefreshCw, SkipForward, Film } from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  extractNumericTmdbId,
  extractYouTubeVideoId,
  getInSiteTrailerStream,
  isPoisonedFallbackVideoUrl,
  YouTubeEmbedHost,
} from '../utils/trailerUtils';
import { VideoAdOverlay } from './VideoAdOverlay';

export interface ResolvedTrailerCandidate {
  videoId: string;
  name: string;
  source: 'tmdb' | 'youtube_search';
  official?: boolean;
  type?: string;
  tmdbId?: string;
}

interface InSiteYouTubeTrailerProps {
  title: string;
  year?: string | number;
  tmdbId?: string | number;
  mediaType?: 'movie' | 'tv';
  initialTrailerUrl?: string;
  posterUrl?: string;
  autoplay?: boolean;
  muted?: boolean;
  className?: string;
  showBadge?: boolean;
  showControls?: boolean;
}

const clientTrailerCache = new Map<string, ResolvedTrailerCandidate[]>();

export const InSiteYouTubeTrailer: React.FC<InSiteYouTubeTrailerProps> = ({
  title,
  year,
  tmdbId,
  mediaType = 'movie',
  initialTrailerUrl,
  posterUrl,
  autoplay = true,
  muted = false,
  className = 'w-full h-full',
  showBadge = true,
  showControls = true,
}) => {
  const safeInitialUrl = isPoisonedFallbackVideoUrl(initialTrailerUrl) ? '' : initialTrailerUrl;
  const seedVideoId = useMemo(() => extractYouTubeVideoId(safeInitialUrl), [safeInitialUrl]);
  const directStream = useMemo(() => getInSiteTrailerStream(safeInitialUrl), [safeInitialUrl]);

  const yearStr = year ? String(year).slice(0, 4) : '';
  const tmdbIdStr = useMemo(() => extractNumericTmdbId(tmdbId), [tmdbId]);

  // Strictly key cache by exact TMDB ID when available so unrelated movies can NEVER collide
  const cacheKey = tmdbIdStr
    ? `tmdb:${mediaType}:${tmdbIdStr}`
    : `title:${mediaType}:${title.toLowerCase().trim()}:${yearStr}`;

  const [candidates, setCandidates] = useState<ResolvedTrailerCandidate[]>(() => {
    const cached = clientTrailerCache.get(cacheKey);
    if (cached && cached.length > 0) return cached;
    return [];
  });
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [embedHost, setEmbedHost] = useState<YouTubeEmbedHost>('youtube-nocookie');
  const [isResolving, setIsResolving] = useState<boolean>(true);
  const [resolveFailed, setResolveFailed] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    setActiveIndex(0);
    setResolveFailed(false);
    setEmbedHost('youtube-nocookie');

    if (retryCount === 0) {
      const cached = clientTrailerCache.get(cacheKey);
      if (cached && cached.length > 0) {
        setCandidates(cached);
        setIsResolving(false);
        return;
      }
    }

    setCandidates([]);
    setIsResolving(true);

    if (!title && !tmdbIdStr && !seedVideoId) {
      setIsResolving(false);
      setResolveFailed(true);
      return;
    }

    const params = new URLSearchParams();
    if (title) params.set('title', title);
    if (/^\d{4}$/.test(yearStr)) params.set('year', yearStr);
    if (tmdbIdStr) params.set('tmdbId', tmdbIdStr);
    params.set('mediaType', mediaType);
    if (seedVideoId) params.set('seedKey', seedVideoId);

    fetch(`/api/trailers/resolve?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const resolved: ResolvedTrailerCandidate[] = Array.isArray(data?.candidates) ? data.candidates : [];
        if (resolved.length > 0) {
          clientTrailerCache.set(cacheKey, resolved);
          setCandidates(resolved);
          setActiveIndex(0);
          setResolveFailed(false);
        } else {
          setCandidates([]);
          setResolveFailed(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setCandidates([]);
        setResolveFailed(true);
      })
      .finally(() => {
        if (active) setIsResolving(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, title, yearStr, tmdbIdStr, mediaType, seedVideoId, retryCount]);

  const activeCandidate = candidates[activeIndex] || candidates[0];

  const handleNextCandidate = () => {
    if (candidates.length > 1) {
      setActiveIndex((prev) => (prev + 1) % candidates.length);
    }
  };

  const handleSwitchHost = () => {
    setEmbedHost((prev) => (prev === 'youtube-nocookie' ? 'youtube' : 'youtube-nocookie'));
  };

  // Loading state
  if (isResolving && !activeCandidate) {
    return (
      <div className={`relative bg-black flex flex-col items-center justify-center overflow-hidden ${className}`}>
        {posterUrl && (
          <img
            src={posterUrl}
            alt={title}
            className="absolute inset-0 w-full h-full object-cover opacity-25 blur-sm"
          />
        )}
        <div className="relative z-10 flex flex-col items-center gap-3 px-4 text-center">
          <PlayBoxLoader label={`Loading trailer for ${title}...`} />
        </div>
      </div>
    );
  }

  // Primary path: verified trailer strictly matched to this movie
  if (activeCandidate) {
    const embedSrc = buildYouTubeEmbedUrl(activeCandidate.videoId, {
      autoplay,
      muted,
      host: embedHost,
    });

    return (
      <div className={`relative bg-black overflow-hidden ${className}`}>
        <iframe
          key={`${activeCandidate.videoId}_${embedHost}`}
          src={embedSrc}
          title={`${title} — ${activeCandidate.name}`}
          className="w-full h-full border-0"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />

        <VideoAdOverlay
          category="trailer"
          isPlaying={!isResolving && Boolean(activeCandidate)}
          mediaKey={`${cacheKey}_${activeCandidate.videoId}`}
          bottomOffsetClass="bottom-14 sm:bottom-16"
        />

        {(showBadge || showControls) && (
          <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 pointer-events-auto">
            {showBadge && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/80 border border-white/15 text-cyan-200 text-[10px] font-bold backdrop-blur-sm pointer-events-none">
                <Film className="w-3 h-3" />
                Official Trailer
              </span>
            )}
            {showControls && (
              <button
                type="button"
                onClick={handleSwitchHost}
                title="Switch player if trailer does not start"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/80 hover:bg-slate-800 border border-white/15 hover:border-cyan-400 text-[10px] font-bold text-slate-200 hover:text-white transition-colors backdrop-blur-sm cursor-pointer"
              >
                <RefreshCw className="w-3 h-3 text-cyan-400" />
                <span>{embedHost === 'youtube-nocookie' ? 'Player 1' : 'Player 2'}</span>
              </button>
            )}
            {showControls && candidates.length > 1 && (
              <button
                type="button"
                onClick={handleNextCandidate}
                title="Try another verified trailer for this title"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/80 hover:bg-slate-800 border border-white/15 hover:border-cyan-400 text-[10px] font-bold text-slate-200 hover:text-white transition-colors backdrop-blur-sm cursor-pointer"
              >
                <SkipForward className="w-3 h-3 text-cyan-400" />
                <span>
                  {activeIndex + 1}/{candidates.length}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // Secondary path: explicit Vimeo embed for this title
  if (directStream.type === 'vimeo' && directStream.isEmbed) {
    return (
      <div className={`relative bg-black overflow-hidden ${className}`}>
        <iframe
          src={directStream.src}
          title={`${title} Trailer`}
          className="w-full h-full border-0"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
        <VideoAdOverlay
          category="trailer"
          isPlaying={true}
          mediaKey={`vimeo_${cacheKey}`}
          bottomOffsetClass="bottom-14 sm:bottom-16"
        />
      </div>
    );
  }

  // Explicit direct MP4/WebM trailer attached to this specific movie (never shared fallback)
  if (directStream.type === 'video' && directStream.src) {
    return (
      <div className={`relative bg-black overflow-hidden ${className}`}>
        <video
          src={directStream.src}
          poster={posterUrl}
          controls
          autoPlay={autoplay}
          muted={muted}
          playsInline
          className="w-full h-full object-contain"
        />
        <VideoAdOverlay
          category="trailer"
          isPlaying={true}
          mediaKey={`direct_${cacheKey}`}
          bottomOffsetClass="bottom-14 sm:bottom-16"
        />
      </div>
    );
  }

  // Honest "Trailer unavailable" state — NEVER play an unrelated movie's video
  return (
    <div className={`relative bg-[#060b16] flex flex-col items-center justify-center overflow-hidden ${className}`}>
      {posterUrl && (
        <img
          src={posterUrl}
          alt={title}
          className="absolute inset-0 w-full h-full object-cover opacity-20 blur-md"
        />
      )}
      <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center max-w-sm">
        <div className="w-12 h-12 rounded-2xl bg-slate-900/90 border border-white/10 flex items-center justify-center">
          <Film className="w-6 h-6 text-slate-400" />
        </div>
        <div>
          <p className="text-sm font-black text-white">Trailer unavailable</p>
          <p className="text-xs text-slate-400 mt-1">
            {resolveFailed
              ? `No official trailer is currently available for "${title}".`
              : `No trailer found for "${title}".`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRetryCount((n) => n + 1)}
          className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Try Again
        </button>
      </div>
    </div>
  );
};
