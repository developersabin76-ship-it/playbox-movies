import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Mic2,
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
  X
} from 'lucide-react';
import { MovieItem, SeriesItem, TVChannelItem, WatchHistoryEntry, UserProfile } from '../types';
import { searchApiStoreMovies } from '../services/apiStoreSearchService';
import { SAMPLE_LIVE_MATCHES, LiveMatchItem } from './LiveMatchesPage';
import { fetchLiveFootballMatches } from '../services/footballService';
import {
  RadioBrowserStation,
  fetchDefaultRadioStations
} from '../services/radioBrowserService';
import {
  TmdbItem,
  fetchTrendingMovies,
  fetchPopularMovies,
  fetchTopRatedMovies,
  fetchNowPlayingMovies,
  fetchUpcomingMovies,
  fetchPopularTvShows
} from '../services/tmdbService';
import { TmdbCategorySection } from './TmdbCategorySection';
import { TmdbDetailsModal } from './TmdbDetailsModal';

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
  onOpenMatches?: () => void;
  onOpenRadio?: () => void;
  onOpenRequestModal?: () => void;
}

const BentoChannelThumbnail: React.FC<{
  index: number;
  channelName: string;
}> = ({ index, channelName }) => {
  if (index === 0) {
    return (
      <img
        src="/src/assets/images/tv_news_studio_1797264301714.jpg"
        alt={channelName}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center scale-[1.18] group-hover:scale-[1.24] transition-transform duration-500"
      />
    );
  }
  if (index === 1) {
    return (
      <img
        src="/src/assets/images/tv_wildlife_nature_1797264300510.jpg"
        alt={channelName}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
      />
    );
  }
  if (index === 4) {
    return (
      <img
        src="/src/assets/images/tv_evening_bulletin_1797264300497.jpg"
        alt={channelName}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
      />
    );
  }
  if (index === 2) {
    // Sleek custom Studio Talk-Show visual
    return (
      <svg
        viewBox="0 0 320 180"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        aria-label={channelName}
      >
        <defs>
          <linearGradient id="studioTalkBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6d28d9" />
            <stop offset="50%" stopColor="#db2777" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <radialGradient id="studioSpot" cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="180" fill="url(#studioTalkBg)" />
        <rect width="320" height="180" fill="url(#studioSpot)" />
        <rect x="0" y="138" width="320" height="42" fill="#0f172a" fillOpacity="0.65" />
        {/* Studio Host Silhouette */}
        <circle cx="160" cy="68" r="24" fill="#1e1b4b" fillOpacity="0.88" />
        <path
          d="M114 150 C114 114, 206 114, 206 150 Z"
          fill="#1e1b4b"
          fillOpacity="0.92"
        />
        {/* Studio Screen Accent */}
        <rect x="22" y="28" width="52" height="18" rx="4" fill="#ffffff" fillOpacity="0.18" />
        <text
          x="48"
          y="41"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="10"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
        >
          STUDIO
        </text>
      </svg>
    );
  }
  // Index 3: Sleek custom Cinema & Drama visual
  return (
    <svg
      viewBox="0 0 320 180"
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      aria-label={channelName}
    >
      <defs>
        <linearGradient id="dramaSky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="55%" stopColor="#475569" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#dramaSky)" />
      <circle cx="240" cy="48" r="36" fill="#fbbf24" fillOpacity="0.22" />
      <path d="M0 132 Q95 104 185 128 T320 118 L320 180 L0 180 Z" fill="#0f172a" fillOpacity="0.72" />
      <circle cx="122" cy="82" r="20" fill="#0f172a" fillOpacity="0.88" />
      <path d="M88 158 C88 122, 156 122, 156 158 Z" fill="#0f172a" fillOpacity="0.92" />
      <circle cx="192" cy="92" r="18" fill="#1e293b" fillOpacity="0.85" />
      <path d="M162 158 C162 128, 222 128, 222 158 Z" fill="#1e293b" fillOpacity="0.9" />
    </svg>
  );
};

