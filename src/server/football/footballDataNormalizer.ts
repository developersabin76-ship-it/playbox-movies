import {
  FootballMatchStatus,
  UnifiedFootballVideo,
  UnifiedMatch,
} from './footballCacheService.js';

/**
 * Safely sanitize external URLs to allow only http/https schemes.
 */
export function safeHttpsUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Safely extract an allowlisted HTTPS iframe src URL from a video provider's embed markup.
 * Never returns raw HTML so untrusted markup is never injected into the DOM.
 */
const ALLOWED_EMBED_HOSTS = [
  'www.scorebat.com',
  'scorebat.com',
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
];

export function extractSafeEmbedUrl(embedHtml?: string): string | undefined {
  if (!embedHtml || typeof embedHtml !== 'string') return undefined;
  const match = embedHtml.match(/src=['"]([^'"]+)['"]/i);
  if (!match || !match[1]) return undefined;
  const candidate = match[1].trim();
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return undefined;
    if (!ALLOWED_EMBED_HOSTS.some((h) => parsed.hostname === h || parsed.hostname.endsWith('.' + h))) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function formatKickoffTime(isoOrDate?: string | number): string {
  if (!isoOrDate) return 'TBD';
  const d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * Normalize API-Sports v3 fixture object.
 */
export function normalizeApiSportsFixture(item: any): UnifiedMatch {
  const shortStatus = String(item?.fixture?.status?.short || 'NS').toUpperCase();
  let status: FootballMatchStatus = 'UPCOMING';
  if (['1H', '2H', 'HT', 'ET', 'BT', 'P', 'LIVE', 'INT'].includes(shortStatus)) {
    status = 'LIVE';
  } else if (['FT', 'AET', 'PEN'].includes(shortStatus)) {
    status = 'FINISHED';
  } else if (['PST', 'SUSP'].includes(shortStatus)) {
    status = 'POSTPONED';
  } else if (['CANC', 'ABD', 'AWD', 'WO'].includes(shortStatus)) {
    status = 'CANCELLED';
  }

  const elapsed = item?.fixture?.status?.elapsed;
  const minute =
    status === 'LIVE'
      ? shortStatus === 'HT'
        ? 'HT'
        : typeof elapsed === 'number'
        ? `${elapsed}'`
        : shortStatus
      : status === 'FINISHED'
      ? 'FT'
      : undefined;

  const homeGoals = typeof item?.goals?.home === 'number' ? item.goals.home : undefined;
  const awayGoals = typeof item?.goals?.away === 'number' ? item.goals.away : undefined;
  const utcDate = item?.fixture?.date || '';
  const ts = item?.fixture?.timestamp ? item.fixture.timestamp * 1000 : Date.parse(utcDate) || undefined;

  return {
    id: `as_${item?.fixture?.id}`,
    externalId: item?.fixture?.id,
    provider: 'api-sports',
    leagueId: item?.league?.id,
    leagueName: item?.league?.name || 'Football Competition',
    leagueLogo: safeHttpsUrl(item?.league?.logo),
    country: item?.league?.country || '',
    round: item?.league?.round || '',
    venue: item?.fixture?.venue?.name
      ? `${item.fixture.venue.name}${item.fixture.venue.city ? `, ${item.fixture.venue.city}` : ''}`
      : undefined,
    utcDate,
    kickoffTimestamp: ts,
    timeLabel: formatKickoffTime(utcDate),
    status,
    rawStatus: item?.fixture?.status?.long || shortStatus,
    minute,
    home: {
      id: item?.teams?.home?.id ?? 'home',
      name: item?.teams?.home?.name || 'Home Team',
      logo: safeHttpsUrl(item?.teams?.home?.logo) || '',
      score: homeGoals,
    },
    away: {
      id: item?.teams?.away?.id ?? 'away',
      name: item?.teams?.away?.name || 'Away Team',
      logo: safeHttpsUrl(item?.teams?.away?.logo) || '',
      score: awayGoals,
    },
    scoreStr: homeGoals !== undefined && awayGoals !== undefined ? `${homeGoals} - ${awayGoals}` : 'VS',
  };
}

/**
 * Normalize RabbitAPI (free-api-live-football-data.p.rapidapi.com) match item.
 * Handles both string status ("1st Half", "2nd Half", "Ended", "Scheduled") and object status forms,
 * and treats negative placeholder scores (e.g. -1) as undefined.
 */
export function normalizeRabbitMatch(m: any, leagueNameMap?: Map<number, string>): UnifiedMatch {
  const statusObj = typeof m?.status === 'object' && m?.status !== null ? m.status : null;
  const statusStr = typeof m?.status === 'string' ? m.status : '';
  const statusId = Number(m?.statusId);
  const lower = statusStr.toLowerCase();

  let status: FootballMatchStatus = 'UPCOMING';
  if (
    statusObj?.started && !statusObj?.finished && !statusObj?.cancelled ||
    statusId === 3 ||
    lower.includes('1st half') ||
    lower.includes('2nd half') ||
    lower.includes('half time') ||
    lower.includes('extra time') ||
    lower === 'live' ||
    lower === 'ht'
  ) {
    status = 'LIVE';
  } else if (
    statusObj?.finished ||
    lower === 'ended' ||
    lower === 'ft' ||
    lower.includes('finished') ||
    lower.includes('full time') ||
    lower.includes('after pen') ||
    lower.includes('aet')
  ) {
    status = 'FINISHED';
  } else if (lower.includes('postponed')) {
    status = 'POSTPONED';
  } else if (lower.includes('cancel') || statusObj?.cancelled) {
    status = 'CANCELLED';
  } else if (statusId === 4 && !lower.includes('cancel') && !lower.includes('postponed')) {
    status = 'FINISHED';
  }

  const parseScore = (val: any): number | undefined => {
    if (typeof val !== 'number' || val < 0 || !Number.isFinite(val)) return undefined;
    return val;
  };

  const homeScore =
    status === 'UPCOMING' && statusId === 2 ? undefined : parseScore(m?.home?.score);
  const awayScore =
    status === 'UPCOMING' && statusId === 2 ? undefined : parseScore(m?.away?.score);

  const utcDate = typeof m?.time === 'string' ? m.time : '';
  const ts = typeof m?.timeTS === 'number' ? m.timeTS : Date.parse(utcDate) || undefined;

  let minute: string | undefined;
  if (status === 'LIVE') {
    minute =
      statusObj?.liveTime?.short ||
      (lower.includes('half time') || lower === 'ht'
        ? 'HT'
        : lower.includes('1st')
        ? '1H'
        : lower.includes('2nd')
        ? '2H'
        : 'LIVE');
  } else if (status === 'FINISHED') {
    minute = 'FT';
  } else if (status === 'POSTPONED') {
    minute = 'PST';
  } else if (status === 'CANCELLED') {
    minute = 'CANC';
  }

  const leagueIdNum = Number(m?.leagueId);
  const resolvedLeagueName =
    m?.leagueName ||
    (leagueNameMap && Number.isFinite(leagueIdNum) ? leagueNameMap.get(leagueIdNum) : undefined) ||
    'World Football';

  const homeId = m?.home?.id;
  const awayId = m?.away?.id;

  return {
    id: `rb_${m?.id}`,
    externalId: m?.id,
    provider: 'rabbit-api',
    leagueId: m?.leagueId,
    leagueName: resolvedLeagueName,
    round: typeof m?.tournamentStage === 'string' ? m.tournamentStage : undefined,
    utcDate,
    kickoffTimestamp: ts,
    timeLabel: formatKickoffTime(ts || utcDate),
    status,
    rawStatus: statusStr || (status === 'LIVE' ? 'Live' : status),
    minute,
    home: {
      id: homeId ?? 'home',
      name: m?.home?.name || m?.home?.longName || 'Home Team',
      score: homeScore,
      logo: homeId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${homeId}.png` : '',
    },
    away: {
      id: awayId ?? 'away',
      name: m?.away?.name || m?.away?.longName || 'Away Team',
      score: awayScore,
      logo: awayId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${awayId}.png` : '',
    },
    scoreStr:
      statusObj?.scoreStr ||
      (homeScore !== undefined && awayScore !== undefined ? `${homeScore} - ${awayScore}` : 'VS'),
  };
}

/**
 * Normalize football-data.org v4 match item.
 */
export function normalizeFootballDataOrgMatch(m: any): UnifiedMatch {
  const apiStatus = String(m?.status || 'TIMED').toUpperCase();
  let status: FootballMatchStatus = 'UPCOMING';
  if (apiStatus === 'IN_PLAY' || apiStatus === 'PAUSED' || apiStatus === 'LIVE') {
    status = 'LIVE';
  } else if (apiStatus === 'FINISHED') {
    status = 'FINISHED';
  } else if (apiStatus === 'POSTPONED' || apiStatus === 'SUSPENDED') {
    status = 'POSTPONED';
  } else if (apiStatus === 'CANCELLED') {
    status = 'CANCELLED';
  }

  const fullHome = m?.score?.fullTime?.home;
  const fullAway = m?.score?.fullTime?.away;
  const halfHome = m?.score?.halfTime?.home;
  const halfAway = m?.score?.halfTime?.away;
  const homeScore =
    typeof fullHome === 'number' ? fullHome : typeof halfHome === 'number' ? halfHome : undefined;
  const awayScore =
    typeof fullAway === 'number' ? fullAway : typeof halfAway === 'number' ? halfAway : undefined;

  const utcDate = m?.utcDate || '';
  const ts = Date.parse(utcDate) || undefined;

  return {
    id: `fd_${m?.id}`,
    externalId: m?.id,
    provider: 'football-data.org',
    leagueId: m?.competition?.id,
    leagueCode: m?.competition?.code || '',
    leagueName: m?.competition?.name || 'Football Competition',
    leagueLogo: safeHttpsUrl(m?.competition?.emblem),
    country: m?.area?.name || '',
    round: m?.matchday ? `Matchday ${m.matchday}` : m?.stage || undefined,
    utcDate,
    kickoffTimestamp: ts,
    timeLabel: formatKickoffTime(utcDate),
    status,
    rawStatus: apiStatus,
    minute:
      apiStatus === 'PAUSED'
        ? 'HT'
        : apiStatus === 'IN_PLAY' || apiStatus === 'LIVE'
        ? 'LIVE'
        : apiStatus === 'FINISHED'
        ? 'FT'
        : undefined,
    home: {
      id: m?.homeTeam?.id ?? 'home',
      name: m?.homeTeam?.shortName || m?.homeTeam?.name || 'Home Team',
      shortName: m?.homeTeam?.shortName,
      tla: m?.homeTeam?.tla,
      score: homeScore,
      logo: safeHttpsUrl(m?.homeTeam?.crest) || '',
    },
    away: {
      id: m?.awayTeam?.id ?? 'away',
      name: m?.awayTeam?.shortName || m?.awayTeam?.name || 'Away Team',
      shortName: m?.awayTeam?.shortName,
      tla: m?.awayTeam?.tla,
      score: awayScore,
      logo: safeHttpsUrl(m?.awayTeam?.crest) || '',
    },
    scoreStr: homeScore !== undefined && awayScore !== undefined ? `${homeScore} - ${awayScore}` : 'VS',
  };
}

/**
 * Normalize video item from Free Football Soccer Videos / ScoreBat API.
 */
export function normalizeFootballVideoItem(
  item: any,
  index: number,
  sourceName: string
): UnifiedFootballVideo | null {
  if (!item || typeof item !== 'object') return null;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!title) return null;

  const firstClip = Array.isArray(item.videos) ? item.videos[0] : null;
  const embedUrl =
    extractSafeEmbedUrl(firstClip?.embed) || extractSafeEmbedUrl(item.embed);
  const pageUrl = safeHttpsUrl(item.matchviewUrl || item.url);
  const thumbnail = safeHttpsUrl(item.thumbnail) || '';

  const competition =
    typeof item.competition === 'string'
      ? item.competition
      : typeof item.competition?.name === 'string'
      ? item.competition.name
      : 'Football Highlights';

  return {
    id: `vid_${sourceName}_${index}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`,
    title,
    competition,
    homeTeam: item.side1?.name || undefined,
    awayTeam: item.side2?.name || undefined,
    thumbnail,
    embedUrl,
    pageUrl,
    publishedAt: typeof item.date === 'string' ? item.date : '',
    clipTitle: typeof firstClip?.title === 'string' ? firstClip.title : 'Highlights',
    source: sourceName,
  };
}

/**
 * Strict duplicate match detection across providers.
 * Only merges two records if BOTH normalized team names match AND kickoff dates are within 12 hours
 * (so we never accidentally merge two different fixtures or leg 1 vs leg 2!).
 */
function normalizeTeamKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|club|de|la|el|the|united|utd|city|sporting)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const PROVIDER_PRIORITY: Record<string, number> = {
  'api-sports': 3,
  'football-data.org': 2,
  'rabbit-api': 1,
};

