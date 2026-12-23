import axios from 'axios';
import {
  CACHE_TTLS,
  ProviderHealth,
  UnifiedLeague,
  UnifiedLineup,
  UnifiedMatch,
  UnifiedMatchEvent,
  UnifiedMatchStat,
  UnifiedStandingRow,
  UnifiedTeam,
  footballCacheService,
} from './footballCacheService.js';
import { normalizeApiSportsFixture, safeHttpsUrl } from './footballDataNormalizer.js';

const BASE_URL = 'https://v3.football.api-sports.io';

function getApiSportsKey(): string {
  return (process.env.APISPORTS_KEY || process.env.API_SPORTS_KEY || '').trim();
}

export function isApiSportsConfigured(): boolean {
  return getApiSportsKey().length > 10;
}

function getHeaders() {
  return {
    'x-apisports-key': getApiSportsKey(),
    Accept: 'application/json',
  };
}

function currentSeasonYear(): number {
  const now = new Date();
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

let lastHealth: ProviderHealth = {
  id: 'api-sports',
  name: 'API-Sports (v3.football.api-sports.io)',
  configured: false,
  available: false,
  note: 'Set APISPORTS_KEY in Settings → Secrets to activate primary live scores.',
};

export function getApiSportsHealth(): ProviderHealth {
  const configured = isApiSportsConfigured();
  return {
    ...lastHealth,
    configured,
    available: configured ? lastHealth.available : false,
    note: configured
      ? lastHealth.note || 'Configured as primary live football source.'
      : 'Set APISPORTS_KEY in Settings → Secrets to activate primary live scores.',
  };
}

async function request<T = any>(endpoint: string, params: Record<string, any> = {}): Promise<T | null> {
  if (!isApiSportsConfigured()) return null;
  if (footballCacheService.isInCooldown('api-sports')) return null;

  try {
    const resp = await axios.get(`${BASE_URL}${endpoint}`, {
      headers: getHeaders(),
      params,
      timeout: 9000,
    });
    if (resp.data?.errors && Object.keys(resp.data.errors).length > 0) {
      const msg = Object.values(resp.data.errors).join('; ');
      lastHealth = {
        id: 'api-sports',
        name: 'API-Sports (v3.football.api-sports.io)',
        configured: true,
        available: false,
        lastError: String(msg),
        note: 'API-Sports returned an error response.',
      };
      if (String(msg).toLowerCase().includes('limit')) {
        footballCacheService.setCooldown('api-sports', 5 * 60 * 1000);
      }
      return null;
    }
    lastHealth = {
      id: 'api-sports',
      name: 'API-Sports (v3.football.api-sports.io)',
      configured: true,
      available: true,
      note: 'Connected as primary live football source.',
    };
    return (resp.data?.response ?? null) as T;
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 429 || status === 401 || status === 403) {
      footballCacheService.setCooldown('api-sports', 5 * 60 * 1000);
    }
    lastHealth = {
      id: 'api-sports',
      name: 'API-Sports (v3.football.api-sports.io)',
      configured: true,
      available: false,
      lastError: status ? `HTTP ${status}` : 'Request failed',
      note: 'Temporarily unavailable — falling back to supplementary providers.',
    };
    return null;
  }
}

