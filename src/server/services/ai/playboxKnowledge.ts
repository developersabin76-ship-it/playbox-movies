import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { db } from '../../db/schema.js';
import { MovieRepository } from '../../db/movieRepository.js';
import { REAL_AGASOBANUYENOW_MOVIES } from '../../../data/realAgasobanuyeNowMovies.js';
import { SEED_MOVIES, SEED_SERIES, SEED_TV_CHANNELS } from '../../../data/seedData.js';
import { RWANDA_VERIFIED_STATIONS, RadioBrowserStation } from '../../../services/radioBrowserService.js';
import { DEFAULT_MEMBERSHIP_CONFIG } from '../../../services/membershipService.js';
import { PlayboxNavTab, sanitizePlainText, sanitizeUrlOrEmpty } from './chatValidation.js';

interface AppletFirebaseRuntimeConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

let cachedFbConfig: AppletFirebaseRuntimeConfig | null = null;

export function getFirebaseRuntimeConfig(): AppletFirebaseRuntimeConfig {
  if (cachedFbConfig) return cachedFbConfig;
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    cachedFbConfig = {
      projectId: String(parsed?.projectId || ''),
      apiKey: String(parsed?.apiKey || ''),
      firestoreDatabaseId: String(parsed?.firestoreDatabaseId || '(default)'),
    };
  } catch {
    cachedFbConfig = { projectId: '', apiKey: '', firestoreDatabaseId: '(default)' };
  }
  return cachedFbConfig;
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const items = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return items.map((v: any) => decodeFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: any): Record<string, any> | null {
  if (!doc || typeof doc !== 'object' || !doc.fields) return null;
  const out: Record<string, any> = {};
  if (typeof doc.name === 'string') {
    const parts = doc.name.split('/');
    out._docId = parts[parts.length - 1];
  }
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

const firestoreCollectionCache = new Map<string, { ts: number; data: any[] }>();
const FIRESTORE_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

export async function fetchPublicFirestoreCollection(collectionName: string, pageSize = 80): Promise<any[]> {
  const cached = firestoreCollectionCache.get(collectionName);
  if (cached && Date.now() - cached.ts < FIRESTORE_CACHE_TTL_MS) {
    return cached.data;
  }

  const fb = getFirebaseRuntimeConfig();
  if (!fb.projectId || fb.projectId === 'remixed-project-id' || !fb.apiKey) {
    return [];
  }

  try {
    // Firestore Security Rules require a published/enabled filter on list queries for public collections
    if (collectionName === 'movies' || collectionName === 'series' || collectionName === 'channels') {
      const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fb.projectId
      )}/databases/${encodeURIComponent(fb.firestoreDatabaseId)}/documents:runQuery`;

      const queries =
        collectionName === 'channels'
          ? [
              {
                fieldFilter: {
                  field: { fieldPath: 'isEnabled' },
                  op: 'EQUAL',
                  value: { booleanValue: true },
                },
              },
            ]
          : [
              {
                fieldFilter: {
                  field: { fieldPath: 'status' },
                  op: 'EQUAL',
                  value: { stringValue: 'PUBLISHED' },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'isEnabled' },
                  op: 'EQUAL',
                  value: { booleanValue: true },
                },
              },
            ];

      const mergedByDocId = new Map<string, Record<string, any>>();
      for (const whereFilter of queries) {
        const resp = await axios.post(
          runQueryUrl,
          {
            structuredQuery: {
              from: [{ collectionId: collectionName }],
              where: whereFilter,
              limit: pageSize,
            },
          },
          {
            params: { key: fb.apiKey },
            timeout: 5000,
            validateStatus: () => true,
          }
        );

        if (resp.status === 200 && Array.isArray(resp.data)) {
          for (const row of resp.data) {
            const decoded = decodeFirestoreDoc(row?.document);
            if (decoded && decoded._docId) {
              mergedByDocId.set(decoded._docId, decoded);
            }
          }
        }
      }

      const docs = Array.from(mergedByDocId.values());
      firestoreCollectionCache.set(collectionName, { ts: Date.now(), data: docs });
      return docs;
    }

    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.firestoreDatabaseId)}/documents/${encodeURIComponent(collectionName)}`;
    const resp = await axios.get(base, {
      params: { pageSize, key: fb.apiKey },
      timeout: 5000,
      validateStatus: () => true,
    });

    if (resp.status !== 200 || !Array.isArray(resp.data?.documents)) {
      return [];
    }

    const docs = resp.data.documents
      .map((d: any) => decodeFirestoreDoc(d))
      .filter((d: any): d is Record<string, any> => Boolean(d));

    firestoreCollectionCache.set(collectionName, { ts: Date.now(), data: docs });
    return docs;
  } catch {
    return [];
  }
}

