import { ManagedCollectionName } from './firebaseCatalogService';
import { sanitizeDocId } from './firebaseUserService';
import {
  TmdbItem,
  fetchPopularMovies,
  fetchTrendingMovies,
  fetchTopRatedMovies,
  fetchUpcomingMovies,
  fetchNowPlayingMovies,
  fetchPopularTvShows,
  fetchTmdbSearch,
  getTmdbPosterUrl,
  getTmdbBackdropUrl,
  getTmdbTitle,
  getTmdbYear,
} from './tmdbService';
import { fetchIptvOrgChannels } from './iptvService';
import {
  RWANDA_VERIFIED_STATIONS,
  fetchDefaultRadioStations,
  searchRadioStationsByName,
} from './radioBrowserService';
import {
  fetchFootballOverview,
  fetchFootballLeagues,
  fetchFootballTeams,
  fetchFootballVideos,
  fetchFootballNews,
} from './footballService';

export type TmdbFeedCategory =
  | 'popular'
  | 'trending'
  | 'top_rated'
  | 'upcoming'
  | 'now_playing';

export const API_BACKED_COLLECTIONS: ManagedCollectionName[] = [
  'movies',
  'Series',
  'TVChannels',
  'RadioStations',
  'FootballMatches',
  'FootballLeagues',
  'FootballTeams',
  'FootballVideos',
  'FootballNews',
];

export function isApiBackedCollection(colName: ManagedCollectionName): boolean {
  return API_BACKED_COLLECTIONS.includes(colName);
}

export function getApiSourceLabel(colName: ManagedCollectionName): string {
  switch (colName) {
    case 'movies':
      return 'TMDB API';
    case 'Series':
      return 'TMDB TV API';
    case 'TVChannels':
      return 'TV Channels API';
    case 'RadioStations':
      return 'Radio Browser API';
    case 'FootballMatches':
    case 'FootballLeagues':
    case 'FootballTeams':
    case 'FootballVideos':
    case 'FootballNews':
      return 'Football API';
    default:
      return 'Live API';
  }
}

export interface LiveApiCatalogItem {
  /** Deterministic sanitized Firestore document ID (prevents duplicate imports). */
  id: string;
  /** External API source identifier. */
  externalId: string | number;
  apiSource: 'tmdb' | 'tv-api' | 'radio-api' | 'football-api';
  title: string;
  subtitle: string;
  imageUrl: string;
  description: string;
  statusLabel: string;
  year?: number;
  rating?: number;
  raw: Record<string, any>;
  /** True when the item came from a live external API and has not yet been merged with a Firestore record. */
  _isLiveApi: true;
  /** Exact Firestore-rules-compliant payload ready to write on explicit Admin Import. */
  firestorePayload: Record<string, any>;
}

export interface LiveApiFetchResult {
  items: LiveApiCatalogItem[];
  page: number;
  totalPages: number;
  totalResults: number;
  error?: string;
}

function safeHttpsOrEmpty(val: unknown): string {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return '';
  if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/')) {
    return s.slice(0, 1990);
  }
  return '';
}

