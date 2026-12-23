import axios from 'axios';
import {
  CACHE_TTLS,
  ProviderHealth,
  UnifiedLeague,
  UnifiedMatch,
  UnifiedStandingRow,
  UnifiedTeam,
  footballCacheService,
} from './footballCacheService.js';
import { normalizeFootballDataOrgMatch, safeHttpsUrl } from './footballDataNormalizer.js';
import { getLegacyFootballCreds } from '../footballServer.js';

const BASE_URL = 'https://api.football-data.org/v4';

export const TOP_EUROPEAN_LEAGUES: UnifiedLeague[] = [
  {
    id: 'fd_PL',
    code: 'PL',
    apiSportsId: 39,
    name: 'Premier League',
    country: 'England',
    logo: 'https://crests.football-data.org/PL.png',
    featured: true,
  },
  {
    id: 'fd_PD',
    code: 'PD',
    apiSportsId: 140,
    name: 'LaLiga',
    country: 'Spain',
    logo: 'https://crests.football-data.org/PD.png',
    featured: true,
  },
  {
    id: 'fd_SA',
    code: 'SA',
    apiSportsId: 135,
    name: 'Serie A',
    country: 'Italy',
    logo: 'https://crests.football-data.org/SA.png',
    featured: true,
  },
  {
    id: 'fd_BL1',
    code: 'BL1',
    apiSportsId: 78,
    name: 'Bundesliga',
    country: 'Germany',
    logo: 'https://crests.football-data.org/BL1.png',
    featured: true,
  },
  {
    id: 'fd_FL1',
    code: 'FL1',
    apiSportsId: 61,
    name: 'Ligue 1',
    country: 'France',
    logo: 'https://crests.football-data.org/FL1.png',
    featured: true,
  },
  {
    id: 'fd_CL',
    code: 'CL',
    apiSportsId: 2,
    name: 'UEFA Champions League',
    country: 'Europe',
    logo: 'https://crests.football-data.org/CL.png',
    featured: true,
  },
];

function getToken(): string {
  const legacy = getLegacyFootballCreds();
  return (process.env.FOOTBALL_DATA_API_KEY || legacy.footballDataToken || '').trim();
}

let lastHealth: ProviderHealth = {
  id: 'football-data.org',
  name: 'football-data.org v4',
  configured: true,
  available: true,
  note: 'Supplies real top-league standings, upcoming fixtures, and club crests.',
};

export function getFootballDataOrgHealth(): ProviderHealth {
  const token = getToken();
  return {
    ...lastHealth,
    configured: Boolean(token),
    available: Boolean(token) && lastHealth.available,
  };
}

async function request(endpoint: string, params: Record<string, any> = {}): Promise<any | null> {
  const token = getToken();
  if (!token) return null;
  if (footballCacheService.isInCooldown('football-data.org')) return null;

  try {
    const resp = await axios.get(`${BASE_URL}${endpoint}`, {
      headers: { 'X-Auth-Token': token, Accept: 'application/json' },
      params,
      timeout: 9000,
    });
    lastHealth = {
      id: 'football-data.org',
      name: 'football-data.org v4',
      configured: true,
      available: true,
      note: 'Connected for top-league standings, clubs, and upcoming fixtures.',
    };
    return resp.data;
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 429) {
      footballCacheService.setCooldown('football-data.org', 60 * 1000);
    }
    lastHealth = {
      id: 'football-data.org',
      name: 'football-data.org v4',
      configured: true,
      available: false,
      lastError: status ? `HTTP ${status}` : 'Request failed',
      note: 'Rate limited or temporarily unavailable.',
    };
    return null;
  }
}

export const footballDataOrgService = {
  getHealth: getFootballDataOrgHealth,

  async getMatchesToday(): Promise<UnifiedMatch[]> {
    const cacheKey = 'fd_matches_today';
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request('/matches');
    const raw: any[] = Array.isArray(data?.matches) ? data.matches : [];
    const normalized = raw.map(normalizeFootballDataOrgMatch);
    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.FIXTURES_MS);
    return normalized;
  },

  async getCompetitionMatches(code: string, status?: 'SCHEDULED' | 'FINISHED' | 'LIVE'): Promise<UnifiedMatch[]> {
    const safeCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PL';
    const cacheKey = `fd_comp_matches_${safeCode}_${status || 'ALL'}`;
    const cached = footballCacheService.get<UnifiedMatch[]>(cacheKey);
    if (cached) return cached.value;

    const params: Record<string, any> = {};
    if (status) params.status = status;
    const data = await request(`/competitions/${safeCode}/matches`, params);
    const raw: any[] = Array.isArray(data?.matches) ? data.matches : [];
    const normalized = raw.map(normalizeFootballDataOrgMatch);

    if (status === 'FINISHED') {
      normalized.sort((a, b) => (b.kickoffTimestamp || 0) - (a.kickoffTimestamp || 0));
    } else if (status === 'SCHEDULED') {
      normalized.sort((a, b) => (a.kickoffTimestamp || 0) - (b.kickoffTimestamp || 0));
    }

    footballCacheService.set(cacheKey, normalized, CACHE_TTLS.FIXTURES_MS);
    return normalized;
  },

  async getStandings(code: string): Promise<UnifiedStandingRow[]> {
    const safeCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PL';
    const cacheKey = `fd_standings_${safeCode}`;
    const cached = footballCacheService.get<UnifiedStandingRow[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request(`/competitions/${safeCode}/standings`);
    const table: any[] = data?.standings?.[0]?.table;
    if (!Array.isArray(table)) return [];

    const rows: UnifiedStandingRow[] = table.map((r: any) => ({
      position: Number(r.position) || 0,
      teamId: r.team?.id ?? '',
      teamName: r.team?.name || 'Team',
      shortName: r.team?.shortName || r.team?.name,
      tla: r.team?.tla,
      logo: safeHttpsUrl(r.team?.crest) || '',
      played: Number(r.playedGames) || 0,
      won: Number(r.won) || 0,
      draw: Number(r.draw) || 0,
      lost: Number(r.lost) || 0,
      goalsFor: Number(r.goalsFor) || 0,
      goalsAgainst: Number(r.goalsAgainst) || 0,
      goalDifference: Number(r.goalDifference) || 0,
      points: Number(r.points) || 0,
      form: r.form || null,
    }));
    footballCacheService.set(cacheKey, rows, CACHE_TTLS.STANDINGS_MS);
    return rows;
  },

  async getTeams(code: string): Promise<UnifiedTeam[]> {
    const safeCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PL';
    const cacheKey = `fd_teams_${safeCode}`;
    const cached = footballCacheService.get<UnifiedTeam[]>(cacheKey);
    if (cached) return cached.value;

    const data = await request(`/competitions/${safeCode}/teams`);
    const raw: any[] = Array.isArray(data?.teams) ? data.teams : [];
    const teams: UnifiedTeam[] = raw.map((t: any) => ({
      id: t.id,
      name: t.name || 'Team',
      shortName: t.shortName || t.name,
      tla: t.tla,
      logo: safeHttpsUrl(t.crest) || '',
      country: t.area?.name,
      founded: t.founded,
      venue: t.venue,
    }));
    footballCacheService.set(cacheKey, teams, CACHE_TTLS.TEAMS_MS);
    return teams;
  },
};