export async function fetchPublicFirestoreDocument(
  collectionPath: string,
  docId: string,
  bearerToken?: string
): Promise<Record<string, any> | null> {
  const fb = getFirebaseRuntimeConfig();
  if (!fb.projectId || fb.projectId === 'remixed-project-id' || !fb.apiKey) {
    return null;
  }
  try {
    const cleanPath = collectionPath
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.firestoreDatabaseId)}/documents/${cleanPath}/${encodeURIComponent(docId)}`;

    const resp = await axios.get(url, {
      params: bearerToken ? {} : { key: fb.apiKey },
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : undefined,
      timeout: 5000,
      validateStatus: () => true,
    });

    if (resp.status !== 200) return null;
    return decodeFirestoreDoc(resp.data);
  } catch {
    return null;
  }
}

export async function fetchUserScopedSubcollection(
  uid: string,
  subcollection: 'Watchlist' | 'Favorites' | 'ViewingHistory',
  bearerToken: string,
  pageSize = 15
): Promise<any[]> {
  const fb = getFirebaseRuntimeConfig();
  if (!fb.projectId || !bearerToken) return [];
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.firestoreDatabaseId)}/documents/Users/${encodeURIComponent(
      uid
    )}/${encodeURIComponent(subcollection)}`;

    const resp = await axios.get(url, {
      params: { pageSize },
      headers: { Authorization: `Bearer ${bearerToken}` },
      timeout: 5000,
      validateStatus: () => true,
    });
    if (resp.status !== 200 || !Array.isArray(resp.data?.documents)) return [];
    return resp.data.documents
      .map((d: any) => decodeFirestoreDoc(d))
      .filter((d: any): d is Record<string, any> => Boolean(d));
  } catch {
    return [];
  }
}

export interface NormalizedCatalogMovie {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  year: number;
  rating: number;
  duration: string;
  genres: string[];
  language: string;
  country: string;
  director: string;
  access: 'FREE' | 'PREMIUM';
  isAgasobanuye: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  source: string;
}