function clip(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function parseYear(val: unknown): number | undefined {
  const n = Number(val);
  if (Number.isFinite(n) && n >= 1888 && n <= 2100) return Math.round(n);
  return undefined;
}

function parseRating(val: unknown): number | undefined {
  const n = Number(val);
  if (Number.isFinite(n) && n >= 0 && n <= 10) return Number(n.toFixed(1));
  return undefined;
}

export function buildMovieIdFromTmdb(tmdbId: number): string {
  return sanitizeDocId(`mov_tmdb_${tmdbId}`).slice(0, 128);
}

export function buildSeriesIdFromTmdb(tmdbId: number): string {
  return sanitizeDocId(`ser_tmdb_${tmdbId}`).slice(0, 128);
}

export function mapTmdbMovieToLiveItem(item: TmdbItem): LiveApiCatalogItem {
  const id = buildMovieIdFromTmdb(item.id);
  const title = clip(getTmdbTitle(item), 200) || `TMDB Movie ${item.id}`;
  const yearStr = getTmdbYear(item);
  const year = parseYear(yearStr);
  const rating = parseRating(item.vote_average);
  const posterUrl = item.poster_path ? getTmdbPosterUrl(item.poster_path, 'w500') : '';
  const backdropUrl = item.backdrop_path ? getTmdbBackdropUrl(item.backdrop_path, 'w1280') : '';
  const description = clip(item.overview, 3900);
  const language = clip(item.original_language?.toUpperCase() || 'EN', 60);
  const now = new Date().toISOString();

  const firestorePayload: Record<string, any> = {
    id,
    title,
    slug: sanitizeDocId(title.toLowerCase()).slice(0, 180) || id,
    // Empty until an admin attaches a playable stream URL — never invent fake MP4 URLs.
    videoUrl: '',
    posterUrl: safeHttpsOrEmpty(posterUrl),
    backdropUrl: safeHttpsOrEmpty(backdropUrl),
    description,
    type: 'movie',
    type_category: 'TMDB',
    genres: ['Movie'],
    language,
    year: year ?? new Date().getFullYear(),
    rating: rating ?? 0,
    quality: 'HD',
    source: 'tmdb',
    tmdbId: Number(item.id),
    status: 'DRAFT',
    isEnabled: false,
    isVerified: false,
    isFeatured: false,
    isTrending: false,
    isNew: Boolean(year && year >= new Date().getFullYear() - 1),
    access: 'FREE',
    createdAt: now,
    updatedAt: now,
  };

  return {
    id,
    externalId: item.id,
    apiSource: 'tmdb',
    title,
    subtitle: [yearStr || 'TMDB', rating ? `★ ${rating}` : null, language].filter(Boolean).join(' · '),
    imageUrl: safeHttpsOrEmpty(posterUrl),
    description,
    statusLabel: 'TMDB DISCOVERY',
    year,
    rating,
    raw: item as unknown as Record<string, any>,
    _isLiveApi: true,
    firestorePayload,
  };
}

function mapTmdbSeriesToLiveItem(item: TmdbItem): LiveApiCatalogItem {
  const id = buildSeriesIdFromTmdb(item.id);
  const title = clip(getTmdbTitle(item), 200) || `TMDB Series ${item.id}`;
  const yearStr = getTmdbYear(item);
  const year = parseYear(yearStr);
  const rating = parseRating(item.vote_average);
  const posterUrl = item.poster_path ? getTmdbPosterUrl(item.poster_path, 'w500') : '';
  const backdropUrl = item.backdrop_path ? getTmdbBackdropUrl(item.backdrop_path, 'w1280') : '';
  const description = clip(item.overview, 3900);
  const language = clip(item.original_language?.toUpperCase() || 'EN', 60);
  const now = new Date().toISOString();

  return {
    id,
    externalId: item.id,
    apiSource: 'tmdb',
    title,
    subtitle: [yearStr || 'Series', rating ? `★ ${rating}` : null, language].filter(Boolean).join(' · '),
    imageUrl: safeHttpsOrEmpty(posterUrl),
    description,
    statusLabel: 'TMDB TV API',
    year,
    rating,
    raw: item as unknown as Record<string, any>,
    _isLiveApi: true,
    firestorePayload: {
      id,
      title,
      description,
      posterUrl: safeHttpsOrEmpty(posterUrl),
      backdropUrl: safeHttpsOrEmpty(backdropUrl),
      genres: ['Series'],
      language,
      year: year ?? new Date().getFullYear(),
      rating: rating ?? 0,
      status: 'DRAFT',
      access: 'FREE',
      source: 'tmdb',
      tmdbId: Number(item.id),
      isFeatured: false,
      isTrending: false,
      isNew: Boolean(year && year >= new Date().getFullYear() - 1),
      createdAt: now,
      updatedAt: now,
    },
  };
}

async function fetchLiveTmdbMovies(
  page: number,
  category: TmdbFeedCategory,
  searchQuery: string
): Promise<LiveApiFetchResult> {
  const q = searchQuery.trim();
  const data = q
    ? await fetchTmdbSearch(q, page, 'movie')
    : category === 'trending'
    ? await fetchTrendingMovies(page)
    : category === 'top_rated'
    ? await fetchTopRatedMovies(page)
    : category === 'upcoming'
    ? await fetchUpcomingMovies(page)
    : category === 'now_playing'
    ? await fetchNowPlayingMovies(page)
    : await fetchPopularMovies(page);

  const items = (data.results || [])
    .filter((r) => r && r.id && (r.title || r.name))
    .map(mapTmdbMovieToLiveItem);

  return {
    items,
    page: data.page || page,
    totalPages: Math.max(1, Math.min(data.total_pages || 1, 500)),
    totalResults: data.total_results || items.length,
  };
}

async function fetchLiveTmdbSeries(page: number, searchQuery: string): Promise<LiveApiFetchResult> {
  const q = searchQuery.trim();
  const data = q ? await fetchTmdbSearch(q, page, 'tv') : await fetchPopularTvShows(page);
  const items = (data.results || [])
    .filter((r) => r && r.id && (r.name || r.title))
    .map(mapTmdbSeriesToLiveItem);

  return {
    items,
    page: data.page || page,
    totalPages: Math.max(1, Math.min(data.total_pages || 1, 500)),
    totalResults: data.total_results || items.length,
  };
}

async function fetchLiveTvChannels(page: number, searchQuery: string): Promise<LiveApiFetchResult> {
  const pageSize = 40;
  let all: any[] = [];

  try {
    const res = await fetch('/api/channels');
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json)) all = json;
      else if (Array.isArray(json?.channels)) all = json.channels;
    }
  } catch {
    // Fallback to iptv-org direct below
  }

  if (all.length === 0) {
    const iptv = await fetchIptvOrgChannels();
    all = iptv.channels || [];
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? all.filter((c) =>
        `${c.name || ''} ${c.country || ''} ${c.category || ''}`.toLowerCase().includes(q)
      )
    : all;

  const totalResults = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const now = new Date().toISOString();

  const items: LiveApiCatalogItem[] = slice
    .filter((c) => c && (c.name || c.title))
    .map((c, idx) => {
      const rawId = String(c.id || c.name || `ch_${idx}`);
      const id = sanitizeDocId(rawId.startsWith('tv_') ? rawId : `tv_${rawId}`).slice(0, 128);
      const name = clip(c.name || c.title, 160);
      const streamUrl = safeHttpsOrEmpty(c.streamUrl || c.url);
      const logo = safeHttpsOrEmpty(c.logo || c.logoUrl);
      const country = clip(c.country || 'International', 80);
      const countryCode = clip(c.countryCode || '', 10);
      const category = clip(c.category || 'General', 80);
      const streamType = clip(c.streamType || (streamUrl.includes('.m3u8') ? 'hls' : 'mp4'), 30);
      const description = clip(c.description || `${name} live TV stream (${country})`, 1900);

      return {
        id,
        externalId: rawId,
        apiSource: 'tv-api',
        title: name,
        subtitle: [country, category].filter(Boolean).join(' · '),
        imageUrl: logo,
        description,
        statusLabel: 'TV API',
        raw: c,
        _isLiveApi: true,
        firestorePayload: {
          id,
          name,
          logo,
          logoUrl: logo,
          streamUrl,
          country,
          countryCode,
          category,
          mediaType: 'video',
          streamType,
          description,
          isLive: true,
          isFeatured: Boolean(c.isFeatured),
          isVerified: true,
          isEnabled: true,
          isActive: true,
          status: 'PUBLISHED',
          createdAt: now,
          updatedAt: now,
        },
      };
    });

  return { items, page: safePage, totalPages, totalResults };
}

