/**
 * Utility to convert any movie/series trailer link (YouTube, Vimeo, direct MP4/m3u8)
 * into a safe in-app streamable embed or direct stream URL.
 * Guarantees that users are NEVER redirected to an external site or YouTube tab.
 */

export interface TrailerStreamInfo {
  type: 'youtube' | 'vimeo' | 'video' | 'fallback';
  src: string;
  isEmbed: boolean;
}

export function getInSiteTrailerStream(url?: string): TrailerStreamInfo {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return {
      type: 'fallback',
      src: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      isEmbed: false,
    };
  }

  const clean = url.trim();

  // 1. Direct 11-character YouTube video ID (e.g. from TMDB video.key: "dQw4w9WgXcQ")
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) {
    return {
      type: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${clean}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      isEmbed: true,
    };
  }

  // 2. YouTube video formats (watch?v=, youtu.be/, embed/, etc.)
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([^"&?\/\s]{11})/i
  );
  if (ytMatch && ytMatch[1]) {
    return {
      type: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      isEmbed: true,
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
    clean.includes('storage.googleapis.com') ||
    clean.includes('commondatastorage.googleapis.com')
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
    src: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    isEmbed: false,
  };
}
