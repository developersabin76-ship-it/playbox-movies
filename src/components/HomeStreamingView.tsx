import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Bookmark,
  Check,
  Star,
  ChevronRight,
  ChevronLeft,
  Tv,
  Film,
  Layers,
  RotateCcw,
  Flame,
  Search,
  PlayCircle,
  Calendar,
  Sparkles,
  Loader2,
  Trophy,
  Radio as RadioIcon,
  Volume2,
  AlertCircle,
  X,
  ArrowRight,
  Newspaper,
  Headphones,
} from 'lucide-react';
import { MovieItem, SeriesItem, TVChannelItem, WatchHistoryEntry, UserProfile } from '../types';
import { searchApiStoreMovies } from '../services/apiStoreSearchService';
import {
  fetchFootballOverview,
  FootballOverviewData,
  FootballMatchItem,
} from '../services/footballService';
import {
  RadioBrowserStation,
  fetchDefaultRadioStations,
} from '../services/radioBrowserService';
import {
  TmdbItem,
  fetchTrendingMovies,
  fetchPopularMovies,
  fetchTopRatedMovies,
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
  fetchPopularTvShows,
  getTmdbPosterUrl,
  getTmdbBackdropUrl,
  getTmdbTitle,
  getTmdbYear,
  NO_POSTER_PLACEHOLDER,
} from '../services/tmdbService';
import { TmdbCategorySection } from './TmdbCategorySection';
import { PersonalizedHomeShelf } from './PersonalizedHomeShelf';
import { PlayBoxLoader } from './PlayBoxLoader';
import { TmdbDetailsModal } from './TmdbDetailsModal';
import { InSiteTrailerModal } from './InSiteTrailerModal';
import { PromoAuthBanner } from './PromoAuthBanner';
import { useRadio } from '../context/RadioContext';

interface HomeStreamingViewProps {
  movies?: MovieItem[];
  series?: SeriesItem[];
  channels?: TVChannelItem[];
  allMovies?: MovieItem[];
  allSeries?: SeriesItem[];
  liveChannels?: TVChannelItem[];
  featuredMovies?: MovieItem[];
  featuredSeries?: SeriesItem[];
  watchHistory?: WatchHistoryEntry[];
  user: UserProfile;
  searchQuery?: string;
  onClearSearch?: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem, seasonNumber?: number, episodeNumber?: number) => void;
  onSelectChannel: (channel: TVChannelItem) => void;
  onOpenMovieDetails?: (item: MovieItem | SeriesItem) => void;
  onOpenSubscribe?: () => void;
  onOpenSearch?: () => void;
  onToggleWatchlist: (id: string) => void;
  onViewAllMovies?: () => void;
  onViewAllSeries?: () => void;
  onViewAllChannels?: () => void;
  onQuickPreview?: (item: MovieItem | SeriesItem) => void;
  onOpenMatches?: (section?: string) => void;
  onOpenMatchId?: (matchId: string) => void;
  onOpenNews?: () => void;
  onOpenRadio?: () => void;
  onOpenRequestModal?: () => void;
  onInitialDataReady?: () => void;
}

const EMPTY_MOVIES: MovieItem[] = [];
const EMPTY_SERIES: SeriesItem[] = [];
const EMPTY_CHANNELS: TVChannelItem[] = [];
const EMPTY_HISTORY: WatchHistoryEntry[] = [];

const SoccerGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <polygon points="12 7.5 16.2 10.6 14.6 15.5 9.4 15.5 7.8 10.6" />
    <line x1="12" y1="2.5" x2="12" y2="7.5" />
    <line x1="21" y1="9" x2="16.2" y2="10.6" />
    <line x1="17.6" y1="19.6" x2="14.6" y2="15.5" />
    <line x1="6.4" y1="19.6" x2="9.4" y2="15.5" />
    <line x1="3" y1="9" x2="7.8" y2="10.6" />
  </svg>
);

