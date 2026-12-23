/**
 * Centralized Frontend Football API Service (AgasoBanuye Football Portal).
 * All requests go strictly through secure backend /api/football/* routes.
 * Zero API keys or tokens are stored or sent from the browser.
 */

export type FootballMatchStatus = 'LIVE' | 'UPCOMING' | 'FINISHED' | 'POSTPONED' | 'CANCELLED';

export interface FootballTeam {
  id: string | number;
  name: string;
  shortName?: string;
  fullName?: string;
  tla?: string;
  score?: number;
  logo: string;
  country?: string;
  founded?: number;
  venue?: string;
}

export interface FootballMatchItem {
  id: string;
  externalId?: string | number;
  provider?: string;
  leagueId?: string | number;
  leagueCode?: string;
  leagueName: string;
  leagueLogo?: string;
  leagueEmblem?: string;
  country?: string;
  round?: string;
  venue?: string;
  utcDate?: string;
  kickoffTimestamp?: number;
  timeLabel?: string;
  time: string;
  apiStatus?: string;
  rawStatus?: string;
  status: FootballMatchStatus;
  minute?: string;
  home: FootballTeam;
  away: FootballTeam;
  scoreStr?: string;
  streamUrl?: string;
  commentaryLanguage?: string;
  serverCount?: number;
}

export interface FootballLeagueItem {
  id: string | number;
  code?: string;
  apiSportsId?: number;
  rabbitId?: number;
  name: string;
  country?: string;
  logo?: string;
  ccode?: string;
  featured?: boolean;
}

export interface StandingRow {
  position?: number;
  rank?: number;
  teamId?: string | number;
  id?: number;
  teamName?: string;
  name: string;
  shortName?: string;
  tla?: string;
  logo?: string;
  played?: number;
  won?: number;
  wins?: number;
  draw?: number;
  draws?: number;
  lost?: number;
  losses?: number;
  goalsFor?: number;
  scoresFor?: number;
  goalsAgainst?: number;
  scoresAgainst?: number;
  goalDifference?: number;
  goalConDiff?: number;
  points?: number;
  pts?: number;
  form?: string | null;
  qualColor?: string;
}

export interface FootballVideoItem {
  id: string;
  title: string;
  competition: string;
  homeTeam?: string;
  awayTeam?: string;
  thumbnail: string;
  embedUrl?: string;
  pageUrl?: string;
  publishedAt: string;
  duration?: string;
  clipTitle?: string;
  source: string;
}

export interface FootballNewsArticle {
  id: string;
  title: string;
  summary: string;
  source: string;
  imageUrl?: string;
  url: string;
  publishedAt: string;
}

export interface FootballProviderHealth {
  id: string;
  name: string;
  configured: boolean;
  available: boolean;
  lastError?: string;
  note?: string;
}

export interface FootballMatchEvent {
  minute: string;
  teamSide: 'home' | 'away' | 'unknown';
  teamName?: string;
  player: string;
  assist?: string;
  type: string;
  detail?: string;
}

export interface FootballMatchStat {
  label: string;
  homeValue: string | number;
  awayValue: string | number;
}

export interface FootballLineup {
  teamName: string;
  teamLogo?: string;
  formation?: string;
  coach?: string;
  startXI: Array<{ number?: number; name: string; pos?: string }>;
  substitutes: Array<{ number?: number; name: string; pos?: string }>;
}

export interface FootballMatchDetails {
  match: FootballMatchItem;
  events: FootballMatchEvent[];
  statistics: FootballMatchStat[];
  lineups: FootballLineup[];
  h2h: FootballMatchItem[];
  commentary: Array<{ minute: string; text: string }>;
  standings: StandingRow[];
  sourcesUsed: string[];
  unavailableSections: string[];
}

export interface FootballOverviewData {
  live: FootballMatchItem[];
  upcoming: FootballMatchItem[];
  results: FootballMatchItem[];
  leagues: FootballLeagueItem[];
  standings: { code: string; name: string; rows: StandingRow[] };
  videos: FootballVideoItem[];
  news: { configured: boolean; articles: FootballNewsArticle[]; message?: string };
  providers: FootballProviderHealth[];
  updatedAt: number;
}

