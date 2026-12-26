import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { footballApiService } from '../../football/footballApiService.js';
import { footballNewsService } from '../../football/footballNewsService.js';
import { footballVideoService } from '../../football/footballVideoService.js';
import { getTmdbTrendingForAi, searchTmdbForAi } from '../../tmdbServer.js';
import {
  AiCardItem,
  sanitizePlainText,
  sanitizeToolField,
  sanitizeUrlOrEmpty,
} from './chatValidation.js';
import {
  PLAYBOX_ROUTES_DIRECTORY,
  fetchPublicFirestoreDocument,
  fetchUserScopedSubcollection,
  getLiveMembershipInformation,
  getPlayboxChannelsCatalog,
  getPlayboxMoviesCatalog,
  getPlayboxRadioCatalog,
  getPlayboxSeriesCatalog,
} from './playboxKnowledge.js';

function getFirebaseVerifierAuth() {
  let projectId = '';
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    projectId = String(JSON.parse(raw)?.projectId || '');
  } catch {
    projectId = '';
  }
  if (!projectId || projectId === 'remixed-project-id') return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface ToolExecutionContext {
  firebaseIdToken: string | null;
  verifiedUid: string | null;
  verifiedEmail: string | null;
  verifiedName: string | null;
  collectedCards: AiCardItem[];
  toolCallsExecuted: string[];
}

export async function resolveVerifiedFirebaseCaller(authHeader?: string): Promise<{
  firebaseIdToken: string | null;
  verifiedUid: string | null;
  verifiedEmail: string | null;
  verifiedName: string | null;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { firebaseIdToken: null, verifiedUid: null, verifiedEmail: null, verifiedName: null };
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 20) {
    return { firebaseIdToken: null, verifiedUid: null, verifiedEmail: null, verifiedName: null };
  }
  try {
    const fbAuth = getFirebaseVerifierAuth();
    if (!fbAuth) {
      return { firebaseIdToken: null, verifiedUid: null, verifiedEmail: null, verifiedName: null };
    }
    const decoded = await fbAuth.verifyIdToken(token);
    return {
      firebaseIdToken: token,
      verifiedUid: decoded.uid,
      verifiedEmail: decoded.email || null,
      verifiedName: decoded.name || null,
    };
  } catch {
    return { firebaseIdToken: null, verifiedUid: null, verifiedEmail: null, verifiedName: null };
  }
}

