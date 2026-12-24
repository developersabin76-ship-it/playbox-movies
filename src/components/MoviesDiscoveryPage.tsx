import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Film,
  Search,
  Star,
  Bookmark,
  CheckCircle2,
  Database,
  Globe,
  Loader2,
  AlertCircle,
  RefreshCw,
  Play,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Award,
  Calendar,
  Flame,
  X,
} from 'lucide-react';
import { MovieItem, SeriesItem, TVChannelItem, UserProfile } from '../types';
import {
  TmdbItem,
  fetchPopularMovies,
  fetchTrendingMovies,
  fetchTopRatedMovies,
  fetchUpcomingMovies,
  fetchNowPlayingMovies,
  fetchTmdbSearch,
  getTmdbPosterUrl,
  getTmdbTitle,
  getTmdbYear,
  NO_POSTER_PLACEHOLDER,
} from '../services/tmdbService';
import { TmdbFeedCategory } from '../services/apiCatalogBridge';
import { TmdbDetailsModal } from './TmdbDetailsModal';
import { PromoAuthBanner } from './PromoAuthBanner';
import { MovieSearchSplitView } from './MovieSearchSplitView';

interface MoviesDiscoveryPageProps {
  /** Canonical movies saved in PLAYBOX Firestore (`movies` collection). */
  movies: MovieItem[];
  series: SeriesItem[];
  channels: TVChannelItem[];
  user: UserProfile;
  watchlist?: string[];
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem, seasonNum?: number, epNum?: number) => void;
  onSelectChannel: (channel: TVChannelItem) => void;
  onOpenSubscribe: () => void;
  onToggleWatchlist: (id: string) => void;
  onOpenMovieDetails?: (item: MovieItem) => void;
}