export async function getPlayboxMoviesCatalog(): Promise<NormalizedCatalogMovie[]> {
  const byId = new Map<string, NormalizedCatalogMovie>();

  // 1. Live Firestore movies
  const fsDocs = await fetchPublicFirestoreCollection('movies', 100);
  for (const d of fsDocs) {
    if (d.status === 'DRAFT' || d.status === 'UNPUBLISHED' || d.isEnabled === false) continue;
    const id = String(d.id || d._docId || '').trim();
    const title = sanitizePlainText(d.title, 180);
    if (!id || !title) continue;
    const genres = Array.isArray(d.genres) ? d.genres.map((g: any) => sanitizePlainText(g, 40)).filter(Boolean) : [];
    const lang = sanitizePlainText(d.language || 'English', 60);
    const umusobanuzi = sanitizePlainText(d.umusobanuzi || d.director || '', 80);
    const isAga =
      genres.some((g: string) => g.toLowerCase().includes('agasobanuye')) ||
      lang.toLowerCase().includes('kinyarwanda') ||
      Boolean(d.umusobanuzi);

    byId.set(id, {
      id,
      title,
      description: sanitizePlainText(d.description || '', 260),
      posterUrl: sanitizeUrlOrEmpty(d.posterUrl || d.logoUrl),
      backdropUrl: sanitizeUrlOrEmpty(d.backdropUrl || d.posterUrl),
      year: Number(d.year || 2025),
      rating: Number(d.rating || 8.0),
      duration: sanitizePlainText(d.duration || '1h 55m', 32),
      genres: genres.length ? genres : ['Movie'],
      language: lang,
      country: sanitizePlainText(d.country || 'International', 60),
      director: umusobanuzi || 'PLAYBOX',
      access: d.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
      isAgasobanuye: isAga,
      isFeatured: Boolean(d.isFeatured || d.isHeroFeatured),
      isPopular: Boolean(d.isPopular || d.isTrending),
      source: 'firestore',
    });
  }

  // 2. SQLite published movies
  try {
    const sqlRes = MovieRepository.listMovies({ limit: 80, status: 'PUBLISHED' });
    for (const m of sqlRes.movies) {
      if (byId.has(m.id)) continue;
      const genres = Array.isArray(m.genres) ? m.genres : [];
      const lang = String(m.language || 'Kinyarwanda');
      byId.set(m.id, {
        id: m.id,
        title: sanitizePlainText(m.title, 180),
        description: sanitizePlainText(m.description || '', 260),
        posterUrl: sanitizeUrlOrEmpty(m.poster_url),
        backdropUrl: sanitizeUrlOrEmpty(m.backdrop_url || m.poster_url),
        year: Number(m.year || 2025),
        rating: Number(m.rating || 8.5),
        duration: sanitizePlainText(m.duration || '1h 50m', 32),
        genres: genres.length ? genres : ['Agasobanuye'],
        language: lang,
        country: sanitizePlainText(m.country || 'Rwanda', 60),
        director: sanitizePlainText(m.director || 'Junior Giti', 80),
        access: m.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
        isAgasobanuye:
          lang.toLowerCase().includes('kinyarwanda') ||
          genres.some((g) => g.toLowerCase().includes('agasobanuye')),
        isFeatured: Boolean(m.featured),
        isPopular: Boolean(m.popular),
        source: 'sqlite',
      });
    }
  } catch {
    // non-fatal
  }

  // 3. Curated Agasobanuye + Seed catalog
  for (const r of REAL_AGASOBANUYENOW_MOVIES) {
    if (byId.has(r.id)) continue;
    byId.set(r.id, {
      id: r.id,
      title: sanitizePlainText(r.title, 180),
      description: sanitizePlainText(`${r.title} — ${r.category || 'Agasobanuye'} film available on PLAYBOX`, 260),
      posterUrl: sanitizeUrlOrEmpty(r.posterImage),
      backdropUrl: sanitizeUrlOrEmpty(r.posterImage),
      year: Number(r.releaseYear || 2024),
      rating: Number.parseFloat(String(r.rating || '8.5')) || 8.5,
      duration: 'Feature',
      genres: [r.category || 'Agasobanuye', 'Agasobanuye'],
      language: r.language || 'Kinyarwanda',
      country: 'Rwanda',
      director: 'Agasobanuye',
      access: 'FREE',
      isAgasobanuye: true,
      isFeatured: true,
      isPopular: true,
      source: 'agasobanuye_catalog',
    });
  }

  for (const s of SEED_MOVIES) {
    if (byId.has(s.id)) continue;
    byId.set(s.id, {
      id: s.id,
      title: sanitizePlainText(s.title, 180),
      description: sanitizePlainText(s.description || '', 260),
      posterUrl: sanitizeUrlOrEmpty(s.posterUrl),
      backdropUrl: sanitizeUrlOrEmpty(s.backdropUrl),
      year: Number(s.year || 2025),
      rating: Number(s.rating || 8.5),
      duration: sanitizePlainText(s.duration || '1h 55m', 32),
      genres: s.genres || ['Drama'],
      language: s.language || 'Kinyarwanda',
      country: s.country || 'Rwanda',
      director: s.director || 'PLAYBOX',
      access: s.access,
      isAgasobanuye:
        s.language.toLowerCase().includes('kinyarwanda') ||
        s.genres.some((g) => g.toLowerCase().includes('agasobanuye')),
      isFeatured: Boolean(s.isFeatured),
      isPopular: Boolean(s.isPopular),
      source: 'seed',
    });
  }

  return Array.from(byId.values());
}

