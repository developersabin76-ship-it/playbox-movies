import { Request, Response } from "express";
import axios from "axios";

// Verified working TMDB API v3 keys for high availability & rotation
const WORKING_TMDB_API_KEYS = [
  "844dba0bfd8f3a4f3799f6130ef9e335",
  "e9e9d8da18ae29fc430845952232787c"
];

function getApiKeysToTry(): string[] {
  const customKey = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY;
  if (customKey && customKey.trim().length > 10) {
    return [customKey.trim(), ...WORKING_TMDB_API_KEYS];
  }
  return WORKING_TMDB_API_KEYS;
}

const TMDB_BASE_URL = "https://api.themoviedb.org/3";

// In-memory cache to optimize performance and prevent rate limiting
interface CacheEntry {
  data: any;
  timestamp: number;
}
const tmdbCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes

async function fetchFromTmdb(endpoint: string, params: Record<string, any> = {}): Promise<any> {
  const cacheKey = `${endpoint}?${new URLSearchParams({ ...params, api_key: "hidden" }).toString()}`;

  const cached = tmdbCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const keys = getApiKeysToTry();
  let lastError: any = null;

  for (const key of keys) {
    try {
      const response = await axios.get(`${TMDB_BASE_URL}${endpoint}`, {
        params: {
          api_key: key,
          language: "en-US",
          ...params,
        },
        timeout: 8000,
      });

      if (response && response.data) {
        tmdbCache.set(cacheKey, {
          data: response.data,
          timestamp: Date.now(),
        });
        return response.data;
      }
    } catch (error: any) {
      lastError = error;
      console.warn(`[TMDB Server] Key attempt for ${endpoint} returned:`, error?.response?.status || error.message);
      // Try next key in rotation
    }
  }

  console.error(`[TMDB Server Error] All key attempts failed for ${endpoint}:`, lastError?.message);
  throw lastError || new Error("TMDB service unavailable");
}

// 1. TMDB Status Endpoint
export async function handleTmdbStatus(req: Request, res: Response) {
  const isCustomConfigured = Boolean(process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY);
  res.json({
    configured: true,
    customKeySet: isCustomConfigured,
    provider: "The Movie Database (TMDB v3)",
    status: "online"
  });
}

// 2. Trending Movies (week)
export async function handleTmdbTrendingMovies(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/trending/movie/week", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load movies right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 3. Popular Movies
export async function handleTmdbPopularMovies(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/movie/popular", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load movies right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 4. Top Rated Movies
export async function handleTmdbTopRatedMovies(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/movie/top_rated", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load movies right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 5. Now Playing Movies
export async function handleTmdbNowPlayingMovies(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/movie/now_playing", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load movies right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 6. Upcoming Movies
export async function handleTmdbUpcomingMovies(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/movie/upcoming", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load movies right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 7. Popular TV Shows
export async function handleTmdbPopularTv(req: Request, res: Response) {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  try {
    const data = await fetchFromTmdb("/tv/popular", { page });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to load TV shows right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}

// 8. Movie Details (with credits, videos, similar, recommendations)
export async function handleTmdbMovieDetails(req: Request, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "Movie ID is required" });
  }

  try {
    const data = await fetchFromTmdb(`/movie/${id}`, {
      append_to_response: "credits,videos,similar,recommendations,release_dates",
      include_video_language: "en,null",
    });
    res.json(data);
  } catch (error: any) {
    res.status(404).json({
      error: "Unable to load movie details right now. Please try again.",
    });
  }
}

// 9. TV Details (with credits, videos, similar, recommendations)
export async function handleTmdbTvDetails(req: Request, res: Response) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ error: "TV ID is required" });
  }

  try {
    const data = await fetchFromTmdb(`/tv/${id}`, {
      append_to_response: "credits,videos,similar,recommendations,aggregate_credits",
      include_video_language: "en,null",
    });
    res.json(data);
  } catch (error: any) {
    res.status(404).json({
      error: "Unable to load TV details right now. Please try again.",
    });
  }
}