function normalizeClientMatch(m: any): FootballMatchItem {
  return {
    ...m,
    id: String(m.id ?? ''),
    time: m.timeLabel || m.time || 'TBD',
    timeLabel: m.timeLabel || m.time || 'TBD',
    leagueLogo: m.leagueLogo || m.leagueEmblem,
    leagueEmblem: m.leagueEmblem || m.leagueLogo,
    home: {
      id: m.home?.id ?? 'home',
      name: m.home?.name || 'Home',
      shortName: m.home?.shortName,
      tla: m.home?.tla,
      score: typeof m.home?.score === 'number' && m.home.score >= 0 ? m.home.score : undefined,
      logo: m.home?.logo || '',
    },
    away: {
      id: m.away?.id ?? 'away',
      name: m.away?.name || 'Away',
      shortName: m.away?.shortName,
      tla: m.away?.tla,
      score: typeof m.away?.score === 'number' && m.away.score >= 0 ? m.away.score : undefined,
      logo: m.away?.logo || '',
    },
  };
}

function normalizeClientStanding(r: any, idx: number): StandingRow {
  return {
    position: r.position ?? r.rank ?? idx + 1,
    rank: r.rank ?? r.position ?? idx + 1,
    teamId: r.teamId ?? r.id ?? idx,
    id: Number(r.teamId ?? r.id ?? idx),
    teamName: r.teamName || r.name || r.shortName || 'Team',
    name: r.teamName || r.name || r.shortName || 'Team',
    shortName: r.shortName || r.teamName || r.name,
    tla: r.tla,
    logo: r.logo || '',
    played: r.played ?? 0,
    won: r.won ?? r.wins ?? 0,
    wins: r.wins ?? r.won ?? 0,
    draw: r.draw ?? r.draws ?? 0,
    draws: r.draws ?? r.draw ?? 0,
    lost: r.lost ?? r.losses ?? 0,
    losses: r.losses ?? r.lost ?? 0,
    goalsFor: r.goalsFor ?? r.scoresFor ?? 0,
    goalsAgainst: r.goalsAgainst ?? r.scoresAgainst ?? 0,
    goalDifference: r.goalDifference ?? r.goalConDiff ?? 0,
    goalConDiff: r.goalConDiff ?? r.goalDifference ?? 0,
    points: r.points ?? r.pts ?? 0,
    pts: r.pts ?? r.points ?? 0,
    form: r.form || null,
    qualColor: r.qualColor,
  };
}

const OVERVIEW_CACHE_KEY = 'agasobanuye_football_overview_v1';
const OVERVIEW_CLIENT_TTL = 25 * 1000; // 25s for live freshness

export async function fetchFootballOverview(forceRefresh = false): Promise<FootballOverviewData> {
  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(OVERVIEW_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.updatedAt === 'number' && Date.now() - parsed.updatedAt < OVERVIEW_CLIENT_TTL) {
          return parsed as FootballOverviewData;
        }
      }
    } catch {
      // Ignore cache read error
    }
  }

  const res = await fetch('/api/football/overview');
  if (!res.ok) throw new Error(`Football overview HTTP ${res.status}`);
  const data = await res.json();

  const normalized: FootballOverviewData = {
    live: Array.isArray(data.live) ? data.live.map(normalizeClientMatch) : [],
    upcoming: Array.isArray(data.upcoming) ? data.upcoming.map(normalizeClientMatch) : [],
    results: Array.isArray(data.results) ? data.results.map(normalizeClientMatch) : [],
    leagues: Array.isArray(data.leagues) ? data.leagues : [],
    standings: {
      code: data.standings?.code || 'PL',
      name: data.standings?.name || 'Premier League',
      rows: Array.isArray(data.standings?.rows) ? data.standings.rows.map(normalizeClientStanding) : [],
    },
    videos: Array.isArray(data.videos) ? data.videos : [],
    news: data.news || { configured: false, articles: [] },
    providers: Array.isArray(data.providers) ? data.providers : [],
    updatedAt: data.updatedAt || Date.now(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(OVERVIEW_CACHE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota
    }
  }

  return normalized;
}

export async function fetchLiveFootballMatches(): Promise<{
  matches: FootballMatchItem[];
  isFallback: boolean;
  providers?: FootballProviderHealth[];
}> {
  try {
    const res = await fetch('/api/football/live');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const matches = Array.isArray(data.matches) ? data.matches.map(normalizeClientMatch) : [];
    return { matches, isFallback: false, providers: data.providers };
  } catch {
    return { matches: [], isFallback: true };
  }
}

