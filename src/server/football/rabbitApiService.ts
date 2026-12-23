import axios from 'axios';
import {
  CACHE_TTLS,
  ProviderHealth,
  UnifiedLeague,
  UnifiedMatch,
  UnifiedStandingRow,
  footballCacheService,
} from './footballCacheService.js';
import { normalizeRabbitMatch, safeHttpsUrl } from './footballDataNormalizer.js';
import { getLegacyFootballCreds } from '../footballServer.js';

function getConfig() {
  const legacy = getLegacyFootballCreds();
  const key = (process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_FOOTBALL_KEY || legacy.rapidApiKey || '').trim();
  const host = (
    process.env.RAPIDAPI_HOST ||
    process.env.RAPIDAPI_FOOTBALL_HOST ||
    legacy.rapidApiHost ||
    'free-api-live-football-data.p.rapidapi.com'
  ).trim();
  return { key, host, baseUrl: `https://${host}` };
}

let lastHealth: ProviderHealth = {
  id: 'rabbit-api',
  name: 'RabbitAPI (Live Football Data)',
  configured: true,
  available: true,
  note: 'Supplementary live & daily fixtures provider.',
};

export function getRabbitHealth(): ProviderHealth {
  const { key } = getConfig();
  return {
    ...lastHealth,
    configured: Boolean(key),
    available: Boolean(key) && lastHealth.available,
  };
}

async function request(pathWithQuery: string): Promise<any | null> {
  const { key, host, baseUrl } = getConfig();
  if (!key) return null;
  if (footballCacheService.isInCooldown('rabbit-api')) return null;

  try {
    const resp = await axios.get(`${baseUrl}${pathWithQuery}`, {
      headers: {
        'x-rapidapi-host': host,
        'x-rapidapi-key': key,
        accept: 'application/json',
      },
      timeout: 9000,
    });
    lastHealth = {
      id: 'rabbit-api',
      name: 'RabbitAPI (Live Football Data)',
      configured: true,
      available: true,
      note: 'Connected via existing configured endpoints.',
    };
    return resp.data;
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 429 || status === 401 || status === 403) {
      footballCacheService.setCooldown('rabbit-api', 10 * 60 * 1000);
    }
    lastHealth = {
      id: 'rabbit-api',
      name: 'RabbitAPI (Live Football Data)',
      configured: true,
      available: false,
      lastError: status ? `HTTP ${status}` : 'Request failed',
      note: 'Temporarily unavailable.',
    };
    return null;
  }
}

