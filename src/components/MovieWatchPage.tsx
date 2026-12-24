import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Download,
  CheckCircle2,
  Star,
  Clock,
  Lock,
  Play,
  Check,
  CreditCard,
  Film,
  Loader2
} from 'lucide-react';
import { MovieItem, UserProfile } from '../types';
import { VideoPlayer } from './VideoPlayer';
import { updateWatchHistoryProgress, addDownloadItem } from '../services/contentStorage';
import { InSiteYouTubeTrailer } from './InSiteYouTubeTrailer';
import { MediaActionsMenu } from './MediaActionsMenu';
import { extractNumericTmdbId, isPoisonedFallbackVideoUrl } from '../utils/trailerUtils';
import {
  TmdbItem,
  fetchPopularMovies,
  fetchTrendingMovies,
  fetchTopRatedMovies,
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
  getTmdbPosterUrl,
  getTmdbBackdropUrl,
  getTmdbTitle,
  getTmdbYear,
  NO_POSTER_PLACEHOLDER,
} from '../services/tmdbService';

const INFINITE_FEEDS = [
  fetchPopularMovies,
  fetchTrendingMovies,
  fetchTopRatedMovies,
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
];

function tmdbItemToMovieItem(it: TmdbItem): MovieItem {
  const title = getTmdbTitle(it);
  const year = Number(getTmdbYear(it)) || new Date().getFullYear();
  const nowIso = new Date().toISOString();
  return {
    id: `tmdb_${it.id}`,
    slug: `tmdb-${it.id}`,
    title,
    originalTitle: (it as any).original_title || (it as any).original_name || title,
    description: it.overview || '',
    posterUrl: getTmdbPosterUrl(it.poster_path, 'w500'),
    backdropUrl: getTmdbBackdropUrl(it.backdrop_path || it.poster_path, 'original'),
    videoUrl: '',
    trailerUrl: '',
    genres: ['Cinema'],
    year,
    duration: '—',
    country: 'International',
    cast: [],
    ageRating: 'PG-13',
    quality: 'HD',
    rating: it.vote_average ? Number(Number(it.vote_average).toFixed(1)) : 0,
    language: ((it as any).original_language || 'EN').toUpperCase(),
    access: 'FREE',
    downloadEnabled: false,
    isFeatured: false,
    isPopular: true,
    status: 'PUBLISHED',
    director: 'PLAYBOX',
    createdAt: nowIso,
    updatedAt: nowIso,
    tmdbId: it.id,
  } as MovieItem;
}

interface MovieWatchPageProps {
  movie: MovieItem;
  allMovies: MovieItem[];
  user: UserProfile;
  onBack: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onOpenSubscribe?: () => void;
  onToggleWatchlist: (id: string) => void;
  isWatchlisted: boolean;
}

