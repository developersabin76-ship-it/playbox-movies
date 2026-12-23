import { Request, Response } from 'express';
import axios from 'axios';
import { footballApiService } from './footballApiService.js';
import { footballDataOrgService } from './footballDataOrgService.js';
import { footballVideoService } from './footballVideoService.js';
import { footballNewsService } from './footballNewsService.js';
import { footballCacheService } from './footballCacheService.js';

export async function handleUnifiedFootballStatus(_req: Request, res: Response) {
  const providers = footballApiService.getProviderStatuses();
  return res.json({
    status: 'ok',
    providers,
    timestamp: Date.now(),
  });
}

export async function handleUnifiedFootballOverview(_req: Request, res: Response) {
  try {
    const overview = await footballApiService.getOverview();
    return res.json(overview);
  } catch {
    return res.status(503).json({
      error: 'Football services are temporarily unavailable.',
      live: [],
      upcoming: [],
      results: [],
      leagues: [],
      standings: { code: 'PL', name: 'Premier League', rows: [] },
      videos: [],
      news: { configured: false, articles: [], message: 'Temporarily unavailable.' },
      providers: footballApiService.getProviderStatuses(),
      updatedAt: Date.now(),
    });
  }
}

export async function handleUnifiedFootballLive(_req: Request, res: Response) {
  try {
    const data = await footballApiService.getLiveMatches();
    return res.json({
      status: 'success',
      primarySource: data.primarySource,
      totalLive: data.matches.length,
      matches: data.matches,
      providers: data.providers,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({
      status: 'unavailable',
      totalLive: 0,
      matches: [],
      providers: footballApiService.getProviderStatuses(),
      timestamp: Date.now(),
    });
  }
}

export async function handleUnifiedFootballMatches(req: Request, res: Response) {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const data = await footballApiService.getMatchesByDate(date);
    return res.json({
      status: 'success',
      date: data.date,
      totalMatches: data.matches.length,
      matches: data.matches,
      providers: data.providers,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({
      status: 'unavailable',
      totalMatches: 0,
      matches: [],
      providers: footballApiService.getProviderStatuses(),
      timestamp: Date.now(),
    });
  }
}

export async function handleUnifiedFootballMatchDetails(req: Request, res: Response) {
  const id = String(req.params.id || '').trim();
  if (!id || !/^[a-z0-9_]+$/i.test(id)) {
    return res.status(400).json({ error: 'Invalid match id' });
  }
  try {
    const details = await footballApiService.getMatchDetails(id);
    if (!details) {
      return res.status(404).json({ error: 'Match details are currently unavailable.' });
    }
    return res.json(details);
  } catch {
    return res.status(503).json({ error: 'Unable to load match details right now.' });
  }
}

export async function handleUnifiedFootballLeagues(_req: Request, res: Response) {
  try {
    const leagues = await footballApiService.getLeagues();
    return res.json({ status: 'success', totalLeagues: leagues.length, leagues, timestamp: Date.now() });
  } catch {
    return res.status(503).json({ status: 'unavailable', totalLeagues: 0, leagues: [], timestamp: Date.now() });
  }
}

export async function handleUnifiedFootballLeagueMatches(req: Request, res: Response) {
  const code = String(req.params.code || 'PL').toUpperCase().replace(/[^A-Z0-9]/g, '');
  try {
    const [upcoming, finished, standings] = await Promise.all([
      footballDataOrgService.getCompetitionMatches(code, 'SCHEDULED'),
      footballDataOrgService.getCompetitionMatches(code, 'FINISHED'),
      footballApiService.getStandings({ code }),
    ]);
    return res.json({
      code,
      name: standings.name,
      upcoming: upcoming.slice(0, 20),
      results: finished.slice(0, 20),
      standings: standings.rows,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({ error: 'League data temporarily unavailable.', code, upcoming: [], results: [], standings: [] });
  }
}

export async function handleUnifiedFootballStandings(req: Request, res: Response) {
  const code = typeof req.query.code === 'string' ? req.query.code.trim() : undefined;
  const leagueId = req.query.leagueId ? Number(req.query.leagueId) : undefined;
  try {
    const result = await footballApiService.getStandings({
      code: code || (leagueId ? undefined : 'PL'),
      leagueId: Number.isFinite(leagueId) ? leagueId : undefined,
    });
    return res.json({
      status: result.rows.length > 0 ? 'success' : 'unavailable',
      code: result.code,
      name: result.name,
      source: result.source,
      standings: result.rows,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({ status: 'unavailable', standings: [], timestamp: Date.now() });
  }
}

export async function handleUnifiedFootballVideos(_req: Request, res: Response) {
  try {
    const data = await footballVideoService.getVideos();
    return res.json({
      status: data.available ? 'success' : 'unavailable',
      source: data.source,
      total: data.videos.length,
      videos: data.videos,
      disclaimer: 'Short highlight clips only — not full live match broadcasts.',
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({ status: 'unavailable', videos: [], timestamp: Date.now() });
  }
}

export async function handleUnifiedFootballNews(_req: Request, res: Response) {
  try {
    const data = await footballNewsService.getArticles();
    return res.json({
      ...data,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({ configured: false, articles: [], message: 'Temporarily unavailable.' });
  }
}

export async function handleUnifiedFootballTeams(req: Request, res: Response) {
  const league = typeof req.query.league === 'string' ? req.query.league.trim().toUpperCase() : 'PL';
  try {
    const teams = await footballApiService.getTeams(league);
    return res.json({
      status: teams.length > 0 ? 'success' : 'unavailable',
      league,
      total: teams.length,
      teams,
      timestamp: Date.now(),
    });
  } catch {
    return res.status(503).json({ status: 'unavailable', league, teams: [], timestamp: Date.now() });
  }
}

interface ResolvedFootballHighlight {
  videoId: string;
  title: string;
  thumbnail: string;
  author?: string;
}

async function checkYouTubeOEmbed(videoId: string): Promise<{ ok: boolean; title?: string; author?: string }> {
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}`;
    const resp = await axios.get(url, { timeout: 3500, validateStatus: () => true });
    if (resp.status === 200 && resp.data?.html) {
      return {
        ok: true,
        title: typeof resp.data.title === 'string' ? resp.data.title : undefined,
        author: typeof resp.data.author_name === 'string' ? resp.data.author_name : undefined,
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

/**
 * GET /api/football/video-resolve?title=...&competition=...
 * Resolves an embeddable YouTube highlight videoId server-side so the frontend
 * plays football highlights directly inside our player with zero ScoreBat intro
 * splash screens and zero external YouTube redirects.
 */
export async function handleUnifiedFootballVideoResolve(req: Request, res: Response) {
  const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
  const competition = typeof req.query.competition === 'string' ? req.query.competition.trim().slice(0, 80) : '';

  if (!title) {
    return res.status(400).json({ error: 'title query parameter is required', candidates: [] });
  }

  const cacheKey = `yt_fb_vid_${title.toLowerCase()}_${competition.toLowerCase()}`;
  const cached = footballCacheService.get<{ primary: ResolvedFootballHighlight | null; candidates: ResolvedFootballHighlight[] }>(cacheKey);
  if (cached) {
    return res.json(cached.value);
  }

  const cleanComp = competition.replace(/^[A-Z\s]+:\s*/, '').trim();
  const cleanTitle = title.replace(/\s*-\s*/g, ' vs ');
  const query = `${cleanTitle} ${cleanComp} highlights`.trim();

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const resp = await axios.get(searchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      timeout: 7000,
    });
    const html = typeof resp.data === 'string' ? resp.data : '';
    const rawIds = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/g) || [];
    const uniqueIds = Array.from(new Set(rawIds.map((m) => m.slice(11, 22)))).slice(0, 10);

    const checks = await Promise.all(
      uniqueIds.map(async (id) => {
        const meta = await checkYouTubeOEmbed(id);
        if (!meta.ok) return null;
        return {
          videoId: id,
          title: meta.title || `${cleanTitle} Highlights`,
          author: meta.author,
          thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        } as ResolvedFootballHighlight;
      })
    );

    const candidates = checks.filter((c): c is ResolvedFootballHighlight => c !== null).slice(0, 6);
    const result = {
      primary: candidates[0] || null,
      candidates,
    };
    footballCacheService.set(cacheKey, result, 6 * 60 * 60 * 1000);
    return res.json(result);
  } catch {
    return res.json({ primary: null, candidates: [] });
  }
}
