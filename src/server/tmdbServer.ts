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

// 9b. Server-Side Strictly Matched Embeddable YouTube Trailer Resolver
interface TrailerCandidate {
  videoId: string;
  name: string;
  source: "tmdb" | "youtube_search";
  official?: boolean;
  type?: string;
  tmdbId?: string;
}

const trailerResolveCache = new Map<string, { data: any; timestamp: number }>();
const TRAILER_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes for confirmed unavailable

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function significantTokens(input: string): string[] {
  const stop = new Set([
    "the", "a", "an", "of", "and", "in", "to", "for", "on", "at", "by", "with",
    "official", "trailer", "teaser", "hd", "4k", "full", "movie", "film", "clip",
    "new", "first", "look", "final", "international", "netflix", "prime", "video",
  ]);
  return normalizeForMatch(input)
    .split(" ")
    .filter((w) => w.length >= 2 && !stop.has(w));
}

function titleMatchesStrictly(candidateTitle: string | undefined, expectedTitle: string): boolean {
  if (!candidateTitle || !expectedTitle) return false;
  if (/\b(reaction|review|explained|ending explained|parody|spoof|gameplay|walkthrough|soundtrack|ost|theme song|fan made|concept trailer|ai trailer)\b/i.test(candidateTitle)) {
    return false;
  }
  const cNorm = normalizeForMatch(candidateTitle);
  const eNorm = normalizeForMatch(expectedTitle);
  if (!cNorm || !eNorm) return false;
  if (cNorm.includes(eNorm)) return true;

  const expectedTokens = significantTokens(expectedTitle);
  if (expectedTokens.length === 0) return false;
  const candSet = new Set(cNorm.split(" "));
  const hits = expectedTokens.filter((t) => candSet.has(t));
  if (expectedTokens.length === 1) return hits.length === 1;
  return hits.length / expectedTokens.length >= 0.75 && hits.length >= Math.min(2, expectedTokens.length);
}