const TeamCrest: React.FC<{ src?: string; name: string; size?: 'sm' | 'md' | 'lg' }> = ({
  src,
  name,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'lg' ? 'w-12 h-12 sm:w-14 sm:h-14' : size === 'sm' ? 'w-5 h-5' : 'w-7 h-7';
  const initials = (name || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (!src || failed) {
    return (
      <div
        className={`${dim} rounded-full bg-slate-800/90 border border-white/15 flex items-center justify-center text-[10px] font-bold text-slate-200 shrink-0`}
      >
        {initials}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} object-contain shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]`}
    />
  );
};

function formatKickoffCompact(match: FootballMatchItem): string {
  if (match.utcDate) {
    const dt = new Date(match.utcDate);
    if (!Number.isNaN(dt.getTime())) {
      const now = new Date();
      const sameDay = dt.toDateString() === now.toDateString();
      const timePart = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (sameDay) return `Today · ${timePart}`;
      const dayPart = dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
      return `${dayPart} · ${timePart}`;
    }
  }
  return match.timeLabel || match.time || 'Scheduled';
}

export const HomeStreamingView: React.FC<HomeStreamingViewProps> = ({
  movies: propMovies = EMPTY_MOVIES,
  series: propSeries = EMPTY_SERIES,
  channels: propChannels = EMPTY_CHANNELS,
  allMovies = EMPTY_MOVIES,
  allSeries = EMPTY_SERIES,
  liveChannels = EMPTY_CHANNELS,
  watchHistory = EMPTY_HISTORY,
  user,
  searchQuery = '',
  onClearSearch,
  onSelectMovie,
  onSelectSeries,
  onSelectChannel,
  onOpenSubscribe,
  onToggleWatchlist,
  onViewAllMovies,
  onViewAllSeries,
  onViewAllChannels,
  onOpenMatches,
  onOpenMatchId,
  onOpenNews,
  onOpenRadio,
  onOpenRequestModal,
  onInitialDataReady,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const activeSearchQuery = searchQuery !== '' ? searchQuery : localSearch;
  const clearUnifiedSearch = () => {
    setLocalSearch('');
    onClearSearch?.();
  };

  // Real Football Overview (zero fake/sample matches)
  const [footballData, setFootballData] = useState<FootballOverviewData | null>(null);
  const [isFootballLoading, setIsFootballLoading] = useState(true);
  const [footballError, setFootballError] = useState(false);
  const [infoTab, setInfoTab] = useState<'scores' | 'fixtures' | 'standings' | 'news'>('scores');

  useEffect(() => {
    let mounted = true;
    const loadFootball = async (force = false) => {
      try {
        const data = await fetchFootballOverview(force);
        if (!mounted) return;
        setFootballData(data);
        setFootballError(false);
      } catch {
        if (mounted) setFootballError(true);
      } finally {
        if (mounted) setIsFootballLoading(false);
      }
    };
    loadFootball(false);
    const interval = window.setInterval(() => loadFootball(true), 30000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  // Live TMDB Trending Movies & Series for Hero, Strip & Personalized Shelves
  const [heroTmdbMovies, setHeroTmdbMovies] = useState<TmdbItem[]>([]);
  const [popularTmdbMovies, setPopularTmdbMovies] = useState<TmdbItem[]>([]);
  const [popularTmdbTv, setPopularTmdbTv] = useState<TmdbItem[]>([]);
  const [isTmdbLoading, setIsTmdbLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([fetchTrendingMovies(1), fetchPopularMovies(1), fetchPopularTvShows(1)])
      .then(([trending, popular, tv]) => {
        if (!mounted) return;
        setHeroTmdbMovies(
          (trending.results || []).filter((item) => Boolean(item.backdrop_path || item.poster_path)).slice(0, 6)
        );
        setPopularTmdbMovies(
          (popular.results || []).filter((item) => Boolean(item.poster_path))
        );
        setPopularTmdbTv(
          (tv.results || []).filter((item) => Boolean(item.poster_path))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setIsTmdbLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Hero Carousel Controls
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);

  useEffect(() => {
    if (heroTmdbMovies.length <= 1 || isHeroPaused) return;
    const timer = window.setInterval(() => {
      setActiveHeroIndex((prev) => (prev + 1) % heroTmdbMovies.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroTmdbMovies.length, isHeroPaused]);

  const activeHeroTmdb = heroTmdbMovies[activeHeroIndex % Math.max(heroTmdbMovies.length, 1)] || null;

  // Global Radio Context (single audio stream app-wide + persistent mini-player)
  const {
    activeStation: globalRadioStation,
    isPlaying: isGlobalRadioPlaying,
    streamError: globalRadioError,
    playStation: playGlobalRadioStation,
  } = useRadio();
  const [radioStations, setRadioStations] = useState<RadioBrowserStation[]>([]);
  const [isRadioLoading, setIsRadioLoading] = useState(true);
  const [failedRadioIcons, setFailedRadioIcons] = useState<Record<string, boolean>>({});
  const playingStationId = isGlobalRadioPlaying ? globalRadioStation?.stationuuid || null : null;
  const radioError = globalRadioError;

  useEffect(() => {
    const controller = new AbortController();
    fetchDefaultRadioStations(controller.signal)
      .then((stations) => {
        setRadioStations(stations);
        setIsRadioLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setIsRadioLoading(false);
      });
    return () => controller.abort();
  }, []);

  // Notify parent startup overlay once ALL initial home feeds have resolved (real content ready)
  useEffect(() => {
    if (!isFootballLoading && !isTmdbLoading && !isRadioLoading) {
      onInitialDataReady?.();
    }
  }, [isFootballLoading, isTmdbLoading, isRadioLoading, onInitialDataReady]);

  const handleToggleStation = (station: RadioBrowserStation, e: React.MouseEvent) => {
    e.stopPropagation();
    playGlobalRadioStation(station);
  };

  // Library Movies, Series & Channels
  const movies = useMemo(() => {
    const list = allMovies.length > 0 ? allMovies : propMovies;
    return [...list].sort((a, b) => (b.year || 0) - (a.year || 0));
  }, [allMovies, propMovies]);

  const series = useMemo(() => {
    const list = allSeries.length > 0 ? allSeries : propSeries;
    return [...list].sort((a, b) => (b.year || 0) - (a.year || 0));
  }, [allSeries, propSeries]);

  const channels = useMemo(
    () => (liveChannels.length > 0 ? liveChannels : propChannels),
    [liveChannels, propChannels]
  );

  const [failedChannelLogos, setFailedChannelLogos] = useState<Record<string, boolean>>({});

  // Trailer & Details Modal State
  const [selectedTmdbItem, setSelectedTmdbItem] = useState<TmdbItem | null>(null);
  const [trailerModalItem, setTrailerModalItem] = useState<TmdbItem | null>(null);

  // Unified Header Search
  const [apiSearchedMovies, setApiSearchedMovies] = useState<MovieItem[]>([]);
  const [isSearchingApiStore, setIsSearchingApiStore] = useState(false);

  useEffect(() => {
    const q = activeSearchQuery.trim();
    if (q.length < 2) {
      setApiSearchedMovies((prev) => (prev.length === 0 ? prev : []));
      setIsSearchingApiStore(false);
      return;
    }
    let mounted = true;
    setIsSearchingApiStore(true);
    const t = window.setTimeout(async () => {
      try {
        const res = await searchApiStoreMovies(q, movies);
        if (mounted) {
          setApiSearchedMovies(res.movies);
          setIsSearchingApiStore(false);
        }
      } catch {
        if (mounted) setIsSearchingApiStore(false);
      }
    }, 260);
    return () => {
      mounted = false;
      window.clearTimeout(t);
    };
  }, [activeSearchQuery, movies]);

  const searchedMovies = useMemo(() => {
    const q = activeSearchQuery.toLowerCase().trim();
    if (!q) return [];
    if (q.length >= 2 && apiSearchedMovies.length > 0) return apiSearchedMovies;
    return movies.filter((m) => {
      const titleMatch = m.title.toLowerCase().includes(q) || (m.originalTitle || '').toLowerCase().includes(q);
      const directorMatch = (m.director || '').toLowerCase().includes(q);
      const genreMatch = (m.genres || []).some((g) => g.toLowerCase().includes(q));
      return titleMatch || directorMatch || genreMatch || String(m.year || '').includes(q);
    });
  }, [movies, activeSearchQuery, apiSearchedMovies]);

  const allLoadedMatches = useMemo(() => {
    if (!footballData) return [];
    return [...footballData.live, ...footballData.upcoming, ...footballData.results];
  }, [footballData]);

  const searchedFootballMatches = useMemo(() => {
    const q = activeSearchQuery.toLowerCase().trim();
    if (!q) return [];
    const sportsKw = ['football', 'soccer', 'match', 'live', 'league', 'premier', 'champions', 'imikino'].some((k) =>
      q.includes(k)
    );
    return allLoadedMatches.filter((m) => {
      if (sportsKw) return true;
      return (
        m.home.name.toLowerCase().includes(q) ||
        m.away.name.toLowerCase().includes(q) ||
        m.leagueName.toLowerCase().includes(q)
      );
    });
  }, [activeSearchQuery, allLoadedMatches]);

  // Derived real football spotlight & mini-lists
  const spotlightMatch = useMemo(() => {
    if (!footballData) return null;
    return footballData.live[0] || footballData.upcoming[0] || footballData.results[0] || null;
  }, [footballData]);

  const miniUpcoming = useMemo(() => {
    if (!footballData) return [];
    const skipId = spotlightMatch?.id;
    return footballData.upcoming.filter((m) => m.id !== skipId).slice(0, 2);
  }, [footballData, spotlightMatch]);

  // 6 TMDB Movie posters for Movies & Trailers row (no overlap bias, real posters only)
  const posterStripMovies = useMemo(() => {
    const pool = [...popularTmdbMovies, ...heroTmdbMovies];
    const seen = new Set<number>();
    const out: TmdbItem[] = [];
    for (const item of pool) {
      if (!item.poster_path || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
      if (out.length === 6) break;
    }
    return out;
  }, [popularTmdbMovies, heroTmdbMovies]);

  const tvGridChannels = useMemo(() => channels.slice(0, 6), [channels]);
  const radioStripStations = useMemo(() => radioStations.slice(0, 5), [radioStations]);

  const openMatchCentre = (match: FootballMatchItem) => {
    if (onOpenMatchId) {
      onOpenMatchId(match.id);
    } else if (onOpenMatches) {
      onOpenMatches('home');
    }
  };

  return (
    <div className="max-w-[1480px] mx-auto px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 pb-10 sm:pb-20 space-y-5 sm:space-y-6 select-none">

      {/* =================================================================
          UNIFIED SEARCH RESULTS PANEL
          ================================================================= */}
      {activeSearchQuery.trim() && (
        <section className="space-y-5 p-5 rounded-3xl ag-glass-blue">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <Search className="w-5 h-5 text-sky-400" />
              <div>
                <h2 className="text-base font-bold text-white">
                  Results for <span className="text-sky-300">"{activeSearchQuery}"</span>
                </h2>
                <p className="text-xs text-slate-400">
                  {searchedMovies.length} library movies · {searchedFootballMatches.length} matches
                </p>
              </div>
            </div>
            <button
              onClick={clearUnifiedSearch}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          {isSearchingApiStore && (
            <div className="flex items-center gap-2 text-xs text-sky-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching movies & live matches...</span>
            </div>
          )}

          {searchedFootballMatches.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {searchedFootballMatches.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  onClick={() => openMatchCentre(m)}
                  className="p-3.5 rounded-2xl bg-slate-950/70 border border-emerald-400/25 hover:border-emerald-400/60 cursor-pointer transition-colors flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-emerald-300 truncate">{m.leagueName}</p>
                    <p className="text-sm font-semibold text-white truncate mt-0.5">
                      {m.home.name} vs {m.away.name}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 tabular-nums ${
                      m.status === 'LIVE'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {m.status === 'LIVE' ? `${m.home.score ?? 0}-${m.away.score ?? 0}` : formatKickoffCompact(m)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {searchedMovies.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
              {searchedMovies.slice(0, 12).map((mov) => (
                <button
                  key={mov.id}
                  onClick={() => onSelectMovie(mov)}
                  className="group rounded-2xl overflow-hidden bg-slate-950/70 border border-white/10 hover:border-sky-400/55 cursor-pointer transition-all text-left"
                >
                  <div className="relative aspect-[2/3] bg-slate-950 overflow-hidden">
                    <img
                      src={mov.posterUrl}
                      alt={mov.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-2.5">
                    <h3 className="text-xs font-semibold text-white truncate">{mov.title}</h3>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {mov.year || 2026} · {mov.director || 'HD'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            !isSearchingApiStore &&
            searchedFootballMatches.length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">
                No movies or live matches matched "{activeSearchQuery}".
              </p>
            )
          )}
        </section>
      )}

      {/* =================================================================
          MAIN NEON DASHBOARD GRID (MATCHING REFERENCE ARCHITECTURE)
          ================================================================= */}
      {!activeSearchQuery.trim() && (
        <div className="space-y-5">
          {/* TOP ROW: 8-Col Featured TMDB Hero + 4-Col Live Football Spotlight */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT 8 COLS: TMDB WIDESCREEN HERO */}
            <div
              onMouseEnter={() => setIsHeroPaused(true)}
              onMouseLeave={() => setIsHeroPaused(false)}
              className="lg:col-span-8 relative min-h-[272px] sm:min-h-[370px] rounded-2xl sm:rounded-3xl overflow-hidden ag-glass-blue group"
            >
              {activeHeroTmdb ? (
                <>
                  <img
                    src={getTmdbBackdropUrl(
                      activeHeroTmdb.backdrop_path || activeHeroTmdb.poster_path,
                      'w780'
                    )}
                    alt={getTmdbTitle(activeHeroTmdb)}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getTmdbPosterUrl(activeHeroTmdb.poster_path, 'w500');
                    }}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  {/* Midnight navy editorial scrim */}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#050a18]/96 via-[#070e22]/75 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050a18]/92 via-transparent to-transparent" />

                  <div className="relative z-10 h-full p-4 sm:p-8 flex flex-col justify-end max-w-xl">
                    <div className="mb-2 sm:mb-3 inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-full bg-gradient-to-r from-violet-600/85 to-fuchsia-600/75 border border-violet-300/40 text-[11px] sm:text-xs font-bold text-white shadow-[0_0_20px_rgba(139,92,246,0.45)]">
                      <Flame className="w-3.5 h-3.5 text-amber-300" />
                      Trending Now
                    </div>

                    <h1 className="text-2xl sm:text-5xl font-black tracking-tight text-white leading-[1.08] drop-shadow-lg line-clamp-2">
                      {getTmdbTitle(activeHeroTmdb)}
                    </h1>

                    <p className="text-xs sm:text-sm font-semibold text-sky-200 mt-1.5 sm:mt-2 flex items-center gap-2 flex-wrap">
                      <span>{getTmdbYear(activeHeroTmdb)}</span>
                      {activeHeroTmdb.vote_average ? (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Star className="w-3.5 h-3.5 fill-amber-300" />
                          {activeHeroTmdb.vote_average.toFixed(1)}
                        </span>
                      ) : null}
                      <span className="text-slate-400">· Official Trailer</span>
                    </p>

                    {activeHeroTmdb.overview && (
                      <p className="hidden sm:block text-xs sm:text-sm text-slate-200/90 mt-2.5 line-clamp-2 leading-relaxed">
                        {activeHeroTmdb.overview}
                      </p>
                    )}

                    <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => setTrailerModalItem(activeHeroTmdb)}
                        className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-full bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_26px_rgba(56,189,248,0.5)] transition-transform hover:scale-[1.02] active:scale-95 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        Watch Trailer
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTmdbItem(activeHeroTmdb)}
                        className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-full bg-slate-950/65 hover:bg-slate-900/90 backdrop-blur-md border border-white/25 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        More Details
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Pagination dots centered bottom */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center gap-1.5">
                    {heroTmdbMovies.map((item, idx) => (
                      <button
                        key={item.id}
                        onClick={() => setActiveHeroIndex(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === activeHeroIndex
                            ? 'w-6 bg-sky-400 shadow-[0_0_10px_#38bdf8]'
                            : 'w-1.5 bg-white/35 hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Prev / Next arrows bottom right */}
                  <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2">
                    <button
                      onClick={() =>
                        setActiveHeroIndex((p) => (p - 1 + heroTmdbMovies.length) % heroTmdbMovies.length)
                      }
                      aria-label="Previous featured movie"
                      className="w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setActiveHeroIndex((p) => (p + 1) % heroTmdbMovies.length)}
                      aria-label="Next featured movie"
                      className="w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300">
                  {isTmdbLoading ? (
                    <PlayBoxLoader label="Loading trending movies..." />
                  ) : (
                    <>
                      <Film className="w-8 h-8 text-slate-500" />
                      <span className="text-xs">Featured movies temporarily unavailable</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT 4 COLS: LIVE FOOTBALL SPOTLIGHT CARD */}
            <div className="lg:col-span-4 rounded-3xl ag-glass-emerald p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SoccerGlyph className="w-5 h-5 text-emerald-300" />
                  <h2 className="text-base sm:text-lg font-bold text-white">Live Football</h2>
                </div>
                <button
                  onClick={() => onOpenMatches?.('home')}
                  className="px-3 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-semibold text-emerald-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  See All <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {isFootballLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8">
                  <PlayBoxLoader label="Loading live matches..." />
                </div>
              ) : spotlightMatch ? (
                <button
                  onClick={() => openMatchCentre(spotlightMatch)}
                  className="rounded-2xl bg-[#04111d]/80 hover:bg-[#061829]/90 border border-emerald-400/25 hover:border-emerald-400/60 p-4 text-left transition-all cursor-pointer space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {spotlightMatch.status === 'LIVE' ? (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-bold tracking-wide inline-flex items-center gap-1 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          LIVE
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 text-[10px] font-bold uppercase shrink-0">
                          {spotlightMatch.status === 'UPCOMING' ? 'Next Match' : 'Final'}
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-300 truncate">
                        {spotlightMatch.leagueName}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold tabular-nums shrink-0">
                      {spotlightMatch.status === 'LIVE'
                        ? spotlightMatch.minute || 'Live'
                        : spotlightMatch.status === 'FINISHED'
                        ? 'FT'
                        : formatKickoffCompact(spotlightMatch).split(' · ')[1] || 'TBD'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2 py-1">
                    <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                      <TeamCrest src={spotlightMatch.home.logo} name={spotlightMatch.home.name} size="lg" />
                      <span className="text-xs font-bold text-white leading-tight line-clamp-2">
                        {spotlightMatch.home.shortName || spotlightMatch.home.name}
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center text-center">
                      {spotlightMatch.home.score !== undefined &&
                      spotlightMatch.away.score !== undefined ? (
                        <span className="text-2xl sm:text-3xl font-black text-white tabular-nums tracking-tight">
                          {spotlightMatch.home.score} - {spotlightMatch.away.score}
                        </span>
                      ) : (
                        <span className="text-sm font-bold text-emerald-300 tabular-nums">
                          {formatKickoffCompact(spotlightMatch)}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 mt-1">Match Centre →</span>
                    </div>

                    <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                      <TeamCrest src={spotlightMatch.away.logo} name={spotlightMatch.away.name} size="lg" />
                      <span className="text-xs font-bold text-white leading-tight line-clamp-2">
                        {spotlightMatch.away.shortName || spotlightMatch.away.name}
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-5 text-center space-y-1.5">
                  <SoccerGlyph className="w-7 h-7 text-slate-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-200">
                    {footballError ? 'Football data temporarily unavailable' : 'No live matches right now'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Open the Football Portal for leagues, tables & highlights.
                  </p>
                </div>
              )}

              {/* Upcoming mini list */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Upcoming Matches</span>
                </div>
                {miniUpcoming.length > 0 ? (
                  <div className="space-y-1.5">
                    {miniUpcoming.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => openMatchCentre(m)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950/55 hover:bg-slate-900/80 border border-white/10 hover:border-emerald-400/40 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest src={m.home.logo} name={m.home.name} size="sm" />
                          <span className="text-xs font-medium text-white truncate">
                            {m.home.shortName || m.home.name}
                          </span>
                          <span className="text-[10px] text-slate-500 font-semibold">vs</span>
                          <span className="text-xs font-medium text-white truncate">
                            {m.away.shortName || m.away.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-emerald-200/90 tabular-nums shrink-0">
                          {formatKickoffCompact(m)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 px-1">
                    Check the Football Portal for full upcoming fixtures.
                  </p>
                )}
              </div>
            </div>
          </div>

          <PromoAuthBanner variant="home" />

          {/* MIDDLE ROW: 8-Col Movies & Trailers (6 TMDB posters) + 4-Col TV Channels (3×2 grid) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT 8 COLS: MOVIES & TRAILERS */}
            <section className="lg:col-span-8 rounded-3xl ag-glass-blue p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-600/30 border border-violet-400/45 flex items-center justify-center">
                    <Film className="w-4 h-4 text-violet-300" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                      Movies &amp; Trailers
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Real TMDB films with in-site HD trailers
                    </p>
                  </div>
                </div>
                {onViewAllMovies && (
                  <button
                    onClick={onViewAllMovies}
                    className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    See All Movies <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible sm:pb-0">
                {posterStripMovies.length > 0
                  ? posterStripMovies.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedTmdbItem(item)}
                        className="group relative aspect-[2/3] w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl overflow-hidden bg-slate-950 border border-white/10 hover:border-sky-400/65 cursor-pointer transition-all hover:-translate-y-0.5 shadow-lg"
                      >
                        <img
                          src={getTmdbPosterUrl(item.poster_path, 'w342')}
                          alt={getTmdbTitle(item)}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = NO_POSTER_PLACEHOLDER;
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050a18] via-[#050a18]/20 to-transparent" />
                        <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-1.5">
                          <h3 className="text-[11px] font-bold text-white leading-tight line-clamp-2 drop-shadow">
                            {getTmdbTitle(item)}
                          </h3>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTrailerModalItem(item);
                            }}
                            title={`Play ${getTmdbTitle(item)} trailer`}
                            aria-label={`Play ${getTmdbTitle(item)} trailer`}
                            className="w-9 h-9 sm:w-7 sm:h-7 rounded-full bg-slate-950/85 hover:bg-sky-500 border border-white/30 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 sm:w-3 sm:h-3 fill-white ml-0.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  : Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="aspect-[2/3] w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl bg-slate-900/70 border border-white/5 animate-pulse"
                      />
                    ))}
              </div>
            </section>

            {/* RIGHT 4 COLS: TELEVISION CHANNELS (3×2 GRID) */}
            <section className="lg:col-span-4 rounded-3xl ag-glass-purple p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-violet-600/30 border border-violet-400/45 flex items-center justify-center">
                    <Tv className="w-4 h-4 text-violet-300" />
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-white">Television Channels</h2>
                </div>
                {onViewAllChannels && (
                  <button
                    onClick={onViewAllChannels}
                    className="px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    See All <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 flex-1">
                {tvGridChannels.length > 0 ? (
                  tvGridChannels.map((ch) => {
                    const logo = ch.logo || ch.logoUrl;
                    const broken = failedChannelLogos[ch.id];
                    return (
                      <button
                        key={ch.id}
                        onClick={() => onSelectChannel(ch)}
                        className="p-2.5 rounded-2xl bg-slate-950/75 hover:bg-slate-900 border border-white/10 hover:border-violet-400/55 flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center p-1 overflow-hidden">
                          {logo && !broken ? (
                            <img
                              src={logo}
                              alt={ch.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedChannelLogos((prev) => ({ ...prev, [ch.id]: true }))
                              }
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Tv className="w-4 h-4 text-violet-300" />
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-white leading-tight line-clamp-1">
                          {ch.name}
                        </span>
                        <span className="text-[10px] font-medium text-emerald-300 inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          Live
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="col-span-3 flex items-center justify-center text-xs text-slate-400 py-8">
                    No TV channels configured yet.
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* BOTTOM ROW: 8-Col Radio Stations (5 live stations) + 4-Col Football Info Tabs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT 8 COLS: RADIO STATIONS */}
            <section className="lg:col-span-8 rounded-3xl ag-glass-blue p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-600/30 border border-violet-400/45 flex items-center justify-center">
                    <Headphones className="w-4 h-4 text-violet-300" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                      Radio Stations
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Live global &amp; Rwanda streams via Radio Browser
                    </p>
                  </div>
                </div>
                {onOpenRadio && (
                  <button
                    onClick={onOpenRadio}
                    className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Open Tuner <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {radioError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{radioError}</span>
                </div>
              )}

              <div className="flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:overflow-visible sm:pb-0">
                {isRadioLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-28 w-[42vw] min-w-[144px] shrink-0 sm:w-auto sm:min-w-0 rounded-2xl bg-slate-900/70 border border-white/5 animate-pulse"
                    />
                  ))
                ) : radioStripStations.length > 0 ? (
                  radioStripStations.map((station) => {
                    const isPlaying = playingStationId === station.stationuuid;
                    const broken = failedRadioIcons[station.stationuuid];
                    return (
                      <div
                        key={station.stationuuid}
                        onClick={onOpenRadio}
                        className={`w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none p-3 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                          isPlaying
                            ? 'bg-violet-950/60 border-sky-400/70 shadow-[0_0_20px_rgba(56,189,248,0.28)]'
                            : 'bg-slate-950/70 border-white/10 hover:border-sky-400/45'
                        }`}
                      >
                        <div className="w-full h-12 rounded-xl bg-white border border-white/20 flex items-center justify-center overflow-hidden p-1.5 shadow-inner">
                          {station.favicon && !broken ? (
                            <img
                              src={station.favicon}
                              alt={station.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedRadioIcons((prev) => ({
                                  ...prev,
                                  [station.stationuuid]: true,
                                }))
                              }
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <RadioIcon className="w-6 h-6 text-sky-400" />
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{station.name}</p>
                            <p className="text-[10px] text-emerald-300 flex items-center gap-1 truncate mt-0.5">
                              {isPlaying ? (
                                <>
                                  <Volume2 className="w-3 h-3 text-sky-300 shrink-0" />
                                  <span className="text-sky-200">Playing</span>
                                </>
                              ) : (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                  <span>{station.country || 'Live'}</span>
                                </>
                              )}
                            </p>
                          </div>

                          <button
                            onClick={(e) => handleToggleStation(station, e)}
                            aria-label={isPlaying ? `Pause ${station.name}` : `Play ${station.name}`}
                            className={`w-10 h-10 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isPlaying
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : 'bg-slate-900 hover:bg-sky-500/20 border-white/25 text-white'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 sm:w-3.5 sm:h-3.5 fill-current ml-0.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="col-span-5 text-center text-xs text-slate-400 py-8">
                    Live radio directory temporarily unavailable.
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT 4 COLS: FOOTBALL INFO (SCORES / FIXTURES / STANDINGS / NEWS) */}
            <section className="lg:col-span-4 rounded-3xl ag-glass-blue p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <h2 className="text-base sm:text-lg font-bold text-white">Football Info</h2>
                </div>
                <button
                  onClick={() => onOpenMatches?.(infoTab === 'news' ? 'news' : infoTab === 'standings' ? 'standings' : infoTab === 'fixtures' ? 'upcoming' : 'results')}
                  className="text-xs font-semibold text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  Open <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-white/10">
                {(
                  [
                    ['scores', 'Scores'],
                    ['fixtures', 'Fixtures'],
                    ['standings', 'Standings'],
                    ['news', 'News'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setInfoTab(id)}
                    className={`min-h-[38px] px-3 sm:px-1.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex-1 sm:flex-initial ${
                      infoTab === id
                        ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-[120px] flex flex-col justify-center">
                {infoTab === 'scores' && (
                  <div className="space-y-1.5">
                    {(footballData?.results || []).slice(0, 3).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => openMatchCentre(m)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950/55 hover:bg-slate-900 border border-white/5 hover:border-sky-400/35 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TeamCrest src={m.home.logo} name={m.home.name} size="sm" />
                          <span className="text-[11px] font-semibold text-white truncate">
                            {m.home.shortName || m.home.name}
                          </span>
                        </div>
                        <span className="text-xs font-black text-white tabular-nums px-1.5">
                          {m.home.score ?? '-'} - {m.away.score ?? '-'}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-200 truncate text-right">
                          {m.away.shortName || m.away.name}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 shrink-0">FT</span>
                      </button>
                    ))}
                    {!isFootballLoading && (footballData?.results?.length ?? 0) === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">
                        No recent final scores available right now.
                      </p>
                    )}
                  </div>
                )}

                {infoTab === 'fixtures' && (
                  <div className="space-y-1.5">
                    {(footballData?.upcoming || []).slice(0, 3).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => openMatchCentre(m)}
                        className="w-full px-2.5 py-2 rounded-xl bg-slate-950/55 hover:bg-slate-900 border border-white/5 hover:border-emerald-400/35 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TeamCrest src={m.home.logo} name={m.home.name} size="sm" />
                          <span className="text-[11px] font-semibold text-white truncate">
                            {m.home.shortName || m.home.name} vs {m.away.shortName || m.away.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-emerald-300 tabular-nums shrink-0">
                          {formatKickoffCompact(m)}
                        </span>
                      </button>
                    ))}
                    {!isFootballLoading && (footballData?.upcoming?.length ?? 0) === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">
                        No upcoming fixtures returned yet.
                      </p>
                    )}
                  </div>
                )}

                {infoTab === 'standings' && (
                  <div className="space-y-1.5">
                    {(footballData?.standings?.rows || []).slice(0, 3).map((row) => (
                      <div
                        key={row.teamId ?? row.name}
                        className="px-2.5 py-2 rounded-xl bg-slate-950/55 border border-white/5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-bold text-slate-400 w-4 tabular-nums">
                            {row.position ?? row.rank}
                          </span>
                          <TeamCrest src={row.logo} name={row.name} size="sm" />
                          <span className="text-xs font-semibold text-white truncate">
                            {row.shortName || row.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] tabular-nums shrink-0">
                          <span className="text-slate-400">{row.played}P</span>
                          <span className="font-black text-sky-300 w-7 text-right">
                            {row.points ?? row.pts}
                          </span>
                        </div>
                      </div>
                    ))}
                    {!isFootballLoading && (footballData?.standings?.rows?.length ?? 0) === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Standings temporarily unavailable.
                      </p>
                    )}
                  </div>
                )}

                {infoTab === 'news' && (
                  <div className="space-y-2">
                    {footballData?.news?.configured && footballData.news.articles.length > 0 ? (
                      footballData.news.articles.slice(0, 2).map((article) => (
                        <a
                          key={article.id}
                          href={article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block p-2.5 rounded-xl bg-slate-950/60 border border-white/10 hover:border-sky-400/45 transition-colors"
                        >
                          <p className="text-xs font-semibold text-white line-clamp-2">
                            {article.title}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1">{article.source}</p>
                        </a>
                      ))
                    ) : (
                      <button
                        onClick={() => onOpenNews?.()}
                        className="w-full p-4 rounded-xl bg-slate-950/55 border border-white/10 hover:border-violet-400/45 text-center space-y-1.5 cursor-pointer"
                      >
                        <Newspaper className="w-5 h-5 text-violet-300 mx-auto" />
                        <p className="text-xs font-semibold text-slate-200">
                          Written news feed not configured
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Football news is temporarily unavailable. Check back soon.
                        </p>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =================================================================
          BELOW THE FOLD: CONTINUE WATCHING, LIBRARY & TMDB DISCOVERY
          ================================================================= */}
      {!activeSearchQuery.trim() && (
        <div className="space-y-10 pt-3">
          <PersonalizedHomeShelf
            tmdbMovies={[...heroTmdbMovies, ...popularTmdbMovies]}
            tmdbSeries={popularTmdbTv}
            channels={channels}
            radioStations={radioStations}
            footballData={footballData}
            onSelectTmdbItem={(item) => setSelectedTmdbItem(item)}
            onPlayTrailer={(item) => setTrailerModalItem(item)}
            onSelectChannel={(ch) => onSelectChannel(ch)}
            onOpenRadio={() => onOpenRadio?.()}
            onOpenMatchId={onOpenMatchId}
            onOpenMatches={() => onOpenMatches?.('home')}
          />

          {watchHistory.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-sky-400" /> Continue Watching
                </h2>
                <span className="text-xs text-slate-400">{watchHistory.length} saved</span>
              </div>
              <div
                className={`flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:gap-4 sm:overflow-visible sm:pb-0 ${
                  watchHistory.slice(0, 4).length === 1
                    ? 'sm:grid-cols-1'
                    : watchHistory.slice(0, 4).length === 2
                    ? 'sm:grid-cols-2'
                    : watchHistory.slice(0, 4).length === 3
                    ? 'sm:grid-cols-3'
                    : 'sm:grid-cols-4'
                }`}
              >
                {watchHistory.slice(0, 4).map((item) => (
                  <div
                    key={item.contentId}
                    onClick={() => {
                      if (item.seriesId) {
                        const ser = series.find((s) => s.id === item.seriesId);
                        if (ser) onSelectSeries(ser, item.seasonNumber || 1, item.episodeNumber || 1);
                      } else {
                        const mov = movies.find((m) => m.id === item.contentId);
                        if (mov) onSelectMovie(mov);
                      }
                    }}
                    className="w-[68vw] min-w-[220px] max-w-[280px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl overflow-hidden ag-glass hover:border-sky-400/50 transition-all cursor-pointer group"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                        <div
                          className="h-full bg-sky-400"
                          style={{ width: `${item.progressPercent || 35}%` }}
                        />
                      </div>
                    </div>
                    <div className="p-3">
                      <h3 className="text-xs font-semibold text-white truncate">{item.title}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {item.progressPercent}% watched
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {movies.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Film className="w-4 h-4 text-sky-400" /> Agasobanuye Library
                </h2>
                {onViewAllMovies && (
                  <button
                    onClick={onViewAllMovies}
                    className="text-xs font-medium text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    View all ({movies.length}) <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div
                className={`flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:gap-4 sm:overflow-visible sm:pb-0 ${
                  Math.min(movies.length, 6) <= 2
                    ? 'sm:grid-cols-2'
                    : Math.min(movies.length, 6) === 3
                    ? 'sm:grid-cols-3'
                    : Math.min(movies.length, 6) === 4
                    ? 'sm:grid-cols-2 md:grid-cols-4'
                    : Math.min(movies.length, 6) === 5
                    ? 'sm:grid-cols-3 lg:grid-cols-5'
                    : 'sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
                }`}
              >
                {movies.slice(0, 6).map((m) => {
                  const isSaved = user.watchlist?.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      onClick={() => onSelectMovie(m)}
                      className="w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none group rounded-2xl overflow-hidden ag-glass hover:border-sky-400/50 cursor-pointer transition-all flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-950">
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
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(m.id);
                          }}
                          className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                            isSaved
                              ? 'bg-sky-500 text-slate-950 border-sky-400'
                              : 'bg-black/55 text-white border-white/15 hover:bg-black/80'
                          }`}
                          title="Watchlist"
                        >
                          {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <div className="p-3">
                        <h3 className="text-xs font-semibold text-white truncate">{m.title}</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {m.year || 2026} · {m.director || 'HD'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {series.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-violet-400" /> Series &amp; Seasons
                </h2>
                {onViewAllSeries && (
                  <button
                    onClick={onViewAllSeries}
                    className="text-xs font-medium text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    View all ({series.length}) <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div
                className={`flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:gap-4 sm:overflow-visible sm:pb-0 ${
                  Math.min(series.length, 6) <= 2
                    ? 'sm:grid-cols-2'
                    : Math.min(series.length, 6) === 3
                    ? 'sm:grid-cols-3'
                    : Math.min(series.length, 6) === 4
                    ? 'sm:grid-cols-2 md:grid-cols-4'
                    : Math.min(series.length, 6) === 5
                    ? 'sm:grid-cols-3 lg:grid-cols-5'
                    : 'sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
                }`}
              >
                {series.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectSeries(s, 1, 1)}
                    className="w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none group rounded-2xl overflow-hidden ag-glass hover:border-violet-400/50 cursor-pointer transition-all"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-950">
                      <img
                        src={s.posterUrl || NO_POSTER_PLACEHOLDER}
                        alt={s.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = NO_POSTER_PLACEHOLDER;
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-3">
                      <h3 className="text-xs font-semibold text-white truncate">{s.title}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {s.seasons?.length || 1} Seasons · {s.year || 2026}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* TMDB Live Catalog Carousels */}
          <div className="space-y-10">
            <TmdbCategorySection
              title="Popular Movies"
              subtitle="Most watched worldwide releases"
              icon={Sparkles}
              fetchFunction={fetchPopularMovies}
              defaultType="movie"
              onSelectTitle={(item) => setSelectedTmdbItem(item)}
              myMovies={movies}
            />
            <TmdbCategorySection
              title="Top Rated Movies"
              subtitle="Highest rated films by audience score"
              icon={Star}
              fetchFunction={fetchTopRatedMovies}
              defaultType="movie"
              onSelectTitle={(item) => setSelectedTmdbItem(item)}
              myMovies={movies}
            />
            <TmdbCategorySection
              title="Now Playing"
              subtitle="In cinemas and streaming premieres"
              icon={PlayCircle}
              fetchFunction={fetchNowPlayingMovies}
              defaultType="movie"
              onSelectTitle={(item) => setSelectedTmdbItem(item)}
              myMovies={movies}
            />
            <TmdbCategorySection
              title="Upcoming Movies"
              subtitle="Arriving soon in theaters"
              icon={Calendar}
              fetchFunction={fetchUpcomingMovies}
              defaultType="movie"
              onSelectTitle={(item) => setSelectedTmdbItem(item)}
              myMovies={movies}
            />
            <TmdbCategorySection
              title="Popular TV Shows"
              subtitle="Top multi-season series"
              icon={Tv}
              fetchFunction={fetchPopularTvShows}
              defaultType="tv"
              onSelectTitle={(item) => setSelectedTmdbItem(item)}
              myMovies={series}
            />
          </div>

          {/* Request & VIP Bar */}
          {(onOpenSubscribe || onOpenRequestModal) && (
            <div className="rounded-3xl ag-glass-purple p-6 sm:p-7 flex flex-col md:flex-row items-center justify-between gap-5">
              <div className="space-y-1 text-center md:text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                  PLAYBOX Free &amp; VIP · MTN MoMo &amp; Airtel Money
                </p>
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  Unlock Full HD Agasobanuye &amp; Offline Downloads
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Stream movies, TV series, live TV, FM radio, and live football scores in one place.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {onOpenRequestModal && (
                  <button
                    onClick={onOpenRequestModal}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Request Movie
                  </button>
                )}
                {onOpenSubscribe && (
                  <button
                    onClick={onOpenSubscribe}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-blue-600 hover:from-violet-400 hover:to-blue-500 text-white font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(124,58,237,0.45)] cursor-pointer"
                  >
                    Get VIP Pass (500 RWF)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* In-Site YouTube Trailer Modal */}
      <InSiteTrailerModal
        isOpen={Boolean(trailerModalItem)}
        onClose={() => setTrailerModalItem(null)}
        title={trailerModalItem ? getTmdbTitle(trailerModalItem) : ''}
        year={trailerModalItem ? getTmdbYear(trailerModalItem) : undefined}
        tmdbId={trailerModalItem?.id}
        mediaType={trailerModalItem?.media_type === 'tv' ? 'tv' : 'movie'}
        posterUrl={
          trailerModalItem
            ? getTmdbBackdropUrl(
                trailerModalItem.backdrop_path || trailerModalItem.poster_path,
                'w780'
              )
            : undefined
        }
        onWatchFullMovie={
          trailerModalItem
            ? () => {
                const target = trailerModalItem;
                setTrailerModalItem(null);
                setSelectedTmdbItem(target);
              }
            : undefined
        }
      />

      {/* TMDB Details Modal */}
      <TmdbDetailsModal
        item={selectedTmdbItem}
        isOpen={Boolean(selectedTmdbItem)}
        onClose={() => setSelectedTmdbItem(null)}
        user={user}
        myMovies={[...movies, ...series]}
        onPlayMovie={onSelectMovie}
        onPlaySeries={(s) => onSelectSeries(s, 1, 1)}
        onSelectAnotherTitle={(newTitle) => setSelectedTmdbItem(newTitle)}
        onToggleWatchlist={onToggleWatchlist}
      />
    </div>
  );
};