export const apiSportsService = {
  isConfigured: isApiSportsConfigured,
  getHealth: getApiSportsHealth,

  async getLiveFixtures(): Promise<UnifiedMatch[]> {
    const cacheKey = 'as_live_all';
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const raw = await request<any[]>('/fixtures', { live: 'all' });
    if (!Array.isArray(raw)) return [];
    const normalized = raw.map(normalizeApiSportsFixture);
    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.LIVE_MS);
    return normalized;
  },

  async getFixturesByDate(dateIso: string): Promise<UnifiedMatch[]> {
    const clean = dateIso.replace(/[^0-9-]/g, '');
    const cacheKey = `as_date_${clean}`;
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const raw = await request<any[]>('/fixtures', { date: clean });
    if (!Array.isArray(raw)) return [];
    const normalized = raw.map(normalizeApiSportsFixture);
    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.FIXTURES_MS);
    return normalized;
  },

  async getLeagueFixtures(leagueId: number, status?: 'NS' | 'FT'): Promise<UnifiedMatch[]> {
    const cacheKey = `as_league_${leagueId}_${status || 'all'}`;
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const params: Record<string, any> = { league: leagueId, season: currentSeasonYear() };
    if (status === 'NS') params.next = 15;
    if (status === 'FT') params.last = 15;
    const raw = await request<any[]>('/fixtures', params);
    if (!Array.isArray(raw)) return [];
    const normalized = raw.map(normalizeApiSportsFixture);
    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.FIXTURES_MS);
    return normalized;
  },

  async getStandings(leagueId: number): Promise<UnifiedStandingRow[]> {
    const cacheKey = `as_standings_${leagueId}`;
    const cached = footballCacheService.get<UnifiedStandingRow[]>(cacheKey);
    if (cached) return cached.value;

    const raw = await request<any[]>('/standings', { league: leagueId, season: currentSeasonYear() });
    const table = raw?.[0]?.league?.standings?.[0];
    if (!Array.isArray(table)) return [];
    const rows: UnifiedStandingRow[] = table.map((r: any) => ({
      position: Number(r.rank) || 0,
      teamId: r.team?.id ?? '',
      teamName: r.team?.name || 'Team',
      logo: safeHttpsUrl(r.team?.logo) || '',
      played: Number(r.all?.played) || 0,
      won: Number(r.all?.win) || 0,
      draw: Number(r.all?.draw) || 0,
      lost: Number(r.all?.lose) || 0,
      goalsFor: Number(r.all?.goals?.for) || 0,
      goalsAgainst: Number(r.all?.goals?.against) || 0,
      goalDifference: Number(r.goalsDiff) || 0,
      points: Number(r.points) || 0,
      form: r.form || null,
    }));
    footballCacheService.set(cacheKey, rows, CACHE_TTLS.STANDINGS_MS);
    return rows;
  },

  async getMatchById(fixtureId: string | number): Promise<UnifiedMatch | null> {
    const cacheKey = `as_fix_${fixtureId}`;
    const cached = footballCacheService.get<UnifiedMatch>(cacheKey);
    if (cached) return cached.value;
    const raw = await request<any[]>('/fixtures', { id: fixtureId });
    if (!Array.isArray(raw) || !raw[0]) return null;
    const match = normalizeApiSportsFixture(raw[0]);
    footballCacheService.set(cacheKey, match, CACHE_TTLS.MATCH_DETAIL_MS);
    return match;
  },

  async getFixtureEvents(fixtureId: string | number): Promise<UnifiedMatchEvent[]> {
    const raw = await request<any[]>('/fixtures/events', { fixture: fixtureId });
    if (!Array.isArray(raw)) return [];
    return raw.map((ev: any) => ({
      minute: `${ev.time?.elapsed ?? ''}${ev.time?.extra ? `+${ev.time.extra}` : ''}'`,
      teamSide: 'unknown',
      teamName: ev.team?.name,
      player: ev.player?.name || 'Unknown',
      assist: ev.assist?.name || undefined,
      type: ev.type || 'Event',
      detail: ev.detail || undefined,
    }));
  },

  async getFixtureStatistics(fixtureId: string | number): Promise<UnifiedMatchStat[]> {
    const raw = await request<any[]>('/fixtures/statistics', { fixture: fixtureId });
    if (!Array.isArray(raw) || raw.length < 2) return [];
    const homeStats = raw[0]?.statistics || [];
    const awayStats = raw[1]?.statistics || [];
    const awayMap = new Map<string, any>();
    for (const s of awayStats) awayMap.set(s.type, s.value);
    return homeStats.map((s: any) => ({
      label: s.type || 'Stat',
      homeValue: s.value ?? 0,
      awayValue: awayMap.get(s.type) ?? 0,
    }));
  },

  async getFixtureLineups(fixtureId: string | number): Promise<UnifiedLineup[]> {
    const raw = await request<any[]>('/fixtures/lineups', { fixture: fixtureId });
    if (!Array.isArray(raw)) return [];
    return raw.map((lu: any) => ({
      teamName: lu.team?.name || 'Team',
      teamLogo: safeHttpsUrl(lu.team?.logo),
      formation: lu.formation || undefined,
      coach: lu.coach?.name || undefined,
      startXI: (lu.startXI || []).map((p: any) => ({
        number: p.player?.number,
        name: p.player?.name || '',
        pos: p.player?.pos,
      })),
      substitutes: (lu.substitutes || []).map((p: any) => ({
        number: p.player?.number,
        name: p.player?.name || '',
        pos: p.player?.pos,
      })),
    }));
  },

  async getHeadToHead(homeId: string | number, awayId: string | number): Promise<UnifiedMatch[]> {
    const raw = await request<any[]>('/fixtures/headtohead', { h2h: `${homeId}-${awayId}`, last: 8 });
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeApiSportsFixture);
  },

  async getLeagues(): Promise<UnifiedLeague[]> {
    const cacheKey = 'as_leagues';
    const cached = footballCacheService.get<UnifiedLeague[]>(cacheKey);
    if (cached) return cached.value;

    const raw = await request<any[]>('/leagues', { current: true });
    if (!Array.isArray(raw)) return [];
    const list: UnifiedLeague[] = raw.slice(0, 60).map((entry: any) => ({
      id: `as_${entry.league?.id}`,
      code: entry.country?.code || String(entry.league?.id || ''),
      apiSportsId: entry.league?.id,
      name: entry.league?.name || 'League',
      country: entry.country?.name || 'World',
      logo: safeHttpsUrl(entry.league?.logo),
      type: entry.league?.type,
    }));
    footballCacheService.set(cacheKey, list, CACHE_TTLS.LEAGUES_MS);
    return list;
  },

  async getTeamsByLeague(leagueId: number): Promise<UnifiedTeam[]> {
    const cacheKey = `as_teams_${leagueId}`;
    const cached = footballCacheService.get<UnifiedTeam[]>(cacheKey);
    if (cached) return cached.value;

    const raw = await request<any[]>('/teams', { league: leagueId, season: currentSeasonYear() });
    if (!Array.isArray(raw)) return [];
    const teams: UnifiedTeam[] = raw.map((t: any) => ({
      id: t.team?.id,
      name: t.team?.name || 'Team',
      shortName: t.team?.code || t.team?.name,
      tla: t.team?.code,
      logo: safeHttpsUrl(t.team?.logo) || '',
      country: t.team?.country,
      founded: t.team?.founded,
      venue: t.venue?.name,
    }));
    footballCacheService.set(cacheKey, teams, CACHE_TTLS.TEAMS_MS);
    return teams;
  },
};
