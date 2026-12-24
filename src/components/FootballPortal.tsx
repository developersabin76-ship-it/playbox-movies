import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { PlayBoxLoader } from './PlayBoxLoader';
import { PromoAuthBanner } from './PromoAuthBanner';
import { VideoAdOverlay } from './VideoAdOverlay';
import { MediaActionsMenu } from './MediaActionsMenu';
import {
  Play,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Trophy,
  Newspaper,
  Users,
  Heart,
  Search,
  Loader2,
  RefreshCw,
  Video,
  CheckCircle2,
  AlertCircle,
  Clock,
  MapPin,
  X,
  Star,
  ListChecks,
  ExternalLink,
  Shield,
  Activity,
  MessageSquareText,
  BarChart3,
  ClipboardList,
  GitCompareArrows,
  Table2,
  Radio,
} from 'lucide-react';
import {
  FootballMatchItem,
  FootballLeagueItem,
  StandingRow,
  FootballVideoItem,
  FootballNewsArticle,
  FootballOverviewData,
  FootballMatchDetails,
  FootballTeam,
  FootballProviderHealth,
  fetchFootballOverview,
  fetchLiveFootballMatches,
  fetchFootballMatchesByDate,
  fetchFootballMatchDetails,
  fetchFootballLeagueDetails,
  fetchFootballStandings,
  fetchFootballVideos,
  fetchFootballNews,
  fetchFootballTeams,
} from '../services/footballService';

export type FootballSectionId =
  | 'home'
  | 'live'
  | 'upcoming'
  | 'results'
  | 'leagues'
  | 'standings'
  | 'videos'
  | 'news'
  | 'teams'
  | 'favorites';

interface FootballPortalProps {
  initialSection?: FootballSectionId;
  initialMatchId?: string | null;
  onClearInitialMatch?: () => void;
  onBack?: () => void;
  onOpenSubscribe?: () => void;
}

interface FavoriteStore {
  teams: Array<{ id: string; name: string; logo?: string; leagueCode?: string }>;
  leagues: Array<{ code: string; name: string; logo?: string }>;
  matches: FootballMatchItem[];
}

const FAVORITES_KEY = 'agasobanuye_football_favorites_v1';

const DEFAULT_LEAGUES: FootballLeagueItem[] = [
  { id: 'PL', code: 'PL', name: 'Premier League', country: 'England', featured: true },
  { id: 'PD', code: 'PD', name: 'LaLiga', country: 'Spain', featured: true },
  { id: 'SA', code: 'SA', name: 'Serie A', country: 'Italy', featured: true },
  { id: 'BL1', code: 'BL1', name: 'Bundesliga', country: 'Germany', featured: true },
  { id: 'FL1', code: 'FL1', name: 'Ligue 1', country: 'France', featured: true },
  { id: 'CL', code: 'CL', name: 'UEFA Champions League', country: 'Europe', featured: true },
];

interface ResolvedHighlight {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
}

function isValidYouTubeId(id?: string | null): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id);
}

function buildDirectYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    videoId
  )}?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&color=white`;
}

function extractYouTubeIdFromUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (isValidYouTubeId(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const embedIdx = parts.indexOf('embed');
      if (embedIdx !== -1 && isValidYouTubeId(parts[embedIdx + 1])) return parts[embedIdx + 1];
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (isValidYouTubeId(id)) return id;
    }
  } catch {
    return null;
  }
  return null;
}

function loadFavorites(): FavoriteStore {
  if (typeof window === 'undefined') return { teams: [], leagues: [], matches: [] };
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return { teams: [], leagues: [], matches: [] };
    const parsed = JSON.parse(raw);
    return {
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      leagues: Array.isArray(parsed.leagues) ? parsed.leagues : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
    };
  } catch {
    return { teams: [], leagues: [], matches: [] };
  }
}

function saveFavorites(store: FavoriteStore) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota
  }
}

function formatDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatKickoff(match: FootballMatchItem): string {
  if (match.utcDate) {
    const dt = new Date(match.utcDate);
    if (!Number.isNaN(dt.getTime())) {
      const now = new Date();
      const sameDay = dt.toDateString() === now.toDateString();
      const time = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (sameDay) return `Today · ${time}`;
      return `${dt.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${time}`;
    }
  }
  return match.timeLabel || match.time || 'TBD';
}

function formatCountdown(match: FootballMatchItem): string | null {
  if (match.status !== 'UPCOMING' || !match.utcDate) return null;
  const diffMs = new Date(match.utcDate).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return null;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `in ${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `in ${days}d`;
}

function formatRelativeDate(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

const SoccerBall: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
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

const Crest: React.FC<{ src?: string; name: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }> = ({
  src,
  name,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const dim =
    size === 'xl'
      ? 'w-16 h-16'
      : size === 'lg'
      ? 'w-12 h-12 sm:w-14 sm:h-14'
      : size === 'md'
      ? 'w-8 h-8'
      : size === 'sm'
      ? 'w-6 h-6'
      : 'w-5 h-5';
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
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} object-contain shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]`}
    />
  );
};

export const FootballPortal: React.FC<FootballPortalProps> = ({
  initialSection = 'home',
  initialMatchId = null,
  onClearInitialMatch,
  onBack,
}) => {
  const [section, setSection] = useState<FootballSectionId>(initialSection);
  const [overview, setOverview] = useState<FootballOverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeagueFilter, setSelectedLeagueFilter] = useState<string>('ALL');
  const [liveOnlyFilter, setLiveOnlyFilter] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'FINISHED'>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>(formatDateInput(new Date()));
  const [dateMatches, setDateMatches] = useState<FootballMatchItem[]>([]);
  const [isDateLoading, setIsDateLoading] = useState(false);

  // Dedicated League Detail view
  const [activeLeagueCode, setActiveLeagueCode] = useState<string | null>(null);
  const [leagueDetail, setLeagueDetail] = useState<{
    code: string;
    name: string;
    upcoming: FootballMatchItem[];
    results: FootballMatchItem[];
    standings: StandingRow[];
  } | null>(null);
  const [isLeagueLoading, setIsLeagueLoading] = useState(false);

  // Standings section
  const [standingsLeagueCode, setStandingsLeagueCode] = useState<string>('PL');
  const [standingsRows, setStandingsRows] = useState<StandingRow[]>([]);
  const [isStandingsLoading, setIsStandingsLoading] = useState(false);

  // Videos section
  const [videos, setVideos] = useState<FootballVideoItem[]>([]);
  const [isVideosLoading, setIsVideosLoading] = useState(false);
  const [videoSearch, setVideoSearch] = useState('');
  const [videoCompFilter, setVideoCompFilter] = useState('ALL');
  const [activeVideo, setActiveVideo] = useState<FootballVideoItem | null>(null);
  const [resolvedHighlight, setResolvedHighlight] = useState<{
    primary: ResolvedHighlight | null;
    candidates: ResolvedHighlight[];
  } | null>(null);
  const [activeYtVideoId, setActiveYtVideoId] = useState<string | null>(null);
  const [isResolvingVideo, setIsResolvingVideo] = useState(false);
  const [videoResolveError, setVideoResolveError] = useState<string | null>(null);
  const [activeClipTitle, setActiveClipTitle] = useState<string>('');

  useEffect(() => {
    if (!activeVideo) {
      setResolvedHighlight(null);
      setActiveYtVideoId(null);
      setIsResolvingVideo(false);
      setVideoResolveError(null);
      setActiveClipTitle('');
      return;
    }

    const directId = extractYouTubeIdFromUrl(activeVideo.embedUrl);
    setActiveClipTitle(activeVideo.title);
    setVideoResolveError(null);
    setResolvedHighlight(null);

    if (directId) {
      setActiveYtVideoId(directId);
      setIsResolvingVideo(false);
      return;
    }

    setActiveYtVideoId(null);
    setIsResolvingVideo(true);
    const controller = new AbortController();

    const params = new URLSearchParams({
      title: activeVideo.title || '',
      competition: activeVideo.competition || '',
    });

    fetch(`/api/football/video-resolve?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Highlight stream unavailable');
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const primary: ResolvedHighlight | null =
          data?.primary && isValidYouTubeId(data.primary.videoId) ? data.primary : null;
        const candidates: ResolvedHighlight[] = Array.isArray(data?.candidates)
          ? data.candidates.filter((c: any) => c && isValidYouTubeId(c.videoId))
          : [];
        setResolvedHighlight({ primary, candidates });
        const chosenId = primary?.videoId || candidates[0]?.videoId || null;
        setActiveYtVideoId(chosenId);
        if (!chosenId) {
          setVideoResolveError('No direct in-site highlight clip found for this match yet.');
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setVideoResolveError('Unable to load this highlight clip right now. Try another highlight below.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsResolvingVideo(false);
        }
      });

    return () => controller.abort();
  }, [activeVideo]);

  // News section
  const [newsState, setNewsState] = useState<{
    configured: boolean;
    articles: FootballNewsArticle[];
    message?: string;
  }>({ configured: false, articles: [] });
  const [isNewsLoading, setIsNewsLoading] = useState(false);

  // Teams section
  const [teamsLeagueCode, setTeamsLeagueCode] = useState<string>('PL');
  const [teamsList, setTeamsList] = useState<FootballTeam[]>([]);
  const [isTeamsLoading, setIsTeamsLoading] = useState(false);
  const [teamsSearch, setTeamsSearch] = useState('');

  // Match Centre
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(initialMatchId);
  const [matchDetails, setMatchDetails] = useState<FootballMatchDetails | null>(null);
  const [isMatchLoading, setIsMatchLoading] = useState(false);
  const [matchTab, setMatchTab] = useState<
    'overview' | 'commentary' | 'events' | 'stats' | 'lineups' | 'h2h' | 'standings'
  >('overview');

  // Favorites (persisted locally)
  const [favorites, setFavorites] = useState<FavoriteStore>(() => loadFavorites());

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (initialMatchId) {
      setSelectedMatchId(initialMatchId);
      setMatchTab('overview');
    }
  }, [initialMatchId]);

  const updateFavorites = useCallback((updater: (prev: FavoriteStore) => FavoriteStore) => {
    setFavorites((prev) => {
      const next = updater(prev);
      saveFavorites(next);
      return next;
    });
  }, []);

  const toggleFavoriteMatch = (match: FootballMatchItem) => {
    updateFavorites((prev) => {
      const exists = prev.matches.some((m) => m.id === match.id);
      return {
        ...prev,
        matches: exists ? prev.matches.filter((m) => m.id !== match.id) : [match, ...prev.matches],
      };
    });
  };

  const toggleFavoriteLeague = (league: { code: string; name: string; logo?: string }) => {
    updateFavorites((prev) => {
      const exists = prev.leagues.some((l) => l.code === league.code);
      return {
        ...prev,
        leagues: exists ? prev.leagues.filter((l) => l.code !== league.code) : [league, ...prev.leagues],
      };
    });
  };

  const toggleFavoriteTeam = (team: { id: string; name: string; logo?: string; leagueCode?: string }) => {
    updateFavorites((prev) => {
      const exists = prev.teams.some((t) => t.id === team.id);
      return {
        ...prev,
        teams: exists ? prev.teams.filter((t) => t.id !== team.id) : [team, ...prev.teams],
      };
    });
  };

  const loadOverview = useCallback(async (force = false) => {
    if (force) setIsRefreshing(true);
    try {
      const data = await fetchFootballOverview(force);
      setOverview(data);
      setLoadError(null);
      if (data.standings?.rows?.length && standingsLeagueCode === 'PL') {
        setStandingsRows(data.standings.rows);
      }
      if (data.videos?.length) setVideos(data.videos);
      if (data.news) setNewsState(data.news);
    } catch {
      setLoadError('Football providers are temporarily unavailable. Please retry shortly.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [standingsLeagueCode]);

  useEffect(() => {
    loadOverview(false);
    const interval = window.setInterval(async () => {
      try {
        const res = await fetchLiveFootballMatches();
        if (!res.isFallback && res.matches) {
          setOverview((prev) =>
            prev ? { ...prev, live: res.matches, providers: res.providers || prev.providers } : prev
          );
        }
      } catch {
        // Silent refresh failure
      }
    }, 25000);
    return () => window.clearInterval(interval);
  }, [loadOverview]);

  // Date fixtures loader (for Upcoming / Results date filter)
  useEffect(() => {
    if (section !== 'upcoming' && section !== 'results') return;
    let mounted = true;
    setIsDateLoading(true);
    fetchFootballMatchesByDate(selectedDate)
      .then((res) => {
        if (mounted) setDateMatches(res.matches || []);
      })
      .finally(() => {
        if (mounted) setIsDateLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [section, selectedDate]);

  // Dedicated league details loader
  useEffect(() => {
    if (!activeLeagueCode) return;
    let mounted = true;
    setIsLeagueLoading(true);
    fetchFootballLeagueDetails(activeLeagueCode)
      .then((detail) => {
        if (mounted) setLeagueDetail(detail);
      })
      .catch(() => {
        if (mounted) setLeagueDetail(null);
      })
      .finally(() => {
        if (mounted) setIsLeagueLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeLeagueCode]);

  // Standings loader
  useEffect(() => {
    if (section !== 'standings' && section !== 'home') return;
    let mounted = true;
    setIsStandingsLoading(true);
    fetchFootballStandings(standingsLeagueCode)
      .then((rows) => {
        if (mounted) setStandingsRows(rows);
      })
      .finally(() => {
        if (mounted) setIsStandingsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [standingsLeagueCode, section]);

  // Videos loader
  useEffect(() => {
    if (section !== 'videos' || videos.length > 0) return;
    let mounted = true;
    setIsVideosLoading(true);
    fetchFootballVideos()
      .then((list) => {
        if (mounted) setVideos(list);
      })
      .finally(() => {
        if (mounted) setIsVideosLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [section, videos.length]);

  // News loader
  useEffect(() => {
    if (section !== 'news') return;
    let mounted = true;
    setIsNewsLoading(true);
    fetchFootballNews()
      .then((res) => {
        if (mounted) setNewsState(res);
      })
      .finally(() => {
        if (mounted) setIsNewsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [section]);

  // Teams loader
  useEffect(() => {
    if (section !== 'teams') return;
    let mounted = true;
    setIsTeamsLoading(true);
    fetchFootballTeams(teamsLeagueCode)
      .then((list) => {
        if (mounted) setTeamsList(list);
      })
      .finally(() => {
        if (mounted) setIsTeamsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [section, teamsLeagueCode]);

  // Match Centre loader (+ 30s auto-refresh while live)
  useEffect(() => {
    if (!selectedMatchId) {
      setMatchDetails(null);
      return;
    }
    let mounted = true;
    const loadDetail = async (showSpinner: boolean) => {
      if (showSpinner) setIsMatchLoading(true);
      try {
        const detail = await fetchFootballMatchDetails(selectedMatchId);
        if (mounted) setMatchDetails(detail);
      } finally {
        if (mounted && showSpinner) setIsMatchLoading(false);
      }
    };
    loadDetail(true);
    const interval = window.setInterval(() => {
      if (matchDetails?.match.status === 'LIVE') loadDetail(false);
    }, 30000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [selectedMatchId, matchDetails?.match.status]);

  // Keyboard Escape closes modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeVideo) setActiveVideo(null);
        else if (selectedMatchId) {
          setSelectedMatchId(null);
          onClearInitialMatch?.();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeVideo, selectedMatchId, onClearInitialMatch]);

  const leagues: FootballLeagueItem[] = useMemo(() => {
    const apiLeagues = overview?.leagues || [];
    if (apiLeagues.length > 0) return apiLeagues;
    return DEFAULT_LEAGUES;
  }, [overview]);

  const featuredLeagues = useMemo(() => {
    const topCodes = ['PL', 'PD', 'SA', 'BL1', 'FL1', 'CL'];
    const found = topCodes
      .map((code) => leagues.find((l) => l.code === code) || DEFAULT_LEAGUES.find((l) => l.code === code))
      .filter(Boolean) as FootballLeagueItem[];
    return found;
  }, [leagues]);

  const featuredMatch = useMemo(() => {
    if (!overview) return null;
    return overview.live[0] || overview.upcoming[0] || overview.results[0] || null;
  }, [overview]);

  const allLeagueOptions = useMemo(() => {
    const names = new Set<string>();
    [...(overview?.live || []), ...(overview?.upcoming || []), ...(overview?.results || []), ...dateMatches].forEach(
      (m) => {
        if (m.leagueName) names.add(m.leagueName);
      }
    );
    return Array.from(names).sort();
  }, [overview, dateMatches]);

  const filterMatches = useCallback(
    (list: FootballMatchItem[]) => {
      const q = searchQuery.toLowerCase().trim();
      return list.filter((m) => {
        if (liveOnlyFilter && m.status !== 'LIVE') return false;
        if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
        if (selectedLeagueFilter !== 'ALL' && m.leagueName !== selectedLeagueFilter) return false;
        if (q) {
          return (
            m.home.name.toLowerCase().includes(q) ||
            m.away.name.toLowerCase().includes(q) ||
            m.leagueName.toLowerCase().includes(q)
          );
        }
        return true;
      });
    },
    [searchQuery, liveOnlyFilter, statusFilter, selectedLeagueFilter]
  );

  const videoCompetitions = useMemo(() => {
    const comps = new Set<string>();
    videos.forEach((v) => {
      if (v.competition) comps.add(v.competition);
    });
    return Array.from(comps).sort();
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = videoSearch.toLowerCase().trim();
    return videos.filter((v) => {
      if (videoCompFilter !== 'ALL' && v.competition !== videoCompFilter) return false;
      if (q) {
        return (
          v.title.toLowerCase().includes(q) ||
          (v.competition || '').toLowerCase().includes(q) ||
          (v.homeTeam || '').toLowerCase().includes(q) ||
          (v.awayTeam || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [videos, videoSearch, videoCompFilter]);

  const filteredTeams = useMemo(() => {
    const q = teamsSearch.toLowerCase().trim();
    if (!q) return teamsList;
    return teamsList.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.shortName || '').toLowerCase().includes(q) ||
        (t.venue || '').toLowerCase().includes(q)
    );
  }, [teamsList, teamsSearch]);

  const openLeagueView = (code?: string) => {
    if (!code) return;
    setActiveLeagueCode(code);
    setSection('leagues');
  };

  const openMatchCentre = (matchId: string) => {
    setSelectedMatchId(matchId);
    setMatchTab('overview');
  };

  const closeMatchCentre = () => {
    setSelectedMatchId(null);
    onClearInitialMatch?.();
  };

  const subNavItems: Array<{ id: FootballSectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Football Home', icon: SoccerBall },
    { id: 'live', label: 'Live Matches', icon: Radio },
    { id: 'upcoming', label: 'Upcoming', icon: Calendar },
    { id: 'results', label: 'Results', icon: ListChecks },
    { id: 'leagues', label: 'Leagues', icon: Trophy },
    { id: 'standings', label: 'Standings', icon: Table2 },
    { id: 'videos', label: 'Videos', icon: Video },
    { id: 'news', label: 'News', icon: Newspaper },
    { id: 'teams', label: 'Teams', icon: Users },
    { id: 'favorites', label: 'Favorites', icon: Heart },
  ];

  const isFeaturedLeagueFav = favorites.leagues.some((l) => l.code === 'PL');

  const providers: FootballProviderHealth[] = overview?.providers || [];
  const unavailableProviders = providers.filter((p) => !p.available);

  return (
    <div className="max-w-[1480px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 pb-24 space-y-5 select-none">
      {/* Top Portal Sub-Nav Bar (matching Image 2 emerald active pill) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 max-w-full">
          {onBack && (
            <button
              onClick={onBack}
              className="min-h-[42px] px-3.5 py-2 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </button>
          )}
          {subNavItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSection(item.id);
                  if (item.id !== 'leagues') setActiveLeagueCode(null);
                }}
                className={`min-h-[42px] px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                  active
                    ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/75 shadow-[0_0_20px_rgba(16,185,129,0.38)]'
                    : 'bg-slate-950/65 text-slate-300 hover:text-white border-white/15 hover:border-sky-400/45'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {item.id === 'live' && (overview?.live?.length ?? 0) > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none tabular-nums">
                    {overview?.live.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => loadOverview(true)}
          disabled={isRefreshing}
          className="px-3 py-2 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <PromoAuthBanner variant="football" />

      {/* Honest Provider Availability Notice (if any source unavailable or unconfigured) */}
      {loadError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/35 flex items-center gap-2.5 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}
      {!loadError && unavailableProviders.length > 0 && section === 'home' && (
        <div className="px-4 py-2.5 rounded-2xl bg-slate-950/70 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Live sources active:{' '}
              <strong className="text-emerald-300">
                {providers.filter((p) => p.available).map((p) => p.name).join(', ') || 'None'}
              </strong>
              {' · '}
              Unavailable/unconfigured:{' '}
              <span className="text-amber-300">
                {unavailableProviders.map((p) => p.name).join(', ')}
              </span>
            </span>
          </div>
          <span className="text-slate-500">Auto-refreshes every 25s</span>
        </div>
      )}

      {/* =================================================================
          SECTION 1: FOOTBALL HOME (MATCHING IMAGE 2 ARCHITECTURE)
          ================================================================= */}
      {section === 'home' && (
        <div className="space-y-5">
          {/* TOP ROW: 8-Col Featured Banner + 4-Col Live Match Spotlight */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT 8 COLS: Featured Competition & Match Hero */}
            <div className="lg:col-span-8 relative min-h-[270px] sm:min-h-[310px] rounded-3xl overflow-hidden ag-glass-blue p-6 sm:p-8 flex flex-col justify-between">
              {/* Cosmic stadium ambient gradients (zero mockup photos) */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_80%_at_75%_50%,rgba(59,130,246,0.38)_0%,rgba(124,58,237,0.22)_40%,transparent_75%)] pointer-events-none" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_50%_60%_at_85%_85%,rgba(16,185,129,0.24)_0%,transparent_65%)] pointer-events-none" />
              <div className="absolute -right-12 -bottom-16 w-72 h-72 rounded-full border border-sky-400/15 pointer-events-none" />
              <div className="absolute -right-4 -bottom-8 w-52 h-52 rounded-full border border-emerald-400/20 pointer-events-none" />

              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 h-full">
                <div className="space-y-3 max-w-lg">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {featuredMatch?.status === 'LIVE' ? 'Live Football Now' : 'PLAYBOX Football Portal'}
                  </div>

                  <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black tracking-tight text-white uppercase leading-[1.03]">
                    {featuredMatch ? featuredMatch.leagueName : 'Global Football Hub'}
                  </h1>

                  <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                    {featuredMatch
                      ? `${featuredMatch.home.name} vs ${featuredMatch.away.name} · ${
                          featuredMatch.status === 'LIVE'
                            ? featuredMatch.minute || 'In Play'
                            : formatKickoff(featuredMatch)
                        }`
                      : 'Live scores, upcoming fixtures, standings, teams, and short highlight clips unified from real football feeds.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {featuredMatch && (
                      <button
                        onClick={() => openMatchCentre(featuredMatch.id)}
                        className="px-5 py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_24px_rgba(56,189,248,0.45)] cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        Open Match Centre
                      </button>
                    )}
                    <button
                      onClick={() => setSection('upcoming')}
                      className="px-5 py-2.5 rounded-full bg-slate-950/65 hover:bg-slate-900 border border-white/25 text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      View Fixtures <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Featured Match Real Crests Card */}
                {featuredMatch && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/65 backdrop-blur-md border border-white/15 flex items-center gap-4 shrink-0">
                    <div className="flex flex-col items-center text-center gap-1.5 w-20">
                      <Crest src={featuredMatch.home.logo} name={featuredMatch.home.name} size="lg" />
                      <span className="text-[11px] font-bold text-white line-clamp-2 leading-tight">
                        {featuredMatch.home.shortName || featuredMatch.home.name}
                      </span>
                    </div>
                    <div className="text-center min-w-[60px]">
                      {featuredMatch.home.score !== undefined &&
                      featuredMatch.away.score !== undefined ? (
                        <div className="text-2xl font-black text-white tabular-nums">
                          {featuredMatch.home.score} - {featuredMatch.away.score}
                        </div>
                      ) : (
                        <div className="text-sm font-black text-sky-300">VS</div>
                      )}
                      <div className="text-[10px] font-semibold text-emerald-300 mt-1 tabular-nums">
                        {featuredMatch.status === 'LIVE'
                          ? featuredMatch.minute || 'LIVE'
                          : featuredMatch.status === 'FINISHED'
                          ? 'FT'
                          : formatCountdown(featuredMatch) || formatKickoff(featuredMatch)}
                      </div>
                    </div>
                    <div className="flex flex-col items-center text-center gap-1.5 w-20">
                      <Crest src={featuredMatch.away.logo} name={featuredMatch.away.name} size="lg" />
                      <span className="text-[11px] font-bold text-white line-clamp-2 leading-tight">
                        {featuredMatch.away.shortName || featuredMatch.away.name}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT 4 COLS: Live Match Spotlight Card */}
            <div className="lg:col-span-4 rounded-3xl ag-glass-emerald p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SoccerBall className="w-5 h-5 text-emerald-300" />
                  <h2 className="text-base sm:text-lg font-bold text-white">Live Matches</h2>
                </div>
                <button
                  onClick={() => setSection('live')}
                  className="px-3 py-1 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-semibold text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  See All <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {isLoading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8">
                  <PlayBoxLoader label="Syncing live fixtures..." />
                </div>
              ) : featuredMatch ? (
                <button
                  onClick={() => openMatchCentre(featuredMatch.id)}
                  className="p-4 rounded-2xl bg-[#04111d]/85 hover:bg-[#061829] border border-emerald-400/25 hover:border-emerald-400/60 transition-all text-left space-y-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${
                        featuredMatch.status === 'LIVE'
                          ? 'bg-rose-500 text-white'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                      }`}
                    >
                      {featuredMatch.status === 'LIVE' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      )}
                      {featuredMatch.status === 'LIVE' ? 'LIVE' : featuredMatch.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold tabular-nums">
                      {featuredMatch.status === 'LIVE'
                        ? featuredMatch.minute || 'Live'
                        : formatKickoff(featuredMatch)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2 py-1">
                    <div className="flex flex-col items-center gap-1.5 text-center">
                      <Crest src={featuredMatch.home.logo} name={featuredMatch.home.name} size="lg" />
                      <span className="text-xs font-bold text-white line-clamp-1">
                        {featuredMatch.home.shortName || featuredMatch.home.name}
                      </span>
                    </div>
                    <div className="text-center">
                      {featuredMatch.home.score !== undefined &&
                      featuredMatch.away.score !== undefined ? (
                        <span className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                          {featuredMatch.home.score} - {featuredMatch.away.score}
                        </span>
                      ) : (
                        <span className="text-sm font-black text-emerald-300">VS</span>
                      )}
                    </div>
                    <div className="flex flex-col items-center gap-1.5 text-center">
                      <Crest src={featuredMatch.away.logo} name={featuredMatch.away.name} size="lg" />
                      <span className="text-xs font-bold text-white line-clamp-1">
                        {featuredMatch.away.shortName || featuredMatch.away.name}
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="p-5 rounded-2xl bg-slate-950/60 border border-white/10 text-center text-xs text-slate-400">
                  No live matches at this moment.
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                <span>{(overview?.live?.length ?? 0)} live now</span>
                <span>{(overview?.upcoming?.length ?? 0)} upcoming</span>
                <span>{(overview?.results?.length ?? 0)} results</span>
              </div>
            </div>
          </div>

          {/* MIDDLE 3-COL ROW: Live Now | Top Leagues | Football Videos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Live Now */}
            <section className="lg:col-span-5 rounded-3xl ag-glass-blue p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <h2 className="text-base font-bold text-white">Live Now</h2>
                </div>
                <button
                  onClick={() => setSection('live')}
                  className="text-xs font-semibold text-sky-300 hover:text-white cursor-pointer"
                >
                  All live →
                </button>
              </div>

              {(overview?.live?.length ?? 0) > 0 ? (
                <div className="space-y-2.5">
                  {overview!.live.slice(0, 4).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => openMatchCentre(m.id)}
                      className="w-full px-3 py-2.5 rounded-2xl bg-slate-950/65 hover:bg-slate-900 border border-white/10 hover:border-emerald-400/50 grid grid-cols-[44px_1fr_auto_1fr_32px] items-center gap-2 text-left transition-all cursor-pointer"
                    >
                      <span className="text-[11px] font-bold text-emerald-300 tabular-nums">
                        {m.minute || 'LIVE'}
                      </span>
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="text-xs font-semibold text-white truncate">
                          {m.home.shortName || m.home.name}
                        </span>
                        <Crest src={m.home.logo} name={m.home.name} size="sm" />
                      </div>
                      <span className="text-sm font-black text-white tabular-nums px-1.5">
                        {m.home.score ?? 0} - {m.away.score ?? 0}
                      </span>
                      <div className="flex items-center gap-2 min-w-0">
                        <Crest src={m.away.logo} name={m.away.name} size="sm" />
                        <span className="text-xs font-semibold text-white truncate">
                          {m.away.shortName || m.away.name}
                        </span>
                      </div>
                      <span className="w-7 h-7 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 fill-slate-950 ml-0.5" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center py-6 px-4 text-center rounded-2xl bg-slate-950/45 border border-white/5 gap-1.5">
                  <Clock className="w-6 h-6 text-slate-500" />
                  <p className="text-xs font-semibold text-slate-200">No live matches currently in play</p>
                  <p className="text-[11px] text-slate-400">
                    Upcoming fixtures appear below as soon as kickoff approaches.
                  </p>
                </div>
              )}
            </section>

            {/* Top Leagues */}
            <section className="lg:col-span-3 rounded-3xl ag-glass-purple p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <h2 className="text-base font-bold text-white">Top Leagues</h2>
                </div>
                <button
                  onClick={() => setSection('leagues')}
                  className="text-xs font-semibold text-violet-300 hover:text-white cursor-pointer"
                >
                  All →
                </button>
              </div>
              <div className="space-y-1.5">
                {featuredLeagues.slice(0, 5).map((league) => (
                  <button
                    key={league.id}
                    onClick={() => openLeagueView(league.code || String(league.id))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950/60 hover:bg-violet-950/60 border border-white/10 hover:border-violet-400/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Crest src={league.logo} name={league.name} size="sm" />
                      <span className="text-xs font-bold text-white truncate">{league.name}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </section>

            {/* Football Videos (Highlights Only) */}
            <section className="lg:col-span-4 rounded-3xl ag-glass-blue p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-fuchsia-400" />
                  <div>
                    <h2 className="text-base font-bold text-white leading-tight">Football Videos</h2>
                    <p className="text-[10px] text-slate-400">Short highlights &amp; match clips</p>
                  </div>
                </div>
                <button
                  onClick={() => setSection('videos')}
                  className="px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  See All →
                </button>
              </div>

              {videos.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 flex-1">
                  {videos.slice(0, 2).map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setActiveVideo(v)}
                      className="group rounded-2xl overflow-hidden bg-slate-950/75 border border-white/10 hover:border-fuchsia-400/60 text-left flex flex-col cursor-pointer"
                    >
                      <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
                        {v.thumbnail ? (
                          <img
                            src={v.thumbnail}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Video className="w-6 h-6 text-slate-600" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-slate-950/80 border border-white/40 flex items-center justify-center group-hover:bg-fuchsia-500 transition-colors">
                            <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5">
                        <p className="text-[11px] font-bold text-white line-clamp-2 leading-tight">
                          {v.title}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate mt-1">{v.competition}</p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-400 rounded-2xl bg-slate-950/45 border border-white/5 p-4 text-center">
                  Highlight clips temporarily unavailable.
                </div>
              )}
            </section>
          </div>

          {/* BOTTOM ROW: Football News | Standings Preview | Featured League Follow */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Football News (strictly verified articles only) */}
            <section className="lg:col-span-5 rounded-3xl ag-glass-blue p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-sky-400" />
                  <h2 className="text-base font-bold text-white">Football News</h2>
                </div>
                <button
                  onClick={() => setSection('news')}
                  className="text-xs font-semibold text-sky-300 hover:text-white cursor-pointer"
                >
                  See All →
                </button>
              </div>
              {newsState.configured && newsState.articles.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {newsState.articles.slice(0, 3).map((a) => (
                    <a
                      key={a.id}
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-2xl overflow-hidden bg-slate-950/70 border border-white/10 hover:border-sky-400/50 flex flex-col transition-colors"
                    >
                      {a.imageUrl && (
                        <img
                          src={a.imageUrl}
                          alt={a.title}
                          referrerPolicy="no-referrer"
                          className="aspect-video w-full object-cover"
                        />
                      )}
                      <div className="p-2.5">
                        <p className="text-[11px] font-bold text-white line-clamp-2">{a.title}</p>
                        <p className="text-[10px] text-slate-400 mt-1">{a.source}</p>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-5 rounded-2xl bg-slate-950/50 border border-white/10 text-center gap-1.5">
                  <Newspaper className="w-6 h-6 text-slate-500" />
                  <p className="text-xs font-semibold text-slate-200">
                    Written Football News Feed Not Configured
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-sm">
                    {newsState.message ||
                      'Written football news is temporarily unavailable. Match highlights are available under Football Videos.'}
                  </p>
                </div>
              )}
            </section>

            {/* Premier League Standings Preview */}
            <section className="lg:col-span-5 rounded-3xl ag-glass-blue p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">
                    {DEFAULT_LEAGUES.find((l) => l.code === standingsLeagueCode)?.name || 'League'} Standings
                  </h2>
                </div>
                <button
                  onClick={() => setSection('standings')}
                  className="px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-emerald-300 cursor-pointer"
                >
                  View Table →
                </button>
              </div>
              {isStandingsLoading ? (
                <div className="py-6 flex justify-center">
                  <PlayBoxLoader size="sm" />
                </div>
              ) : standingsRows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-slate-400 border-b border-white/10">
                        <th className="py-1.5 text-left w-6">#</th>
                        <th className="py-1.5 text-left">Team</th>
                        <th className="py-1.5 text-right tabular-nums">P</th>
                        <th className="py-1.5 text-right tabular-nums">W</th>
                        <th className="py-1.5 text-right tabular-nums">D</th>
                        <th className="py-1.5 text-right tabular-nums">L</th>
                        <th className="py-1.5 text-right tabular-nums">GD</th>
                        <th className="py-1.5 text-right tabular-nums">Pts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {standingsRows.slice(0, 4).map((r) => (
                        <tr key={r.teamId ?? r.name} className="hover:bg-white/5">
                          <td className="py-2 font-bold text-slate-400 tabular-nums">{r.position ?? r.rank}</td>
                          <td className="py-2">
                            <div className="flex items-center gap-2">
                              <Crest src={r.logo} name={r.name} size="xs" />
                              <span className="font-semibold text-white truncate max-w-[140px]">
                                {r.shortName || r.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 text-right tabular-nums text-slate-300">{r.played}</td>
                          <td className="py-2 text-right tabular-nums text-slate-300">{r.won}</td>
                          <td className="py-2 text-right tabular-nums text-slate-300">{r.draw}</td>
                          <td className="py-2 text-right tabular-nums text-slate-300">{r.lost}</td>
                          <td className="py-2 text-right tabular-nums text-slate-300">
                            {(r.goalDifference ?? 0) > 0 ? `+${r.goalDifference}` : r.goalDifference}
                          </td>
                          <td className="py-2 text-right tabular-nums font-black text-sky-300">
                            {r.points ?? r.pts}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">
                  Standings temporarily unavailable.
                </p>
              )}
            </section>

            {/* Follow Featured League Card */}
            <section className="lg:col-span-2 rounded-3xl ag-glass-purple p-5 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-violet-600/30 border border-violet-400/50 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white">Premier League</h3>
                <p className="text-[11px] text-slate-300 mt-0.5">Live table &amp; fixtures</p>
              </div>
              <button
                onClick={() => toggleFavoriteLeague({ code: 'PL', name: 'Premier League' })}
                className={`w-full py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isFeaturedLeagueFav
                    ? 'bg-emerald-500/25 border border-emerald-400/60 text-emerald-200'
                    : 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.45)]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFeaturedLeagueFav ? 'fill-emerald-300' : ''}`} />
                {isFeaturedLeagueFav ? 'Following' : 'Follow'}
              </button>
            </section>
          </div>
        </div>
      )}

      {/* =================================================================
          SHARED FILTER BAR FOR LIVE / UPCOMING / RESULTS
          ================================================================= */}
      {(section === 'live' || section === 'upcoming' || section === 'results') && (
        <div className="p-4 rounded-2xl ag-glass flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search team or competition..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400/60"
            />
          </div>

          <select
            value={selectedLeagueFilter}
            onChange={(e) => setSelectedLeagueFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60"
          >
            <option value="ALL">All Competitions</option>
            {allLeagueOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {(section === 'upcoming' || section === 'results') && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60"
            />
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60"
          >
            <option value="ALL">All Statuses</option>
            <option value="LIVE">Live</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="FINISHED">Finished</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={liveOnlyFilter}
              onChange={(e) => setLiveOnlyFilter(e.target.checked)}
              className="accent-emerald-400"
            />
            Live only
          </label>
        </div>
      )}

      {/* SECTION 2: LIVE MATCHES */}
      {section === 'live' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
              Live Matches
            </h2>
            <span className="text-xs text-slate-400">Auto-refreshes every 25s</span>
          </div>
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <PlayBoxLoader label="Loading live matches..." />
            </div>
          ) : filterMatches(overview?.live || []).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filterMatches(overview?.live || []).map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  isSaved={favorites.matches.some((f) => f.id === m.id)}
                  onToggleSave={() => toggleFavoriteMatch(m)}
                  onOpen={() => openMatchCentre(m.id)}
                />
              ))}
            </div>
          ) : (
            <EmptyBox
              title="No live matches found"
              subtitle="No matches are currently in play matching your filters. Try Upcoming Fixtures or Results."
            />
          )}
        </section>
      )}

      {/* SECTION 3: UPCOMING FIXTURES */}
      {section === 'upcoming' && (
        <section className="space-y-4">
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-sky-400" />
            Upcoming Fixtures
          </h2>
          {isDateLoading ? (
            <div className="py-12 flex justify-center">
              <PlayBoxLoader label="Loading fixtures..." />
            </div>
          ) : (
            (() => {
              const source = [
                ...dateMatches.filter((m) => m.status === 'UPCOMING'),
                ...(overview?.upcoming || []).filter(
                  (u) => !dateMatches.some((d) => d.id === u.id) && selectedDate === formatDateInput(new Date())
                ),
              ];
              const list = filterMatches(source);
              return list.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {list.map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      isSaved={favorites.matches.some((f) => f.id === m.id)}
                      onToggleSave={() => toggleFavoriteMatch(m)}
                      onOpen={() => openMatchCentre(m.id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyBox
                  title={`No upcoming fixtures for ${selectedDate}`}
                  subtitle="Try choosing another date or clearing your competition filter."
                />
              );
            })()
          )}
        </section>
      )}

      {/* SECTION 4: RESULTS */}
      {section === 'results' && (
        <section className="space-y-4">
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-emerald-400" />
            Recent Results
          </h2>
          {isDateLoading ? (
            <div className="py-12 flex justify-center">
              <PlayBoxLoader label="Loading results..." />
            </div>
          ) : (
            (() => {
              const source = [
                ...dateMatches.filter((m) => m.status === 'FINISHED'),
                ...(overview?.results || []).filter(
                  (r) => !dateMatches.some((d) => d.id === r.id) && selectedDate === formatDateInput(new Date())
                ),
              ];
              const list = filterMatches(source);
              return list.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {list.map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      isSaved={favorites.matches.some((f) => f.id === m.id)}
                      onToggleSave={() => toggleFavoriteMatch(m)}
                      onOpen={() => openMatchCentre(m.id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyBox
                  title={`No finished matches found for ${selectedDate}`}
                  subtitle="Select another date to browse completed scores."
                />
              );
            })()
          )}
        </section>
      )}

      {/* SECTION 5: LEAGUES & DEDICATED LEAGUE PAGE */}
      {section === 'leagues' && (
        <section className="space-y-5">
          {activeLeagueCode ? (
            <>
              <button
                onClick={() => {
                  setActiveLeagueCode(null);
                  setLeagueDetail(null);
                }}
                className="px-3.5 py-2 rounded-full bg-slate-950/70 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to all leagues
              </button>

              {isLeagueLoading ? (
                <div className="py-16 flex justify-center">
                  <PlayBoxLoader label="Loading league details..." />
                </div>
              ) : leagueDetail ? (
                <div className="space-y-6">
                  <div className="p-6 rounded-3xl ag-glass-blue flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                        Competition Centre
                      </p>
                      <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
                        {leagueDetail.name}
                      </h2>
                    </div>
                    <button
                      onClick={() =>
                        toggleFavoriteLeague({ code: leagueDetail.code, name: leagueDetail.name })
                      }
                      className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
                        favorites.leagues.some((l) => l.code === leagueDetail.code)
                          ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                          : 'bg-white/10 border-white/20 text-white'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          favorites.leagues.some((l) => l.code === leagueDetail.code)
                            ? 'fill-emerald-300'
                            : ''
                        }`}
                      />
                      {favorites.leagues.some((l) => l.code === leagueDetail.code)
                        ? 'Following League'
                        : 'Follow League'}
                    </button>
                  </div>

                  {leagueDetail.standings.length > 0 && (
                    <div className="p-5 rounded-3xl ag-glass">
                      <h3 className="text-base font-bold text-white mb-3">Standings</h3>
                      <StandingsTable rows={leagueDetail.standings} />
                    </div>
                  )}

                  {leagueDetail.upcoming.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-base font-bold text-white">Upcoming Fixtures</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {leagueDetail.upcoming.slice(0, 12).map((m) => (
                          <MatchCard
                            key={m.id}
                            match={m}
                            isSaved={favorites.matches.some((f) => f.id === m.id)}
                            onToggleSave={() => toggleFavoriteMatch(m)}
                            onOpen={() => openMatchCentre(m.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {leagueDetail.results.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-base font-bold text-white">Recent Results</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {leagueDetail.results.slice(0, 12).map((m) => (
                          <MatchCard
                            key={m.id}
                            match={m}
                            isSaved={favorites.matches.some((f) => f.id === m.id)}
                            onToggleSave={() => toggleFavoriteMatch(m)}
                            onOpen={() => openMatchCentre(m.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <EmptyBox
                  title="Competition details unavailable"
                  subtitle="This league is not currently returned by the active standings provider."
                />
              )}
            </>
          ) : (
            <>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                Leagues &amp; Competitions
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {leagues.map((l) => {
                  const code = l.code || String(l.id);
                  const isFav = favorites.leagues.some((f) => f.code === code);
                  return (
                    <div
                      key={l.id}
                      onClick={() => (l.code ? openLeagueView(l.code) : undefined)}
                      className={`p-5 rounded-3xl ag-glass-blue flex items-center justify-between gap-3 transition-all ${
                        l.code ? 'cursor-pointer hover:border-sky-400/70' : 'opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Crest src={l.logo} name={l.name} size="lg" />
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-white truncate">{l.name}</h3>
                          <p className="text-xs text-slate-400 truncate">
                            {l.country || 'International'}
                            {l.code ? ' · Table & Fixtures' : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteLeague({ code, name: l.name, logo: l.logo });
                        }}
                        aria-label={`Favorite ${l.name}`}
                        className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'text-rose-400 fill-rose-400' : 'text-slate-300'}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* SECTION 6: STANDINGS */}
      {section === 'standings' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Table2 className="w-5 h-5 text-sky-400" />
              League Standings
            </h2>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_LEAGUES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setStandingsLeagueCode(l.code!)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${
                    standingsLeagueCode === l.code
                      ? 'bg-blue-600 text-white border-sky-400'
                      : 'bg-slate-950/70 text-slate-300 border-white/15 hover:text-white'
                  }`}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-3xl ag-glass">
            {isStandingsLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
              </div>
            ) : standingsRows.length > 0 ? (
              <StandingsTable rows={standingsRows} />
            ) : (
              <EmptyBox
                title="Standings temporarily unavailable"
                subtitle="Try selecting another league or refreshing shortly."
              />
            )}
          </div>
        </section>
      )}

      {/* SECTION 7: FOOTBALL VIDEOS (HIGHLIGHTS ONLY) */}
      {section === 'videos' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Video className="w-5 h-5 text-fuchsia-400" />
                Football Videos &amp; Highlights
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Short match highlights and clips only — not full live match broadcasts.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl ag-glass flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={videoSearch}
                onChange={(e) => setVideoSearch(e.target.value)}
                placeholder="Search match highlights or teams..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-fuchsia-400/60"
              />
            </div>
            <select
              value={videoCompFilter}
              onChange={(e) => setVideoCompFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white"
            >
              <option value="ALL">All Competitions</option>
              {videoCompetitions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {isVideosLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-fuchsia-400" />
            </div>
          ) : filteredVideos.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredVideos.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setActiveVideo(v)}
                  className="group rounded-2xl overflow-hidden ag-glass hover:border-fuchsia-400/60 text-left flex flex-col cursor-pointer transition-all"
                >
                  <div className="relative aspect-video bg-slate-950 overflow-hidden">
                    {v.thumbnail ? (
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Video className="w-8 h-8 text-slate-600" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                      <span className="w-11 h-11 rounded-full bg-slate-950/80 border border-white/40 flex items-center justify-center group-hover:bg-fuchsia-500 transition-colors">
                        <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                      </span>
                    </div>
                    {v.duration && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-white tabular-nums">
                        {v.duration}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 truncate">
                        {v.competition || 'Football Clip'}
                      </p>
                      <h3 className="text-xs font-bold text-white line-clamp-2 mt-0.5">{v.title}</h3>
                    </div>
                    <p className="text-[10px] text-slate-400 pt-1">
                      Highlight · {formatRelativeDate(v.publishedAt)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyBox
              title="No highlight clips available"
              subtitle="The football video feed returned no clips matching your search."
            />
          )}
        </section>
      )}

      {/* SECTION 8: FOOTBALL NEWS (STRICTLY VERIFIED NEWS ONLY) */}
      {section === 'news' && (
        <section className="space-y-4">
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-sky-400" />
            Football News
          </h2>
          {isNewsLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
            </div>
          ) : newsState.configured && newsState.articles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {newsState.articles.map((a) => (
                <a
                  key={a.id}
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-3xl overflow-hidden ag-glass hover:border-sky-400/60 flex flex-col transition-colors"
                >
                  {a.imageUrl && (
                    <img
                      src={a.imageUrl}
                      alt={a.title}
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover"
                    />
                  )}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        {a.source}
                      </p>
                      <h3 className="text-sm font-bold text-white mt-1 line-clamp-2">{a.title}</h3>
                      {a.summary && (
                        <p className="text-xs text-slate-300 mt-1.5 line-clamp-3">{a.summary}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/10">
                      <span>{formatRelativeDate(a.publishedAt)}</span>
                      <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                        Read <ExternalLink className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="p-8 rounded-3xl ag-glass text-center space-y-3">
              <Newspaper className="w-10 h-10 text-slate-500 mx-auto" />
              <h3 className="text-base font-bold text-white">
                Verified News Source Not Yet Configured
              </h3>
              <p className="text-xs text-slate-300 max-w-lg mx-auto leading-relaxed">
                {newsState.message ||
                  'Written football news is temporarily unavailable. Check back soon, or watch short match clips under Football Videos.'}
              </p>
              <button
                onClick={() => setSection('videos')}
                className="px-4 py-2 rounded-full bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/50 text-xs font-bold text-fuchsia-200 cursor-pointer"
              >
                Browse Football Videos instead →
              </button>
            </div>
          )}
        </section>
      )}

      {/* SECTION 9: TEAMS */}
      {section === 'teams' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-400" />
              Clubs &amp; Teams
            </h2>
            <div className="flex flex-wrap gap-2">
              {DEFAULT_LEAGUES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setTeamsLeagueCode(l.code!)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${
                    teamsLeagueCode === l.code
                      ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400'
                      : 'bg-slate-950/70 text-slate-300 border-white/15'
                  }`}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={teamsSearch}
              onChange={(e) => setTeamsSearch(e.target.value)}
              placeholder="Search clubs or stadiums..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/70 border border-white/15 text-xs text-white placeholder-slate-400"
            />
          </div>

          {isTeamsLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
            </div>
          ) : filteredTeams.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredTeams.map((team) => {
                const tid = String(team.id);
                const isFav = favorites.teams.some((t) => t.id === tid);
                return (
                  <div
                    key={tid}
                    className="p-4 rounded-2xl ag-glass flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Crest src={team.logo} name={team.name} size="lg" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">{team.name}</h3>
                        {team.venue && (
                          <p className="text-[11px] text-slate-400 truncate flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {team.venue}
                          </p>
                        )}
                        {team.founded && (
                          <p className="text-[10px] text-slate-500 mt-0.5">Est. {team.founded}</p>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        toggleFavoriteTeam({
                          id: tid,
                          name: team.name,
                          logo: team.logo,
                          leagueCode: teamsLeagueCode,
                        })
                      }
                      className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'text-rose-400 fill-rose-400' : 'text-slate-300'}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyBox title="No teams available" subtitle="Try selecting another league above." />
          )}
        </section>
      )}

      {/* SECTION 10: FAVORITES */}
      {section === 'favorites' && (
        <section className="space-y-6">
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-400" />
            My Football Favorites
          </h2>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-300">
              Saved Teams ({favorites.teams.length})
            </h3>
            {favorites.teams.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {favorites.teams.map((t) => (
                  <div key={t.id} className="p-3.5 rounded-2xl ag-glass flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Crest src={t.logo} name={t.name} size="md" />
                      <span className="text-xs font-bold text-white truncate">{t.name}</span>
                    </div>
                    <button
                      onClick={() => toggleFavoriteTeam(t)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No favorite teams saved yet. Open the Teams tab to follow clubs.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-300">
              Saved Competitions ({favorites.leagues.length})
            </h3>
            {favorites.leagues.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {favorites.leagues.map((l) => (
                  <div
                    key={l.code}
                    className="p-3.5 rounded-2xl ag-glass flex items-center justify-between gap-2"
                  >
                    <button
                      onClick={() => openLeagueView(l.code)}
                      className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
                    >
                      <Crest src={l.logo} name={l.name} size="md" />
                      <span className="text-xs font-bold text-white truncate">{l.name}</span>
                    </button>
                    <button
                      onClick={() => toggleFavoriteLeague(l)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No favorite competitions saved yet. Open Leagues to follow your favorites.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-300">
              Match Watchlist ({favorites.matches.length})
            </h3>
            {favorites.matches.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {favorites.matches.map((m) => (
                  <MatchCard
                    key={m.id}
                    match={m}
                    isSaved={true}
                    onToggleSave={() => toggleFavoriteMatch(m)}
                    onOpen={() => openMatchCentre(m.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Tap the star icon on any match card to save it to your watchlist.
              </p>
            )}
          </div>
        </section>
      )}

      {/* =================================================================
          MATCH CENTRE MODAL (7 TABS, AUTO-REFRESHES LIVE)
          ================================================================= */}
      {selectedMatchId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match Centre"
          onClick={closeMatchCentre}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92vh] rounded-3xl ag-glass-blue flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-slate-950/60">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                  {matchDetails?.match.leagueName || 'Match Centre'}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {matchDetails?.match.venue || matchDetails?.match.round || 'Real-time match data'}
                </p>
              </div>
              <button
                onClick={closeMatchCentre}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close Match Centre"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isMatchLoading ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-300">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                <span className="text-xs">Loading match centre details...</span>
              </div>
            ) : matchDetails ? (
              <div className="flex-1 overflow-y-auto">
                {/* Scoreboard */}
                <div className="p-6 bg-gradient-to-b from-blue-950/40 to-transparent border-b border-white/10">
                  <div className="grid grid-cols-3 items-center gap-4">
                    <div className="flex flex-col items-center text-center gap-2">
                      <Crest src={matchDetails.match.home.logo} name={matchDetails.match.home.name} size="xl" />
                      <h3 className="text-sm sm:text-base font-black text-white">
                        {matchDetails.match.home.name}
                      </h3>
                    </div>
                    <div className="text-center space-y-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          matchDetails.match.status === 'LIVE'
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {matchDetails.match.status === 'LIVE' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        )}
                        {matchDetails.match.status === 'LIVE'
                          ? matchDetails.match.minute || 'LIVE'
                          : matchDetails.match.status}
                      </span>
                      <div className="text-3xl sm:text-4xl font-black text-white tabular-nums">
                        {matchDetails.match.home.score !== undefined &&
                        matchDetails.match.away.score !== undefined
                          ? `${matchDetails.match.home.score} - ${matchDetails.match.away.score}`
                          : 'VS'}
                      </div>
                      <p className="text-[11px] text-slate-400">{formatKickoff(matchDetails.match)}</p>
                    </div>
                    <div className="flex flex-col items-center text-center gap-2">
                      <Crest src={matchDetails.match.away.logo} name={matchDetails.match.away.name} size="xl" />
                      <h3 className="text-sm sm:text-base font-black text-white">
                        {matchDetails.match.away.name}
                      </h3>
                    </div>
                  </div>
                </div>

                {/* 7 Match Centre Tabs */}
                <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['overview', 'Overview', Activity],
                      ['commentary', 'Live Commentary', MessageSquareText],
                      ['events', 'Match Events', ListChecks],
                      ['stats', 'Statistics', BarChart3],
                      ['lineups', 'Lineups', ClipboardList],
                      ['h2h', 'Head to Head', GitCompareArrows],
                      ['standings', 'Standings', Table2],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      onClick={() => setMatchTab(id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border ${
                        matchTab === id
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                          : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                {/* Tab Body */}
                <div className="p-5 space-y-4">
                  {matchTab === 'overview' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <InfoTile label="Competition" value={matchDetails.match.leagueName} />
                      <InfoTile label="Status" value={matchDetails.match.rawStatus || matchDetails.match.status} />
                      <InfoTile label="Kickoff" value={formatKickoff(matchDetails.match)} />
                      <InfoTile label="Venue" value={matchDetails.match.venue || 'Not provided by source'} />
                      <InfoTile label="Round" value={matchDetails.match.round || 'Not provided by source'} />
                      <InfoTile
                        label="Active Sources"
                        value={matchDetails.sourcesUsed.join(', ') || matchDetails.match.provider || 'Unified API'}
                      />
                    </div>
                  )}

                  {matchTab === 'commentary' &&
                    (matchDetails.commentary.length > 0 ? (
                      <div className="space-y-2">
                        {matchDetails.commentary.map((c, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-slate-950/60 border border-white/10 flex gap-3 text-xs"
                          >
                            <span className="font-bold text-emerald-300 tabular-nums w-10 shrink-0">
                              {c.minute}
                            </span>
                            <span className="text-slate-200">{c.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyBox
                        title="Live commentary not available"
                        subtitle="Configure APISPORTS_KEY or wait for a provider supplying play-by-play text."
                      />
                    ))}

                  {matchTab === 'events' &&
                    (matchDetails.events.length > 0 ? (
                      <div className="space-y-2">
                        {matchDetails.events.map((ev, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-slate-950/60 border border-white/10 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-black text-emerald-300 tabular-nums w-10 shrink-0">
                                {ev.minute}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{ev.player}</p>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {ev.type}
                                  {ev.detail ? ` · ${ev.detail}` : ''}
                                  {ev.assist ? ` (Assist: ${ev.assist})` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">{ev.teamName || ev.teamSide}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyBox
                        title="Match events not available"
                        subtitle="No goals, cards, or substitutions have been published by the active provider for this match."
                      />
                    ))}

                  {matchTab === 'stats' &&
                    (matchDetails.statistics.length > 0 ? (
                      <div className="space-y-3">
                        {matchDetails.statistics.map((s, idx) => (
                          <div key={idx} className="space-y-1 text-xs">
                            <div className="flex items-center justify-between font-bold">
                              <span className="text-sky-300 tabular-nums">{s.homeValue}</span>
                              <span className="text-slate-300 font-medium">{s.label}</span>
                              <span className="text-emerald-300 tabular-nums">{s.awayValue}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                              <div className="bg-sky-500 h-full" style={{ width: '50%' }} />
                              <div className="bg-emerald-500 h-full" style={{ width: '50%' }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyBox
                        title="Match statistics not available"
                        subtitle="Statistics are supplied by API-Sports once configured and once the fixture starts."
                      />
                    ))}

                  {matchTab === 'lineups' &&
                    (matchDetails.lineups.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {matchDetails.lineups.map((lu, idx) => (
                          <div key={idx} className="p-4 rounded-2xl bg-slate-950/60 border border-white/10 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Crest src={lu.teamLogo} name={lu.teamName} size="sm" />
                                <h4 className="text-sm font-bold text-white">{lu.teamName}</h4>
                              </div>
                              {lu.formation && (
                                <span className="text-[11px] font-bold text-sky-300">{lu.formation}</span>
                              )}
                            </div>
                            {lu.coach && (
                              <p className="text-[11px] text-slate-400">Coach: {lu.coach}</p>
                            )}
                            <div className="space-y-1 text-xs">
                              {lu.startXI.map((p, i) => (
                                <div key={i} className="flex items-center justify-between text-slate-200">
                                  <span>
                                    <strong className="text-slate-400 mr-2 tabular-nums">
                                      {p.number ?? '-'}
                                    </strong>
                                    {p.name}
                                  </span>
                                  <span className="text-[10px] text-slate-500">{p.pos}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyBox
                        title="Lineups not available"
                        subtitle="Confirmed starting XIs are typically released shortly before kickoff via API-Sports."
                      />
                    ))}

                  {matchTab === 'h2h' &&
                    (matchDetails.h2h.length > 0 ? (
                      <div className="space-y-2">
                        {matchDetails.h2h.map((h) => (
                          <div
                            key={h.id}
                            className="p-3 rounded-xl bg-slate-950/60 border border-white/10 flex items-center justify-between text-xs gap-2"
                          >
                            <span className="text-slate-400 shrink-0">{formatKickoff(h)}</span>
                            <span className="font-bold text-white truncate">
                              {h.home.name} {h.home.score ?? '-'} - {h.away.score ?? '-'} {h.away.name}
                            </span>
                            <span className="text-[10px] text-slate-500 shrink-0">{h.leagueName}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyBox
                        title="Head-to-head history not available"
                        subtitle="Connect APISPORTS_KEY to view historical H2H meetings."
                      />
                    ))}

                  {matchTab === 'standings' &&
                    (matchDetails.standings.length > 0 ? (
                      <StandingsTable rows={matchDetails.standings} />
                    ) : (
                      <EmptyBox
                        title="Standings unavailable for this competition"
                        subtitle="Visit the Standings tab for top European league tables."
                      />
                    ))}
                </div>
              </div>
            ) : (
              <div className="p-10 text-center text-sm text-slate-400">
                Match details could not be loaded from active providers.
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          IN-SITE FOOTBALL HIGHLIGHT PLAYER (NO SCOREBAT INTRO, NO EXTERNAL REDIRECTS)
          ================================================================= */}
      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeClipTitle || activeVideo.title}
          onClick={() => setActiveVideo(null)}
          className="fixed inset-0 z-[105] bg-black/92 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl rounded-3xl ag-glass-purple overflow-hidden flex flex-col border border-fuchsia-500/35 shadow-[0_0_50px_rgba(139,92,246,0.28)]"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 bg-slate-950/85">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 truncate">
                  In-Site Match Highlight · {activeVideo.competition}
                </p>
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  {activeClipTitle || activeVideo.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close highlight video"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col bg-black w-full">
              <div className="relative aspect-video bg-black w-full">
                {isResolvingVideo ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-300 bg-[#050814]">
                    <Loader2 className="w-9 h-9 text-fuchsia-400 animate-spin" />
                    <p className="text-xs sm:text-sm font-semibold">Loading direct match highlight...</p>
                  </div>
                ) : activeYtVideoId && isValidYouTubeId(activeYtVideoId) ? (
                  <iframe
                    key={activeYtVideoId}
                    src={buildDirectYouTubeEmbedUrl(activeYtVideoId)}
                    title={activeClipTitle || activeVideo.title}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#050814]">
                    <Video className="w-10 h-10 text-fuchsia-400/70" />
                    <p className="text-sm font-semibold text-slate-200">
                      {videoResolveError || 'Direct highlight clip is temporarily unavailable.'}
                    </p>
                    <p className="text-xs text-slate-400 max-w-md">
                      Pick another match highlight below to keep watching directly inside PLAYBOX.
                    </p>
                  </div>
                )}
              </div>

              {activeYtVideoId && isValidYouTubeId(activeYtVideoId) && !isResolvingVideo && !videoResolveError && (
                <VideoAdOverlay
                  category="football"
                  isPlaying={true}
                  mediaKey={`${activeVideo.id}_${activeYtVideoId}`}
                />
              )}
            </div>

            {/* In-site Related Highlights strip (clicking switches video inside modal, never leaves site) */}
            {((resolvedHighlight?.candidates?.length || 0) > 1 || videos.length > 1) && (
              <div className="px-4 py-3 border-t border-white/10 bg-[#060b1c]/95 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  More Highlights · Plays Directly Inside Website
                </p>
                <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {(resolvedHighlight?.candidates || []).map((cand) => {
                    const isSelected = cand.videoId === activeYtVideoId;
                    return (
                      <button
                        type="button"
                        key={cand.videoId}
                        onClick={() => {
                          setActiveYtVideoId(cand.videoId);
                          setActiveClipTitle(cand.title);
                          setVideoResolveError(null);
                        }}
                        className={`w-48 sm:w-56 shrink-0 text-left rounded-xl overflow-hidden border transition-all cursor-pointer group ${
                          isSelected
                            ? 'border-fuchsia-400 bg-fuchsia-950/40 shadow-[0_0_16px_rgba(232,121,249,0.3)]'
                            : 'border-white/10 bg-slate-950/80 hover:border-sky-400/60'
                        }`}
                      >
                        <div className="relative aspect-video bg-black overflow-hidden">
                          <img
                            src={cand.thumbnail}
                            alt={cand.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                isSelected ? 'bg-fuchsia-500 text-white' : 'bg-black/70 text-white group-hover:bg-sky-500'
                              }`}
                            >
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                        <div className="p-2">
                          <p className="text-[11px] font-bold text-white line-clamp-2 leading-snug">
                            {cand.title}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">{cand.author}</p>
                        </div>
                      </button>
                    );
                  })}

                  {videos
                    .filter((v) => v.id !== activeVideo.id)
                    .slice(0, 8)
                    .map((vid) => (
                      <button
                        type="button"
                        key={vid.id}
                        onClick={() => setActiveVideo(vid)}
                        className="w-48 sm:w-56 shrink-0 text-left rounded-xl overflow-hidden border border-white/10 bg-slate-950/80 hover:border-sky-400/60 transition-all cursor-pointer group"
                      >
                        <div className="relative aspect-video bg-black overflow-hidden">
                          {vid.thumbnail ? (
                            <img
                              src={vid.thumbnail}
                              alt={vid.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-slate-900">
                              <Video className="w-6 h-6 text-slate-500" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <span className="w-8 h-8 rounded-full bg-black/70 text-white group-hover:bg-sky-500 flex items-center justify-center">
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                        <div className="p-2">
                          <p className="text-[11px] font-bold text-white line-clamp-2 leading-snug">
                            {vid.title}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">{vid.competition}</p>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="px-4 py-2.5 text-[11px] text-slate-400 flex items-center justify-between gap-3 bg-slate-950/85 border-t border-white/5">
              <span>Match highlight — plays directly inside PLAYBOX.</span>
              <div className="flex items-center gap-2.5">
                <span className="text-emerald-300 font-semibold hidden sm:inline">PLAYBOX Player</span>
                <MediaActionsMenu
                  downloadUnavailableReason="Embedded match highlights cannot be downloaded directly due to broadcaster terms."
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MatchCard: React.FC<{
  match: FootballMatchItem;
  isSaved: boolean;
  onToggleSave: () => void;
  onOpen: () => void;
}> = ({ match, isSaved, onToggleSave, onOpen }) => {
  const countdown = formatCountdown(match);
  return (
    <div
      onClick={onOpen}
      className="p-4 rounded-2xl ag-glass hover:border-emerald-400/55 transition-all cursor-pointer space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {match.status === 'LIVE' ? (
            <span className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {match.minute || 'LIVE'}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200 text-[10px] font-bold uppercase shrink-0">
              {match.status === 'FINISHED' ? 'FT' : countdown || 'UPCOMING'}
            </span>
          )}
          <span className="text-[11px] font-medium text-slate-400 truncate">{match.leagueName}</span>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          aria-label="Save match to watchlist"
          className="w-9 h-9 -mr-1.5 -mt-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/5 cursor-pointer shrink-0"
        >
          <Star className={`w-4 h-4 ${isSaved ? 'text-amber-400 fill-amber-400' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-3 items-center gap-2 py-1">
        <div className="flex flex-col items-center text-center gap-1.5">
          <Crest src={match.home.logo} name={match.home.name} size="md" />
          <span className="text-xs font-bold text-white line-clamp-2 leading-tight">
            {match.home.shortName || match.home.name}
          </span>
        </div>
        <div className="text-center">
          {match.home.score !== undefined && match.away.score !== undefined ? (
            <span className="text-xl font-black text-white tabular-nums">
              {match.home.score} - {match.away.score}
            </span>
          ) : (
            <span className="text-xs font-bold text-emerald-300 tabular-nums">
              {formatKickoff(match)}
            </span>
          )}
        </div>
        <div className="flex flex-col items-center text-center gap-1.5">
          <Crest src={match.away.logo} name={match.away.name} size="md" />
          <span className="text-xs font-bold text-white line-clamp-2 leading-tight">
            {match.away.shortName || match.away.name}
          </span>
        </div>
      </div>

      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
        <span className="text-slate-400 truncate">{formatKickoff(match)}</span>
        <span className="text-emerald-300 font-semibold shrink-0">View Match Details →</span>
      </div>
    </div>
  );
};

const StandingsTable: React.FC<{ rows: StandingRow[] }> = ({ rows }) => (
  <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
    <table className="w-full min-w-[340px] text-xs">
      <thead>
        <tr className="text-slate-400 border-b border-white/10">
          <th className="py-2 text-left w-7 pr-1">#</th>
          <th className="py-2 text-left sticky left-0 bg-[#050b1c]/95 backdrop-blur-sm pr-2">Club</th>
          <th className="py-2 text-right tabular-nums px-1">P</th>
          <th className="py-2 text-right tabular-nums px-1">W</th>
          <th className="py-2 text-right tabular-nums px-1">D</th>
          <th className="py-2 text-right tabular-nums px-1">L</th>
          <th className="py-2 text-right tabular-nums px-1 hidden sm:table-cell">GF</th>
          <th className="py-2 text-right tabular-nums px-1 hidden sm:table-cell">GA</th>
          <th className="py-2 text-right tabular-nums px-1">GD</th>
          <th className="py-2 text-right tabular-nums pl-1">Pts</th>
          <th className="py-2 text-right pl-2 hidden md:table-cell">Form</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white/5">
        {rows.map((r) => (
          <tr key={r.teamId ?? r.name} className="hover:bg-white/5">
            <td className="py-2.5 pr-1 font-bold text-slate-400 tabular-nums">{r.position ?? r.rank}</td>
            <td className="py-2.5 pr-2 sticky left-0 bg-[#050b1c]/95 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Crest src={r.logo} name={r.name} size="sm" />
                <span className="font-bold text-white truncate max-w-[125px] sm:max-w-none">{r.name}</span>
              </div>
            </td>
            <td className="py-2.5 px-1 text-right tabular-nums text-slate-300">{r.played}</td>
            <td className="py-2.5 px-1 text-right tabular-nums text-slate-300">{r.won}</td>
            <td className="py-2.5 px-1 text-right tabular-nums text-slate-300">{r.draw}</td>
            <td className="py-2.5 px-1 text-right tabular-nums text-slate-300">{r.lost}</td>
            <td className="py-2.5 text-right tabular-nums text-slate-400 hidden sm:table-cell">
              {r.goalsFor ?? 0}
            </td>
            <td className="py-2.5 text-right tabular-nums text-slate-400 hidden sm:table-cell">
              {r.goalsAgainst ?? 0}
            </td>
            <td className="py-2.5 text-right tabular-nums text-slate-200">
              {(r.goalDifference ?? 0) > 0 ? `+${r.goalDifference}` : r.goalDifference}
            </td>
            <td className="py-2.5 text-right tabular-nums font-black text-sky-300">
              {r.points ?? r.pts}
            </td>
            <td className="py-2.5 text-right hidden md:table-cell">
              {r.form ? (
                <div className="inline-flex gap-1">
                  {r.form
                    .replace(/,/g, '')
                    .slice(-5)
                    .split('')
                    .map((ch, i) => (
                      <span
                        key={i}
                        className={`w-4 h-4 rounded text-[9px] font-black inline-flex items-center justify-center ${
                          ch === 'W'
                            ? 'bg-emerald-500/30 text-emerald-200'
                            : ch === 'D'
                            ? 'bg-amber-500/30 text-amber-200'
                            : 'bg-rose-500/30 text-rose-200'
                        }`}
                      >
                        {ch}
                      </span>
                    ))}
                </div>
              ) : (
                <span className="text-slate-600">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const InfoTile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
    <p className="text-xs font-semibold text-white mt-0.5">{value}</p>
  </div>
);

const EmptyBox: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div className="p-8 rounded-2xl bg-slate-950/50 border border-white/10 text-center space-y-1.5">
    <CheckCircle2 className="w-6 h-6 text-slate-500 mx-auto" />
    <p className="text-sm font-bold text-slate-200">{title}</p>
    <p className="text-xs text-slate-400 max-w-md mx-auto">{subtitle}</p>
  </div>
);