export const rabbitApiService = {
  getHealth: getRabbitHealth,

  async getLeagueNameMap(): Promise<Map<number, string>> {
    const map = new Map<number, string>();
    const leagues = await this.getLeagues();
    for (const l of leagues) {
      if (l.rabbitId) map.set(l.rabbitId, l.name);
    }
    return map;
  },

  async getLiveMatches(): Promise<UnifiedMatch[]> {
    const cacheKey = 'rb_live';
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request('/football-current-live');
    const rawList: any[] = data?.response?.live || [];
    const leagueMap = await this.getLeagueNameMap().catch(() => new Map<number, string>());
    let normalized = rawList.map((m) => normalizeRabbitMatch(m, leagueMap));

    // Also inspect today's fixtures for statusId=3 (live) because /football-current-live can occasionally return empty
    if (normalized.length === 0) {
      const todayMatches = await this.getMatchesByDate();
      normalized = todayMatches.filter((m) => m.status === 'LIVE');
    }

    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.LIVE_MS);
    return normalized;
  },

  async getMatchesByDate(dateYYYYMMDD?: string): Promise<UnifiedMatch[]> {
    const now = new Date();
    const defaultDate = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const cleanDate = (dateYYYYMMDD || defaultDate).replace(/[^0-9]/g, '').slice(0, 8) || defaultDate;

    const cacheKey = `rb_date_${cleanDate}`;
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request(`/football-get-matches-by-date?date=${cleanDate}`);
    const rawList: any[] = data?.response?.matches || [];
    const leagueMap = await this.getLeagueNameMap().catch(() => new Map<number, string>());
    const normalized = rawList.map((m) => normalizeRabbitMatch(m, leagueMap));
    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.FIXTURES_MS);
    return normalized;
  },

  async getLeagues(): Promise<UnifiedLeague[]> {
    const cacheKey = 'rb_leagues';
    const cached = footballCacheService.get<UnifiedLeague[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request('/football-get-all-leagues');
    const rawList: any[] = data?.response?.leagues || [];
    const leagues: UnifiedLeague[] = rawList.map((l: any) => ({
      id: `rb_${l.id}`,
      code: String(l.ccode || l.id),
      rabbitId: Number(l.id),
      name: l.name || 'League',
      country: l.ccode || 'World',
      logo: safeHttpsUrl(l.logo),
    }));
    footballCacheService.set(cacheKey, leagues, CACHE_TTLS.LEAGUES_MS);
    return leagues;
  },

  async getStandings(leagueId: number): Promise<UnifiedStandingRow[]> {
    const cacheKey = `rb_standings_${leagueId}`;
    const cached = footballCacheService.get<UnifiedStandingRow[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request(`/football-get-standing-all?leagueid=${encodeURIComponent(String(leagueId))}`);
    const rawStandings: any[] = data?.response?.standing || [];
    if (!Array.isArray(rawStandings) || rawStandings.length === 0) return [];

    const rows: UnifiedStandingRow[] = rawStandings.map((r: any, idx: number) => ({
      position: Number(r.idx || r.rank) || idx + 1,
      teamId: r.id ?? idx,
      teamName: r.name || r.shortName || 'Team',
      shortName: r.shortName || r.name,
      logo: r.id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${r.id}.png` : '',
      played: Number(r.played) || 0,
      won: Number(r.wins) || 0,
      draw: Number(r.draws) || 0,
      lost: Number(r.losses) || 0,
      goalsFor: Number(r.scoresFor) || 0,
      goalsAgainst: Number(r.scoresAgainst) || 0,
      goalDifference: Number(r.goalConDiff) || 0,
      points: typeof r.pts === 'number' ? r.pts : Number(r.wins || 0) * 3 + Number(r.draws || 0),
      qualColor: typeof r.qualColor === 'string' ? r.qualColor : undefined,
    }));
    footballCacheService.set(cacheKey, rows, CACHE_TTLS.STANDINGS_MS);
    return rows;
  },

  async getMatchDetail(eventId: string | number): Promise<{
    match?: Partial<UnifiedMatch>;
    leagueName?: string;
    round?: string;
    rawDetail?: any;
  } | null> {
    const cacheKey = `rb_detail_${eventId}`;
    const cached = footballCacheService.get<any>(cacheKey);
    if (cached) return cached.value;

    const data = await request(`/football-get-match-detail?eventid=${encodeURIComponent(String(eventId))}`);
    const d = data?.response?.detail;
    if (!d) return null;

    const homeId = d.homeTeam?.id;
    const awayId = d.awayTeam?.id;
    const result = {
      leagueName: d.leagueName,
      round: d.leagueRoundName || d.matchRound,
      match: {
        leagueId: d.leagueId,
        leagueName: d.leagueName || 'World Football',
        round: d.leagueRoundName || d.matchRound,
        utcDate: d.matchTimeUTCDate || '',
        status: d.started && !d.finished ? 'LIVE' : d.finished ? 'FINISHED' : 'UPCOMING',
        home: homeId
          ? {
              id: homeId,
              name: d.homeTeam?.name || 'Home Team',
              logo: `https://images.fotmob.com/image_resources/logo/teamlogo/${homeId}.png`,
            }
          : undefined,
        away: awayId
          ? {
              id: awayId,
              name: d.awayTeam?.name || 'Away Team',
              logo: `https://images.fotmob.com/image_resources/logo/teamlogo/${awayId}.png`,
            }
          : undefined,
      } as Partial<UnifiedMatch>,
      rawDetail: d,
    };
    footballCacheService.set(cacheKey, result, CACHE_TTLS.MATCH_DETAIL_MS);
    return result;
  },
};