export const MovieWatchPage: React.FC<MovieWatchPageProps> = ({
  movie,
  allMovies = [],
  user,
  onBack,
  onSelectMovie,
  onOpenSubscribe,
  onToggleWatchlist,
  isWatchlisted
}) => {
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [isPlayingTrailer, setIsPlayingTrailer] = useState(false);

  const rawTrailerUrl = movie.trailerUrl || (movie as any).trailer || '';
  const hasDirectPlayableVideo = Boolean(
    movie.videoUrl &&
      movie.videoUrl.trim().length > 0 &&
      !isPoisonedFallbackVideoUrl(movie.videoUrl)
  );
  const showTrailerPlayer = isPlayingTrailer || !hasDirectPlayableVideo;

  useEffect(() => {
    setIsPlayingTrailer(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [movie.id]);

  // Continuous infinite movie feed (no end page) below the preview player
  const [infiniteMovies, setInfiniteMovies] = useState<MovieItem[]>(() =>
    allMovies.filter((m) => m.id !== movie.id)
  );
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const cursorRef = React.useRef<{ feedIdx: number; page: number }>({ feedIdx: 0, page: 1 });
  const loadingLockRef = React.useRef(false);
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const seenIdsRef = React.useRef<Set<string>>(new Set([movie.id, ...allMovies.map((m) => m.id)]));

  const loadNextInfiniteBatch = React.useCallback(async () => {
    if (loadingLockRef.current) return;
    loadingLockRef.current = true;
    setIsLoadingMore(true);
    try {
      const { feedIdx, page } = cursorRef.current;
      const fetcher = INFINITE_FEEDS[feedIdx % INFINITE_FEEDS.length];
      const data = await fetcher(page);
      const raw = (data?.results || []).filter((it) => it && it.id && (it.title || it.name));
      const fresh: MovieItem[] = [];
      for (const it of raw) {
        const key = `tmdb_${it.id}`;
        if (seenIdsRef.current.has(key)) continue;
        seenIdsRef.current.add(key);
        fresh.push(tmdbItemToMovieItem(it));
      }
      if (fresh.length > 0) {
        setInfiniteMovies((prev) => [...prev, ...fresh]);
      }
      const maxPages = Math.max(1, Math.min(data?.total_pages || 1, 50));
      if (page >= maxPages || raw.length === 0) {
        cursorRef.current = { feedIdx: (feedIdx + 1) % INFINITE_FEEDS.length, page: 1 };
      } else {
        cursorRef.current = { feedIdx, page: page + 1 };
      }
    } catch {
      // Advance cursor so user can continue seamlessly on next scroll trigger
      cursorRef.current = {
        feedIdx: (cursorRef.current.feedIdx + 1) % INFINITE_FEEDS.length,
        page: 1,
      };
    } finally {
      loadingLockRef.current = false;
      setIsLoadingMore(false);
    }
  }, []);

  // Ensure initial infinite shelf is well populated right away
  useEffect(() => {
    if (infiniteMovies.length < 18) {
      loadNextInfiniteBatch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // IntersectionObserver automatically loads next batch before user reaches the bottom (no end page)
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadNextInfiniteBatch();
        }
      },
      { rootMargin: '500px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadNextInfiniteBatch]);

  // Subscription entitlement check
  const isSubscribed = Boolean(
    user.role === 'ADMIN' ||
    (user.subscription && user.subscription.status === 'ACTIVE')
  );

  const isMovieLocked = Boolean(
    movie.access === 'PREMIUM' && !isSubscribed
  );

  const handleTimeUpdate = (currentTime: number, duration: number, progressPercent: number) => {
    updateWatchHistoryProgress({
      contentId: movie.id,
      type: 'movie',
      title: movie.title,
      posterUrl: movie.posterUrl,
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      progressPercent: Math.round(progressPercent),
      lastWatched: new Date().toISOString(),
      videoUrl: movie.videoUrl
    });
  };

  const handleDownload = () => {
    if (!isSubscribed) {
      if (onOpenSubscribe) onOpenSubscribe();
      return;
    }

    addDownloadItem({
      id: `dl_${movie.id}`,
      contentId: movie.id,
      type: 'movie',
      title: `${movie.title} (Full HD)`,
      posterUrl: movie.posterUrl,
      fileSizeMb: 1450,
      downloadUrl: movie.downloadUrl || movie.videoUrl,
      quality: 'HD',
      downloadedAt: new Date().toISOString()
    });

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  const relatedMovies = infiniteMovies.filter((m) => m.id !== movie.id);
  const topShelfMovies = relatedMovies.slice(0, 12);

  return (
    <div className="min-h-screen bg-[#070b14] text-white pb-20 pt-4 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto select-none">
      
      {/* Top Header Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 transition-all text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-blue-400" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Trailer Preview Toggle (only when a direct full video stream exists) */}
          {hasDirectPlayableVideo && (
            <button
              type="button"
              onClick={() => setIsPlayingTrailer(!isPlayingTrailer)}
              aria-label={isPlayingTrailer ? 'Back to Full Movie' : 'Watch Trailer'}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                isPlayingTrailer
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/30'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white hover:border-cyan-500/40'
              }`}
            >
              <Film className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">{isPlayingTrailer ? 'Back to Full Movie' : 'Watch Trailer'}</span>
            </button>
          )}

          {/* Watchlist Toggle */}
          <button
            type="button"
            onClick={() => onToggleWatchlist(movie.id)}
            aria-label={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              isWatchlisted
                ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-900/40'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
            }`}
          >
            {isWatchlisted ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            <span className="hidden sm:inline">{isWatchlisted ? 'In My List' : '+ My List'}</span>
          </button>

          {/* Discreet Options / Permitted Download Menu (outside video viewing area) */}
          <MediaActionsMenu
            downloadUrl={
              showTrailerPlayer
                ? rawTrailerUrl
                : movie.downloadEnabled
                ? movie.downloadUrl || movie.videoUrl
                : undefined
            }
            downloadFilename={`${movie.slug || movie.id}${showTrailerPlayer ? '-trailer' : ''}.mp4`}
            downloadUnavailableReason="This video is streamed via an embedded player or protected source and cannot be downloaded directly."
          />
        </div>
      </div>

      {/* Browse Other Movies Shelf (above player so scrolling upward reveals more movies) */}
      {topShelfMovies.length > 0 && (
        <section className="mb-5 space-y-2.5" aria-label="Browse Other Movies">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Film className="w-4 h-4" /> More Movies
            </h2>
            <span className="text-[11px] text-slate-400">Scroll sideways to switch films</span>
          </div>
          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1.5">
            {topShelfMovies.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMovie(m)}
                className="group shrink-0 w-28 sm:w-32 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-cyan-400/60 transition-all text-left cursor-pointer"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-black">
                  <img
                    src={m.posterUrl}
                    alt={m.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                  <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[11px] font-bold text-white truncate">
                    {m.title}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Video Player or Premium Barrier / In-App Trailer Stream (with docked footer ad below video) */}
      <div className="relative w-full rounded-2xl md:rounded-3xl overflow-hidden bg-black border border-blue-950/70 shadow-2xl mb-6">
        {showTrailerPlayer ? (
          <div className="relative w-full bg-black flex flex-col">
            {hasDirectPlayableVideo && (
              <div className="absolute top-4 left-4 z-30 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlayingTrailer(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 hover:border-cyan-400 text-xs font-bold text-white flex items-center gap-1.5 shadow-xl cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Return to Full Movie</span>
                </button>
              </div>
            )}
            <InSiteYouTubeTrailer
              title={movie.title}
              year={movie.year}
              tmdbId={extractNumericTmdbId((movie as any).tmdbId || (movie as any).tmdb_id || movie.id)}
              mediaType="movie"
              initialTrailerUrl={rawTrailerUrl}
              posterUrl={movie.backdropUrl || movie.posterUrl}
              autoplay={true}
              showBadge={false}
              className="w-full"
              videoHeightClass="aspect-video"
            />
          </div>
        ) : isMovieLocked ? (
          <div className="absolute inset-0 z-30 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md">
            <div className="w-16 h-16 rounded-3xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center mb-4 text-blue-400 shadow-xl shadow-blue-950/50">
              <Lock className="w-8 h-8" />
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-black uppercase tracking-wider mb-2">
              VIP PREMIUM MOVIE
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white max-w-md mb-2">
              Subscribe to Watch {movie.title}
            </h3>
            <p className="text-xs text-slate-300 max-w-md mb-6 leading-relaxed">
              This film is available exclusively to VIP subscribers in crystal-clear 1080p Full HD with high speed offline downloads. Upgrade your pass today starting from 500 RWF / month.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setIsPlayingTrailer(true)}
                className="px-6 py-3.5 rounded-full bg-slate-900 border border-cyan-500/50 hover:bg-slate-800 text-cyan-300 font-bold text-xs sm:text-sm shadow-lg flex items-center gap-2 cursor-pointer transition-transform hover:scale-105"
              >
                <Film className="w-4 h-4 text-cyan-400" />
                <span>Stream Trailer (Free HD Preview)</span>
              </button>

              {onOpenSubscribe && (
                <button
                  onClick={onOpenSubscribe}
                  className="px-8 py-3.5 rounded-full bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white font-black text-xs sm:text-sm shadow-xl shadow-blue-900/50 hover:scale-105 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Upgrade to VIP Pass (From 500 RWF)</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <VideoPlayer
            streamUrl={movie.videoUrl}
            lowUrl={movie.lowVideoUrl}
            midUrl={movie.midVideoUrl}
            hdUrl={movie.hdVideoUrl}
            title={movie.title}
            subtitle={movie.director ? `Directed / Translated by ${movie.director}` : undefined}
            poster={movie.backdropUrl || movie.posterUrl}
            autoPlay={true}
            adCategory="movie"
            onTimeUpdate={handleTimeUpdate}
          />
        )}
      </div>

      {/* Movie Details Card */}
      <div className="p-6 rounded-3xl bg-slate-900/80 border border-blue-900/30 shadow-xl space-y-4 mb-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl sm:text-3xl font-black text-white">{movie.title}</h1>
              {movie.access === 'PREMIUM' ? (
                <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-emerald-500 text-slate-950 uppercase">
                  VIP PREMIUM
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded text-[10px] font-black bg-blue-600 text-white uppercase">
                  FREE
                </span>
              )}
            </div>

            {movie.originalTitle && movie.originalTitle !== movie.title && (
              <p className="text-xs text-slate-400 font-medium">Original Title: {movie.originalTitle}</p>
            )}
          </div>

          {movie.downloadEnabled && (
            <button
              onClick={handleDownload}
              className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center gap-2 ${
                downloadSuccess
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-blue-500/50'
              }`}
            >
              {downloadSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-slate-950" />
                  <span>Movie Downloaded</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-blue-400" />
                  <span>Download Movie (HD)</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Metadata Line */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span className="flex items-center gap-1 text-amber-400 font-bold">
            <Star className="w-3.5 h-3.5 fill-current" /> {movie.rating || 9.4}
          </span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1 font-mono">
            <Clock className="w-3.5 h-3.5 text-blue-400" /> {movie.duration || '01:45:00'}
          </span>
          <span className="text-slate-600">•</span>
          <span>{movie.year}</span>
          <span className="text-slate-600">•</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 font-semibold text-[11px]">
            {movie.ageRating || '16+'}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-emerald-400 font-semibold font-mono">{movie.quality || '1080p Full HD'}</span>

          {/* Genre Badges */}
          <div className="flex items-center gap-1.5 flex-wrap ml-auto">
            {movie.genres?.map((g) => (
              <span
                key={g}
                className="px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-300"
              >
                {g}
              </span>
            ))}
          </div>
        </div>

        {/* Synopsis */}
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
          {movie.description}
        </p>

        {/* Director / Umusobanuzi & Cast */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs border-t border-slate-800/80">
          {movie.director && (
            <div>
              <span className="text-slate-500 font-semibold">Umusobanuzi / Director: </span>
              <span className="text-white font-medium">{movie.director}</span>
            </div>
          )}

          {movie.cast && movie.cast.length > 0 && (
            <div>
              <span className="text-slate-500 font-semibold">Starring Cast: </span>
              <span className="text-white font-medium">{movie.cast.join(', ')}</span>
            </div>
          )}

          {movie.language && (
            <div>
              <span className="text-slate-500 font-semibold">Audio Language: </span>
              <span className="text-white font-medium">{movie.language}</span>
            </div>
          )}

          {movie.country && (
            <div>
              <span className="text-slate-500 font-semibold">Production Country: </span>
              <span className="text-white font-medium">{movie.country}</span>
            </div>
          )}
        </div>
      </div>

      {/* Endless Infinite Movies Feed (No End Page) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-white tracking-wide flex items-center gap-2">
            <Film className="w-4 h-4 text-cyan-400" /> Keep Exploring Movies
          </h2>
          <span className="text-[11px] text-slate-400">{relatedMovies.length} loaded · scroll for more</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {relatedMovies.map((m) => (
            <div
              key={m.id}
              onClick={() => onSelectMovie(m)}
              className="group relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-cyan-400/60 cursor-pointer transition-all flex flex-col shadow-lg"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden bg-black">
                <img
                  src={m.posterUrl || NO_POSTER_PLACEHOLDER}
                  alt={m.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = NO_POSTER_PLACEHOLDER;
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                  <div className="w-9 h-9 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow-lg">
                    <Play className="w-4 h-4 fill-current translate-x-0.5" />
                  </div>
                </div>
              </div>

              <div className="p-2.5">
                <h3 className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors truncate">
                  {m.title}
                </h3>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
                  <span>{m.year}</span>
                  <span className="flex items-center gap-0.5 text-amber-400 font-bold">
                    <Star className="w-2.5 h-2.5 fill-current" /> {m.rating || '—'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Infinite Scroll Sentinel */}
        <div ref={sentinelRef} className="py-8 flex flex-col items-center justify-center gap-3">
          {isLoadingMore ? (
            <div className="flex items-center gap-2 text-xs text-cyan-300 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading more movies...</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={loadNextInfiniteBatch}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400/50 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              Load More Movies
            </button>
          )}
        </div>
      </div>

    </div>
  );
};
