import React, { useEffect, useState, useMemo } from 'react';
import { PlayBoxLoader } from './PlayBoxLoader';
import { Loader2, RefreshCw, SkipForward, Film } from 'lucide-react';
import {
  buildYouTubeEmbedUrl,
  extractYouTubeVideoId,
  getInSiteTrailerStream,
  WORKING_FALLBACK_VIDEO_URL,
  YouTubeEmbedHost,
} from '../utils/trailerUtils';

export interface ResolvedTrailerCandidate {
  videoId: string;
  name: string;
  source: 'tmdb' | 'youtube_search';
  official?: boolean;
  type?: string;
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
  const seedVideoId = useMemo(() => extractYouTubeVideoId(initialTrailerUrl), [initialTrailerUrl]);
  const directStream = useMemo(() => getInSiteTrailerStream(initialTrailerUrl), [initialTrailerUrl]);

  const yearStr = year ? String(year).slice(0, 4) : '';
  const tmdbIdStr = tmdbId ? String(tmdbId).replace(/^tmdb_/, '') : '';
  const cacheKey = `${mediaType}|${tmdbIdStr}|${title.toLowerCase().trim()}|${yearStr}|${seedVideoId || ''}`;

  const [candidates, setCandidates] = useState<ResolvedTrailerCandidate[]>(() => {
    const cached = clientTrailerCache.get(cacheKey);
    if (cached && cached.length > 0) return cached;
    if (seedVideoId) {
      return [{ videoId: seedVideoId, name: 'Official Trailer', source: 'tmdb', official: true, type: 'Trailer' }];
    }
    return [];
  });
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [embedHost, setEmbedHost] = useState<YouTubeEmbedHost>('youtube-nocookie');
  const [isResolving, setIsResolving] = useState<boolean>(() => {
    const cached = clientTrailerCache.get(cacheKey);
    if (cached && cached.length > 0) return false;
    return !seedVideoId;
  });
  const [resolveFailed, setResolveFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setActiveIndex(0);
    setResolveFailed(false);
    setEmbedHost('youtube-nocookie');

    const cached = clientTrailerCache.get(cacheKey);
    if (cached && cached.length > 0) {
      setCandidates(cached);
      setIsResolving(false);
      return;
    }

    if (seedVideoId) {
      setCandidates([
        { videoId: seedVideoId, name: 'Official Trailer', source: 'tmdb', official: true, type: 'Trailer' },
      ]);
      setIsResolving(false);
    } else {
      setCandidates([]);
      setIsResolving(true);
    }

    if (!title && !tmdbIdStr && !seedVideoId) {
      setIsResolving(false);
      setResolveFailed(true);
      return;
    }

    const params = new URLSearchParams();
    if (title) params.set('title', title);
    if (/^\d{4}$/.test(yearStr)) params.set('year', yearStr);
    if (/^\d+$/.test(tmdbIdStr)) params.set('tmdbId', tmdbIdStr);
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
        } else if (!seedVideoId) {
          setResolveFailed(true);
        }
      })
      .catch(() => {
        if (!active) return;
        if (!seedVideoId) setResolveFailed(true);
      })
      .finally(() => {
        if (active) setIsResolving(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, title, yearStr, tmdbIdStr, mediaType, seedVideoId]);

  const activeCandidate = candidates[activeIndex] || candidates[0];

  const handleNextCandidate = () => {
    if (candidates.length > 1) {
      setActiveIndex((prev) => (prev + 1) % candidates.length);
    }
  };

  const handleSwitchHost = () => {
    setEmbedHost((prev) => (prev === 'youtube-nocookie' ? 'youtube' : 'youtube-nocookie'));
  };

  // Loading state while fetching real YouTube trailer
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

  // Primary path: verified YouTube iframe embed strictly inside website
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

        {(showBadge || showControls) && (
          <div className="absolute bottom-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 pointer-events-auto">
            {showBadge && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/85 border border-cyan-400/40 text-cyan-300 font-mono text-[10px] font-bold backdrop-blur-sm pointer-events-none">
                <Film className="w-3 h-3" />
                IN-SITE TRAILER
              </span>
            )}
            {showControls && (
              <button
                type="button"
                onClick={handleSwitchHost}
                title="Switch YouTube embed server if video does not start"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/85 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400 text-[10px] font-bold text-slate-200 hover:text-white transition-colors backdrop-blur-sm cursor-pointer"
              >
                <RefreshCw className="w-3 h-3 text-cyan-400" />
                <span>{embedHost === 'youtube-nocookie' ? 'Server 1' : 'Server 2'}</span>
              </button>
            )}
            {showControls && candidates.length > 1 && (
              <button
                type="button"
                onClick={handleNextCandidate}
                title="Try another verified YouTube trailer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-950/85 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400 text-[10px] font-bold text-slate-200 hover:text-white transition-colors backdrop-blur-sm cursor-pointer"
              >
                <SkipForward className="w-3 h-3 text-cyan-400" />
                <span>
                  Alt Trailer ({activeIndex + 1}/{candidates.length})
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // Secondary path: Vimeo embed if explicitly provided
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
      </div>
    );
  }

  // Fallback path: direct video stream only when zero YouTube trailers could be found
  const fallbackSrc =
    directStream.type === 'video' && directStream.src?.trim()
      ? directStream.src.trim()
      : resolveFailed
      ? WORKING_FALLBACK_VIDEO_URL
      : '';

  return (
    <div className={`relative bg-black overflow-hidden ${className}`}>
      <video
        src={fallbackSrc || undefined}
        poster={posterUrl}
        controls
        autoPlay={autoplay}
        muted={muted}
        playsInline
        onError={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className="w-full h-full object-contain"
      />
    </div>
  );
};