async function fetchLiveRadioStations(page: number, searchQuery: string): Promise<LiveApiFetchResult> {
  const pageSize = 40;
  const q = searchQuery.trim();
  let stations: any[] = [];

  if (q) {
    const matchedVerified = RWANDA_VERIFIED_STATIONS.filter((s) =>
      `${s.name} ${s.frequency || ''} ${s.category || ''} ${s.country}`.toLowerCase().includes(q.toLowerCase())
    );
    const apiMatches = await searchRadioStationsByName(q).catch(() => []);
    const seen = new Set<string>();
    for (const s of [...matchedVerified, ...apiMatches]) {
      if (!s?.url_resolved || seen.has(s.stationuuid || s.name)) continue;
      seen.add(s.stationuuid || s.name);
      stations.push(s);
    }
  } else {
    const remote = await fetchDefaultRadioStations().catch(() => []);
    const seen = new Set<string>();
    for (const s of [...RWANDA_VERIFIED_STATIONS, ...remote]) {
      if (!s?.url_resolved || seen.has(s.stationuuid || s.name)) continue;
      seen.add(s.stationuuid || s.name);
      stations.push(s);
    }
  }

  const totalResults = stations.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const slice = stations.slice((safePage - 1) * pageSize, safePage * pageSize);
  const now = new Date().toISOString();

  const items: LiveApiCatalogItem[] = slice
    .filter((s) => s?.name && safeHttpsOrEmpty(s.url_resolved))
    .map((s) => {
      const rawId = String(s.stationuuid || s.name);
      const id = sanitizeDocId(`radio_${rawId}`).slice(0, 128);
      const name = clip(s.name, 160);
      const streamUrl = safeHttpsOrEmpty(s.url_resolved);
      const logo = safeHttpsOrEmpty(s.favicon);
      const country = clip(s.country || 'Rwanda', 80);
      const frequency = clip(s.frequency || '', 40);
      const category = clip(s.category || 'Music & Hits', 80);
      const description = clip(s.description || `${name} live FM broadcast from ${country}.`, 950);

      return {
        id,
        externalId: rawId,
        apiSource: 'radio-api',
        title: name,
        subtitle: [country, frequency || category].filter(Boolean).join(' · '),
        imageUrl: logo,
        description,
        statusLabel: 'RADIO API',
        raw: s,
        _isLiveApi: true,
        firestorePayload: {
          id,
          name,
          logo,
          streamUrl,
          country,
          frequency,
          category,
          description,
          isFeatured: rawId.startsWith('rw-'),
          status: 'PUBLISHED',
          createdAt: now,
          updatedAt: now,
        },
      };
    });

  return { items, page: safePage, totalPages, totalResults };
}

