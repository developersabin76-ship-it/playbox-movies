import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Trophy,
  Tv,
  Radio as RadioIcon,
  X,
  Sliders,
  Play,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { signInWithGoogleAccount } from '../services/firebaseUserService';
import { TMDB_GENRE_MAP } from '../data/personalizationOptions';
import {
  TmdbItem,
  getTmdbPosterUrl,
  getTmdbTitle,
  NO_POSTER_PLACEHOLDER,
} from '../services/tmdbService';
import { FootballMatchItem, FootballOverviewData } from '../services/footballService';
import { RadioBrowserStation } from '../services/radioBrowserService';
import { TVChannelItem } from '../types';

interface PersonalizedHomeShelfProps {
  tmdbMovies: TmdbItem[];
  tmdbSeries: TmdbItem[];
  channels: TVChannelItem[];
  radioStations: RadioBrowserStation[];
  footballData: FootballOverviewData | null;
  onSelectTmdbItem: (item: TmdbItem) => void;
  onPlayTrailer: (item: TmdbItem) => void;
  onSelectChannel: (ch: TVChannelItem) => void;
  onOpenRadio: () => void;
  onOpenMatchId?: (matchId: string) => void;
  onOpenMatches?: () => void;
}

export const PersonalizedHomeShelf: React.FC<PersonalizedHomeShelfProps> = ({
  tmdbMovies,
  tmdbSeries,
  channels,
  radioStations,
  footballData,
  onSelectTmdbItem,
  onPlayTrailer,
  onSelectChannel,
  onOpenRadio,
  onOpenMatchId,
  onOpenMatches,
}) => {
  const { firebaseUser, profile, openAuthModal, openOnboarding, dismissRecommendation, refreshUserState } = useAuth();
  const [googleBusy, setGoogleBusy] = useState(false);

  const dismissedSet = useMemo(
    () => new Set(profile?.dismissedRecommendationIds || []),
    [profile?.dismissedRecommendationIds]
  );

  // Rule-based movie recommendations ranked by selected genres
  const preferredGenreIds = useMemo(() => {
    const out = new Set<number>();
    (profile?.movieGenres || []).forEach((g) => {
      const id = TMDB_GENRE_MAP[g];
      if (id) out.add(id);
    });
    return out;
  }, [profile?.movieGenres]);

  const preferredSeriesGenreIds = useMemo(() => {
    const out = new Set<number>();
    (profile?.seriesGenres || []).forEach((g) => {
      const id = TMDB_GENRE_MAP[g];
      if (id) out.add(id);
    });
    return out;
  }, [profile?.seriesGenres]);

  const recommendedMovies = useMemo(() => {
    if (!profile || preferredGenreIds.size === 0) return [];
    return tmdbMovies
      .filter((m) => !dismissedSet.has(`tmdb_${m.id}`))
      .map((m) => {
        const gids = (m as any).genre_ids || [];
        const score = Array.isArray(gids)
          ? gids.filter((id: number) => preferredGenreIds.has(id)).length
          : 0;
        return { item: m, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .slice(0, 6);
  }, [profile, tmdbMovies, preferredGenreIds, dismissedSet]);

  const topGenreName = profile?.movieGenres?.[0];
  const topGenreMovies = useMemo(() => {
    if (!topGenreName) return [];
    const targetId = TMDB_GENRE_MAP[topGenreName];
    if (!targetId) return [];
    return tmdbMovies
      .filter((m) => {
        const gids = (m as any).genre_ids || [];
        return (
          !dismissedSet.has(`tmdb_${m.id}`) &&
          Array.isArray(gids) &&
          gids.includes(targetId)
        );
      })
      .slice(0, 6);
  }, [topGenreName, tmdbMovies, dismissedSet]);

  const recommendedSeries = useMemo(() => {
    if (!profile || preferredSeriesGenreIds.size === 0) return [];
    return tmdbSeries
      .filter((s) => !dismissedSet.has(`tmdb_tv_${s.id}`))
      .map((s) => {
        const gids = (s as any).genre_ids || [];
        const score = Array.isArray(gids)
          ? gids.filter((id: number) => preferredSeriesGenreIds.has(id)).length
          : 0;
        return { item: s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .slice(0, 6);
  }, [profile, tmdbSeries, preferredSeriesGenreIds, dismissedSet]);

  const matchingMatches = useMemo(() => {
    if (!profile || !footballData) return [];
    const teamNames = (profile.favoriteTeams || []).map((t) => t.toLowerCase());
    const leagueNames = (profile.favoriteLeagues || []).map((l) => l.toLowerCase());
    if (teamNames.length === 0 && leagueNames.length === 0) return [];

    const pool: FootballMatchItem[] = [
      ...(footballData.live || []),
      ...(footballData.upcoming || []),
      ...(footballData.results || []),
    ];
    const seen = new Set<string>();
    return pool
      .filter((m) => {
        if (seen.has(m.id)) return false;
        const h = (m.home?.name || '').toLowerCase();
        const a = (m.away?.name || '').toLowerCase();
        const lg = (m.leagueName || '').toLowerCase();
        const teamHit = teamNames.some((t) => h.includes(t) || a.includes(t));
        const leagueHit = leagueNames.some((l) => lg.includes(l));
        if (teamHit || leagueHit) {
          seen.add(m.id);
          return true;
        }
        return false;
      })
      .slice(0, 4);
  }, [profile, footballData]);

  const favChannels = useMemo(() => {
    if (!profile || (profile.favoriteTVChannels || []).length === 0) return [];
    const set = new Set(profile.favoriteTVChannels.map((c) => c.toLowerCase()));
    return channels.filter((c) => set.has(c.name.toLowerCase())).slice(0, 6);
  }, [profile, channels]);

  const favRadios = useMemo(() => {
    if (!profile || (profile.favoriteRadioStations || []).length === 0) return [];
    const set = new Set(profile.favoriteRadioStations.map((r) => r.toLowerCase()));
    return radioStations.filter((r) => set.has(r.name.toLowerCase())).slice(0, 6);
  }, [profile, radioStations]);

  // Guest CTA banner (non-blocking, preserves full public homepage)
  if (!firebaseUser || !profile) {
    const handleQuickGoogle = async () => {
      setGoogleBusy(true);
      try {
        const res = await signInWithGoogleAccount();
        await refreshUserState(res.user);
      } catch {
        openAuthModal('login');
      } finally {
        setGoogleBusy(false);
      }
    };

    return (
      <section className="rounded-3xl ag-glass-blue p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-sky-500/35">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500/30 to-violet-600/40 border border-sky-400/50 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-sky-200" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">
              Personalize Your PLAYBOX Experience
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Continue with Google in one click to sync watchlists, follow your teams, and save your account.
            </p>
          </div>
        </div>
        <div className="flex items-center shrink-0 w-full sm:w-auto">
          <button
            type="button"
            disabled={googleBusy}
            onClick={handleQuickGoogle}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-slate-100 text-slate-900 text-xs font-extrabold inline-flex items-center justify-center gap-2.5 shadow-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-900 shrink-0" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z" />
                <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
            )}
            <span>{googleBusy ? 'Connecting...' : 'Continue with Google'}</span>
          </button>
        </div>
      </section>
    );
  }

  const hasAnyInterest =
    (profile.movieGenres?.length || 0) > 0 ||
    (profile.seriesGenres?.length || 0) > 0 ||
    (profile.favoriteTeams?.length || 0) > 0 ||
    (profile.favoriteLeagues?.length || 0) > 0 ||
    (profile.favoriteTVChannels?.length || 0) > 0 ||
    (profile.favoriteRadioStations?.length || 0) > 0;

  if (!hasAnyInterest) {
    return (
      <section className="rounded-3xl ag-glass-purple p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-violet-400/40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-violet-500/25 border border-violet-400/50 flex items-center justify-center shrink-0">
            <Sliders className="w-5 h-5 text-violet-200" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-white">
              Welcome, {profile.displayName}! Pick your interests
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Complete quick setup so your homepage highlights your favorite genres, teams, TV channels &amp; radios.
            </p>
          </div>
        </div>
        <button
          onClick={openOnboarding}
          className="px-4 py-2 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          Customize Feed <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          <h2 className="text-base sm:text-lg font-black text-white">
            Personalized For {profile.displayName}
          </h2>
        </div>
        <button
          onClick={openOnboarding}
          className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-sky-400" /> Update Interests
        </button>
      </div>

      {/* Recommended For You (Movies) */}
      {recommendedMovies.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-sky-300 uppercase tracking-wider">
            Recommended For You
          </h3>
          <div className="flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible sm:pb-0">
            {recommendedMovies.map((item) => (
              <div
                key={item.id}
                onClick={() => onSelectTmdbItem(item)}
                className="group relative aspect-[2/3] w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl overflow-hidden bg-slate-950 border border-white/10 hover:border-sky-400/65 cursor-pointer transition-all shadow-lg"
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
                <div className="absolute inset-0 bg-gradient-to-t from-[#050a18] via-transparent to-transparent" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissRecommendation(`tmdb_${item.id}`);
                  }}
                  title="Not interested"
                  className="absolute top-2 right-2 w-6 h-6 rounded-full bg-slate-950/75 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-1.5">
                  <p className="text-[11px] font-bold text-white leading-tight line-clamp-2">
                    {getTmdbTitle(item)}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayTrailer(item);
                    }}
                    aria-label={`Play ${getTmdbTitle(item)} trailer`}
                    className="w-7 h-7 rounded-full bg-slate-950/80 hover:bg-sky-500 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-white ml-0.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Because You Like {Top Genre} */}
      {topGenreName && topGenreMovies.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-violet-300 uppercase tracking-wider">
            Because You Like {topGenreName} Movies
          </h3>
          <div className="flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible sm:pb-0">
            {topGenreMovies.map((item) => (
              <div
                key={`g_${item.id}`}
                onClick={() => onSelectTmdbItem(item)}
                className="group relative aspect-[2/3] w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl overflow-hidden bg-slate-950 border border-white/10 hover:border-violet-400/65 cursor-pointer transition-all shadow-lg"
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
                <div className="absolute inset-0 bg-gradient-to-t from-[#050a18] via-transparent to-transparent" />
                <p className="absolute bottom-2 left-2 right-2 text-[11px] font-bold text-white leading-tight line-clamp-2">
                  {getTmdbTitle(item)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Series */}
      {recommendedSeries.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-fuchsia-300 uppercase tracking-wider">
            Recommended Series
          </h3>
          <div className="flex overflow-x-auto no-scrollbar mobile-scroll-row gap-3 pb-1 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:overflow-visible sm:pb-0">
            {recommendedSeries.map((item) => (
              <div
                key={`s_${item.id}`}
                onClick={() => onSelectTmdbItem(item)}
                className="group relative aspect-[2/3] w-[42vw] min-w-[144px] max-w-[180px] shrink-0 sm:w-auto sm:min-w-0 sm:max-w-none rounded-2xl overflow-hidden bg-slate-950 border border-white/10 hover:border-fuchsia-400/65 cursor-pointer transition-all shadow-lg"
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
                <div className="absolute inset-0 bg-gradient-to-t from-[#050a18] via-transparent to-transparent" />
                <p className="absolute bottom-2 left-2 right-2 text-[11px] font-bold text-white leading-tight line-clamp-2">
                  {getTmdbTitle(item)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Matches From Your Favourite Teams & Leagues */}
      {matchingMatches.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> Matches From Your Favourite Teams &amp; Leagues
            </h3>
            {onOpenMatches && (
              <button
                onClick={onOpenMatches}
                className="text-xs font-semibold text-emerald-300 hover:text-white cursor-pointer"
              >
                Open Football Portal →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {matchingMatches.map((m) => (
              <button
                key={m.id}
                onClick={() => onOpenMatchId?.(m.id)}
                className="p-3.5 rounded-2xl ag-glass-emerald text-left space-y-2 hover:border-emerald-300 cursor-pointer"
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200">
                  <span className="truncate">{m.leagueName}</span>
                  <span>{m.status === 'LIVE' ? `LIVE ${m.minute || ''}` : m.status}</span>
                </div>
                <div className="text-xs font-bold text-white">
                  {m.home.shortName || m.home.name} {m.home.score ?? '-'} : {m.away.score ?? '-'}{' '}
                  {m.away.shortName || m.away.name}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Favourite TV & Radio quick strips */}
      {(favChannels.length > 0 || favRadios.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {favChannels.length > 0 && (
            <div className="p-4 rounded-3xl ag-glass-purple space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-violet-200 flex items-center gap-1.5">
                <Tv className="w-4 h-4" /> Your Favourite TV Channels
              </h3>
              <div className="flex flex-wrap gap-2">
                {favChannels.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => onSelectChannel(ch)}
                    className="px-3 py-2 rounded-xl bg-slate-950/75 border border-white/10 hover:border-violet-400 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <img
                      src={ch.logo || ch.logoUrl || '/favicon.svg'}
                      alt={ch.name}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 object-contain rounded"
                    />
                    {ch.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {favRadios.length > 0 && (
            <div className="p-4 rounded-3xl ag-glass-blue space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                <RadioIcon className="w-4 h-4" /> Your Favourite Radio Stations
              </h3>
              <div className="flex flex-wrap gap-2">
                {favRadios.map((st) => (
                  <button
                    key={st.stationuuid}
                    onClick={onOpenRadio}
                    className="px-3 py-2 rounded-xl bg-slate-950/75 border border-white/10 hover:border-sky-400 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <img
                      src={st.favicon || '/favicon.svg'}
                      alt={st.name}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 object-contain rounded bg-white p-0.5"
                    />
                    {st.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