export function deduplicateMatches(matches: UnifiedMatch[]): UnifiedMatch[] {
  const result: UnifiedMatch[] = [];

  for (const candidate of matches) {
    const homeKey = normalizeTeamKey(candidate.home.name);
    const awayKey = normalizeTeamKey(candidate.away.name);
    if (!homeKey || !awayKey) {
      result.push(candidate);
      continue;
    }

    const existingIdx = result.findIndex((existing) => {
      if (existing.id === candidate.id) return true;
      const exHome = normalizeTeamKey(existing.home.name);
      const exAway = normalizeTeamKey(existing.away.name);
      if (exHome !== homeKey || exAway !== awayKey) return false;

      // Verify kickoff time is within 12 hours so we never combine two separate meetings
      if (existing.kickoffTimestamp && candidate.kickoffTimestamp) {
        return Math.abs(existing.kickoffTimestamp - candidate.kickoffTimestamp) < 12 * 60 * 60 * 1000;
      }
      if (existing.utcDate && candidate.utcDate) {
        return existing.utcDate.slice(0, 10) === candidate.utcDate.slice(0, 10);
      }
      return true;
    });

    if (existingIdx === -1) {
      result.push(candidate);
    } else {
      const existing = result[existingIdx];
      const existingRank = PROVIDER_PRIORITY[existing.provider] || 0;
      const candidateRank = PROVIDER_PRIORITY[candidate.provider] || 0;
      // Keep higher-priority provider (e.g. API-Sports > football-data.org > RabbitAPI), enriching missing logos only
      if (candidateRank > existingRank) {
        result[existingIdx] = {
          ...candidate,
          leagueLogo: candidate.leagueLogo || existing.leagueLogo,
          home: { ...candidate.home, logo: candidate.home.logo || existing.home.logo },
          away: { ...candidate.away, logo: candidate.away.logo || existing.away.logo },
        };
      } else {
        result[existingIdx] = {
          ...existing,
          leagueLogo: existing.leagueLogo || candidate.leagueLogo,
          home: { ...existing.home, logo: existing.home.logo || candidate.home.logo },
          away: { ...existing.away, logo: existing.away.logo || candidate.away.logo },
        };
      }
    }
  }

  return result;
}