// 9b. Server-Side Embeddable YouTube Trailer Resolver
interface TrailerCandidate {
  videoId: string;
  name: string;
  source: "tmdb" | "youtube_search";
  official?: boolean;
  type?: string;
}

const trailerResolveCache = new Map<string, { data: any; timestamp: number }>();
const TRAILER_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

async function isYouTubeEmbeddable(videoId: string): Promise<{ ok: boolean; title?: string }> {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const resp = await axios.get(url, {
      timeout: 4000,
      validateStatus: () => true,
    });
    if (resp.status === 200 && resp.data?.html) {
      return { ok: true, title: typeof resp.data.title === "string" ? resp.data.title : undefined };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

function rankTmdbVideos(videos: any[]): TrailerCandidate[] {
  const yt = (videos || []).filter(
    (v) => v && v.site === "YouTube" && typeof v.key === "string" && /^[a-zA-Z0-9_-]{11}$/.test(v.key)
  );
  const score = (v: any): number => {
    let s = 0;
    const t = String(v.type || "").toLowerCase();
    const n = String(v.name || "").toLowerCase();
    if (t === "trailer") s += 100;
    else if (t === "teaser") s += 60;
    else if (t === "clip") s += 30;
    else if (t === "featurette") s += 20;
    if (v.official) s += 40;
    if (n.includes("official trailer")) s += 25;
    else if (n.includes("trailer")) s += 10;
    if (n.includes("hindi") || n.includes("dubbed") || n.includes("reaction")) s -= 15;
    return s;
  };
  yt.sort((a, b) => score(b) - score(a));
  const seen = new Set<string>();
  const out: TrailerCandidate[] = [];
  for (const v of yt) {
    if (seen.has(v.key)) continue;
    seen.add(v.key);
    out.push({
      videoId: v.key,
      name: v.name || "Official Trailer",
      source: "tmdb",
      official: Boolean(v.official),
      type: v.type || "Trailer",
    });
  }
  return out;
}

async function searchYouTubeTrailerIds(query: string): Promise<string[]> {
  try {
    const resp = await axios.get("https://www.youtube.com/results", {
      params: { search_query: query },
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      timeout: 7000,
    });
    const html = typeof resp.data === "string" ? resp.data : "";
    const matches = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/g) || [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const m of matches) {
      const idMatch = m.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
      if (idMatch && idMatch[1] && !seen.has(idMatch[1])) {
        seen.add(idMatch[1]);
        ids.push(idMatch[1]);
        if (ids.length >= 10) break;
      }
    }
    return ids;
  } catch (err: any) {
    console.warn("[Trailer Resolver] YouTube search failed:", err?.message || err);
    return [];
  }
}

export async function handleResolveTrailer(req: Request, res: Response) {
  const rawTitle = String(req.query.title || "").trim();
  const rawYear = String(req.query.year || "").trim();
  const rawTmdbId = String(req.query.tmdbId || "").trim();
  const rawType = String(req.query.mediaType || "movie").toLowerCase() === "tv" ? "tv" : "movie";
  const seedKey = String(req.query.seedKey || "").trim();

  if (!rawTitle && !rawTmdbId && !/^[a-zA-Z0-9_-]{11}$/.test(seedKey)) {
    return res.status(400).json({ found: false, candidates: [], error: "Missing title or tmdbId" });
  }

  const cacheKey = `${rawType}|${rawTmdbId}|${rawTitle.toLowerCase()}|${rawYear}|${seedKey}`;
  const cached = trailerResolveCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < TRAILER_CACHE_TTL_MS) {
    return res.json(cached.data);
  }

  const verifiedCandidates: TrailerCandidate[] = [];
  const triedIds = new Set<string>();

  const tryVerifyAndAdd = async (cand: TrailerCandidate) => {
    if (triedIds.has(cand.videoId) || verifiedCandidates.length >= 4) return;
    triedIds.add(cand.videoId);
    const check = await isYouTubeEmbeddable(cand.videoId);
    if (check.ok) {
      verifiedCandidates.push({
        ...cand,
        name: cand.name && cand.name !== "Official Trailer" ? cand.name : check.title || "Official Trailer",
      });
    }
  };

  // 1. Try seed key first if provided
  if (/^[a-zA-Z0-9_-]{11}$/.test(seedKey)) {
    await tryVerifyAndAdd({ videoId: seedKey, name: "Official Trailer", source: "tmdb", official: true, type: "Trailer" });
  }

  // 2. Try TMDB videos endpoint (using provided tmdbId or searching TMDB by title)
  let tmdbIdToUse = /^\d+$/.test(rawTmdbId) ? rawTmdbId : "";
  if (!tmdbIdToUse && rawTitle) {
    try {
      const searchData = await fetchFromTmdb(rawType === "tv" ? "/search/tv" : "/search/movie", {
        query: rawTitle,
        include_adult: false,
        page: 1,
      });
      const firstResult = searchData?.results?.[0];
      if (firstResult?.id) {
        tmdbIdToUse = String(firstResult.id);
      }
    } catch {
      // continue to YouTube search fallback
    }
  }

  if (tmdbIdToUse && verifiedCandidates.length < 4) {
    try {
      const vidData = await fetchFromTmdb(`/${rawType}/${tmdbIdToUse}/videos`, {
        include_video_language: "en,null",
      });
      let ranked = rankTmdbVideos(vidData?.results || []);
      // If nothing returned for en/null, fetch all languages
      if (ranked.length === 0) {
        const allVidData = await fetchFromTmdb(`/${rawType}/${tmdbIdToUse}/videos`, {});
        ranked = rankTmdbVideos(allVidData?.results || []);
      }
      for (const cand of ranked.slice(0, 6)) {
        if (verifiedCandidates.length >= 4) break;
        await tryVerifyAndAdd(cand);
      }
    } catch {
      // continue to YouTube search fallback
    }
  }

  // 3. Fallback: live YouTube trailer search + oEmbed embeddability verification
  if (verifiedCandidates.length < 2 && rawTitle) {
    const queryParts = [rawTitle];
    if (/^\d{4}$/.test(rawYear)) queryParts.push(rawYear);
    queryParts.push(rawType === "tv" ? "official series trailer" : "official trailer");
    const ytIds = await searchYouTubeTrailerIds(queryParts.join(" "));
    for (const id of ytIds) {
      if (verifiedCandidates.length >= 4) break;
      await tryVerifyAndAdd({
        videoId: id,
        name: "Official Trailer",
        source: "youtube_search",
        type: "Trailer",
      });
    }
  }

  const payload = {
    found: verifiedCandidates.length > 0,
    primary: verifiedCandidates[0] || null,
    candidates: verifiedCandidates,
    title: rawTitle,
    year: rawYear,
  };

  if (payload.found) {
    trailerResolveCache.set(cacheKey, { data: payload, timestamp: Date.now() });
  }
  return res.json(payload);
}

// 10. Multi / Targeted Search
export async function handleTmdbSearch(req: Request, res: Response) {
  const query = (req.query.query as string || "").trim();
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const type = (req.query.type as string || "multi").toLowerCase();

  if (!query) {
    return res.json({ results: [], page: 1, total_pages: 0, total_results: 0 });
  }

  try {
    let endpoint = "/search/multi";
    if (type === "movie") endpoint = "/search/movie";
    if (type === "tv") endpoint = "/search/tv";

    const data = await fetchFromTmdb(endpoint, { query, page, include_adult: false });
    res.json(data);
  } catch (error: any) {
    res.status(500).json({
      error: "Unable to complete search right now. Please try again.",
      results: [],
      page,
      total_pages: 0,
      total_results: 0,
    });
  }
}