export interface NormalizedCatalogSeries {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  year: number;
  rating: number;
  genres: string[];
  language: string;
  seasonsCount: number;
  episodesCount: number;
  seasons: Array<{
    seasonNumber: number;
    title: string;
    episodes: Array<{ episodeNumber: number; title: string; duration?: string }>;
  }>;
  source: string;
}

export async function getPlayboxSeriesCatalog(): Promise<NormalizedCatalogSeries[]> {
  const byId = new Map<string, NormalizedCatalogSeries>();

  const [fsSeries, fsSeasons, fsEpisodes] = await Promise.all([
    fetchPublicFirestoreCollection('Series', 60),
    fetchPublicFirestoreCollection('Seasons', 100),
    fetchPublicFirestoreCollection('Episodes', 100),
  ]);

  for (const s of fsSeries) {
    if (s.status === 'DRAFT' || s.status === 'UNPUBLISHED') continue;
    const id = String(s.id || s._docId || '').trim();
    const title = sanitizePlainText(s.title, 180);
    if (!id || !title) continue;

    const mySeasons = fsSeasons.filter((sea) => sea.seriesId === id && sea.status === 'PUBLISHED');
    const myEpisodes = fsEpisodes.filter((ep) => ep.seriesId === id && ep.status === 'PUBLISHED');

    const seasonsFormatted = mySeasons
      .map((sea) => ({
        seasonNumber: Number(sea.seasonNumber || 1),
        title: sanitizePlainText(sea.title || `Season ${sea.seasonNumber || 1}`, 120),
        episodes: myEpisodes
          .filter((ep) => ep.seasonId === sea.id || ep.seasonNumber === sea.seasonNumber)
          .map((ep) => ({
            episodeNumber: Number(ep.episodeNumber || 1),
            title: sanitizePlainText(ep.title, 140),
            duration: sanitizePlainText(ep.duration || '45m', 24),
          }))
          .sort((a, b) => a.episodeNumber - b.episodeNumber),
      }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber);

    byId.set(id, {
      id,
      title,
      description: sanitizePlainText(s.description || '', 260),
      posterUrl: sanitizeUrlOrEmpty(s.posterUrl),
      year: Number(s.year || 2025),
      rating: Number(s.rating || 8.4),
      genres: Array.isArray(s.genres) ? s.genres : ['Drama'],
      language: sanitizePlainText(s.language || 'English', 60),
      seasonsCount: seasonsFormatted.length || 1,
      episodesCount: myEpisodes.length,
      seasons: seasonsFormatted,
      source: 'firestore',
    });
  }

  for (const s of SEED_SERIES) {
    if (byId.has(s.id)) continue;
    const seasonsFormatted = (s.seasons || []).map((sea) => ({
      seasonNumber: sea.seasonNumber,
      title: sea.title,
      episodes: (sea.episodes || []).map((ep) => ({
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        duration: ep.duration,
      })),
    }));
    const epCount = seasonsFormatted.reduce((acc, sea) => acc + sea.episodes.length, 0);
    byId.set(s.id, {
      id: s.id,
      title: s.title,
      description: sanitizePlainText(s.description, 260),
      posterUrl: sanitizeUrlOrEmpty(s.posterUrl),
      year: s.year,
      rating: s.rating,
      genres: s.genres,
      language: s.language,
      seasonsCount: seasonsFormatted.length || s.seasonsCount || 1,
      episodesCount: epCount,
      seasons: seasonsFormatted,
      source: 'seed',
    });
  }

  try {
    const sqlShows = db
      .prepare(`SELECT * FROM tv_shows WHERE is_deleted = 0 AND status = 'PUBLISHED' LIMIT 40`)
      .all() as any[];
    for (const sh of sqlShows) {
      if (byId.has(sh.id)) continue;
      byId.set(sh.id, {
        id: sh.id,
        title: sanitizePlainText(sh.title, 180),
        description: sanitizePlainText(sh.description || '', 260),
        posterUrl: sanitizeUrlOrEmpty(sh.poster_url),
        year: Number(sh.year || 2025),
        rating: Number(sh.rating || 8.2),
        genres: ['Drama'],
        language: sanitizePlainText(sh.language || 'Kinyarwanda', 60),
        seasonsCount: Number(sh.seasons_count || 1),
        episodesCount: Number(sh.total_episodes_count || 1),
        seasons: [],
        source: 'sqlite',
      });
    }
  } catch {
    // non-fatal
  }

  return Array.from(byId.values());
}

let iptvChannelsCache: { ts: number; channels: any[] } | null = null;

export async function getPlayboxChannelsCatalog(): Promise<any[]> {
  const byId = new Map<string, any>();

  // 1. Firestore TVChannels
  const fsChannels = await fetchPublicFirestoreCollection('TVChannels', 80);
  for (const ch of fsChannels) {
    if (ch.status !== 'PUBLISHED' && ch.status !== 'ONLINE' && ch.isEnabled !== true) continue;
    const id = String(ch.id || ch._docId || '').trim();
    if (!id || !ch.name) continue;
    byId.set(id, {
      id,
      name: sanitizePlainText(ch.name, 140),
      logo: sanitizeUrlOrEmpty(ch.logo || ch.logoUrl),
      streamUrl: sanitizeUrlOrEmpty(ch.streamUrl),
      country: sanitizePlainText(ch.country || 'Rwanda', 60),
      countryCode: sanitizePlainText(ch.countryCode || 'RW', 10),
      category: sanitizePlainText(ch.category || 'Live TV', 60),
      isLive: true,
    });
  }

  // 2. Seed Rwandan & East African Channels
  for (const ch of SEED_TV_CHANNELS) {
    if (byId.has(ch.id)) continue;
    byId.set(ch.id, {
      id: ch.id,
      name: ch.name,
      logo: ch.logo || ch.logoUrl || '',
      streamUrl: ch.streamUrl,
      country: ch.country || 'Rwanda',
      countryCode: ch.countryCode || 'RW',
      category: ch.category,
      isLive: true,
    });
  }

  // 3. Cached IPTV-org catalog (Rwanda & top live streams)
  try {
    if (!iptvChannelsCache || Date.now() - iptvChannelsCache.ts > 15 * 60 * 1000) {
      const [channelsRes, streamsRes] = await Promise.all([
        axios.get('https://iptv-org.github.io/api/channels.json', { timeout: 6000 }),
        axios.get('https://iptv-org.github.io/api/streams.json', { timeout: 6000 }),
      ]);
      const rawChannels = Array.isArray(channelsRes.data) ? channelsRes.data : [];
      const rawStreams = Array.isArray(streamsRes.data) ? streamsRes.data : [];
      const streamMap = new Map<string, string>();
      for (const s of rawStreams) {
        if (s?.channel && typeof s?.url === 'string' && s.url.startsWith('https://')) {
          if (!streamMap.has(s.channel)) streamMap.set(s.channel, s.url);
        }
      }
      const selected: any[] = [];
      for (const ch of rawChannels) {
        if (!ch?.id || ch.is_nsfw || ch.closed) continue;
        const url = streamMap.get(ch.id);
        if (!url) continue;
        if (ch.country === 'RW' || ch.country === 'KE' || ch.country === 'UG' || selected.length < 60) {
          selected.push({
            id: ch.id,
            name: sanitizePlainText(ch.name || ch.id, 120),
            country: ch.country || 'INT',
            countryCode: ch.country || 'INT',
            category: Array.isArray(ch.categories) && ch.categories[0] ? ch.categories[0] : 'General',
            streamUrl: url,
            logo: '',
            isLive: true,
          });
        }
        if (selected.length >= 120) break;
      }
      iptvChannelsCache = { ts: Date.now(), channels: selected };
    }
    for (const ch of iptvChannelsCache.channels) {
      if (!byId.has(ch.id)) byId.set(ch.id, ch);
    }
  } catch {
    // Non-fatal fallback to Firestore + SEED_TV_CHANNELS
  }

  return Array.from(byId.values());
}

export async function getPlayboxRadioCatalog(queryStr?: string, country?: string): Promise<RadioBrowserStation[]> {
  const byId = new Map<string, RadioBrowserStation>();
  for (const st of RWANDA_VERIFIED_STATIONS) {
    byId.set(st.stationuuid, st);
  }

  const fsStations = await fetchPublicFirestoreCollection('RadioStations', 50);
  for (const st of fsStations) {
    if (st.status !== 'PUBLISHED') continue;
    const id = String(st.id || st._docId || '').trim();
    if (!id || !st.name || !st.streamUrl) continue;
    byId.set(id, {
      stationuuid: id,
      name: sanitizePlainText(st.name, 140),
      favicon: sanitizeUrlOrEmpty(st.logo),
      country: sanitizePlainText(st.country || 'Rwanda', 60),
      countrycode: st.country?.toLowerCase() === 'rwanda' ? 'RW' : undefined,
      tags: sanitizePlainText(st.category || 'radio', 60),
      url_resolved: sanitizeUrlOrEmpty(st.streamUrl),
      frequency: sanitizePlainText(st.frequency || '', 30),
      category: st.category || 'News & Talk',
      description: sanitizePlainText(st.description || '', 180),
    });
  }

  const localList = Array.from(byId.values());
  const q = (queryStr || '').trim().toLowerCase();
  const c = (country || '').trim().toLowerCase();

  const matchesLocal = localList.filter((st) => {
    const countryOk = !c || st.country.toLowerCase().includes(c) || (st.countrycode || '').toLowerCase() === c;
    const queryOk =
      !q ||
      st.name.toLowerCase().includes(q) ||
      (st.frequency || '').toLowerCase().includes(q) ||
      (st.category || '').toLowerCase().includes(q) ||
      (st.description || '').toLowerCase().includes(q);
    return countryOk && queryOk;
  });

  if (matchesLocal.length > 0 || (!q && (!c || c === 'rw' || c === 'rwanda'))) {
    return matchesLocal.length > 0 ? matchesLocal : localList;
  }

  // Fallback to RadioBrowser public API when searching international stations
  try {
    const resp = await axios.get('https://de1.api.radio-browser.info/json/stations/search', {
      params: {
        name: queryStr || undefined,
        countrycode: c.length === 2 ? c.toUpperCase() : undefined,
        hidebroken: true,
        limit: 8,
        order: 'votes',
        reverse: true,
      },
      timeout: 4500,
    });
    if (Array.isArray(resp.data)) {
      return resp.data
        .filter((s: any) => s?.stationuuid && s?.name && s?.url_resolved)
        .slice(0, 8)
        .map((s: any) => ({
          stationuuid: String(s.stationuuid),
          name: sanitizePlainText(s.name, 140),
          favicon: sanitizeUrlOrEmpty(s.favicon),
          country: sanitizePlainText(s.country || 'International', 60),
          countrycode: sanitizePlainText(s.countrycode || '', 8),
          tags: sanitizePlainText(s.tags || '', 80),
          url_resolved: sanitizeUrlOrEmpty(s.url_resolved),
          bitrate: Number(s.bitrate || 0),
        }));
    }
  } catch {
    // Non-fatal
  }

  return localList;
}

export async function getLiveMembershipInformation() {
  const fsDoc = await fetchPublicFirestoreDocument('MembershipSettings', 'global');
  if (!fsDoc) return DEFAULT_MEMBERSHIP_CONFIG;

  return {
    ...DEFAULT_MEMBERSHIP_CONFIG,
    subscriptionSystemEnabled:
      typeof fsDoc.subscriptionSystemEnabled === 'boolean'
        ? fsDoc.subscriptionSystemEnabled
        : DEFAULT_MEMBERSHIP_CONFIG.subscriptionSystemEnabled,
    subscriptionLaunchMode:
      typeof fsDoc.subscriptionLaunchMode === 'boolean'
        ? fsDoc.subscriptionLaunchMode
        : DEFAULT_MEMBERSHIP_CONFIG.subscriptionLaunchMode,
    scheduledLaunchDate: sanitizePlainText(fsDoc.scheduledLaunchDate || '', 64),
    exchangeRateRwfPerUsd: Number(fsDoc.exchangeRateRwfPerUsd || DEFAULT_MEMBERSHIP_CONFIG.exchangeRateRwfPerUsd),
    freePlanName: sanitizePlainText(fsDoc.freePlanName || DEFAULT_MEMBERSHIP_CONFIG.freePlanName, 80),
    freePlanTagline: sanitizePlainText(fsDoc.freePlanTagline || DEFAULT_MEMBERSHIP_CONFIG.freePlanTagline, 240),
    freePlanPriceUsd: Number(fsDoc.freePlanPriceUsd ?? 0),
    freePlanPriceRwf: Number(fsDoc.freePlanPriceRwf ?? 0),
    freePlanBenefits: Array.isArray(fsDoc.freePlanBenefits)
      ? fsDoc.freePlanBenefits
      : DEFAULT_MEMBERSHIP_CONFIG.freePlanBenefits,
    plusPlanName: sanitizePlainText(fsDoc.plusPlanName || DEFAULT_MEMBERSHIP_CONFIG.plusPlanName, 80),
    plusPlanTagline: sanitizePlainText(fsDoc.plusPlanTagline || DEFAULT_MEMBERSHIP_CONFIG.plusPlanTagline, 240),
    plusPlanPriceUsd: Number(fsDoc.plusPlanPriceUsd ?? 1),
    plusPlanPriceRwf: Number(fsDoc.plusPlanPriceRwf ?? 1400),
    plusPlanBillingPeriod: fsDoc.plusPlanBillingPeriod || DEFAULT_MEMBERSHIP_CONFIG.plusPlanBillingPeriod,
    plusPlanAvailable:
      typeof fsDoc.plusPlanAvailable === 'boolean'
        ? fsDoc.plusPlanAvailable
        : DEFAULT_MEMBERSHIP_CONFIG.plusPlanAvailable,
    comingSoonMessage: sanitizePlainText(
      fsDoc.comingSoonMessage || DEFAULT_MEMBERSHIP_CONFIG.comingSoonMessage,
      300
    ),
    plusPlanBenefits: Array.isArray(fsDoc.plusPlanBenefits)
      ? fsDoc.plusPlanBenefits
      : DEFAULT_MEMBERSHIP_CONFIG.plusPlanBenefits,
  };
}

export const PLAYBOX_ROUTES_DIRECTORY: Array<{
  tab: PlayboxNavTab;
  routePath: string;
  label: string;
  labelRw: string;
  keywords: string[];
  description: string;
}> = [
  {
    tab: 'home',
    routePath: '/',
    label: 'Home Hub',
    labelRw: 'Ahabanza',
    keywords: ['home', 'ahabanza', 'main', 'start', 'featured'],
    description: 'Featured movies, Agasobanuye highlights, live TV, and entertainment hub.',
  },
  {
    tab: 'movies',
    routePath: '/movies',
    label: 'Movies & Agasobanuye',
    labelRw: 'Filime & Agasobanuye',
    keywords: ['movie', 'movies', 'filime', 'agasobanuye', 'film', 'rocky', 'junior giti', 'cinema'],
    description: 'Browse and watch movies, trailers, and Agasobanuye Kinyarwanda releases.',
  },
  {
    tab: 'series',
    routePath: '/series',
    label: 'TV Series',
    labelRw: 'Uruhererekane (Series)',
    keywords: ['series', 'tv series', 'seasons', 'episodes', 'shows', 'uruhererekane'],
    description: 'Explore multi-season TV series and stream episodes.',
  },
  {
    tab: 'channels',
    routePath: '/tv',
    label: 'Live TV Channels',
    labelRw: 'Televiziyo Zikora (Live TV)',
    keywords: ['tv', 'live tv', 'channels', 'televiziyo', 'rba', 'rtv', 'kc2', 'tv10'],
    description: 'Watch live Rwandan and international TV channels in the HLS player.',
  },
  {
    tab: 'radio',
    routePath: '/radio',
    label: 'FM Radio Player',
    labelRw: 'Radiyo (FM Radio)',
    keywords: ['radio', 'fm', 'radiyo', 'kiss fm', 'radio rwanda', 'magic fm', 'radio 10', 'music'],
    description: 'Listen live to Rwandan and global FM radio stations with background mini-player.',
  },
  {
    tab: 'matches',
    routePath: '/football',
    label: 'Football Portal',
    labelRw: 'Umupira w’Amaguru (Football)',
    keywords: ['football', 'soccer', 'matches', 'scores', 'live score', 'standings', 'umupira', 'imikino', 'premier league', 'champions league'],
    description: 'Live football scores, fixtures, league standings, highlights, and match center.',
  },
  {
    tab: 'news',
    routePath: '/football/news',
    label: 'Football News',
    labelRw: 'Amakuru y’Imikino',
    keywords: ['news', 'football news', 'amakuru', 'highlights', 'transfers'],
    description: 'Latest football headlines and match highlight clips.',
  },
  {
    tab: 'trending',
    routePath: '/trending',
    label: 'Trending Now',
    labelRw: 'Ibigezweho',
    keywords: ['trending', 'popular', 'top', 'ibigezweho'],
    description: 'Trending movies and popular picks across PLAYBOX.',
  },
  {
    tab: 'search',
    routePath: '/search',
    label: 'Search & Discovery',
    labelRw: 'Shakisha',
    keywords: ['search', 'find', 'shakisha', 'discover'],
    description: 'Split-screen search across movies, Agasobanuye, series, and genres.',
  },
  {
    tab: 'categories',
    routePath: '/categories',
    label: 'Categories & Genres',
    labelRw: 'Ibyiciro',
    keywords: ['category', 'categories', 'genres', 'action', 'comedy', 'drama', 'ibyiciro'],
    description: 'Explore content organized by Action, Drama, Comedy, Sci-Fi, Agasobanuye, and more.',
  },
  {
    tab: 'watchlist',
    routePath: '/watchlist',
    label: 'My Watchlist',
    labelRw: 'Ibyo Nabitse (Watchlist)',
    keywords: ['watchlist', 'saved', 'favorites', 'library', 'history'],
    description: 'Your saved movies, favorite teams, and viewing history.',
  },
  {
    tab: 'membership',
    routePath: '/membership',
    label: 'PLAYBOX Membership',
    labelRw: 'Ifatabuguzi (FREE & PLUS)',
    keywords: ['membership', 'plan', 'plans', 'plus', 'free', 'price', 'subscription', 'ifatabuguzi', 'pricing'],
    description: 'Compare PLAYBOX FREE and PLAYBOX PLUS plans, pricing in USD/RWF, and launch status.',
  },
  {
    tab: 'advertise',
    routePath: '/advertise',
    label: 'Advertise With Us',
    labelRw: 'Kwamamaza kuri PLAYBOX',
    keywords: ['advertise', 'advertiser', 'ad', 'ads', 'campaign', 'marketing', 'kwamamaza', 'sponsor'],
    description: 'Business portal for launching verified ad campaigns with real-time impressions and CTR analytics.',
  },
  {
    tab: 'account',
    routePath: '/account',
    label: 'Account & Profile',
    labelRw: 'Konti Yanjye',
    keywords: ['account', 'profile', 'login', 'sign in', 'sign up', 'google', 'konti', 'settings'],
    description: 'Sign in with Google or email, manage preferences, and access your profile.',
  },
];

export async function getPublicAiSettingsFromFirestore() {
  const doc = await fetchPublicFirestoreDocument('AiAssistantSettings', 'global');
  return {
    enabled: typeof doc?.enabled === 'boolean' ? doc.enabled : true,
    voiceEnabled: typeof doc?.voiceEnabled === 'boolean' ? doc.voiceEnabled : true,
    persistenceEnabled: typeof doc?.persistenceEnabled === 'boolean' ? doc.persistenceEnabled : true,
    defaultLanguage:
      doc?.defaultLanguage === 'en' || doc?.defaultLanguage === 'rw' ? doc.defaultLanguage : 'auto',
    maxTurnsPerThread:
      typeof doc?.maxTurnsPerThread === 'number' && doc.maxTurnsPerThread >= 4 && doc.maxTurnsPerThread <= 40
        ? doc.maxTurnsPerThread
        : 24,
  };
}