export const PLAYBOX_AI_TOOL_DECLARATIONS = [
  {
    type: 'function' as const,
    name: 'searchMovies',
    description:
      'Search movies, Agasobanuye releases, trailers, genres, or translators (e.g. Rocky Kimomo, Junior Giti) available on PLAYBOX or TMDB.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Movie title, genre (Action, Drama, Agasobanuye), mood, or translator name.',
        },
        agasobanuyeOnly: {
          type: 'boolean',
          description: 'Set true when user asks specifically for Agasobanuye / Kinyarwanda translated movies.',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of movie results (1 to 6).',
        },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'getMovieDetails',
    description: 'Get full details of a specific movie on PLAYBOX by title or movie ID.',
    parameters: {
      type: 'object',
      properties: {
        movieIdOrTitle: {
          type: 'string',
          description: 'Movie document ID or exact/partial title.',
        },
      },
      required: ['movieIdOrTitle'],
    },
  },
  {
    type: 'function' as const,
    name: 'searchSeries',
    description: 'Search TV series, seasons, and multi-episode shows on PLAYBOX.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Series title, genre, or keyword (pass "popular" for top series).',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of series results (1 to 6).',
        },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'getSeriesDetails',
    description: 'Get seasons, episodes, and details for a specific TV series.',
    parameters: {
      type: 'object',
      properties: {
        seriesIdOrTitle: {
          type: 'string',
          description: 'Series ID or title.',
        },
      },
      required: ['seriesIdOrTitle'],
    },
  },
  {
    type: 'function' as const,
    name: 'getTVChannels',
    description:
      'Find Live TV channels available on PLAYBOX (e.g. RBA TV / RTV, KC2, TV10, African & Sports channels).',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Optional channel name, category (Sports, News, Rwandan TV), or country (Rwanda, RW).',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'getRadioStations',
    description:
      'Find Live FM Radio stations on PLAYBOX (Radio Rwanda, KISS FM 102.3, Radio 10, Magic FM, Radio Maria, regional stations, or international FM).',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Station name, genre, or frequency (e.g. "kiss", "sports", "news", "102.3").',
        },
        country: {
          type: 'string',
          description: 'Optional country name or code (default Rwanda / RW).',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'getFootballMatches',
    description: 'Get live football scores, today fixtures, upcoming matches, or recent finished results.',
    parameters: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'One of: "live", "today", "upcoming", "results", or "all".',
        },
        teamOrLeagueQuery: {
          type: 'string',
          description: 'Optional team or league name to filter matches (e.g. "Arsenal", "Premier League", "APR").',
        },
      },
      required: ['filter'],
    },
  },
  {
    type: 'function' as const,
    name: 'getFootballStandings',
    description: 'Get live league table / standings for major football competitions.',
    parameters: {
      type: 'object',
      properties: {
        leagueCode: {
          type: 'string',
          description: 'League code: PL (Premier League), PD (La Liga), SA (Serie A), BL1 (Bundesliga), FL1 (Ligue 1), CL (Champions League). Defaults to PL.',
        },
      },
      required: ['leagueCode'],
    },
  },
  {
    type: 'function' as const,
    name: 'getFootballNews',
    description: 'Get latest football news headlines and recent match highlight videos.',
    parameters: {
      type: 'object',
      properties: {
        includeHighlights: {
          type: 'boolean',
          description: 'Whether to include short highlight clips alongside news.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'getMembershipInformation',
    description:
      'Get current live PLAYBOX FREE and PLAYBOX PLUS membership pricing (USD and RWF), benefits, restrictions, and Launch Mode / Coming Soon status.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'getWebsiteNavigation',
    description:
      'Get direct PLAYBOX page routes and navigation links (Movies, Series, Live TV, FM Radio, Football, Membership, Advertise With Us, Account, Watchlist).',
    parameters: {
      type: 'object',
      properties: {
        intent: {
          type: 'string',
          description: 'What page or section the user wants to open (e.g. "advertise", "radio", "football", "movies", "account").',
        },
      },
      required: ['intent'],
    },
  },
  {
    type: 'function' as const,
    name: 'getUserAccountSummary',
    description:
      'Get personalized account summary (signed-in status, membership tier, saved watchlist titles, and preferences) ONLY for the currently authenticated caller.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];

export async function executePlayboxTool(
  name: string,
  rawArgs: any,
  ctx: ToolExecutionContext
): Promise<Record<string, any>> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  ctx.toolCallsExecuted.push(name);

  try {
    switch (name) {
      case 'searchMovies': {
        const query = String(args.query || '').trim();
        const agasobanuyeOnly = Boolean(args.agasobanuyeOnly);
        const maxItems = Math.min(6, Math.max(1, Number(args.limit || 4)));

        const catalog = await getPlayboxMoviesCatalog();
        const qLower = query.toLowerCase();
        const isGenericPopular =
          !qLower ||
          ['popular', 'trending', 'featured', 'best', 'top', 'all', 'recommendations', 'recommend', 'movies', 'filime', 'agasobanuye'].includes(
            qLower
          );

        let matched = catalog.filter((m) => {
          if (agasobanuyeOnly && !m.isAgasobanuye) return false;
          if (isGenericPopular) return true;
          const hay = `${m.title} ${m.description} ${m.genres.join(' ')} ${m.director} ${m.language} ${m.country}`.toLowerCase();
          return hay.includes(qLower) || qLower.split(/\s+/).some((tok) => tok.length > 2 && hay.includes(tok));
        });

        matched.sort((a, b) => {
          const scoreA = (a.isFeatured ? 4 : 0) + (a.isPopular ? 3 : 0) + (a.isAgasobanuye ? 2 : 0) + a.rating / 10;
          const scoreB = (b.isFeatured ? 4 : 0) + (b.isPopular ? 3 : 0) + (b.isAgasobanuye ? 2 : 0) + b.rating / 10;
          return scoreB - scoreA;
        });

        const localResults = matched.slice(0, maxItems);
        for (const m of localResults) {
          ctx.collectedCards.push({
            kind: 'movie',
            id: m.id,
            title: m.title,
            posterUrl: m.posterUrl,
            backdropUrl: m.backdropUrl,
            year: m.year,
            rating: m.rating,
            genres: m.genres.slice(0, 3),
            language: m.language,
            director: m.director,
            access: m.access,
            isAgasobanuye: m.isAgasobanuye,
            onPlaybox: true,
            description: m.description,
          });
        }

        // Enrich with TMDB discovery previews if local catalog has fewer than 2 matches
        let tmdbSuggestions: any[] = [];
        if (localResults.length < 2) {
          const useTrending = isGenericPopular || !query;
          const tmdbRaw = useTrending
            ? await getTmdbTrendingForAi('movie')
            : await searchTmdbForAi(query, 'movie');
          tmdbSuggestions = tmdbRaw.slice(0, Math.max(0, maxItems - localResults.length)).map((t: any) => ({
            id: `mov_tmdb_${t.id}`,
            title: sanitizeToolField(t.title || t.name, 140),
            year: String(t.release_date || '').slice(0, 4) || 'N/A',
            rating: Number(t.vote_average || 0).toFixed(1),
            posterUrl: t.poster_path ? `https://image.tmdb.org/t/p/w500${t.poster_path}` : '',
            overview: sanitizeToolField(t.overview || '', 200),
            onPlayboxCatalog: false,
            note: 'Discovery trailer preview via TMDB',
          }));
          for (const tm of tmdbSuggestions.slice(0, 3)) {
            ctx.collectedCards.push({
              kind: 'movie',
              id: tm.id,
              title: tm.title,
              posterUrl: tm.posterUrl,
              year: tm.year,
              rating: Number(tm.rating),
              onPlaybox: false,
              description: tm.overview,
            });
          }
        }

        return {
          totalPlayboxMatches: matched.length,
          playboxMovies: localResults.map((m) => ({
            id: m.id,
            title: sanitizeToolField(m.title, 160),
            year: m.year,
            rating: m.rating,
            genres: m.genres,
            language: m.language,
            translatorOrDirector: sanitizeToolField(m.director, 80),
            isAgasobanuye: m.isAgasobanuye,
            access: m.access,
            overview: sanitizeToolField(m.description, 200),
          })),
          tmdbDiscoveryMatches: tmdbSuggestions,
        };
      }

      case 'getMovieDetails': {
        const key = String(args.movieIdOrTitle || '').trim().toLowerCase();
        const catalog = await getPlayboxMoviesCatalog();
        const found = catalog.find(
          (m) => m.id.toLowerCase() === key || m.title.toLowerCase() === key || m.title.toLowerCase().includes(key)
        );
        if (!found) {
          return { found: false, message: 'Movie not found in the active PLAYBOX catalog.' };
        }
        ctx.collectedCards.push({
          kind: 'movie',
          id: found.id,
          title: found.title,
          posterUrl: found.posterUrl,
          backdropUrl: found.backdropUrl,
          year: found.year,
          rating: found.rating,
          genres: found.genres.slice(0, 3),
          language: found.language,
          director: found.director,
          access: found.access,
          isAgasobanuye: found.isAgasobanuye,
          onPlaybox: true,
          description: found.description,
        });
        return {
          found: true,
          movie: {
            id: found.id,
            title: sanitizeToolField(found.title, 160),
            description: sanitizeToolField(found.description, 300),
            year: found.year,
            rating: found.rating,
            duration: found.duration,
            genres: found.genres,
            language: found.language,
            country: found.country,
            directorOrTranslator: sanitizeToolField(found.director, 80),
            access: found.access,
            isAgasobanuye: found.isAgasobanuye,
          },
        };
      }

      case 'searchSeries': {
        const query = String(args.query || '').trim().toLowerCase();
        const maxItems = Math.min(6, Math.max(1, Number(args.limit || 4)));
        const catalog = await getPlayboxSeriesCatalog();
        const isGeneric = !query || ['popular', 'trending', 'all', 'series', 'shows'].includes(query);

        const matched = catalog
          .filter((s) => {
            if (isGeneric) return true;
            const hay = `${s.title} ${s.description} ${s.genres.join(' ')} ${s.language}`.toLowerCase();
            return hay.includes(query);
          })
          .slice(0, maxItems);

        for (const s of matched) {
          ctx.collectedCards.push({
            kind: 'series',
            id: s.id,
            title: s.title,
            posterUrl: s.posterUrl,
            year: s.year,
            rating: s.rating,
            genres: s.genres.slice(0, 3),
            language: s.language,
            seasonsCount: s.seasonsCount,
            episodesCount: s.episodesCount,
            onPlaybox: true,
            description: s.description,
          });
        }

        return {
          totalMatches: matched.length,
          series: matched.map((s) => ({
            id: s.id,
            title: sanitizeToolField(s.title, 160),
            year: s.year,
            rating: s.rating,
            genres: s.genres,
            language: s.language,
            seasonsCount: s.seasonsCount,
            episodesCount: s.episodesCount,
          })),
        };
      }

      case 'getSeriesDetails': {
        const key = String(args.seriesIdOrTitle || '').trim().toLowerCase();
        const catalog = await getPlayboxSeriesCatalog();
        const found = catalog.find(
          (s) => s.id.toLowerCase() === key || s.title.toLowerCase().includes(key)
        );
        if (!found) {
          return { found: false, message: 'TV Series not found in the active PLAYBOX catalog.' };
        }
        ctx.collectedCards.push({
          kind: 'series',
          id: found.id,
          title: found.title,
          posterUrl: found.posterUrl,
          year: found.year,
          rating: found.rating,
          genres: found.genres.slice(0, 3),
          language: found.language,
          seasonsCount: found.seasonsCount,
          episodesCount: found.episodesCount,
          onPlaybox: true,
          description: found.description,
        });
        return {
          found: true,
          series: {
            id: found.id,
            title: sanitizeToolField(found.title, 160),
            description: sanitizeToolField(found.description, 260),
            year: found.year,
            rating: found.rating,
            seasonsCount: found.seasonsCount,
            episodesCount: found.episodesCount,
            seasons: found.seasons.slice(0, 5),
          },
        };
      }

      case 'getTVChannels': {
        const q = String(args.query || '').trim().toLowerCase();
        const channels = await getPlayboxChannelsCatalog();
        const filtered = channels
          .filter((ch) => {
            if (!q) return true;
            const hay = `${ch.name} ${ch.country} ${ch.countryCode} ${ch.category}`.toLowerCase();
            return hay.includes(q);
          })
          .slice(0, 5);

        for (const ch of filtered.slice(0, 4)) {
          ctx.collectedCards.push({
            kind: 'channel',
            id: ch.id,
            name: ch.name,
            logo: ch.logo,
            country: ch.country,
            countryCode: ch.countryCode,
            category: ch.category,
            streamUrl: ch.streamUrl,
            isLive: true,
          });
        }

        return {
          totalAvailable: channels.length,
          matchedCount: filtered.length,
          channels: filtered.map((ch) => ({
            id: ch.id,
            name: sanitizeToolField(ch.name, 120),
            country: ch.country,
            category: ch.category,
            isLive: true,
          })),
        };
      }

      case 'getRadioStations': {
        const q = String(args.query || '').trim();
        const country = String(args.country || '').trim();
        const stations = await getPlayboxRadioCatalog(q, country);
        const top = stations.slice(0, 5);

        for (const st of top.slice(0, 4)) {
          ctx.collectedCards.push({
            kind: 'radio',
            stationuuid: st.stationuuid,
            name: st.name,
            favicon: st.favicon,
            frequency: st.frequency,
            country: st.country,
            category: st.category,
            url_resolved: st.url_resolved,
            description: st.description,
          });
        }

        return {
          matchedCount: top.length,
          stations: top.map((st) => ({
            stationuuid: st.stationuuid,
            name: sanitizeToolField(st.name, 120),
            frequency: st.frequency || 'Live Stream',
            country: st.country,
            category: st.category || 'FM Radio',
            description: sanitizeToolField(st.description || '', 150),
          })),
        };
      }

      case 'getFootballMatches': {
        const filter = String(args.filter || 'today').toLowerCase();
        const q = String(args.teamOrLeagueQuery || '').trim().toLowerCase();
        let matches: any[] = [];

        if (filter === 'live') {
          const liveData = await footballApiService.getLiveMatches();
          matches = liveData.matches;
        } else {
          const overview = await footballApiService.getOverview();
          if (filter === 'upcoming') matches = overview.upcoming;
          else if (filter === 'results') matches = overview.results;
          else if (filter === 'all') matches = [...overview.live, ...overview.upcoming, ...overview.results];
          else matches = [...overview.live, ...overview.upcoming];
        }

        if (q) {
          matches = matches.filter((m) =>
            `${m.homeTeam?.name || ''} ${m.awayTeam?.name || ''} ${m.league?.name || ''}`.toLowerCase().includes(q)
          );
        }

        const slice = matches.slice(0, 6);
        for (const m of slice.slice(0, 4)) {
          ctx.collectedCards.push({
            kind: 'football_match',
            id: String(m.id || ''),
            competition: sanitizePlainText(m.league?.name || 'Football', 80),
            homeTeam: sanitizePlainText(m.homeTeam?.name || 'Home', 80),
            awayTeam: sanitizePlainText(m.awayTeam?.name || 'Away', 80),
            homeScore: typeof m.homeTeam?.score === 'number' ? m.homeTeam.score : null,
            awayScore: typeof m.awayTeam?.score === 'number' ? m.awayTeam.score : null,
            status: m.status === 'LIVE' || m.status === 'FINISHED' ? m.status : 'SCHEDULED',
            minuteOrTime: sanitizePlainText(m.elapsedLabel || m.kickoffTime || m.utcDate || '', 40),
            homeLogo: sanitizeUrlOrEmpty(m.homeTeam?.logo),
            awayLogo: sanitizeUrlOrEmpty(m.awayTeam?.logo),
          });
        }

        return {
          filter,
          totalFound: matches.length,
          matches: slice.map((m) => ({
            id: m.id,
            competition: sanitizeToolField(m.league?.name || 'Football', 80),
            homeTeam: sanitizeToolField(m.homeTeam?.name || '', 80),
            awayTeam: sanitizeToolField(m.awayTeam?.name || '', 80),
            homeScore: m.homeTeam?.score ?? null,
            awayScore: m.awayTeam?.score ?? null,
            status: m.status,
            timeOrMinute: m.elapsedLabel || m.kickoffTime || m.utcDate || '',
          })),
        };
      }

      case 'getFootballStandings': {
        const leagueCode = String(args.leagueCode || 'PL').trim().toUpperCase();
        const table = await footballApiService.getStandings({ code: leagueCode });
        return {
          leagueCode: table.code,
          leagueName: table.name,
          rowsCount: table.rows.length,
          topTeams: table.rows.slice(0, 8).map((r) => ({
            rank: r.position,
            team: sanitizeToolField(r.teamName, 80),
            played: r.played,
            points: r.points,
            goalDiff: r.goalDifference,
          })),
        };
      }

      case 'getFootballNews': {
        const includeHighlights = args.includeHighlights !== false;
        const [newsData, videoData] = await Promise.all([
          footballNewsService.getArticles(),
          includeHighlights ? footballVideoService.getVideos() : Promise.resolve({ available: false, videos: [] }),
        ]);

        return {
          newsConfigured: newsData.configured,
          articles: (newsData.articles || []).slice(0, 5).map((a: any) => ({
            title: sanitizeToolField(a.title, 140),
            source: sanitizeToolField(a.source, 60),
            publishedAt: a.publishedAt,
            summary: sanitizeToolField(a.summary || a.description || '', 180),
          })),
          highlights: (videoData.videos || []).slice(0, 4).map((v: any) => ({
            title: sanitizeToolField(v.title, 140),
            competition: sanitizeToolField(v.competition, 80),
          })),
        };
      }

      case 'getMembershipInformation': {
        const cfg = await getLiveMembershipInformation();
        ctx.collectedCards.push({
          kind: 'membership',
          freePlanName: cfg.freePlanName,
          freePlanTagline: cfg.freePlanTagline,
          freeBenefits: cfg.freePlanBenefits.slice(0, 5),
          plusPlanName: cfg.plusPlanName,
          plusPlanTagline: cfg.plusPlanTagline,
          plusPriceUsd: cfg.plusPlanPriceUsd,
          plusPriceRwf: cfg.plusPlanPriceRwf,
          plusBillingPeriod: cfg.plusPlanBillingPeriod,
          plusAvailable: cfg.plusPlanAvailable,
          launchMode: cfg.subscriptionLaunchMode,
          comingSoonMessage: cfg.comingSoonMessage,
          plusBenefits: cfg.plusPlanBenefits.slice(0, 5),
        });
        return {
          subscriptionSystemEnabled: cfg.subscriptionSystemEnabled,
          launchMode: cfg.subscriptionLaunchMode,
          plusPlanAvailable: cfg.plusPlanAvailable,
          comingSoonMessage: cfg.comingSoonMessage,
          freePlan: {
            name: cfg.freePlanName,
            priceUsd: cfg.freePlanPriceUsd,
            priceRwf: cfg.freePlanPriceRwf,
            benefits: cfg.freePlanBenefits,
            restrictions: cfg.freePlanRestrictions,
          },
          plusPlan: {
            name: cfg.plusPlanName,
            priceUsd: cfg.plusPlanPriceUsd,
            priceRwf: cfg.plusPlanPriceRwf,
            billingPeriod: cfg.plusPlanBillingPeriod,
            benefits: cfg.plusPlanBenefits,
            restrictions: cfg.plusPlanRestrictions,
          },
        };
      }

      case 'getWebsiteNavigation': {
        const intent = String(args.intent || '').trim().toLowerCase();
        let matched = PLAYBOX_ROUTES_DIRECTORY.filter(
          (r) =>
            r.tab.includes(intent) ||
            r.label.toLowerCase().includes(intent) ||
            r.keywords.some((k) => intent.includes(k) || k.includes(intent))
        );
        if (matched.length === 0) {
          matched = PLAYBOX_ROUTES_DIRECTORY.slice(0, 4);
        }
        for (const r of matched.slice(0, 3)) {
          ctx.collectedCards.push({
            kind: 'navigation',
            tab: r.tab,
            routePath: r.routePath,
            label: r.label,
            labelRw: r.labelRw,
            description: r.description,
          });
        }
        return {
          routes: matched.slice(0, 4).map((r) => ({
            tab: r.tab,
            routePath: r.routePath,
            label: r.label,
            labelRw: r.labelRw,
            description: r.description,
          })),
        };
      }

      case 'getUserAccountSummary': {
        if (!ctx.verifiedUid || !ctx.firebaseIdToken) {
          return {
            signedIn: false,
            message:
              'Visitor is not currently signed in. Recommend clicking "Continue with Google" in Account to unlock Watchlist & profile personalization.',
          };
        }

        const [profileDoc, watchlistDocs, historyDocs] = await Promise.all([
          fetchPublicFirestoreDocument('Users', ctx.verifiedUid, ctx.firebaseIdToken),
          fetchUserScopedSubcollection(ctx.verifiedUid, 'Watchlist', ctx.firebaseIdToken, 10),
          fetchUserScopedSubcollection(ctx.verifiedUid, 'ViewingHistory', ctx.firebaseIdToken, 6),
        ]);

        return {
          signedIn: true,
          displayName: sanitizeToolField(profileDoc?.displayName || ctx.verifiedName || 'PLAYBOX Member', 80),
          preferredLanguage: sanitizeToolField(profileDoc?.preferredLanguage || 'Auto', 40),
          membershipType: profileDoc?.membershipType === 'PLUS' ? 'PLUS' : 'FREE',
          membershipStatus: profileDoc?.membershipStatus || 'ACTIVE',
          favoriteGenres: Array.isArray(profileDoc?.movieGenres) ? profileDoc.movieGenres.slice(0, 8) : [],
          favoriteTeams: Array.isArray(profileDoc?.favoriteTeams) ? profileDoc.favoriteTeams.slice(0, 8) : [],
          watchlistCount: watchlistDocs.length,
          watchlistTitles: watchlistDocs.slice(0, 6).map((w: any) => sanitizeToolField(w.title, 100)),
          recentHistoryTitles: historyDocs.slice(0, 5).map((h: any) => sanitizeToolField(h.title, 100)),
        };
      }

      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err: any) {
    return {
      error: 'Tool temporarily unavailable',
      details: sanitizePlainText(err?.message || 'Service busy', 140),
    };
  }
}