export async function fetchFootballMatchesByDate(dateStr?: string): Promise<{
  matches: FootballMatchItem[];
  isFallback: boolean;
}> {
  try {
    const query = dateStr ? `?date=${encodeURIComponent(dateStr)}` : '';
    const res = await fetch(`/api/football/matches${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const matches = Array.isArray(data.matches) ? data.matches.map(normalizeClientMatch) : [];
    return { matches, isFallback: false };
  } catch {
    return { matches: [], isFallback: true };
  }
}

export async function fetchFootballDataOrgMatches(_forceRefresh = false): Promise<{
  matches: FootballMatchItem[];
  fromCache: boolean;
  cachedAt: number;
  isFallback: boolean;
}> {
  try {
    const res = await fetch('/api/football/football-data');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const matches = Array.isArray(data.matches) ? data.matches.map(normalizeClientMatch) : [];
    return { matches, fromCache: false, cachedAt: Date.now(), isFallback: false };
  } catch {
    return { matches: [], fromCache: false, cachedAt: Date.now(), isFallback: true };
  }
}

export async function fetchFootballMatchDetails(matchId: string): Promise<FootballMatchDetails | null> {
  try {
    const res = await fetch(`/api/football/match/${encodeURIComponent(matchId)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.match) return null;
    return {
      match: normalizeClientMatch(data.match),
      events: Array.isArray(data.events) ? data.events : [],
      statistics: Array.isArray(data.statistics) ? data.statistics : [],
      lineups: Array.isArray(data.lineups) ? data.lineups : [],
      h2h: Array.isArray(data.h2h) ? data.h2h.map(normalizeClientMatch) : [],
      commentary: Array.isArray(data.commentary) ? data.commentary : [],
      standings: Array.isArray(data.standings) ? data.standings.map(normalizeClientStanding) : [],
      sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : [],
      unavailableSections: Array.isArray(data.unavailableSections) ? data.unavailableSections : [],
    };
  } catch {
    return null;
  }
}

export async function fetchFootballLeagues(): Promise<FootballLeagueItem[]> {
  try {
    const res = await fetch('/api/football/leagues');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.leagues) ? data.leagues : [];
  } catch {
    return [];
  }
}

export async function fetchFootballLeagueDetails(code: string): Promise<{
  code: string;
  name: string;
  upcoming: FootballMatchItem[];
  results: FootballMatchItem[];
  standings: StandingRow[];
}> {
  const res = await fetch(`/api/football/league/${encodeURIComponent(code)}/matches`);
  if (!res.ok) throw new Error(`League HTTP ${res.status}`);
  const data = await res.json();
  return {
    code: data.code || code,
    name: data.name || code,
    upcoming: Array.isArray(data.upcoming) ? data.upcoming.map(normalizeClientMatch) : [],
    results: Array.isArray(data.results) ? data.results.map(normalizeClientMatch) : [],
    standings: Array.isArray(data.standings) ? data.standings.map(normalizeClientStanding) : [],
  };
}

export async function fetchFootballStandings(
  leagueCodeOrId: string | number = 'PL'
): Promise<StandingRow[]> {
  try {
    const qs =
      typeof leagueCodeOrId === 'number'
        ? `leagueId=${leagueCodeOrId}`
        : `code=${encodeURIComponent(leagueCodeOrId)}`;
    const res = await fetch(`/api/football/standings?${qs}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.standings) ? data.standings.map(normalizeClientStanding) : [];
  } catch {
    return [];
  }
}

export async function fetchFootballVideos(): Promise<FootballVideoItem[]> {
  try {
    const res = await fetch('/api/football/videos');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.videos) ? data.videos : [];
  } catch {
    return [];
  }
}

export async function fetchFootballNews(): Promise<{
  configured: boolean;
  articles: FootballNewsArticle[];
  message?: string;
}> {
  try {
    const res = await fetch('/api/football/news');
    if (!res.ok) return { configured: false, articles: [], message: 'Temporarily unavailable.' };
    return await res.json();
  } catch {
    return { configured: false, articles: [], message: 'Temporarily unavailable.' };
  }
}

export async function fetchFootballTeams(leagueCode = 'PL'): Promise<FootballTeam[]> {
  try {
    const res = await fetch(`/api/football/teams?league=${encodeURIComponent(leagueCode)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.teams) ? data.teams : [];
  } catch {
    return [];
  }
}
