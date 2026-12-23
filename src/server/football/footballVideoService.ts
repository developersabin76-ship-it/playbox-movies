import axios from 'axios';
import {
  CACHE_TTLS,
  ProviderHealth,
  UnifiedFootballVideo,
  footballCacheService,
} from './footballCacheService.js';
import { normalizeFootballVideoItem } from './footballDataNormalizer.js';
import { getLegacyFootballCreds } from '../footballServer.js';

const VIDEO_RAPID_HOST = 'free-football-soccer-videos.p.rapidapi.com';

function getVideoApiKey(): string {
  const legacy = getLegacyFootballCreds();
  return (process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_FOOTBALL_KEY || legacy.rapidApiKey || '').trim();
}

let lastHealth: ProviderHealth = {
  id: 'football-videos',
  name: 'Free Football Soccer Videos',
  configured: true,
  available: true,
  note: 'Short highlight clips only (not full live match broadcasts).',
};

export function getFootballVideoHealth(): ProviderHealth {
  return lastHealth;
}

export const footballVideoService = {
  getHealth: getFootballVideoHealth,

  async getVideos(): Promise<{ videos: UnifiedFootballVideo[]; source: string; available: boolean }> {
    const cacheKey = 'football_videos_feed';
    const cached = footballCacheService.get<{ videos: UnifiedFootballVideo[]; source: string; available: boolean }>(
      cacheKey
    );
    if (cached) return cached.value;

    const key = getVideoApiKey();
    let rawItems: any[] = [];
    let usedSource = '';

    // 1. Primary: free-football-soccer-videos.p.rapidapi.com (try root `/` since `/Feed` is deprecated on RapidAPI)
    if (key && !footballCacheService.isInCooldown('football-videos-rapid')) {
      for (const path of ['/', '/Feed']) {
        try {
          const resp = await axios.get(`https://${VIDEO_RAPID_HOST}${path}`, {
            headers: {
              'x-rapidapi-host': VIDEO_RAPID_HOST,
              'x-rapidapi-key': key,
              Accept: 'application/json',
            },
            timeout: 8000,
          });
          if (Array.isArray(resp.data) && resp.data.length > 0) {
            rawItems = resp.data;
            usedSource = 'free-football-soccer-videos';
            break;
          }
        } catch (err: any) {
          const status = err?.response?.status;
          if (status === 429 || status === 401 || status === 403) {
            footballCacheService.setCooldown('football-videos-rapid', 10 * 60 * 1000);
            break;
          }
        }
      }
    }

    // 2. Fallback: official ScoreBat v3 public video feed (free, no key required)
    if (rawItems.length === 0 && !footballCacheService.isInCooldown('scorebat-v3')) {
      try {
        const resp = await axios.get('https://www.scorebat.com/video-api/v3/', {
          timeout: 8000,
        });
        if (Array.isArray(resp.data?.response) && resp.data.response.length > 0) {
          rawItems = resp.data.response;
          usedSource = 'scorebat-v3';
        }
      } catch {
        footballCacheService.setCooldown('scorebat-v3', 5 * 60 * 1000);
      }
    }

    const videos = rawItems
      .map((item, idx) => normalizeFootballVideoItem(item, idx, usedSource || 'highlights'))
      .filter((v): v is UnifiedFootballVideo => v !== null)
      .slice(0, 36);

    const payload = {
      videos,
      source: usedSource || 'none',
      available: videos.length > 0,
    };

    lastHealth = {
      id: 'football-videos',
      name: 'Free Football Soccer Videos',
      configured: true,
      available: videos.length > 0,
      note:
        videos.length > 0
          ? `${videos.length} highlight clips loaded via ${usedSource} (short clips only).`
          : 'Football video feed is temporarily unavailable.',
    };

    footballCacheService.set(cacheKey, payload, CACHE_TTLS.VIDEOS_MS);
    return payload;
  },
};