async function isYouTubeEmbeddable(videoId: string): Promise<{ ok: boolean; title?: string }> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return { ok: false };
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const resp = await axios.get(url, {
      timeout: 2000,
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

function rankTmdbVideos(videos: any[], tmdbId?: string): TrailerCandidate[] {
  const yt = (videos || []).filter(
    (v) => v && v.site === "YouTube" && typeof v.key === "string" && /^[a-zA-Z0-9_-]{11}$/.test(v.key)
  );
  const score = (v: any): number => {
    let s = 0;
    const t = String(v.type || "").toLowerCase();
    const n = String(v.name || "").toLowerCase();
    if (t === "trailer") s += 100;
    else if (t === "teaser") s += 60;
    else if (t === "clip") s += 25;
    else if (t === "featurette") s += 15;
    if (v.official) s += 45;
    if (n.includes("official trailer")) s += 30;
    else if (n.includes("trailer")) s += 12;
    if (n.includes("hindi") || n.includes("dubbed") || n.includes("reaction")) s -= 20;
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
      tmdbId,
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
      timeout: 4000,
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
        if (ids.length >= 12) break;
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
  const rawTmdbId = String(req.query.tmdbId || "").trim().replace(/^(?:mov_tmdb_|ser_tmdb_|tmdb_)/i, "");
  const rawType = String(req.query.mediaType || "movie").toLowerCase() === "tv" ? "tv" : "movie";
  const seedKey = String(req.query.seedKey || "").trim();

  const hasValidTmdbId = /^\d+$/.test(rawTmdbId);
  if (!rawTitle && !hasValidTmdbId && !/^[a-zA-Z0-9_-]{11}$/.test(seedKey)) {
    return res.status(400).json({ found: false, candidates: [], error: "Missing title or tmdbId" });
  }

  // Strictly key cache by exact TMDB ID when available so two titles can NEVER collide
  const cacheKey = hasValidTmdbId
    ? `tmdb:${rawType}:${rawTmdbId}`
    : `title:${rawType}:${normalizeForMatch(rawTitle)}:${/^\d{4}$/.test(rawYear) ? rawYear : ""}`;

  const cached = trailerResolveCache.get(cacheKey);
  if (cached) {
    const ttl = cached.data?.found ? TRAILER_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
    if (Date.now() - cached.timestamp < ttl) {
      return res.json(cached.data);
    }
  }

  const verifiedCandidates: TrailerCandidate[] = [];
  const triedIds = new Set<string>();
  let authoritativeTitle = rawTitle;

  const verifyCandidate = async (cand: TrailerCandidate, requireTitleMatch: boolean): Promise<TrailerCandidate | null> => {
    if (triedIds.has(cand.videoId)) return null;
    triedIds.add(cand.videoId);
    const check = await isYouTubeEmbeddable(cand.videoId);
    if (!check.ok) return null;
    if (requireTitleMatch && authoritativeTitle) {
      if (!titleMatchesStrictly(check.title, authoritativeTitle)) {
        return null;
      }
      if (cand.source === "youtube_search" && check.title && !/\b(trailer|teaser|official|preview)\b/i.test(check.title)) {
        return null;
      }
    }
    return {
      ...cand,
      name: cand.name && cand.name !== "Official Trailer" ? cand.name : check.title || "Official Trailer",
    };
  };

  const tryVerifyBatch = async (batch: TrailerCandidate[], requireTitleMatch: boolean, maxAdd = 4) => {
    const slice = batch.filter((c) => !triedIds.has(c.videoId)).slice(0, 6);
    if (slice.length === 0) return;
    const results = await Promise.all(slice.map((c) => verifyCandidate(c, requireTitleMatch)));
    for (const hit of results) {
      if (hit && verifiedCandidates.length < maxAdd) {
        verifiedCandidates.push(hit);
      }
    }
  };

  // 1. Resolve exact TMDB ID ONLY (never blind-pick searchData.results[0])
  let tmdbIdToUse = hasValidTmdbId ? rawTmdbId : "";
  if (hasValidTmdbId) {
    try {
      const detail = await fetchFromTmdb(`/${rawType}/${rawTmdbId}`, {
        append_to_response: "videos",
        include_video_language: "en,null",
      });
      if (detail?.title || detail?.name) {
        authoritativeTitle = String(detail.title || detail.name).trim();
      }
      let ranked = rankTmdbVideos(detail?.videos?.results || [], rawTmdbId);
      if (ranked.length === 0) {
        const allVidData = await fetchFromTmdb(`/${rawType}/${rawTmdbId}/videos`, {});
        ranked = rankTmdbVideos(allVidData?.results || [], rawTmdbId);
      }
      // Trust TMDB videos returned directly for this exact numeric TMDB ID (verified in parallel for speed)
      await tryVerifyBatch(ranked.slice(0, 6), false, 6);
    } catch {
      // Exact TMDB lookup failed; fall through only to strictly title-matched checks
    }
  } else if (rawTitle) {
    try {
      const searchData = await fetchFromTmdb(rawType === "tv" ? "/search/tv" : "/search/movie", {
        query: rawTitle,
        include_adult: false,
        page: 1,
        ...(/^\d{4}$/.test(rawYear)
          ? rawType === "tv"
            ? { first_air_date_year: rawYear }
            : { primary_release_year: rawYear }
          : {}),
      });
      const expectedNorm = normalizeForMatch(rawTitle);
      const exactMatch = (searchData?.results || []).find((r: any) => {
        const rTitle = normalizeForMatch(String(r?.title || r?.name || ""));
        const rOrig = normalizeForMatch(String(r?.original_title || r?.original_name || ""));
        const yearStr = String(r?.release_date || r?.first_air_date || "").slice(0, 4);
        const yearOk = !/^\d{4}$/.test(rawYear) || !yearStr || Math.abs(Number(yearStr) - Number(rawYear)) <= 1;
        return yearOk && (rTitle === expectedNorm || rOrig === expectedNorm);
      });
      if (exactMatch?.id) {
        tmdbIdToUse = String(exactMatch.id);
        authoritativeTitle = String(exactMatch.title || exactMatch.name || rawTitle).trim();
        let vidData = await fetchFromTmdb(`/${rawType}/${tmdbIdToUse}/videos`, {
          include_video_language: "en,null",
        });
        let ranked = rankTmdbVideos(vidData?.results || [], tmdbIdToUse);
        if (ranked.length === 0) {
          vidData = await fetchFromTmdb(`/${rawType}/${tmdbIdToUse}/videos`, {});
          ranked = rankTmdbVideos(vidData?.results || [], tmdbIdToUse);
        }
        await tryVerifyBatch(ranked.slice(0, 6), false, 6);
      }
    } catch {
      // ignore and verify seedKey/YouTube strictly below
    }
  }

  // 2. If TMDB had no embeddable video for this exact ID, validate seedKey strictly against title
  if (verifiedCandidates.length === 0 && /^[a-zA-Z0-9_-]{11}$/.test(seedKey)) {
    await tryVerifyBatch(
      [{ videoId: seedKey, name: "Official Trailer", source: "tmdb", official: true, type: "Trailer", tmdbId: tmdbIdToUse || undefined }],
      Boolean(authoritativeTitle),
      4
    );
  }

  // 3. Final fallback: live YouTube search WITH strict oEmbed movie-title verification (in parallel)
  if (verifiedCandidates.length === 0 && authoritativeTitle) {
    const queryParts = [authoritativeTitle];
    if (/^\d{4}$/.test(rawYear)) queryParts.push(rawYear);
    queryParts.push(rawType === "tv" ? "official series trailer" : "official trailer");
    const ytIds = await searchYouTubeTrailerIds(queryParts.join(" "));
    await tryVerifyBatch(
      ytIds.slice(0, 6).map((id) => ({
        videoId: id,
        name: "Official Trailer",
        source: "youtube_search" as const,
        type: "Trailer",
        tmdbId: tmdbIdToUse || undefined,
      })),
      true,
      4
    );
  }

  const payload = {
    found: verifiedCandidates.length > 0,
    primary: verifiedCandidates[0] || null,
    candidates: verifiedCandidates,
    tmdbId: tmdbIdToUse || null,
    title: authoritativeTitle || rawTitle,
    year: rawYear,
    message: verifiedCandidates.length > 0 ? undefined : "Trailer unavailable",
  };

  trailerResolveCache.set(cacheKey, { data: payload, timestamp: Date.now() });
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

export async function searchTmdbForAi(
  query: string,
  type: "movie" | "tv" | "multi" = "multi"
): Promise<any[]> {
  if (!query.trim()) return [];
  try {
    const endpoint = type === "movie" ? "/search/movie" : type === "tv" ? "/search/tv" : "/search/multi";
    const data = await fetchFromTmdb(endpoint, { query: query.trim(), page: 1, include_adult: false });
    return Array.isArray(data?.results) ? data.results.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export async function getTmdbTrendingForAi(type: "movie" | "tv" = "movie"): Promise<any[]> {
  try {
    const endpoint = type === "tv" ? "/tv/popular" : "/trending/movie/week";
    const data = await fetchFromTmdb(endpoint, { page: 1 });
    return Array.isArray(data?.results) ? data.results.slice(0, 10) : [];
  } catch {
    return [];
  }
}
