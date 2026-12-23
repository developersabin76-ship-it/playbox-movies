import {
  ProviderHealth,
  UnifiedFootballVideo,
  UnifiedLeague,
  UnifiedMatch,
  UnifiedMatchDetails,
  UnifiedNewsArticle,
  UnifiedStandingRow,
  UnifiedTeam,
} from './footballCacheService.js';
import { deduplicateMatches } from './footballDataNormalizer.js';
import { apiSportsService } from './apiSportsService.js';
import { rabbitApiService } from './rabbitApiService.js';
import { TOP_EUROPEAN_LEAGUES, footballDataOrgService } from './footballDataOrgService.js';
import { footballVideoService } from './footballVideoService.js';
import { footballNewsService } from './footballNewsService.js';

export interface FootballOverviewResponse {
  live: UnifiedMatch[];
  upcoming: UnifiedMatch[];
  results: UnifiedMatch[];
  leagues: UnifiedLeague[];
  standings: { code: string; name: string; rows: UnifiedStandingRow[] };
  videos: UnifiedFootballVideo[];
  news: { configured: boolean; articles: UnifiedNewsArticle[]; message?: string };
  providers: ProviderHealth[];
  updatedAt: number;
}

export const footballApiService = {
  getProviderStatuses(): ProviderHealth[] {
    return [
      apiSportsService.getHealth(),
      rabbitApiService.getHealth(),
      footballDataOrgService.getHealth(),
      footballVideoService.getHealth(),
      footballNewsService.getHealth(),
    ];
  },

  async getLiveMatches(): Promise<{ matches: UnifiedMatch[]; primarySource: string; providers: ProviderHealth[] }> {
    const collected: UnifiedMatch[] = [];
    let primarySource = 'none';

    // 1. Primary: API-Sports (when APISPORTS_KEY is set)
    if (apiSportsService.isConfigured()) {
      const asLive = await apiSportsService.getLiveFixtures();
      if (asLive.length > 0) {
        collected.push(...asLive);
        primarySource = 'api-sports';
      }
    }

    // 2. Supplement / Fallback: RabbitAPI
    const rbLive = await rabbitApiService.getLiveMatches();
    if (rbLive.length > 0) {
      collected.push(...rbLive);
      if (primarySource === 'none') primarySource = 'rabbit-api';
    }

    // 3. Supplement: football-data.org live matches today
    const fdToday = await footballDataOrgService.getMatchesToday();
    const fdLive = fdToday.filter((m) => m.status === 'LIVE');
    if (fdLive.length > 0) {
      collected.push(...fdLive);
      if (primarySource === 'none') primarySource = 'football-data.org';
    }

    const deduped = deduplicateMatches(collected);
    return {
      matches: deduped,
      primarySource,
      providers: this.getProviderStatuses(),
    };
  },

  async getMatchesByDate(dateStr?: string): Promise<{ matches: UnifiedMatch[]; date: string; providers: ProviderHealth[] }> {
    const now = new Date();
    const cleanCompact =
      dateStr && dateStr.replace(/[^0-9]/g, '').length === 8
        ? dateStr.replace(/[^0-9]/g, '')
        : `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
            now.getDate()
          ).padStart(2, '0')}`;
    const isoDate = `${cleanCompact.slice(0, 4)}-${cleanCompact.slice(4, 6)}-${cleanCompact.slice(6, 8)}`;

    const [asMatches, rbMatches, fdMatches] = await Promise.all([
      apiSportsService.isConfigured() ? apiSportsService.getFixturesByDate(isoDate) : Promise.resolve([]),
      rabbitApiService.getMatchesByDate(cleanCompact),
      footballDataOrgService.getMatchesToday().then((all) =>
        all.filter((m) => !m.utcDate || m.utcDate.slice(0, 10) === isoDate)
      ),
    ]);

    const deduped = deduplicateMatches([...asMatches, ...fdMatches, ...rbMatches]);
    deduped.sort((a, b) => (a.kickoffTimestamp || 0) - (b.kickoffTimestamp || 0));

    return {
      matches: deduped,
      date: cleanCompact,
      providers: this.getProviderStatuses(),
    };
  },

  async getLeagues(): Promise<UnifiedLeague[]> {
    const [asLeagues, rbLeagues] = await Promise.all([
      apiSportsService.isConfigured() ? apiSportsService.getLeagues() : Promise.resolve([]),
      rabbitApiService.getLeagues(),
    ]);
    const combined: UnifiedLeague[] = [...TOP_EUROPEAN_LEAGUES];
    const seen = new Set(combined.map((l) => l.name.toLowerCase()));
    for (const l of [...asLeagues, ...rbLeagues]) {
      const key = l.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(l);
      }
    }
    return combined;
  },

  async getStandings(options: { code?: string; leagueId?: number }): Promise<{
    code: string;
    name: string;
    rows: UnifiedStandingRow[];
    source: string;
  }> {
    const code = (options.code || 'PL').toUpperCase();
    const matchedLeague = TOP_EUROPEAN_LEAGUES.find((l) => l.code === code);

    // 1. Try API-Sports first if configured and league maps
    if (apiSportsService.isConfigured() && matchedLeague?.apiSportsId) {
      const asRows = await apiSportsService.getStandings(matchedLeague.apiSportsId);
      if (asRows.length > 0) {
        return { code, name: matchedLeague.name, rows: asRows, source: 'api-sports' };
      }
    }

    // 2. Try football-data.org for top European leagues (real live 2026/27 tables with crests)
    if (matchedLeague) {
      const fdRows = await footballDataOrgService.getStandings(code);
      if (fdRows.length > 0) {
        return { code, name: matchedLeague.name, rows: fdRows, source: 'football-data.org' };
      }
    }

    // 3. Fallback to RabbitAPI by numeric leagueId
    if (options.leagueId && Number.isFinite(options.leagueId)) {
      const rbRows = await rabbitApiService.getStandings(options.leagueId);
      if (rbRows.length > 0) {
        return { code: String(options.leagueId), name: 'League Standings', rows: rbRows, source: 'rabbit-api' };
      }
    }

    return { code, name: matchedLeague?.name || 'League Standings', rows: [], source: 'none' };
  },

  async getTeams(leagueCode = 'PL'): Promise<UnifiedTeam[]> {
    const matched = TOP_EUROPEAN_LEAGUES.find((l) => l.code === leagueCode.toUpperCase());
    if (apiSportsService.isConfigured() && matched?.apiSportsId) {
      const asTeams = await apiSportsService.getTeamsByLeague(matched.apiSportsId);
      if (asTeams.length > 0) return asTeams;
    }
    return footballDataOrgService.getTeams(leagueCode);
  },

  async getOverview(): Promise<FootballOverviewResponse> {
    const [liveRes, todayRes, plStandings, plUpcoming, clUpcoming, plFinished, videoRes, newsRes, leagues] =
      await Promise.all([
        this.getLiveMatches(),
        this.getMatchesByDate(),
        this.getStandings({ code: 'PL' }),
        footballDataOrgService.getCompetitionMatches('PL', 'SCHEDULED'),
        footballDataOrgService.getCompetitionMatches('CL', 'SCHEDULED'),
        footballDataOrgService.getCompetitionMatches('PL', 'FINISHED'),
        footballVideoService.getVideos(),
        footballNewsService.getArticles(),
        this.getLeagues(),
      ]);

    const todayUpcoming = todayRes.matches.filter((m) => m.status === 'UPCOMING');
    const todayFinished = todayRes.matches.filter((m) => m.status === 'FINISHED');

    // Merge upcoming fixtures (European top leagues first, then today's global fixtures)
    const upcomingMerged = deduplicateMatches([
      ...clUpcoming.slice(0, 8),
      ...plUpcoming.slice(0, 12),
      ...todayUpcoming,
    ])
      .filter((m) => m.status === 'UPCOMING')
      .sort((a, b) => (a.kickoffTimestamp || 0) - (b.kickoffTimestamp || 0))
      .slice(0, 30);

    // Merge recent finished results
    const resultsMerged = deduplicateMatches([
      ...plFinished.slice(0, 12),
      ...todayFinished,
    ])
      .filter((m) => m.status === 'FINISHED')
      .sort((a, b) => (b.kickoffTimestamp || 0) - (a.kickoffTimestamp || 0))
      .slice(0, 30);

    return {
      live: liveRes.matches,
      upcoming: upcomingMerged,
      results: resultsMerged,
      leagues,
      standings: {
        code: plStandings.code,
        name: plStandings.name,
        rows: plStandings.rows,
      },
      videos: videoRes.videos,
      news: newsRes,
      providers: this.getProviderStatuses(),
      updatedAt: Date.now(),
    };
  },

  async getMatchDetails(compositeId: string): Promise<UnifiedMatchDetails | null> {
    const [prefix, rawId] = compositeId.includes('_')
      ? [compositeId.split('_')[0], compositeId.slice(compositeId.indexOf('_') + 1)]
      : ['rb', compositeId];

    let match: UnifiedMatch | null = null;
    const sourcesUsed: string[] = [];
    const unavailableSections: string[] = [];
    let events: UnifiedMatchDetails['events'] = [];
    let statistics: UnifiedMatchDetails['statistics'] = [];
    let lineups: UnifiedMatchDetails['lineups'] = [];
    let h2h: UnifiedMatch[] = [];
    let commentary: Array<{ minute: string; text: string }> = [];
    let standings: UnifiedStandingRow[] = [];

    if (prefix === 'as' && apiSportsService.isConfigured()) {
      match = await apiSportsService.getMatchById(rawId);
      if (match) {
        sourcesUsed.push('api-sports');
        const [ev, st, lu, hh] = await Promise.all([
          apiSportsService.getFixtureEvents(rawId),
          apiSportsService.getFixtureStatistics(rawId),
          apiSportsService.getFixtureLineups(rawId),
          apiSportsService.getHeadToHead(match.home.id, match.away.id),
        ]);
        events = ev.map((e) => ({
          ...e,
          teamSide:
            e.teamName && e.teamName === match?.home.name
              ? 'home'
              : e.teamName && e.teamName === match?.away.name
              ? 'away'
              : 'unknown',
        }));
        statistics = st;
        lineups = lu;
        h2h = hh;
        commentary = events.map((e) => ({
          minute: e.minute,
          text: `${e.type}${e.detail ? ` (${e.detail})` : ''} — ${e.player}${
            e.teamName ? ` [${e.teamName}]` : ''
          }${e.assist ? ` (Assist: ${e.assist})` : ''}`,
        }));
        if (match.leagueId) {
          standings = await apiSportsService.getStandings(Number(match.leagueId));
        }
      }
    } else if (prefix === 'fd') {
      const today = await footballDataOrgService.getMatchesToday();
      match = today.find((m) => m.id === compositeId) || null;
      if (!match) {
        const plSched = await footballDataOrgService.getCompetitionMatches('PL', 'SCHEDULED');
        const plFin = await footballDataOrgService.getCompetitionMatches('PL', 'FINISHED');
        const clSched = await footballDataOrgService.getCompetitionMatches('CL', 'SCHEDULED');
        match =
          [...plSched, ...plFin, ...clSched].find((m) => m.id === compositeId) || null;
      }
      if (match) {
        sourcesUsed.push('football-data.org');
        if (match.leagueCode) {
          standings = await footballDataOrgService.getStandings(match.leagueCode);
        }
      }
    } else {
      const today = await rabbitApiService.getMatchesByDate();
      match = today.find((m) => m.id === compositeId || String(m.externalId) === rawId) || null;
      const detail = await rabbitApiService.getMatchDetail(rawId);
      if (detail) {
        sourcesUsed.push('rabbit-api');
        if (match) {
          match = {
            ...match,
            leagueName: detail.leagueName || match.leagueName,
            round: detail.round || match.round,
          };
        } else if (detail.match?.home && detail.match?.away) {
          match = {
            id: compositeId,
            externalId: rawId,
            provider: 'rabbit-api',
            leagueId: detail.match.leagueId,
            leagueName: detail.leagueName || 'World Football',
            round: detail.round,
            utcDate: detail.match.utcDate || '',
            timeLabel: detail.match.utcDate || 'Today',
            status: (detail.match.status as any) || 'UPCOMING',
            home: detail.match.home,
            away: detail.match.away,
            scoreStr: 'VS',
          };
        }
      }
    }

    if (!match) return null;

    if (events.length === 0) unavailableSections.push('events');
    if (commentary.length === 0) unavailableSections.push('commentary');
    if (statistics.length === 0) unavailableSections.push('statistics');
    if (lineups.length === 0) unavailableSections.push('lineups');
    if (h2h.length === 0) unavailableSections.push('h2h');
    if (standings.length === 0) unavailableSections.push('standings');

    return {
      match,
      events,
      statistics,
      lineups,
      h2h,
      commentary,
      standings,
      sourcesUsed,
      unavailableSections,
    };
  },
};
