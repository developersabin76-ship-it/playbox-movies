/**
 * Shared Football Portal domain types + TTL in-memory cache service.
 */

export type FootballMatchStatus = 'LIVE' | 'UPCOMING' | 'FINISHED' | 'POSTPONED' | 'CANCELLED';

export type FootballProviderName = 'api-sports' | 'rabbit-api' | 'football-data.org';

export interface UnifiedTeam {
  id: string | number;
  name: string;
  shortName?: string;
  tla?: string;
  logo: string;
  score?: number;
  country?: string;
  founded?: number;
  venue?: string;
}

export interface UnifiedMatch {
  id: string;
  externalId: string | number;
  provider: FootballProviderName;
  leagueId?: string | number;
  leagueCode?: string;
  leagueName: string;
  leagueLogo?: string;
  country?: string;
  round?: string;
  venue?: string;
  utcDate: string;
  kickoffTimestamp?: number;
  timeLabel: string;
  status: FootballMatchStatus;
  rawStatus?: string;
  minute?: string;
  home: UnifiedTeam;
  away: UnifiedTeam;
  scoreStr: string;
  streamUrl?: string;
}

export interface UnifiedLeague {
  id: string;
  code: string;
  apiSportsId?: number;
  rabbitId?: number;
  name: string;
  country: string;
  logo?: string;
  type?: string;
  featured?: boolean;
}

export interface UnifiedStandingRow {
  position: number;
  teamId: string | number;
  teamName: string;
  shortName?: string;
  tla?: string;
  logo: string;
  played: number;
  won: number;
  draw: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form?: string | null;
  qualColor?: string;
}

export interface UnifiedMatchEvent {
  minute: string;
  teamSide: 'home' | 'away' | 'unknown';
  teamName?: string;
  player: string;
  assist?: string;
  type: string;
  detail?: string;
}

export interface UnifiedMatchStat {
  label: string;
  homeValue: string | number;
  awayValue: string | number;
}

export interface UnifiedLineup {
  teamName: string;
  teamLogo?: string;
  formation?: string;
  coach?: string;
  startXI: Array<{ number?: number; name: string; pos?: string }>;
  substitutes: Array<{ number?: number; name: string; pos?: string }>;
}

export interface UnifiedMatchDetails {
  match: UnifiedMatch;
  events: UnifiedMatchEvent[];
  statistics: UnifiedMatchStat[];
  lineups: UnifiedLineup[];
  h2h: UnifiedMatch[];
  commentary: Array<{ minute: string; text: string }>;
  standings: UnifiedStandingRow[];
  sourcesUsed: string[];
  unavailableSections: string[];
}

export interface UnifiedFootballVideo {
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

export interface UnifiedNewsArticle {
  id: string;
  title: string;
  summary: string;
  source: string;
  imageUrl?: string;
  url: string;
  publishedAt: string;
}

export interface ProviderHealth {
  id: string;
  name: string;
  configured: boolean;
  available: boolean;
  lastError?: string;
  note?: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storedAt: number;
}

const store = new Map<string, CacheEntry<any>>();
const cooldowns = new Map<string, number>();

export const footballCacheService = {
  get<T>(key: string): { value: T; storedAt: number; isStale: boolean } | null {
    const entry = store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      return null;
    }
    return { value: entry.value as T, storedAt: entry.storedAt, isStale: false };
  },

  getEvenIfExpired<T>(key: string): { value: T; storedAt: number; isStale: boolean } | null {
    const entry = store.get(key);
    if (!entry) return null;
    return { value: entry.value as T, storedAt: entry.storedAt, isStale: Date.now() > entry.expiresAt };
  },

  set<T>(key: string, value: T, ttlMs: number): void {
    store.set(key, {
      value,
      storedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    });
  },

  isInCooldown(providerKey: string): boolean {
    const until = cooldowns.get(providerKey) || 0;
    return Date.now() < until;
  },

  setCooldown(providerKey: string, durationMs: number): void {
    cooldowns.set(providerKey, Date.now() + durationMs);
  },

  clearCooldown(providerKey: string): void {
    cooldowns.delete(providerKey);
  },

  size(): number {
    return store.size;
  },
};

export const CACHE_TTLS = {
  LIVE_MS: 30 * 1000, // 30 seconds for live scores
  FIXTURES_MS: 5 * 60 * 1000, // 5 minutes for daily/upcoming fixtures
  MATCH_DETAIL_MS: 45 * 1000, // 45 seconds for match centre details
  STANDINGS_MS: 10 * 60 * 1000, // 10 minutes for league standings
  LEAGUES_MS: 60 * 60 * 1000, // 1 hour for competitions
  VIDEOS_MS: 10 * 60 * 1000, // 10 minutes for video highlights feed
  NEWS_MS: 10 * 60 * 1000, // 10 minutes for verified news
  TEAMS_MS: 30 * 60 * 1000, // 30 minutes for team directory
};