export const HomeStreamingView: React.FC<HomeStreamingViewProps> = ({
  movies: propMovies = [],
  series: propSeries = [],
  channels: propChannels = [],
  allMovies = [],
  allSeries = [],
  liveChannels = [],
  watchHistory = [],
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
  onOpenRadio,
  onOpenRequestModal
}) => {
  const [localSearch, setLocalSearch] = useState<string>('');
  const activeSearchQuery = searchQuery !== '' ? searchQuery : localSearch;

  const clearUnifiedSearch = () => {
    setLocalSearch('');
    onClearSearch?.();
  };

  // API Store Search State
  const [apiSearchedMovies, setApiSearchedMovies] = useState<MovieItem[]>([]);
  const [isSearchingApiStore, setIsSearchingApiStore] = useState<boolean>(false);

  // Live Football Matches State
  const [apiMatches, setApiMatches] = useState<LiveMatchItem[]>(SAMPLE_LIVE_MATCHES);

  useEffect(() => {
    let isMounted = true;
    fetchLiveFootballMatches()
      .then((res) => {
        if (!isMounted) return;
        if (res.matches && res.matches.length > 0) {
          const mapped: LiveMatchItem[] = res.matches.map((m) => ({
            id: String(m.id),
            tournament: m.leagueName || 'Champions League',
            homeTeam: m.home?.name || 'Home Team',
            awayTeam: m.away?.name || 'Away Team',
            homeLogo: m.home?.logo || '/favicon.svg',
            awayLogo: m.away?.logo || '/favicon.svg',
            homeScore: m.home?.score,
            awayScore: m.away?.score,
            time: m.time || 'Live',
            status: m.status || 'LIVE',
            minute: m.minute,
            streamUrl: m.streamUrl || '',
            commentaryLanguage: m.commentaryLanguage || 'Kinyarwanda & English',
            serverCount: 4
          }));
          setApiMatches(mapped);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  // Live Radio Browser State for the Radios Slides Bento Card
  const [radioStations, setRadioStations] = useState<RadioBrowserStation[]>([]);
  const [radioSlideIdx, setRadioSlideIdx] = useState<number>(0);
  const [isRadioLoading, setIsRadioLoading] = useState<boolean>(true);
  const [isRadioPlaying, setIsRadioPlaying] = useState<boolean>(false);
  const [radioError, setRadioError] = useState<string | null>(null);
  const [radioFaviconFailed, setRadioFaviconFailed] = useState<boolean>(false);
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsRadioLoading(true);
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

  const activeRadioStation = radioStations[radioSlideIdx] || null;

  useEffect(() => {
    setRadioFaviconFailed(false);
    setRadioError(null);
  }, [activeRadioStation?.stationuuid]);

  const handleToggleRadioPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = radioAudioRef.current;
    if (!audio || !activeRadioStation) return;

    if (isRadioPlaying) {
      audio.pause();
      setIsRadioPlaying(false);
      return;
    }

    setRadioError(null);
    audio.src = activeRadioStation.url_resolved;
    audio.load();
    audio
      .play()
      .then(() => {
        setIsRadioPlaying(true);
      })
      .catch(() => {
        setIsRadioPlaying(false);
        setRadioError('Stream offline, try another station');
      });
  };

  const handleStepRadioSlide = (dir: -1 | 1, e: React.MouseEvent) => {
    e.stopPropagation();
    if (radioStations.length === 0) return;
    const nextIdx = (radioSlideIdx + dir + radioStations.length) % radioStations.length;
    setRadioSlideIdx(nextIdx);
    const nextStation = radioStations[nextIdx];
    const audio = radioAudioRef.current;
    if (isRadioPlaying && audio && nextStation) {
      setRadioError(null);
      audio.src = nextStation.url_resolved;
      audio.load();
      audio.play().catch(() => {
        setIsRadioPlaying(false);
        setRadioError('Stream offline, try another station');
      });
    }
  };

  // Consolidate movies & series
  const movies = useMemo(() => {
    const list = allMovies.length > 0 ? allMovies : propMovies;
    return [...list].sort((a, b) => (b.year || 0) - (a.year || 0));
  }, [allMovies, propMovies]);

  const series = useMemo(() => {
    const list = allSeries.length > 0 ? allSeries : propSeries;
    return [...list].sort((a, b) => (b.year || 0) - (a.year || 0));
  }, [allSeries, propSeries]);

  const channels = useMemo(() => {
    return liveChannels.length > 0 ? liveChannels : propChannels;
  }, [liveChannels, propChannels]);

  // Debounced API Store Query for unified search
  useEffect(() => {
    const q = activeSearchQuery.trim();
    if (q.length < 2) {
      setApiSearchedMovies([]);
      setIsSearchingApiStore(false);
      return;
    }

    let isMounted = true;
    setIsSearchingApiStore(true);

    const debounceTimer = setTimeout(async () => {
      try {
        const res = await searchApiStoreMovies(q, movies);
        if (isMounted) {
          setApiSearchedMovies(res.movies);
          setIsSearchingApiStore(false);
        }
      } catch {
        if (isMounted) setIsSearchingApiStore(false);
      }
    }, 260);

    return () => {
      isMounted = false;
      clearTimeout(debounceTimer);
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
      const yearMatch = String(m.year || '').includes(q);
      return titleMatch || directorMatch || genreMatch || yearMatch;
    });
  }, [movies, activeSearchQuery, apiSearchedMovies]);

  const searchedFootballMatches = useMemo(() => {
    const q = activeSearchQuery.toLowerCase().trim();
    if (!q) return [];
    const isSportsKeyword = ['imikino', 'sport', 'sports', 'football', 'match', 'matches', 'league', 'live', 'premier', 'champions'].some((kw) => q.includes(kw));
    return apiMatches.filter((m) => {
      if (isSportsKeyword) return true;
      return (
        m.homeTeam.toLowerCase().includes(q) ||
        m.awayTeam.toLowerCase().includes(q) ||
        m.tournament.toLowerCase().includes(q)
      );
    });
  }, [activeSearchQuery, apiMatches]);

  // Hero Carousel State (6 slides matching the reference indicator bar + 5 dots)
  const featuredPool = useMemo(() => {
    const featM = movies.filter((m) => m.isFeatured);
    const featS = series.filter((s) => s.isFeatured);
    const combined: (MovieItem | SeriesItem)[] = [...featM, ...featS, ...movies, ...series];
    const unique: (MovieItem | SeriesItem)[] = [];
    const seen = new Set<string>();
    for (const item of combined) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        unique.push(item);
      }
      if (unique.length >= 6) break;
    }
    return unique;
  }, [movies, series]);

  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);

  useEffect(() => {
    if (featuredPool.length <= 1 || isHeroPaused) return;
    const interval = setInterval(() => {
      setActiveHeroIndex((prev) => (prev + 1) % Math.max(featuredPool.length, 6));
    }, 5500);
    return () => clearInterval(interval);
  }, [featuredPool.length, isHeroPaused]);

  const heroSlideCount = Math.max(featuredPool.length, 6);
  const activeHeroItem = featuredPool[activeHeroIndex % Math.max(featuredPool.length, 1)] || movies[0] || series[0];

  const handleHeroWatchNow = () => {
    if (!activeHeroItem) return;
    if ('seasons' in activeHeroItem) {
      onSelectSeries(activeHeroItem as SeriesItem, 1, 1);
    } else {
      onSelectMovie(activeHeroItem as MovieItem);
    }
  };

  // Lead Live Match for the Sports Card
  const leadMatch = useMemo(() => {
    return apiMatches.find((m) => m.status === 'LIVE') || apiMatches[0] || SAMPLE_LIVE_MATCHES[0];
  }, [apiMatches]);

  // 5 Live TV slots for Bottom Bento Row
  const bentoTvChannels = useMemo(() => {
    const fallbackNames = ['RBA TV', 'TV1 Rwanda', 'Isango TV', 'KC2 Drama', 'BTN News'];
    return Array.from({ length: 5 }, (_, idx) => {
      const ch = channels[idx];
      if (ch) return ch;
      const fallbackChannel: TVChannelItem = {
        id: `fallback_tv_${idx}`,
        name: fallbackNames[idx],
        logo: '',
        logoUrl: '',
        country: 'Rwanda',
        countryCode: 'RW',
        category: 'Live TV',
        streamUrl: channels[0]?.streamUrl || '',
        streamType: 'hls',
        status: 'ONLINE',
        isLive: true,
        isFeatured: true,
        isActive: true,
        sortOrder: idx + 1,
        access: 'FREE',
        viewerCount: 1200,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      return fallbackChannel;
    });
  }, [channels]);

  const [failedChannelLogos, setFailedChannelLogos] = useState<Record<string, boolean>>({});

  // Below-the-fold category filter & TMDB details modal
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [selectedTmdbItem, setSelectedTmdbItem] = useState<TmdbItem | null>(null);

  const filterPills = [
    { id: 'ALL', label: 'All Releases' },
    { id: 'Junior Giti', label: 'Junior Giti' },
    { id: 'Sankara', label: 'Sankara' },
    { id: 'Rocky Kirabiranya', label: 'Rocky Kirabiranya' },
    { id: 'Gaheza', label: 'Gaheza' },
    { id: 'Action', label: 'Action' },
    { id: 'Drama', label: 'Drama' },
    { id: 'SERIES', label: 'Series' },
  ];

  const filteredMovies = useMemo(() => {
    if (activeFilter === 'ALL') return movies;
    if (activeFilter === 'SERIES') return [];
    return movies.filter((m) => {
      const umusobanuzi = (m.director || '').toLowerCase();
      const genres = (m.genres || []).map((g) => g.toLowerCase());
      const q = activeFilter.toLowerCase();
      return umusobanuzi.includes(q) || genres.some((g) => g.includes(q));
    });
  }, [movies, activeFilter]);

  const filteredSeries = useMemo(() => {
    if (activeFilter === 'ALL' || activeFilter === 'SERIES') return series;
    return series.filter((s) => {
      const umusobanuzi = (s.director || '').toLowerCase();
      const genres = (s.genres || []).map((g) => g.toLowerCase());
      const q = activeFilter.toLowerCase();
      return umusobanuzi.includes(q) || genres.some((g) => g.includes(q));
    });
  }, [series, activeFilter]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 space-y-10 select-none">
      {/* Hidden Live Audio Element for Bento Radio Player */}
      <audio
        ref={radioAudioRef}
        onError={() => {
          setIsRadioPlaying(false);
          setRadioError('Stream offline, try another station');
        }}
      />

      {/* =====================================================================
          UNIFIED SEARCH RESULTS PANEL (SHOWN WHEN USER TYPES IN TOP HEADER BAR)
          ===================================================================== */}
      {activeSearchQuery.trim() && (
        <section className="space-y-5 p-5 rounded-2xl bg-[#121728] border border-white/10 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <Search className="w-5 h-5 text-[#7c94ff]" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  Results for <span className="text-[#7c94ff]">"{activeSearchQuery}"</span>
                </h2>
                <p className="text-xs text-slate-400">
                  {searchedMovies.length} movies · {searchedFootballMatches.length} matches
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
            <div className="flex items-center gap-2 text-xs text-[#7c94ff]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching movies & live matches...</span>
            </div>
          )}

          {searchedFootballMatches.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {searchedFootballMatches.map((m) => (
                <div
                  key={m.id}
                  onClick={onOpenMatches}
                  className="p-3.5 rounded-xl bg-[#0b101e] border border-white/10 hover:border-[#7c94ff]/50 cursor-pointer transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-400 truncate">{m.tournament}</p>
                    <p className="text-sm font-semibold text-white truncate mt-0.5">
                      {m.homeTeam} vs {m.awayTeam}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#ef4444] text-white text-[11px] font-bold shrink-0">
                    {m.status === 'LIVE' ? 'LIVE' : m.time}
                  </span>
                </div>
              ))}
            </div>
          )}

          {searchedMovies.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3.5">
              {searchedMovies.slice(0, 12).map((mov) => (
                <div
                  key={mov.id}
                  onClick={() => onSelectMovie(mov)}
                  className="group rounded-xl overflow-hidden bg-[#0b101e] border border-white/10 hover:border-[#7c94ff]/50 cursor-pointer transition-all"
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
                </div>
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

      {/* =====================================================================
          1. ABOVE-THE-FOLD BENTO DASHBOARD (EXACT REFERENCE STRUCTURE)
          ===================================================================== */}
      {!activeSearchQuery.trim() && (
        <section className="space-y-5" aria-label="Featured Entertainment Bento Grid">
          {/* TOP ROW: 8-Col Hero Carousel + 4-Col Stacked Live Sports & Radios */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT (~8 Cols): Featured 3-Panel Hero Showcase + Pagination Bar */}
            <div className="lg:col-span-8 flex flex-col gap-3.5">
              <div
                onMouseEnter={() => setIsHeroPaused(true)}
                onMouseLeave={() => setIsHeroPaused(false)}
                className="relative flex-1 min-h-[300px] sm:min-h-[380px] lg:min-h-[420px] rounded-2xl sm:rounded-3xl overflow-hidden bg-[#101627] border border-white/10 shadow-2xl group"
              >
                {/* Slide Visual */}
                {activeHeroIndex === 0 ? (
                  <img
                    src="/src/assets/images/hero_showcase_banner_1797264299700.jpg"
                    alt={activeHeroItem?.title || 'Featured Cinema Showcase'}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="absolute inset-0 grid grid-cols-3 gap-1 bg-[#090d18]">
                    {[0, 1, 2].map((offset) => {
                      const slideMovie =
                        featuredPool[(activeHeroIndex + offset) % Math.max(featuredPool.length, 1)] ||
                        activeHeroItem;
                      return (
                        <div key={offset} className="relative h-full overflow-hidden">
                          <img
                            src={slideMovie?.posterUrl || slideMovie?.backdropUrl}
                            alt={slideMovie?.title || 'Featured Movie'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Subtle Bottom Vignette for Clean Button Readability */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#080c17]/90 via-[#080c17]/20 to-transparent pointer-events-none" />

                {/* Slide Title Caption on Slides > 0 */}
                {activeHeroIndex > 0 && activeHeroItem && (
                  <div className="absolute bottom-16 left-5 sm:left-7 right-6 z-10 pointer-events-none">
                    <p className="text-xs font-medium text-slate-300">
                      {activeHeroItem.year || 2026} · {activeHeroItem.director || 'Agasobanuye HD'}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-white truncate drop-shadow">
                      {activeHeroItem.title}
                    </h2>
                  </div>
                )}

                {/* Bottom-Left Frosted Translucent Watch Now CTA */}
                <div className="absolute bottom-5 left-5 sm:bottom-6 sm:left-7 z-20 flex items-center gap-3">
                  <button
                    onClick={handleHeroWatchNow}
                    className="px-6 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-sm font-semibold transition-all hover:scale-[1.02] active:scale-95 cursor-pointer shadow-lg"
                  >
                    Watch Now
                  </button>
                </div>

                {/* Hover Slide Controls */}
                <button
                  onClick={() => setActiveHeroIndex((prev) => (prev === 0 ? heroSlideCount - 1 : prev - 1))}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setActiveHeroIndex((prev) => (prev + 1) % heroSlideCount)}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Centered Pill-Dash + Dot Pagination Below Hero */}
              <div className="flex items-center justify-center gap-2 pt-0.5">
                {Array.from({ length: heroSlideCount }).map((_, idx) => {
                  const isCurrent = idx === activeHeroIndex;
                  return (
                    <button
                      key={idx}
                      onClick={() => setActiveHeroIndex(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        isCurrent ? 'w-7 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* RIGHT (~4 Cols): Stacked Equal-Height Cards */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              {/* CARD 1: Live Matches & Sports News */}
              <div
                onClick={onOpenMatches}
                className="flex-1 rounded-2xl bg-[#121728] border border-white/10 hover:border-[#7c94ff]/45 p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors group shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-white tracking-tight truncate">
                    Live Matches & Sports News
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#ef4444] text-white text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    LIVE
                  </span>
                </div>

                <div className="relative aspect-[16/8.2] rounded-xl overflow-hidden bg-[#0a0f1d] border border-white/5">
                  <img
                    src="/src/assets/images/sports_stadium_live_1797264299336.jpg"
                    alt={`${leadMatch.homeTeam} vs ${leadMatch.awayTeam}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                  {/* Centered Red LIVE Badge */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="px-3.5 py-1 rounded-lg bg-[#ef4444] text-white text-sm font-extrabold tracking-wide shadow-lg flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-white/90 animate-pulse" />
                      LIVE
                    </span>
                  </div>

                  {/* Match Score Overlay */}
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-white/95">
                    <span className="truncate">{leadMatch.tournament}</span>
                    {leadMatch.homeScore !== undefined && leadMatch.awayScore !== undefined ? (
                      <span className="font-mono-code font-bold bg-black/60 px-2 py-0.5 rounded">
                        {leadMatch.homeScore} - {leadMatch.awayScore} {leadMatch.minute || ''}
                      </span>
                    ) : (
                      <span className="bg-black/60 px-2 py-0.5 rounded">{leadMatch.time}</span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    SPORTS NEWS
                  </p>
                  <p className="text-sm font-medium text-slate-100 group-hover:text-white truncate mt-0.5">
                    {leadMatch.homeTeam} vs {leadMatch.awayTeam} — {leadMatch.tournament}
                  </p>
                </div>
              </div>

              {/* CARD 2: Radios slides (Live Radio Browser API) */}
              <div
                onClick={onOpenRadio}
                className="flex-1 rounded-2xl bg-[#121728] border border-white/10 hover:border-[#7c94ff]/45 p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors group shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-white tracking-tight">
                    Radios slides
                  </h2>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={(e) => handleStepRadioSlide(-1, e)}
                      disabled={radioStations.length === 0}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      aria-label="Previous radio station"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleToggleRadioPlay}
                      disabled={!activeRadioStation}
                      className="w-7 h-7 rounded-lg bg-[#7c94ff]/20 hover:bg-[#7c94ff] border border-[#7c94ff]/40 text-[#9cb0ff] hover:text-slate-950 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      aria-label={isRadioPlaying ? 'Pause radio' : 'Play radio'}
                    >
                      {isRadioPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      onClick={(e) => handleStepRadioSlide(1, e)}
                      disabled={radioStations.length === 0}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      aria-label="Next radio station"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="relative aspect-[16/8.2] rounded-xl overflow-hidden bg-[#0a0f1d] border border-white/5">
                  <img
                    src="/src/assets/images/radio_studio_mic_1797264299366.jpg"
                    alt={activeRadioStation?.name || 'Live Radio Stream'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080c17]/90 via-transparent to-transparent" />

                  {/* Station Overlay Bar */}
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#141a2b]/90 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                        {activeRadioStation?.favicon && !radioFaviconFailed ? (
                          <img
                            src={activeRadioStation.favicon}
                            alt={activeRadioStation.name}
                            referrerPolicy="no-referrer"
                            onError={() => setRadioFaviconFailed(true)}
                            className="w-full h-full object-contain p-0.5"
                          />
                        ) : (
                          <RadioIcon className="w-3.5 h-3.5 text-[#7c94ff]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {isRadioLoading
                            ? 'Loading live stations...'
                            : activeRadioStation?.name || 'Live FM Stations'}
                        </p>
                        <p className="text-[10px] text-slate-300 truncate">
                          {activeRadioStation
                            ? `${activeRadioStation.country || 'Global'}${activeRadioStation.tags ? ` · ${activeRadioStation.tags}` : ''}`
                            : 'Radio Browser Live'}
                        </p>
                      </div>
                    </div>

                    {isRadioPlaying && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#7c94ff]/20 border border-[#7c94ff]/40 text-[#a5b4fc] text-[10px] font-semibold shrink-0">
                        <Volume2 className="w-3 h-3" /> Playing
                      </span>
                    )}
                  </div>
                </div>

                {radioError && (
                  <div className="flex items-center gap-1.5 text-[11px] text-rose-400 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{radioError}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: 5 Equal-Width Live TV Channel Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {bentoTvChannels.map((ch, idx) => {
              const logoUrl = ch.logo || ch.logoUrl;
              const logoBroken = failedChannelLogos[ch.id];

              return (
                <button
                  key={ch.id}
                  onClick={() => onSelectChannel(ch)}
                  className="group text-left rounded-2xl overflow-hidden bg-[#121728] border border-white/10 hover:border-[#7c94ff]/50 transition-all hover:-translate-y-0.5 cursor-pointer shadow-lg flex flex-col"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#0a0f1d]">
                    <BentoChannelThumbnail index={idx} channelName={ch.name} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

                    {/* Top-Right Channel Logo Badge */}
                    <div className="absolute top-2.5 right-2.5 w-8 h-6 rounded-md bg-white/95 shadow-md flex items-center justify-center p-1 overflow-hidden">
                      {logoUrl && !logoBroken ? (
                        <img
                          src={logoUrl}
                          alt={ch.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedChannelLogos((prev) => ({ ...prev, [ch.id]: true }))
                          }
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Tv className="w-3.5 h-3.5 text-slate-900" />
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white group-hover:text-[#9cb0ff] transition-colors shrink-0">
                      Live TV
                    </span>
                    <span className="text-xs text-slate-400 truncate">{ch.name}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          2. BELOW THE FOLD: STREAMLINED MOVIES, SERIES & TMDB DISCOVERY
          ===================================================================== */}
      {!activeSearchQuery.trim() && (
        <>
          {/* Clean Filter Tabs */}
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3 pt-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {filterPills.map((pill) => {
                const isActive = activeFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    onClick={() => setActiveFilter(pill.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#7c94ff] text-slate-950'
                        : 'bg-[#121728] text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {onOpenRequestModal && (
              <button
                onClick={onOpenRequestModal}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#7c94ff]" />
                <span>Request Movie</span>
              </button>
            )}
          </div>

          {/* Continue Watching */}
          {watchHistory.length > 0 && activeFilter === 'ALL' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-[#7c94ff]" /> Continue Watching
                </h2>
                <span className="text-xs text-slate-400">{watchHistory.length} saved</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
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
                    className="rounded-2xl overflow-hidden bg-[#121728] border border-white/10 hover:border-[#7c94ff]/50 transition-all cursor-pointer group"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                        <div
                          className="h-full bg-[#7c94ff]"
                          style={{ width: `${item.progressPercent || 35}%` }}
                        />
                      </div>
                    </div>
                    <div className="p-3">
                      <h3 className="text-xs font-semibold text-white truncate">{item.title}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">{item.progressPercent}% watched</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Trending Agasobanuye Movies */}
          {filteredMovies.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#7c94ff]" />
                  {activeFilter === 'ALL' ? 'Featured Movies & Agasobanuye' : `${activeFilter} Movies`}
                </h2>
                {onViewAllMovies && (
                  <button
                    onClick={onViewAllMovies}
                    className="text-xs font-medium text-[#9cb0ff] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    View all ({movies.length}) <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {filteredMovies.slice(0, 12).map((m) => {
                  const isInWatchlist = user.watchlist?.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      onClick={() => onSelectMovie(m)}
                      className="group rounded-2xl overflow-hidden bg-[#121728] border border-white/10 hover:border-[#7c94ff]/50 cursor-pointer transition-all flex flex-col"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0a0f1d]">
                        <img
                          src={m.posterUrl}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#080c17] via-transparent to-transparent opacity-80" />

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatchlist(m.id);
                          }}
                          className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-lg flex items-center justify-center border transition-colors ${
                            isInWatchlist
                              ? 'bg-[#7c94ff] text-slate-950 border-[#7c94ff]'
                              : 'bg-black/50 text-white border-white/15 hover:bg-black/80'
                          }`}
                          title="Watchlist"
                        >
                          {isInWatchlist ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between">
                        <h3 className="text-xs font-semibold text-white group-hover:text-[#9cb0ff] line-clamp-1">
                          {m.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-1 truncate">
                          {m.year || 2026} · {m.director || 'HD'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Top Series */}
          {filteredSeries.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#7c94ff]" /> Series & Seasons
                </h2>
                {onViewAllSeries && (
                  <button
                    onClick={onViewAllSeries}
                    className="text-xs font-medium text-[#9cb0ff] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    View all ({series.length}) <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {filteredSeries.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectSeries(s, 1, 1)}
                    className="group rounded-2xl overflow-hidden bg-[#121728] border border-white/10 hover:border-[#7c94ff]/50 cursor-pointer transition-all flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0a0f1d]">
                      <img
                        src={s.posterUrl}
                        alt={s.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-3">
                      <h3 className="text-xs font-semibold text-white group-hover:text-[#9cb0ff] line-clamp-1">
                        {s.title}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-1 truncate">
                        {s.seasons?.length || 1} Seasons · {s.year || 2026}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Live Channels Full Grid Link */}
          {channels.length > 5 && activeFilter === 'ALL' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#7c94ff]" /> More Live TV Channels
                </h2>
                {onViewAllChannels && (
                  <button
                    onClick={onViewAllChannels}
                    className="text-xs font-medium text-[#9cb0ff] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    All channels ({channels.length}) <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
                {channels.slice(0, 6).map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => onSelectChannel(ch)}
                    className="p-3 rounded-xl bg-[#121728] border border-white/10 hover:border-[#7c94ff]/50 transition-all text-left flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#0a0f1d] border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                      <img
                        src={ch.logo || ch.logoUrl}
                        alt={ch.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{ch.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{ch.category || 'Live TV'}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* TMDB Automated Streaming Catalog Sections */}
          {activeFilter === 'ALL' && (
            <div className="space-y-10 pt-2">
              <TmdbCategorySection
                title="Trending Movies"
                subtitle="Popular blockbusters updated live from TMDB"
                icon={Flame}
                fetchFunction={fetchTrendingMovies}
                defaultType="movie"
                onSelectTitle={(item) => setSelectedTmdbItem(item)}
                myMovies={movies}
              />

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
                subtitle="Arriving soon in theaters and streaming"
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
          )}

          {/* VIP Membership Banner */}
          {onOpenSubscribe && (
            <div className="rounded-2xl bg-[#121728] border border-white/10 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-1.5 text-center md:text-left">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#9cb0ff]">
                  VIP Pass · MTN MoMo & Airtel Money
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-white">
                  Unlock Full HD Agasobanuye & Offline Downloads
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
                  Stream all movies, TV series episodes, and live sports without limits.
                </p>
              </div>
              <button
                onClick={onOpenSubscribe}
                className="px-6 py-3 rounded-xl bg-[#7c94ff] hover:bg-[#9cb0ff] text-slate-950 font-semibold text-sm transition-colors shrink-0 cursor-pointer"
              >
                Get VIP Pass (500 RWF)
              </button>
            </div>
          )}
        </>
      )}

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