const FEED_TABS: Array<{ id: TmdbFeedCategory; label: string; icon: React.ReactNode }> = [
  { id: 'popular', label: 'Popular', icon: <Flame className="w-3.5 h-3.5" /> },
  { id: 'trending', label: 'Trending', icon: <TrendingUp className="w-3.5 h-3.5" /> },
  { id: 'top_rated', label: 'Top Rated', icon: <Award className="w-3.5 h-3.5" /> },
  { id: 'upcoming', label: 'Upcoming', icon: <Calendar className="w-3.5 h-3.5" /> },
  { id: 'now_playing', label: 'Now Playing', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

type CatalogViewMode = 'discovery' | 'saved' | 'split';

export const MoviesDiscoveryPage: React.FC<MoviesDiscoveryPageProps> = ({
  movies,
  series,
  channels,
  user,
  watchlist = [],
  onSelectMovie,
  onSelectSeries,
  onSelectChannel,
  onOpenSubscribe,
  onToggleWatchlist,
  onOpenMovieDetails,
}) => {
  const [viewMode, setViewMode] = useState<CatalogViewMode>('discovery');
  const [activeFeed, setActiveFeed] = useState<TmdbFeedCategory>('popular');
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');

  // TMDB discovery state (completely separate from Firestore `movies`)
  const [tmdbItems, setTmdbItems] = useState<TmdbItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedTmdbItem, setSelectedTmdbItem] = useState<TmdbItem | null>(null);
  const [savedSearch, setSavedSearch] = useState('');

  // Lookup map of TMDB IDs that genuinely exist in Firestore `movies`
  const savedByTmdbId = useMemo(() => {
    const map = new Map<number, MovieItem>();
    for (const m of movies) {
      const idStr = String(m.id || '');
      const rawTmdb = (m as any).tmdbId ?? (m as any).tmdb_id;
      if (rawTmdb && Number.isFinite(Number(rawTmdb))) {
        map.set(Number(rawTmdb), m);
      } else if (idStr.startsWith('mov_tmdb_')) {
        const parsed = Number(idStr.replace('mov_tmdb_', ''));
        if (Number.isFinite(parsed)) map.set(parsed, m);
      }
    }
    return map;
  }, [movies]);

  const loadTmdbPage = useCallback(
    async (targetPage: number, append: boolean, feed: TmdbFeedCategory, queryText: string) => {
      if (append) setIsLoadingMore(true);
      else setIsLoading(true);
      setError(null);

      try {
        const q = queryText.trim();
        const data = q
          ? await fetchTmdbSearch(q, targetPage, 'movie')
          : feed === 'trending'
          ? await fetchTrendingMovies(targetPage)
          : feed === 'top_rated'
          ? await fetchTopRatedMovies(targetPage)
          : feed === 'upcoming'
          ? await fetchUpcomingMovies(targetPage)
          : feed === 'now_playing'
          ? await fetchNowPlayingMovies(targetPage)
          : await fetchPopularMovies(targetPage);

        const nextItems = (data.results || []).filter((it) => it && it.id && (it.title || it.name));

        setTmdbItems((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextItems.filter((x) => !seen.has(x.id))];
        });
        setPage(data.page || targetPage);
        setTotalPages(Math.max(1, Math.min(data.total_pages || 1, 500)));
        setTotalResults(data.total_results || nextItems.length);
      } catch (err: any) {
        setError(
          err?.message || 'Unable to load movies right now. Please try again.'
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    if (viewMode !== 'discovery') return;
    loadTmdbPage(1, false, activeFeed, submittedQuery);
  }, [viewMode, activeFeed, submittedQuery, loadTmdbPage]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput('');
    setSubmittedQuery('');
  };

  const filteredSavedMovies = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.genres || []).join(' ').toLowerCase().includes(q)
    );
  }, [movies, savedSearch]);

  if (viewMode === 'split') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs text-slate-400">
            Viewing Classic Player Split View (PLAYBOX Library).
          </p>
          <button
            type="button"
            onClick={() => setViewMode('discovery')}
            className="px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25 cursor-pointer"
          >
            Back to Discover
          </button>
        </div>
        <MovieSearchSplitView
          movies={movies}
          series={series}
          channels={channels}
          user={user}
          initialCategory="Movies"
          moviesOnly={true}
          onSelectMovie={onSelectMovie}
          onSelectSeries={onSelectSeries}
          onSelectChannel={onSelectChannel}
          onOpenSubscribe={onOpenSubscribe}
          onToggleWatchlist={onToggleWatchlist}
          onOpenMovieDetails={onOpenMovieDetails}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <PromoAuthBanner variant="movies" />

      {/* Header & Honest System Separation Switcher */}
      <div className="rounded-3xl bg-[#070d1c]/90 border border-blue-500/20 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-blue-600/25 border border-cyan-400/30 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Movies
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Explore trending trailers and browse titles featured in{' '}
                <span className="text-emerald-300 font-semibold">PLAYBOX Library</span>.
              </p>
            </div>
          </div>

          {/* View Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('discovery')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'discovery'
                  ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-sky-300/60 shadow-lg shadow-blue-900/40'
                  : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Discover
            </button>
            <button
              type="button"
              onClick={() => setViewMode('saved')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'saved'
                  ? 'bg-emerald-600 text-white border-emerald-400/60 shadow-lg shadow-emerald-950/40'
                  : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              PLAYBOX Library
              <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px] font-mono tabular-nums">
                {movies.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className="px-3 py-2 rounded-xl text-xs font-bold border bg-slate-950/70 text-slate-300 border-white/10 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              title="Open Classic Split View"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Split View</span>
            </button>
          </div>
        </div>

        {/* Discovery Controls */}
        {viewMode === 'discovery' && (
          <div className="flex flex-col md:flex-row md:items-center gap-3 pt-1">
            {/* Search TMDB */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search movies (e.g. Dune, Batman, Gladiator)..."
                className="w-full pl-10 pr-20 py-2.5 rounded-xl bg-slate-950/90 border border-blue-500/25 focus:border-cyan-400 text-xs text-white placeholder-slate-500 outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-16 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/30 text-[11px] font-bold text-cyan-200 cursor-pointer"
              >
                Search
              </button>
            </form>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
              {FEED_TABS.map((tab) => {
                const isActive = !submittedQuery && activeFeed === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSubmittedQuery('');
                      setSearchInput('');
                      setActiveFeed(tab.id);
                    }}
                    className={`shrink-0 px-3 py-2 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-600/30 text-cyan-200 border-cyan-400/60'
                        : 'bg-slate-950/60 text-slate-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Saved Search */}
        {viewMode === 'saved' && (
          <div className="relative max-w-md pt-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={savedSearch}
              onChange={(e) => setSavedSearch(e.target.value)}
              placeholder="Filter movies in PLAYBOX Library..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/90 border border-emerald-500/30 focus:border-emerald-400 text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>
        )}
      </div>

      {/* SAVED IN PLAYBOX VIEW */}
      {viewMode === 'saved' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> PLAYBOX Library
              </span>
              <span className="text-xs text-slate-400">
                {filteredSavedMovies.length} featured {filteredSavedMovies.length === 1 ? 'movie' : 'movies'}
              </span>
            </div>
          </div>

          {filteredSavedMovies.length === 0 ? (
            <div className="rounded-3xl bg-[#070d1c]/80 border border-white/10 p-10 text-center space-y-3">
              <Database className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-white">No movies match this filter.</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Switch to Discover to browse thousands of movies and official trailers.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('discovery')}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Browse Discover
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
              {filteredSavedMovies.map((movie) => {
                const isSavedWatchlist = watchlist.includes(movie.id);
                return (
                  <div
                    key={movie.id}
                    onClick={() => onSelectMovie(movie)}
                    className="group rounded-2xl overflow-hidden bg-[#0b1325] border border-emerald-500/30 hover:border-emerald-400 transition-all cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] bg-slate-950 overflow-hidden">
                      <img
                        src={movie.posterUrl || NO_POSTER_PLACEHOLDER}
                        alt={movie.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = NO_POSTER_PLACEHOLDER;
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-transparent to-transparent opacity-90" />
                      <div className="absolute top-2 left-2">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[9px] font-black uppercase inline-flex items-center gap-1 shadow">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Saved
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWatchlist(movie.id);
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-slate-200 border border-white/10 cursor-pointer"
                        title={isSavedWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${isSavedWatchlist ? 'fill-cyan-400 text-cyan-400' : ''}`} />
                      </button>
                      <div className="absolute bottom-2 right-2">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/10 text-[10px] font-bold text-amber-400">
                          <Star className="w-2.5 h-2.5 fill-amber-400" />
                          {Number(movie.rating || 0).toFixed(1)}
                        </span>
                      </div>
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow-xl">
                          <Play className="w-5 h-5 fill-slate-950 ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <h3 className="text-xs font-bold text-white line-clamp-1 group-hover:text-emerald-300">
                          {movie.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                          {movie.description || 'Saved in PLAYBOX catalog.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                        <span className="font-mono">{movie.year || '—'}</span>
                        <span className="text-emerald-400 font-bold uppercase">PLAYBOX</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TMDB DISCOVERY VIEW */}
      {viewMode === 'discovery' && (
        <div className="space-y-5">
          {/* Strip of Saved PLAYBOX movies for quick access */}
          {!submittedQuery && movies.length > 0 && (
            <div className="rounded-3xl bg-[#070f1d]/80 border border-emerald-500/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <h2 className="text-sm font-black text-white">Featured in PLAYBOX</h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {movies.length} titles
                  </span>
                </div>
                {movies.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('saved')}
                    className="text-xs font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    View all →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {movies.slice(0, 6).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMovie(m)}
                    className="group text-left rounded-2xl overflow-hidden bg-slate-950/70 border border-emerald-500/25 hover:border-emerald-400 transition-all cursor-pointer flex items-center gap-2.5 p-2"
                  >
                    <img
                      src={m.posterUrl || NO_POSTER_PLACEHOLDER}
                      alt={m.title}
                      className="w-10 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = NO_POSTER_PLACEHOLDER;
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate group-hover:text-emerald-300">
                        {m.title}
                      </p>
                      <p className="text-[10px] text-emerald-400 font-semibold mt-0.5">Saved · {m.year || '—'}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Status line */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-white">
                {submittedQuery
                  ? `Search Results: "${submittedQuery}"`
                  : FEED_TABS.find((t) => t.id === activeFeed)?.label + ' Movies'}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[10px] font-black uppercase tracking-wider">
                Trailers &amp; Info
              </span>
              {totalResults > 0 && (
                <span className="text-xs text-slate-400 font-mono">
                  {totalResults.toLocaleString()} titles · Page {page}/{totalPages}
                </span>
              )}
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-100">Could not load movies</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadTmdbPage(1, false, activeFeed, submittedQuery)}
                className="px-4 py-2 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-xs font-bold text-white inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl overflow-hidden bg-[#0c1322] border border-white/5 animate-pulse"
                >
                  <div className="aspect-[2/3] bg-slate-900" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 bg-slate-800 rounded w-3/4" />
                    <div className="h-2.5 bg-slate-800/70 rounded w-full" />
                    <div className="h-2.5 bg-slate-800/70 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : tmdbItems.length === 0 && !error ? (
            <div className="rounded-3xl bg-[#070d1c]/80 border border-white/10 p-10 text-center space-y-2">
              <Film className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-white">No movies found.</p>
              <p className="text-xs text-slate-400">
                Try a different search query or switch discovery category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
              {tmdbItems.map((item) => {
                const title = getTmdbTitle(item);
                const year = getTmdbYear(item);
                const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : 'N/A';
                const savedMatch = savedByTmdbId.get(item.id);
                const posterUrl = item.poster_path
                  ? getTmdbPosterUrl(item.poster_path, 'w342')
                  : NO_POSTER_PLACEHOLDER;

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (savedMatch) {
                        onSelectMovie(savedMatch);
                      } else {
                        setSelectedTmdbItem(item);
                      }
                    }}
                    className={`group rounded-2xl overflow-hidden bg-[#0b1325] border transition-all cursor-pointer flex flex-col ${
                      savedMatch
                        ? 'border-emerald-500/40 hover:border-emerald-400'
                        : 'border-slate-800/80 hover:border-cyan-400/70'
                    }`}
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-950">
                      <img
                        src={posterUrl}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = NO_POSTER_PLACEHOLDER;
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-transparent to-transparent opacity-90" />

                      {/* Honest Origin Badge */}
                      <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-1">
                        {savedMatch ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[8px] font-black uppercase tracking-wider shadow inline-flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Featured
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-950/85 border border-sky-400/45 text-sky-300 text-[8px] font-black uppercase tracking-wider backdrop-blur-sm">
                            Trailer
                          </span>
                        )}
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/10 text-[10px] font-bold text-amber-400 backdrop-blur-sm">
                          <Star className="w-2.5 h-2.5 fill-amber-400" />
                          {rating}
                        </span>
                      </div>

                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 flex items-center justify-center shadow-xl">
                          <Play className="w-5 h-5 fill-slate-950 ml-0.5" />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <h3
                          className="text-xs font-bold text-white line-clamp-1 group-hover:text-cyan-300 transition-colors"
                          title={title}
                        >
                          {title}
                        </h3>
                        <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-snug">
                          {item.overview || 'No description available yet.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/5">
                        <span className="font-mono text-slate-400">{year || '—'}</span>
                        <span
                          className={`font-bold uppercase tracking-wider ${
                            savedMatch ? 'text-emerald-400' : 'text-sky-400/90'
                          }`}
                        >
                          {savedMatch ? 'In PLAYBOX' : 'Preview'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!isLoading && page < totalPages && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => loadTmdbPage(page + 1, true, activeFeed, submittedQuery)}
                className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500/25 to-blue-600/25 hover:from-sky-500/35 hover:to-blue-600/35 border border-cyan-400/40 text-xs font-black text-cyan-200 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading Page {page + 1}...
                  </>
                ) : (
                  <>
                    Load More Movies (Page {page + 1} of {totalPages})
                  </>
                )}
              </button>
              <span className="text-[11px] text-slate-500 font-mono">
                Showing {tmdbItems.length} of {totalResults.toLocaleString()} movies
              </span>
            </div>
          )}
        </div>
      )}

      {/* In-Site TMDB Trailer & Details Modal for Discovered (Not-Imported) Movies */}
      <TmdbDetailsModal
        item={selectedTmdbItem}
        isOpen={Boolean(selectedTmdbItem)}
        onClose={() => setSelectedTmdbItem(null)}
        user={user}
        myMovies={[...movies, ...series]}
        onPlayMovie={(mov) => {
          setSelectedTmdbItem(null);
          onSelectMovie(mov);
        }}
        onPlaySeries={(ser) => {
          setSelectedTmdbItem(null);
          onSelectSeries(ser);
        }}
        onSelectAnotherTitle={(next) => setSelectedTmdbItem(next)}
        onToggleWatchlist={onToggleWatchlist}
      />
    </div>
  );
};
