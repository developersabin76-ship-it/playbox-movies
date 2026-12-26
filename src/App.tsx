import React, { Suspense, useState, useEffect, useMemo, useCallback } from 'react';

const PlayboxAIAssistant = React.lazy(() =>
  import('./components/ai/PlayboxAIAssistant').then((m) => ({ default: m.PlayboxAIAssistant }))
);
import { Header } from './components/Header';
import { SideDock } from './components/SideDock';
import { MembershipPage } from './components/MembershipPage';
import { SettingsHubModal } from './components/SettingsHubModal';
import { HomeStreamingView } from './components/HomeStreamingView';
import { MovieSearchSplitView } from './components/MovieSearchSplitView';
import { MoviesDiscoveryPage } from './components/MoviesDiscoveryPage';
import { SeriesWatchPage } from './components/SeriesWatchPage';
import { MovieWatchPage } from './components/MovieWatchPage';
import { LiveTVPage } from './components/LiveTVPage';
import { FMRadioPage } from './components/FMRadioPage';
import { CategoriesView } from './components/CategoriesView';
import { UserAccountDashboard } from './components/UserAccountDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { SubscriptionModal } from './components/SubscriptionModal';
import { MovieDetailsModal } from './components/MovieDetailsModal';
import { CommunityChatModal } from './components/CommunityChatModal';
import { DeveloperPortalModal } from './components/DeveloperPortalModal';
import { FootballPortal, FootballSectionId } from './components/FootballPortal';
import { RequestMovieModal } from './components/RequestMovieModal';
import { Footer } from './components/Footer';
import { MediaCoreLoading } from './components/MediaCoreLoading';
import { ThreeDCinemaStage, StageModelId } from './components/ThreeDCinemaStage';
import { FirebaseAuthModal } from './components/FirebaseAuthModal';
import { OnboardingWizardModal } from './components/OnboardingWizardModal';
import { FirebaseAccountPage } from './components/FirebaseAccountPage';
import { AdvertiserPortalPage } from './components/AdvertiserPortalPage';
import { AnalyticsConsentBanner } from './components/AnalyticsConsentBanner';
import { useAuth } from './context/AuthContext';
import { useRadio } from './context/RadioContext';
import { RadioMiniPlayer } from './components/RadioMiniPlayer';
import { useActivityTracker } from './hooks/useActivityTracker';
import { subscribeAnalyticsSettings, trackGaPageView } from './services/ga4';
import { DEFAULT_MEMBERSHIP_CONFIG, subscribeMembershipConfig } from './services/membershipService';
import { subscribePublishedFirestoreMovies } from './services/firestoreMovieService';

// Types & Data services
import {
  MovieItem,
  SeriesItem,
  TVChannelItem,
  UserProfile,
  SubscriptionPlan,
  WatchHistoryEntry,
  DownloadedItem,
  NotificationItem,
  CategoryItem,
  PlatformSettings,
  DeveloperProfile,
  MembershipConfig
} from './types';
import {
  getStoredMovies,
  getStoredSeries,
  getStoredChannels,
  getStoredPlans,
  getStoredUserProfile,
  getStoredWatchHistory,
  getStoredWatchlist,
  getStoredDownloads,
  getStoredNotifications,
  getStoredSettings,
  getStoredDeveloperProfile,
  saveStoredDeveloperProfile,
  saveWatchHistoryEntry,
  toggleWatchlistItem,
  addDownloadItem
} from './services/contentStorage';

