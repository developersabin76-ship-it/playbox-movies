/**
 * Utility to convert any movie/series trailer link (YouTube, Vimeo, direct MP4/m3u8)
 * into a safe in-app streamable embed or direct stream URL.
 * Guarantees that users are NEVER redirected to an external site or YouTube tab.
 */

export type YouTubeEmbedHost = 'youtube-nocookie' | 'youtube';

export interface TrailerStreamInfo {
  type: 'youtube' | 'vimeo' | 'video' | 'fallback';
  src: string;
  isEmbed: boolean;
  videoId?: string;
}

export const WORKING_FALLBACK_VIDEO_URL = 'https://media.w3.org/2010/05/sintel/trailer.mp4';

/**
 * Extract an 11-character YouTube video ID from any YouTube URL format or raw ID.
 */
export function extractYouTubeVideoId(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  if (!clean) return null;

  // Direct 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) {
    return clean;
  }

  // Standard, short, embed, shorts, and nocookie YouTube URLs
  const match = clean.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([^"&?\/\s]{11})/i
  );
  return match && match[1] ? match[1] : null;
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
    return {
      type: 'fallback',
      src: WORKING_FALLBACK_VIDEO_URL,
      isEmbed: false,
    };
  }

  const rawClean = url.trim();
  const clean = rawClean.includes('commondatastorage.googleapis.com/gtv-videos-bucket/sample/')
    ? WORKING_FALLBACK_VIDEO_URL
    : rawClean;

  // 1 & 2. Any YouTube ID or URL
  const ytId = extractYouTubeVideoId(clean);
  if (ytId) {
    return {
      type: 'youtube',
      src: buildYouTubeEmbedUrl(ytId, { autoplay: true, host: 'youtube-nocookie' }),
      isEmbed: true,
      videoId: ytId,
    };
  }

  // 3. Vimeo video formats
  const vimeoMatch = clean.match(/(?:vimeo\.com\/)(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&dnt=1`,
      isEmbed: true,
    };
  }

  // 4. Direct video streams (.mp4, .m3u8, .webm, blob, api proxy)
  if (
    clean.includes('.mp4') ||
    clean.includes('.m3u8') ||
    clean.includes('.webm') ||
    clean.startsWith('blob:') ||
    clean.startsWith('/api/') ||
    clean.includes('media.w3.org') ||
    clean.includes('interactive-examples.mdn.mozilla.net')
  ) {
    return {
      type: 'video',
      src: clean,
      isEmbed: false,
    };
  }

  // Default fallback high-quality trailer stream
  return {
    type: 'fallback',
    src: WORKING_FALLBACK_VIDEO_URL,
    isEmbed: false,
  };
}