async function fetchLiveFootballCollection(
  colName: ManagedCollectionName,
  page: number,
  searchQuery: string
): Promise<LiveApiFetchResult> {
  const q = searchQuery.trim().toLowerCase();
  const pageSize = 40;
  const now = new Date().toISOString();
  let mapped: LiveApiCatalogItem[] = [];

  if (colName === 'FootballMatches') {
    const overview = await fetchFootballOverview();
    const allMatches = [
      ...(overview.live || []),
      ...(overview.upcoming || []),
      ...(overview.results || []),
    ];
    const seen = new Set<string>();
    for (const m of allMatches) {
      const homeName = m.home?.name || 'Home';
      const awayName = m.away?.name || 'Away';
      const key = String(m.id || `${homeName}-${awayName}-${m.utcDate || ''}`);
      if (seen.has(key)) continue;
      seen.add(key);
      const id = sanitizeDocId(`fb_match_${key}`).slice(0, 128);
      const title = clip(`${homeName} vs ${awayName}`, 240);
      const score =
        typeof m.home?.score === 'number' && typeof m.away?.score === 'number'
          ? `${m.home.score} - ${m.away.score}`
          : m.scoreStr || '';
      mapped.push({
        id,
        externalId: key,
        apiSource: 'football-api',
        title,
        subtitle: [m.leagueName || 'Football', score || m.status || ''].filter(Boolean).join(' · '),
        imageUrl: safeHttpsOrEmpty(m.home?.logo || m.away?.logo),
        description: clip(`${title} — ${m.leagueName || ''}`, 1900),
        statusLabel: 'FOOTBALL API',
        raw: m as unknown as Record<string, any>,
        _isLiveApi: true,
        firestorePayload: {
          id,
          title,
          name: title,
          competition: clip(m.leagueName || '', 120),
          league: clip(m.leagueName || '', 120),
          status: clip(m.status || 'UPCOMING', 40),
          homeTeam: clip(homeName, 120),
          awayTeam: clip(awayName, 120),
          score: clip(score, 40),
          logo: safeHttpsOrEmpty(m.home?.logo),
          matchDate: clip(m.utcDate || '', 64),
          isFeatured: m.status === 'LIVE',
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  } else if (colName === 'FootballLeagues') {
    const leagues = await fetchFootballLeagues();
    for (const l of leagues) {
      const rawId = String(l.code || l.id || l.name);
      const id = sanitizeDocId(`fb_league_${rawId}`).slice(0, 128);
      const name = clip(l.name, 160);
      mapped.push({
        id,
        externalId: rawId,
        apiSource: 'football-api',
        title: name,
        subtitle: [l.country || '', l.code || ''].filter(Boolean).join(' · '),
        imageUrl: safeHttpsOrEmpty(l.logo),
        description: clip(`${name} (${l.country || 'International'})`, 1900),
        statusLabel: 'FOOTBALL API',
        raw: l as unknown as Record<string, any>,
        _isLiveApi: true,
        firestorePayload: {
          id,
          name,
          title: name,
          league: clip(l.code || name, 120),
          competition: name,
          country: clip(l.country || '', 80),
          logo: safeHttpsOrEmpty(l.logo),
          status: 'PUBLISHED',
          isFeatured: ['PL', 'PD', 'CL', 'SA', 'BL1'].includes(String(l.code || '')),
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  } else if (colName === 'FootballTeams') {
    const teams = await fetchFootballTeams('PL');
    for (const t of teams) {
      const rawId = String(t.id || t.name);
      const id = sanitizeDocId(`fb_team_${rawId}`).slice(0, 128);
      const name = clip(t.name, 160);
      mapped.push({
        id,
        externalId: rawId,
        apiSource: 'football-api',
        title: name,
        subtitle: [t.country || 'Football', 'PL'].filter(Boolean).join(' · '),
        imageUrl: safeHttpsOrEmpty(t.logo),
        description: clip(t.venue ? `${name} — ${t.venue}` : name, 1900),
        statusLabel: 'FOOTBALL API',
        raw: t as unknown as Record<string, any>,
        _isLiveApi: true,
        firestorePayload: {
          id,
          name,
          title: name,
          league: 'PL',
          country: clip(t.country || '', 80),
          logo: safeHttpsOrEmpty(t.logo),
          status: 'PUBLISHED',
          isFeatured: false,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  } else if (colName === 'FootballVideos') {
    const videos = await fetchFootballVideos();
    for (const v of videos) {
      const rawId = String(v.id || v.title);
      const id = sanitizeDocId(`fb_video_${rawId}`).slice(0, 128);
      const title = clip(v.title, 240);
      mapped.push({
        id,
        externalId: rawId,
        apiSource: 'football-api',
        title,
        subtitle: clip(v.competition || 'Highlight', 120),
        imageUrl: safeHttpsOrEmpty(v.thumbnail),
        description: clip(v.competition || title, 1900),
        statusLabel: 'FOOTBALL API',
        raw: v as unknown as Record<string, any>,
        _isLiveApi: true,
        firestorePayload: {
          id,
          title,
          name: title,
          competition: clip(v.competition || '', 120),
          url: safeHttpsOrEmpty(v.pageUrl || v.embedUrl),
          thumbnail: safeHttpsOrEmpty(v.thumbnail),
          matchDate: clip(v.publishedAt || '', 64),
          status: 'PUBLISHED',
          isFeatured: false,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  } else if (colName === 'FootballNews') {
    const news = await fetchFootballNews();
    for (const a of news.articles || []) {
      const rawId = String(a.url || a.title).slice(-48);
      const id = sanitizeDocId(`fb_news_${rawId}`).slice(0, 128);
      const title = clip(a.title, 240);
      mapped.push({
        id,
        externalId: rawId,
        apiSource: 'football-api',
        title,
        subtitle: clip(a.source || 'Football News', 120),
        imageUrl: safeHttpsOrEmpty(a.imageUrl),
        description: clip(a.summary || '', 1900),
        statusLabel: 'FOOTBALL API',
        raw: a as unknown as Record<string, any>,
        _isLiveApi: true,
        firestorePayload: {
          id,
          title,
          name: clip(a.source || 'Football News', 160),
          url: safeHttpsOrEmpty(a.url),
          thumbnail: safeHttpsOrEmpty(a.imageUrl),
          summary: clip(a.summary || '', 1900),
          matchDate: clip(a.publishedAt || '', 64),
          status: 'PUBLISHED',
          isFeatured: false,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  }

  const filtered = q
    ? mapped.filter((it) => `${it.title} ${it.subtitle} ${it.description}`.toLowerCase().includes(q))
    : mapped;

  const totalResults = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return { items: slice, page: safePage, totalPages, totalResults };
}

export async function fetchLiveApiItemsForCollection(
  colName: ManagedCollectionName,
  options: {
    page?: number;
    tmdbCategory?: TmdbFeedCategory;
    searchQuery?: string;
  } = {}
): Promise<LiveApiFetchResult> {
  const page = Math.max(1, options.page || 1);
  const tmdbCategory = options.tmdbCategory || 'popular';
  const searchQuery = options.searchQuery || '';

  try {
    if (colName === 'movies') {
      return await fetchLiveTmdbMovies(page, tmdbCategory, searchQuery);
    }
    if (colName === 'Series') {
      return await fetchLiveTmdbSeries(page, searchQuery);
    }
    if (colName === 'TVChannels') {
      return await fetchLiveTvChannels(page, searchQuery);
    }
    if (colName === 'RadioStations') {
      return await fetchLiveRadioStations(page, searchQuery);
    }
    if (
      colName === 'FootballMatches' ||
      colName === 'FootballLeagues' ||
      colName === 'FootballTeams' ||
      colName === 'FootballVideos' ||
      colName === 'FootballNews'
    ) {
      return await fetchLiveFootballCollection(colName, page, searchQuery);
    }
    return { items: [], page: 1, totalPages: 1, totalResults: 0 };
  } catch (err: any) {
    return {
      items: [],
      page,
      totalPages: 1,
      totalResults: 0,
      error: err?.message || `Unable to reach ${getApiSourceLabel(colName)}.`,
    };
  }
}