export default function App() {
  const {
    firebaseUser,
    profile: authProfile,
    isAdmin,
    toggleWatchlist: syncCloudWatchlist,
    recordViewingProgress: syncCloudProgress,
  } = useAuth();
  const { activeStation: activeRadioStation, isMiniDismissed: isRadioMiniDismissed } = useRadio();
  const [accountViewMode, setAccountViewMode] = useState<'firebase' | 'library'>('firebase');

  // Central tab navigation state
  const [activeTab, setActiveTab] = useState<
    'home' | 'movies' | 'series' | 'channels' | 'matches' | 'news' | 'radio' | 'trending' | 'search' | 'categories' | 'watchlist' | 'membership' | 'advertise' | 'account' | 'admin'
  >('home');
  const [footballInitialSection, setFootballInitialSection] = useState<FootballSectionId>('home');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [membershipConfig, setMembershipConfig] = useState<MembershipConfig>(DEFAULT_MEMBERSHIP_CONFIG);

  // Search initial query/category state - default to Movies
  const [searchInitialQuery, setSearchInitialQuery] = useState<string>('');
  const [searchInitialCategory, setSearchInitialCategory] = useState<string>('Movies');
  const [headerSearchQuery, setHeaderSearchQuery] = useState<string>('');

  // Loaded Application Data
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [firestoreMovies, setFirestoreMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [channels, setChannels] = useState<TVChannelItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [user, setUser] = useState<UserProfile>(getStoredUserProfile());
  const [developer, setDeveloper] = useState<DeveloperProfile>(getStoredDeveloperProfile());
  const [watchHistory, setWatchHistory] = useState<WatchHistoryEntry[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [downloads, setDownloads] = useState<DownloadedItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(getStoredSettings());

  // Active Playback Contexts
  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<SeriesItem | null>(null);
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(1);
  const [selectedEpisodeNumber, setSelectedEpisodeNumber] = useState<number>(1);
  const [selectedChannel, setSelectedChannel] = useState<TVChannelItem | null>(null);

  // Startup readiness gates (keep pure-black logo until behind-the-scenes feeds load)
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [homeDataReady, setHomeDataReady] = useState<boolean>(false);
  const [firestoreMoviesReady, setFirestoreMoviesReady] = useState<boolean>(false);
  const [isSubscribeModalOpen, setIsSubscribeModalOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [isDeveloperPortalOpen, setIsDeveloperPortalOpen] = useState<boolean>(false);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState<boolean>(false);
  const [isPrivacyPrefsOpen, setIsPrivacyPrefsOpen] = useState<boolean>(false);
  const [previewQuickItem, setPreviewQuickItem] = useState<MovieItem | SeriesItem | null>(null);
  const [threeDStageState, setThreeDStageState] = useState<{ isOpen: boolean; model: StageModelId }>({
    isOpen: false,
    model: 'projector',
  });

  // Trigger replay of MediaCoreTV cinematic loading animation
  const handleReplayIntro = () => {
    setIsLoading(true);
  };

  // Refresh all state from repositories
  const refreshAppData = () => {
    const loadedMovies = getStoredMovies();
    const loadedSeries = getStoredSeries();
    const loadedChannels = getStoredChannels();
    const loadedPlans = getStoredPlans();
    const loadedUser = getStoredUserProfile();
    const loadedDev = getStoredDeveloperProfile();
    const loadedHistory = getStoredWatchHistory();
    const loadedWatchlist = getStoredWatchlist();
    const loadedDownloads = getStoredDownloads();
    const loadedNotifs = getStoredNotifications();
    const loadedSettings = getStoredSettings();

    setMovies(loadedMovies);
    setSeries(loadedSeries);
    setChannels(loadedChannels);
    setPlans(loadedPlans);
    setUser(loadedUser);
    setDeveloper(loadedDev);
    setWatchHistory(loadedHistory);
    setWatchlist(loadedWatchlist);
    setDownloads(loadedDownloads);
    setNotifications(loadedNotifs);
    setSettings(loadedSettings);

    setCategories([
      { id: 'cat_agasobanuye', name: 'Agasobanuye', slug: 'agasobanuye', icon: '🇷🇼', isActive: true },
      { id: 'cat_action', name: 'Action', slug: 'action', icon: '💥', isActive: true },
      { id: 'cat_drama', name: 'Drama', slug: 'drama', icon: '🎭', isActive: true },
      { id: 'cat_scifi', name: 'Sci-Fi', slug: 'sci-fi', icon: '🚀', isActive: true },
      { id: 'cat_crime', name: 'Crime & Thriller', slug: 'crime', icon: '🕵️', isActive: true },
      { id: 'cat_rwandan', name: 'Rwandan Cinema', slug: 'rwandan-cinema', icon: '🇷🇼', isActive: true },
      { id: 'cat_romance', name: 'Romance', slug: 'romance', icon: '❤️', isActive: true },
      { id: 'cat_comedy', name: 'Comedy', slug: 'comedy', icon: '😂', isActive: true },
      { id: 'cat_anime', name: 'Anime', slug: 'anime', icon: '⚡', isActive: true }
    ]);
  };

  useEffect(() => {
    refreshAppData();
    const unsubAnalytics = subscribeAnalyticsSettings(() => {});
    const unsubMembership = subscribeMembershipConfig((cfg) => {
      setMembershipConfig(cfg);
    });
    const unsubFirestoreMovies = subscribePublishedFirestoreMovies((docs) => {
      const mapped: MovieItem[] = docs.map((d) => ({
        id: d.id,
        slug: d.slug || d.id,
        title: d.title,
        description: d.description || '',
        posterUrl: d.posterUrl || d.logoUrl || '',
        backdropUrl: d.backdropUrl || d.posterUrl || '',
        trailerUrl: d.trailerUrl || '',
        videoUrl: d.videoUrl || '',
        lowVideoUrl: d.lowVideoUrl,
        midVideoUrl: d.midVideoUrl,
        hdVideoUrl: d.hdVideoUrl,
        downloadEnabled: Boolean(d.downloadEnabled),
        year: d.year || new Date().getFullYear(),
        duration: d.duration || '—',
        genres: Array.isArray(d.genres) && d.genres.length > 0 ? d.genres : [d.type_category || 'Movie'],
        language: d.language || 'English',
        country: d.country || 'International',
        director: d.umusobanuzi || '—',
        cast: [],
        rating: Number(d.rating || 0),
        ageRating: d.ageRating || 'PG-13',
        quality: d.quality || 'HD',
        isFeatured: Boolean(d.isFeatured || d.isHeroFeatured),
        isPopular: Boolean(d.isPopular || d.isTrending),
        status: (d.status === 'DRAFT' || d.status === 'UNPUBLISHED' ? d.status : 'PUBLISHED'),
        access: d.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
        createdAt: d.createdAt || new Date().toISOString(),
        updatedAt: d.updatedAt || new Date().toISOString(),
        ...(d.tmdbId ? { tmdbId: d.tmdbId } : {}),
        ...(d.source ? { source: d.source } : {}),
      } as MovieItem));
      setFirestoreMovies(mapped);
      setFirestoreMoviesReady(true);
    });
    return () => {
      unsubAnalytics();
      unsubMembership();
      unsubFirestoreMovies();
    };
  }, []);

  useActivityTracker(activeTab, firebaseUser, Boolean(headerSearchQuery.trim()));

  // Track SPA page views cleanly in GA4 (deduplicated against StrictMode & no URL PII)
  useEffect(() => {
    const authState = firebaseUser ? 'signed_in' : 'guest';
    let pagePath = '/';
    let pageTitle = 'PLAYBOX — Movies, Series, Live TV, Radio & Live Football';
    let contentType: string | undefined;
    let contentId: string | undefined;

    if (activeTab === 'movies') {
      if (selectedMovie) {
        pagePath = `/movies/watch/${encodeURIComponent(selectedMovie.slug || selectedMovie.id)}`;
        pageTitle = `${selectedMovie.title} — Watch | PLAYBOX`;
        contentType = 'movie';
        contentId = selectedMovie.id;
      } else {
        pagePath = '/movies';
        pageTitle = 'Movies — PLAYBOX';
      }
    } else if (activeTab === 'series') {
      const ser = selectedSeries || series[0];
      if (ser) {
        pagePath = `/series/watch/${encodeURIComponent(ser.id)}/s${selectedSeasonNumber}e${selectedEpisodeNumber}`;
        pageTitle = `${ser.title} S${selectedSeasonNumber}E${selectedEpisodeNumber} — Watch | PLAYBOX`;
        contentType = 'episode';
        contentId = ser.id;
      } else {
        pagePath = '/series';
        pageTitle = 'TV Series — PLAYBOX';
      }
    } else if (activeTab === 'channels') {
      pagePath = selectedChannel ? `/tv/${encodeURIComponent(selectedChannel.id)}` : '/tv';
      pageTitle = selectedChannel ? `${selectedChannel.name} — Live TV | PLAYBOX` : 'Live TV — PLAYBOX';
      contentType = selectedChannel ? 'live_tv' : undefined;
      contentId = selectedChannel?.id;
    } else if (activeTab === 'radio') {
      pagePath = '/radio';
      pageTitle = 'FM Radio — PLAYBOX';
    } else if (activeTab === 'matches') {
      pagePath = selectedMatchId ? `/football/match/${encodeURIComponent(selectedMatchId)}` : '/football';
      pageTitle = 'Football Portal — PLAYBOX';
      contentId = selectedMatchId || undefined;
    } else if (activeTab === 'news') {
      pagePath = '/football/news';
      pageTitle = 'Football News — PLAYBOX';
    } else if (activeTab === 'trending') {
      pagePath = '/trending';
      pageTitle = 'Trending — PLAYBOX';
    } else if (activeTab === 'search') {
      pagePath = '/search';
      pageTitle = 'Search — PLAYBOX';
    } else if (activeTab === 'categories') {
      pagePath = '/categories';
      pageTitle = 'Categories — PLAYBOX';
    } else if (activeTab === 'watchlist') {
      pagePath = '/watchlist';
      pageTitle = 'My Watchlist — PLAYBOX';
    } else if (activeTab === 'membership') {
      pagePath = '/membership';
      pageTitle = 'PLAYBOX PLUS Membership — PLAYBOX';
    } else if (activeTab === 'advertise') {
      pagePath = '/advertise';
      pageTitle = 'Advertise With Us — PLAYBOX';
    } else if (activeTab === 'account') {
      pagePath = '/account';
      pageTitle = 'Account — PLAYBOX';
    } else if (activeTab === 'admin') {
      pagePath = '/admin';
      pageTitle = 'Admin Console — PLAYBOX';
    }

    trackGaPageView({
      pagePath,
      pageTitle,
      section: activeTab,
      contentType,
      contentId,
      authState,
    });
  }, [
    activeTab,
    selectedMovie?.id,
    selectedMovie?.title,
    selectedMovie?.slug,
    selectedSeries?.id,
    selectedSeries?.title,
    series,
    selectedSeasonNumber,
    selectedEpisodeNumber,
    selectedChannel?.id,
    selectedChannel?.name,
    selectedMatchId,
    firebaseUser,
  ]);

  // Handler to toggle watchlist
  const handleToggleWatchlist = (id: string) => {
    const updated = toggleWatchlistItem(id);
    setWatchlist(updated);
    setUser((prev) => ({ ...prev, watchlist: updated }));
    if (firebaseUser) {
      const movieMatch = movies.find((m) => m.id === id);
      const seriesMatch = !movieMatch ? series.find((s) => s.id === id) : undefined;
      const target = movieMatch || seriesMatch;
      syncCloudWatchlist({
        itemId: id,
        itemType: seriesMatch ? 'series' : 'movie',
        title: target?.title || id,
        imageUrl: target?.posterUrl || '',
      }).catch(() => {});
    }
  };

  // Handler to record watch progress
  const handleRecordProgress = (entry: WatchHistoryEntry) => {
    saveWatchHistoryEntry(entry);
    setWatchHistory(getStoredWatchHistory());
    if (firebaseUser) {
      syncCloudProgress({
        contentId: entry.contentId,
        type: entry.type,
        title: entry.title,
        posterUrl: entry.posterUrl || '',
        videoUrl: entry.videoUrl,
        seriesId: entry.seriesId,
        seasonNumber: entry.seasonNumber,
        episodeNumber: entry.episodeNumber,
        currentTime: entry.currentTime,
        duration: entry.duration,
        progressPercent: entry.progressPercent,
        lastWatched: entry.lastWatched || new Date().toISOString(),
      }).catch(() => {});
    }
  };

  // Handler to download item
  const handleDownload = (item: DownloadedItem) => {
    addDownloadItem(item);
    setDownloads(getStoredDownloads());
  };

  // Open search split view - defaults to Movies
  const handleOpenSearch = (category: string = 'Movies') => {
    setSearchInitialCategory(category);
    setActiveTab('search');
  };

  // Memoized featured collections to prevent unnecessary child re-renders
  const featuredMovies = useMemo(() => movies.filter((m) => m.isFeatured), [movies]);
  const featuredSeries = useMemo(() => series.filter((s) => s.isFeatured), [series]);

  // Stable loading completion callback
  const handleCompleteLoading = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleHomeDataReady = useCallback(() => {
    setHomeDataReady(true);
  }, []);

  const isAppDataReady = (activeTab !== 'home' || homeDataReady) && firestoreMoviesReady;

  // Watchlist full items for Account Dashboard
  const watchlistFullItems: (MovieItem | SeriesItem)[] = useMemo(() => [
    ...movies.filter((m) => watchlist.includes(m.id)),
    ...series.filter((s) => watchlist.includes(s.id))
  ], [movies, series, watchlist]);

  const combinedCatalogMovies = useMemo(() => {
    const seen = new Set<string>();
    const out: MovieItem[] = [];
    for (const m of [...firestoreMovies, ...movies]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        out.push(m);
      }
    }
    return out;
  }, [firestoreMovies, movies]);

  const hasVisibleRadioMiniPlayer = Boolean(
    activeRadioStation && !isRadioMiniDismissed && activeTab !== 'radio'
  );

  // Reflect signed-in Firebase profile & admin-granted tier in header/mobile displays
  const effectiveUser: UserProfile = useMemo(() => {
    if (!firebaseUser) return user;
    const isPlus = authProfile?.membershipType === 'PLUS' && authProfile?.accountStatus !== 'SUSPENDED';
    return {
      ...user,
      id: firebaseUser.uid,
      name: authProfile?.displayName || firebaseUser.displayName || user.name,
      email: firebaseUser.email || user.email,
      avatarUrl: authProfile?.photoURL || firebaseUser.photoURL || user.avatarUrl,
      role: isAdmin ? 'ADMIN' : 'USER',
      ...(isPlus
        ? {
            subscription: {
              id: `plus_${firebaseUser.uid}`,
              userId: firebaseUser.uid,
              planId: 'plus',
              planName: 'PLAYBOX PLUS',
              status: 'ACTIVE' as const,
              startDate: authProfile?.registrationDate || new Date().toISOString(),
              expiryDate: '2099-12-31T23:59:59.000Z',
              paymentMethod: 'FREE_TRIAL' as const,
            },
          }
        : {}),
    };
  }, [firebaseUser, authProfile, isAdmin, user]);

  return (
    <div className="relative min-h-screen bg-[#090d18] text-slate-100 font-sans selection:bg-[#7c94ff] selection:text-slate-950 overflow-x-clip flex flex-col select-none rwanda-ambient-bg">
      
      {/* ==========================================
          1. TOP NAVIGATION HEADER
          ========================================== */}
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab === 'matches') {
            setFootballInitialSection('home');
            setSelectedMatchId(null);
          } else if (tab === 'news') {
            setFootballInitialSection('news');
            setSelectedMatchId(null);
          }
          setActiveTab(tab as any);
        }}
        searchQuery={headerSearchQuery}
        onSearchChange={(q) => setHeaderSearchQuery(q)}
        onSearchSubmit={(q) => {
          setSearchInitialQuery(q);
          if (activeTab !== 'home') {
            setActiveTab('search');
          }
        }}
        onOpenSearch={() => handleOpenSearch('Movies')}
        onOpenSubscribe={() => setActiveTab('membership')}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        onOpenDeveloper={() => setIsDeveloperPortalOpen(true)}
        onOpenRequestModal={() => setIsRequestModalOpen(true)}
        onReplayIntro={handleReplayIntro}
        onAdAction={(btn) => {
          const dest = (btn.destination || '').trim();
          if (btn.actionType === 'premium') {
            setActiveTab('membership');
            return;
          }
          if (btn.actionType === 'movie') {
            const match = movies.find((m) => m.id === dest) || firestoreMovies.find((m) => m.id === dest);
            if (match) setSelectedMovie(match);
            else setSelectedMovie(null);
            setActiveTab('movies');
            return;
          }
          if (btn.actionType === 'series') {
            const match = series.find((s) => s.id === dest);
            if (match) setSelectedSeries(match);
            setActiveTab('series');
            return;
          }
          if (btn.actionType === 'url' && (dest.startsWith('https://') || dest.startsWith('http://'))) {
            window.open(dest, '_blank', 'noopener,noreferrer');
            return;
          }
          const allowedTabs = new Set(['home', 'movies', 'series', 'channels', 'matches', 'news', 'radio', 'membership', 'watchlist', 'account']);
          if (allowedTabs.has(dest)) {
            setActiveTab(dest as any);
          } else {
            setActiveTab('membership');
          }
        }}
        user={effectiveUser}
        watchlistCount={watchlist.length}
        notifications={notifications}
      />

      {/* ==========================================
          2. LEFT VERTICAL ICON SIDEBAR (DESKTOP)
          ========================================== */}
      <SideDock
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab === 'matches') {
            setFootballInitialSection('home');
            setSelectedMatchId(null);
          } else if (tab === 'news') {
            setFootballInitialSection('news');
            setSelectedMatchId(null);
          }
          setActiveTab(tab as any);
        }}
        onOpenSearch={() => handleOpenSearch('Movies')}
        onOpenChat={() => setIsChatOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        onOpenSubscribe={() => setActiveTab('membership')}
        onOpen3DStage={() =>
          setThreeDStageState({
            isOpen: true,
            model: activeTab === 'matches' ? 'trophy' : activeTab === 'channels' ? 'satellite' : 'projector',
          })
        }
      />

      {/* ==========================================
          3. MAIN CONTENT ROUTER & VIEWPORT
          ========================================== */}
      <main
        className={`flex-1 w-full transition-all pl-0 md:pl-[88px] md:pb-0 ${
          activeRadioStation && !isRadioMiniDismissed && activeTab !== 'radio'
            ? 'pb-24 md:pb-24'
            : 'pb-6'
        }`}
      >
        
        {/* VIEW 1: HOME STREAMING HUB */}
        {activeTab === 'home' && (
          <HomeStreamingView
            featuredSeries={featuredSeries}
            featuredMovies={featuredMovies}
            allSeries={series}
            allMovies={movies}
            liveChannels={channels}
            watchHistory={watchHistory}
            user={user}
            searchQuery={headerSearchQuery}
            onClearSearch={() => setHeaderSearchQuery('')}
            onSelectMovie={(movie) => {
              setSelectedMovie(movie);
              setActiveTab('movies');
            }}
            onSelectSeries={(ser, seasonNum = 1, epNum = 1) => {
              setSelectedSeries(ser);
              setSelectedSeasonNumber(seasonNum);
              setSelectedEpisodeNumber(epNum);
              setActiveTab('series');
            }}
            onSelectChannel={(ch) => {
              setSelectedChannel(ch);
              setActiveTab('channels');
            }}
            onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
            onOpenSearch={() => handleOpenSearch('Movies')}
            onToggleWatchlist={handleToggleWatchlist}
            onQuickPreview={(item) => setPreviewQuickItem(item)}
            onOpenMatches={(section) => {
              setFootballInitialSection((section as FootballSectionId) || 'home');
              setSelectedMatchId(null);
              setActiveTab('matches');
            }}
            onOpenMatchId={(matchId) => {
              setFootballInitialSection('home');
              setSelectedMatchId(matchId);
              setActiveTab('matches');
            }}
            onOpenNews={() => {
              setFootballInitialSection('news');
              setSelectedMatchId(null);
              setActiveTab('news');
            }}
            onOpenRadio={() => setActiveTab('radio')}
            onViewAllMovies={() => setActiveTab('movies')}
            onViewAllSeries={() => setActiveTab('series')}
            onViewAllChannels={() => setActiveTab('channels')}
            onOpenRequestModal={() => setIsRequestModalOpen(true)}
            onInitialDataReady={handleHomeDataReady}
          />
        )}

        {/* VIEW 2: LIVE TV BROADCAST PAGE WITH DEDICATED TV SEARCH TAB */}
        {activeTab === 'channels' && (
          <LiveTVPage
            channels={channels}
            initialChannelId={selectedChannel?.id}
            onBack={() => setActiveTab('home')}
          />
        )}

        {/* VIEW 2B: AGASOBANUYE FOOTBALL PORTAL & NEWS */}
        {(activeTab === 'matches' || activeTab === 'news') && (
          <FootballPortal
            initialSection={activeTab === 'news' ? 'news' : footballInitialSection}
            initialMatchId={selectedMatchId}
            onClearInitialMatch={() => setSelectedMatchId(null)}
            onBack={() => setActiveTab('home')}
            onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
          />
        )}

        {/* VIEW 3: SEARCH & MOVIES SPLIT VIEW */}
        {(activeTab === 'search' || activeTab === 'trending') && (
          <MovieSearchSplitView
            movies={movies}
            series={series}
            channels={channels}
            user={user}
            initialQuery={searchInitialQuery}
            initialCategory={activeTab === 'trending' ? 'Trending' : searchInitialCategory || 'Movies'}
            onSelectMovie={(movie) => {
              setSelectedMovie(movie);
              setActiveTab('movies');
            }}
            onSelectSeries={(ser, seasonNum = 1, epNum = 1) => {
              setSelectedSeries(ser);
              setSelectedSeasonNumber(seasonNum);
              setSelectedEpisodeNumber(epNum);
              setActiveTab('series');
            }}
            onSelectChannel={(ch) => {
              setSelectedChannel(ch);
              setActiveTab('channels');
            }}
            onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
            onToggleWatchlist={handleToggleWatchlist}
            onOpenMovieDetails={(item) => setPreviewQuickItem(item)}
          />
        )}

        {/* VIEW 3: MOVIES EXPLORER / DEDICATED WATCH PAGE */}
        {activeTab === 'movies' && (
          <div>
            {selectedMovie ? (
              <MovieWatchPage
                movie={selectedMovie}
                allMovies={movies}
                user={user}
                onBack={() => setSelectedMovie(null)}
                onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
                onSelectMovie={(mov) => setSelectedMovie(mov)}
                onToggleWatchlist={handleToggleWatchlist}
                isWatchlisted={watchlist.includes(selectedMovie.id)}
              />
            ) : (
              <MoviesDiscoveryPage
                movies={firestoreMovies}
                series={series}
                channels={channels}
                user={user}
                watchlist={watchlist}
                onSelectMovie={(movie) => {
                  setSelectedMovie(movie);
                }}
                onSelectSeries={(ser, seasonNum = 1, epNum = 1) => {
                  setSelectedSeries(ser);
                  setSelectedSeasonNumber(seasonNum);
                  setSelectedEpisodeNumber(epNum);
                  setActiveTab('series');
                }}
                onSelectChannel={(ch) => {
                  setSelectedChannel(ch);
                }}
                onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
                onToggleWatchlist={handleToggleWatchlist}
                onOpenMovieDetails={(item) => setPreviewQuickItem(item)}
              />
            )}
          </div>
        )}

        {/* VIEW 4: TV SERIES & SEASONS WATCH VIEW */}
        {activeTab === 'series' && (
          <SeriesWatchPage
            series={selectedSeries || series[0]}
            allSeries={series}
            initialSeasonNumber={selectedSeasonNumber}
            initialEpisodeNumber={selectedEpisodeNumber}
            user={user}
            onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
            onSelectSeries={(ser, seaNum = 1, epNum = 1) => {
              setSelectedSeries(ser);
              setSelectedSeasonNumber(seaNum);
              setSelectedEpisodeNumber(epNum);
            }}
            onRecordProgress={handleRecordProgress}
            onDownloadEpisode={handleDownload}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {/* VIEW 5: FM RADIO LIVE TUNER PAGE */}
        {activeTab === 'radio' && (
          <FMRadioPage onBackToHome={() => setActiveTab('home')} />
        )}

        {/* VIEW 6: CATEGORIES & GENRES VIEW */}
        {activeTab === 'categories' && (
          <CategoriesView
            categories={categories}
            movies={movies}
            series={series}
            onSelectMovie={(mov) => {
              setSelectedMovie(mov);
              setActiveTab('movies');
            }}
            onSelectSeries={(ser, seasonNum = 1, epNum = 1) => {
              setSelectedSeries(ser);
              setSelectedSeasonNumber(seasonNum);
              setSelectedEpisodeNumber(epNum);
              setActiveTab('series');
            }}
          />
        )}

        {/* VIEW 6B: PLAYBOX FREE & PLUS MEMBERSHIP PAGE */}
        {activeTab === 'membership' && (
          <MembershipPage
            config={membershipConfig}
            onNavigateHome={() => setActiveTab('home')}
            onNavigateAccount={() => setActiveTab('account')}
          />
        )}

        {/* VIEW 6C: PLAYBOX REAL-TIME ADVERTISER PORTAL */}
        {activeTab === 'advertise' && (
          <AdvertiserPortalPage onBackHome={() => setActiveTab('home')} />
        )}

        {/* VIEW 7: USER ACCOUNT, PERSONALIZATION, SUBSCRIPTION & WATCHLIST DASHBOARD */}
        {(activeTab === 'account' || activeTab === 'watchlist') && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#091228] border border-white/10 w-full sm:w-auto sm:inline-flex">
              <button
                type="button"
                onClick={() => setAccountViewMode('firebase')}
                className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  accountViewMode === 'firebase'
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-[0_0_16px_rgba(99,102,241,0.35)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Account &amp; Profile
              </button>
              <button
                type="button"
                onClick={() => setAccountViewMode('library')}
                className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  accountViewMode === 'library'
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-[0_0_16px_rgba(99,102,241,0.35)]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Plans &amp; Downloads
              </button>
            </div>

            {accountViewMode === 'firebase' ? (
              <FirebaseAccountPage
                onOpenAdmin={() => setActiveTab('admin')}
                onOpenMembership={() => setActiveTab('membership')}
                membershipConfig={membershipConfig}
              />
            ) : (
              <UserAccountDashboard
                user={effectiveUser}
                watchHistory={watchHistory}
                watchlistItems={watchlistFullItems}
                downloads={downloads}
                notifications={notifications}
                onSelectMovie={(mov) => {
                  setSelectedMovie(mov);
                  setActiveTab('movies');
                }}
                onSelectSeries={(ser, seaNum = 1, epNum = 1) => {
                  setSelectedSeries(ser);
                  setSelectedSeasonNumber(seaNum);
                  setSelectedEpisodeNumber(epNum);
                  setActiveTab('series');
                }}
                onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
                onRefreshData={refreshAppData}
                onToggleWatchlist={handleToggleWatchlist}
              />
            )}
          </div>
        )}

        {/* VIEW 8: ADMIN CONTROL DASHBOARD */}
        {activeTab === 'admin' && (
          <AdminDashboard
            movies={movies}
            series={series}
            channels={channels}
            plans={plans}
            settings={settings}
            developer={developer}
            onUpdateDeveloper={(dev) => setDeveloper(dev)}
            onOpenDeveloperPreview={() => setIsDeveloperPortalOpen(true)}
            onRefreshData={refreshAppData}
            onExitAdmin={() => setActiveTab('home')}
          />
        )}

        {/* Unified Footer */}
        {activeTab !== 'admin' && (
          <Footer
            onOpenAdmin={() => setActiveTab('admin')}
            setActiveTab={(tab) => setActiveTab(tab as any)}
            onOpenSubscribe={() => setIsSubscribeModalOpen(true)}
            onOpenSettings={() => setIsSettingsModalOpen(true)}
            onOpenDeveloper={() => setIsDeveloperPortalOpen(true)}
            onReplayIntro={handleReplayIntro}
            onOpenPrivacyPreferences={() => setIsPrivacyPrefsOpen(true)}
          />
        )}

      </main>

      {/* Persistent Global Radio Mini-Player */}
      {activeTab !== 'admin' && (
        <RadioMiniPlayer
          hideOnRadioPage={activeTab === 'radio'}
          onOpenRadioPage={() => setActiveTab('radio')}
        />
      )}

      {/* Lazy-Loaded PLAYBOX AI — Smart Entertainment Assistant */}
      {activeTab !== 'admin' && !isLoading && (
        <Suspense fallback={null}>
          <PlayboxAIAssistant
            currentPage={activeTab}
            currentContentTitle={
              selectedMovie?.title || selectedSeries?.title || selectedChannel?.name || undefined
            }
            hasRadioMiniPlayer={hasVisibleRadioMiniPlayer}
            movies={combinedCatalogMovies}
            series={series}
            channels={channels}
            onOpenMovie={(mov) => {
              setSelectedMovie(mov);
              setActiveTab('movies');
            }}
            onOpenSeries={(ser) => {
              setSelectedSeries(ser);
              setSelectedSeasonNumber(1);
              setSelectedEpisodeNumber(1);
              setActiveTab('series');
            }}
            onOpenChannel={(ch) => {
              setSelectedChannel(ch);
              setActiveTab('channels');
            }}
            onOpenMatch={(matchId) => {
              setFootballInitialSection('home');
              setSelectedMatchId(matchId);
              setActiveTab('matches');
            }}
            onNavigateTab={(tab) => {
              if (tab === 'matches') {
                setFootballInitialSection('home');
                setSelectedMatchId(null);
              } else if (tab === 'news') {
                setFootballInitialSection('news');
                setSelectedMatchId(null);
              }
              setActiveTab(tab);
            }}
            onSearchMovie={(query) => {
              setSearchInitialCategory('Movies');
              setSearchInitialQuery(query);
              setActiveTab('search');
            }}
          />
        </Suspense>
      )}

      {/* ==========================================
          5. SETTINGS & ACCOUNT / PAYMENTS HUB MODAL
          ========================================== */}
      <SettingsHubModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        user={user}
        plans={plans}
        downloads={downloads}
        onOpenSubscribe={() => {
          setIsSettingsModalOpen(false);
          setActiveTab('membership');
        }}
        onOpenAdmin={() => {
          setIsSettingsModalOpen(false);
          setActiveTab('admin');
        }}
        onRefreshData={refreshAppData}
        onReplayIntro={handleReplayIntro}
      />

      {/* ==========================================
          MODALS & OVERLAYS
          ========================================== */}
      
      {/* Membership Preview Modal (Launch Mode Aware) */}
      <SubscriptionModal
        isOpen={isSubscribeModalOpen}
        onClose={() => setIsSubscribeModalOpen(false)}
        plans={plans}
        user={user}
        membershipConfig={membershipConfig}
        onOpenMembershipPage={() => setActiveTab('membership')}
        onSuccess={() => {
          refreshAppData();
        }}
      />

      {/* Movie / Series Quick Preview Modal */}
      <MovieDetailsModal
        item={previewQuickItem}
        isOpen={Boolean(previewQuickItem)}
        onClose={() => setPreviewQuickItem(null)}
        user={user}
        onPlayMovie={(mov) => {
          setSelectedMovie(mov);
          setActiveTab('movies');
        }}
        onPlaySeries={(ser) => {
          setSelectedSeries(ser);
          setSelectedSeasonNumber(1);
          setSelectedEpisodeNumber(1);
          setActiveTab('series');
        }}
        onToggleWatchlist={handleToggleWatchlist}
      />

      {/* Community Live Chat Modal */}
      <CommunityChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        user={user}
        currentTitle={selectedMovie?.title || selectedChannel?.name || 'PLAYBOX'}
      />

      {/* Request Movie Modal ("Saba Filime" - Agasobanuye Free Feature) */}
      <RequestMovieModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
      />

      {/* Developer Portal & Direct Contacts Modal */}
      <DeveloperPortalModal
        isOpen={isDeveloperPortalOpen}
        onClose={() => setIsDeveloperPortalOpen(false)}
        developer={developer}
      />

      {/* Interactive 3D Cinema & Sports Studio Stage (Three.js) */}
      <ThreeDCinemaStage
        isOpen={threeDStageState.isOpen}
        initialModel={threeDStageState.model}
        onClose={() => setThreeDStageState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Firebase Authentication Modal (Google + Email/Password + Forgot Password) */}
      <FirebaseAuthModal />

      {/* 7-Step Personalization Onboarding Wizard */}
      <OnboardingWizardModal channels={channels} />

      {/* Analytics & Privacy Consent Controls */}
      <AnalyticsConsentBanner
        isOpenOverride={isPrivacyPrefsOpen}
        onCloseOverride={() => setIsPrivacyPrefsOpen(false)}
        hideWhileLoading={isLoading}
      />

      {/* ==========================================
          6. PLAYBOX LIGHTWEIGHT STARTUP ANIMATION
          ========================================== */}
      <MediaCoreLoading
        isOpen={isLoading}
        isReady={isAppDataReady}
        onComplete={handleCompleteLoading}
        minDuration={1200}
        maxWaitMs={12000}
        allowSkip={false}
      />

    </div>
  );
}
