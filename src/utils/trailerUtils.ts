/**
 * Utility to convert movie/series trailer links (YouTube, Vimeo, direct MP4/m3u8)
 * into safe in-app streamable embeds or direct stream URLs.
 * STRICT POLICY: Never substitute an unrelated sample video (such as Sintel or Big Buck Bunny)
 * when a trailer is missing or unrecognized — report `unavailable` honestly instead.
 */

export type YouTubeEmbedHost = 'youtube-nocookie' | 'youtube';

export interface TrailerStreamInfo {
  type: 'youtube' | 'vimeo' | 'video' | 'unavailable';
  src: string;
  isEmbed: boolean;
  videoId?: string;
}

/** Legacy shared sample URLs that must NEVER be treated as a real movie trailer. */
const POISONED_SAMPLE_PATTERNS = [
  'media.w3.org/2010/05/sintel/trailer.mp4',
  'media.w3.org/2010/05/bunny/trailer.mp4',
  'interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  'commondatastorage.googleapis.com/gtv-videos-bucket/sample/',
];

export function isPoisonedFallbackVideoUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  return POISONED_SAMPLE_PATTERNS.some((pat) => lower.includes(pat));
}

/**
 * Extract an 11-character YouTube video ID from any YouTube URL format or raw ID.
 */
export function extractYouTubeVideoId(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  if (!clean) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) {
    return clean;
  }

  const match = clean.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/i
  );
  return match && match[1] ? match[1] : null;
}

/**
 * Normalize a movie/video title for strict trailer-to-movie verification.
 */
export function normalizeTitleTokens(input: string): string[] {
  const stopWords = new Set([
    'the', 'a', 'an', 'of', 'and', 'in', 'to', 'for', 'on', 'at', 'by', 'with',
    'official', 'trailer', 'teaser', 'hd', '4k', 'full', 'movie', 'film', 'clip',
    'new', 'first', 'look', 'final', 'international', 'netflix', 'prime', 'video',
  ]);
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

/**
 * Check whether a YouTube video's title genuinely corresponds to the requested movie title.
 */
export function doesVideoTitleMatchMovie(videoTitle?: string, movieTitle?: string): boolean {
  if (!videoTitle || !movieTitle) return false;
  const vNorm = videoTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const mNorm = movieTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!vNorm || !mNorm) return false;

  // Reject obvious reaction/review/parody/fan-made junk
  if (/\b(reaction|review|explained|ending explained|parody|spoof|gameplay|walkthrough|soundtrack|ost|theme song)\b/i.test(videoTitle)) {
    return false;
  }

  // Exact normalized phrase match
  if (vNorm.includes(mNorm)) return true;

  const movieTokens = normalizeTitleTokens(movieTitle);
  if (movieTokens.length === 0) return false;

  const videoWordSet = new Set(vNorm.split(' '));
  const matched = movieTokens.filter((t) => videoWordSet.has(t));
  const ratio = matched.length / movieTokens.length;

  if (movieTokens.length === 1) {
    return matched.length === 1;
  }
  return ratio >= 0.75 && matched.length >= Math.min(2, movieTokens.length);
}

/**
 * Build a reliable, embeddable YouTube iframe URL that plays strictly inside the website.
 */
export function buildYouTubeEmbedUrl(
  videoId: string,
  options?: {
    autoplay?: boolean;
    muted?: boolean;
    host?: YouTubeEmbedHost;
    loop?: boolean;
  }
): string {
  const hostDomain = options?.host === 'youtube' ? 'www.youtube.com' : 'www.youtube-nocookie.com';
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
    autoplay: options?.autoplay === false ? '0' : '1',
  });
  if (options?.muted) {
    params.set('mute', '1');
  }
  if (options?.loop) {
    params.set('loop', '1');
    params.set('playlist', videoId);
  }
  return `https://${hostDomain}/embed/${videoId}?${params.toString()}`;
}

export function getInSiteTrailerStream(url?: string): TrailerStreamInfo {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return { type: 'unavailable', src: '', isEmbed: false };
  }

  const clean = url.trim();

  // Never treat legacy sample/fallback videos as a real movie trailer
  if (isPoisonedFallbackVideoUrl(clean)) {
    return { type: 'unavailable', src: '', isEmbed: false };
  }

  // 1. Any YouTube ID or URL
  const ytId = extractYouTubeVideoId(clean);
  if (ytId) {
    return {
      type: 'youtube',
      src: buildYouTubeEmbedUrl(ytId, { autoplay: true, host: 'youtube-nocookie' }),
      isEmbed: true,
      videoId: ytId,
    };
  }

  // 2. Vimeo video formats
  const vimeoMatch = clean.match(/(?:vimeo\.com\/)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&dnt=1`,
      isEmbed: true,
    };
  }

  // 3. Genuine direct video streams (.mp4, .m3u8, .webm, blob, api proxy)
  if (
    clean.includes('.mp4') ||
    clean.includes('.m3u8') ||
    clean.includes('.webm') ||
    clean.startsWith('blob:') ||
    clean.startsWith('/api/')
  ) {
    return {
      type: 'video',
      src: clean,
      isEmbed: false,
    };
  }

  return { type: 'unavailable', src: '', isEmbed: false };
}

/**
 * Extract a numeric TMDB ID from raw IDs like 1288445, "tmdb_1288445", or "mov_tmdb_1288445".
 */
export function extractNumericTmdbId(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim();
  if (/^\d+$/.test(s)) return s;
  const match = s.match(/^(?:mov_tmdb_|ser_tmdb_|tmdb_)(\d+)$/i);
  return match ? match[1] : '';
}
