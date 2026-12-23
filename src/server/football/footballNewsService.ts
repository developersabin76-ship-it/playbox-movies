import axios from 'axios';
import {
  CACHE_TTLS,
  ProviderHealth,
  UnifiedNewsArticle,
  footballCacheService,
} from './footballCacheService.js';
import { safeHttpsUrl } from './footballDataNormalizer.js';

function getNewsApiKey(): string {
  return (process.env.FOOTBALL_NEWS_API_KEY || process.env.NEWS_API_KEY || '').trim();
}

export const footballNewsService = {
  getHealth(): ProviderHealth {
    const configured = getNewsApiKey().length > 10;
    return {
      id: 'football-news',
      name: 'Verified Football News Feed',
      configured,
      available: configured,
      note: configured
        ? 'Connected to verified news API.'
        : 'Add FOOTBALL_NEWS_API_KEY in Settings → Secrets to display verified written football articles.',
    };
  },

  async getArticles(): Promise<{
    configured: boolean;
    articles: UnifiedNewsArticle[];
    message?: string;
  }> {
    const key = getNewsApiKey();
    if (!key) {
      return {
        configured: false,
        articles: [],
        message:
          'No verified football news API is configured yet. Add FOOTBALL_NEWS_API_KEY in Settings → Secrets to display real written football articles.',
      };
    }

    const cacheKey = 'football_news_articles';
    const cached = footballCacheService.get<{
      configured: boolean;
      articles: UnifiedNewsArticle[];
    }>(cacheKey);
    if (cached) return cached.value;

    try {
      const resp = await axios.get('https://newsapi.org/v2/everything', {
        params: {
          q: '(Premier League OR Champions League OR La Liga OR Serie A OR Bundesliga) AND football',
          language: 'en',
          sortBy: 'publishedAt',
          pageSize: 12,
        },
        headers: { 'X-Api-Key': key },
        timeout: 8000,
      });

      const raw: any[] = Array.isArray(resp.data?.articles) ? resp.data.articles : [];
      const articles: UnifiedNewsArticle[] = raw
        .filter((a) => a?.title && a?.url && a.title !== '[Removed]')
        .map((a, idx) => ({
          id: `news_${idx}_${Date.now()}`,
          title: String(a.title).trim(),
          summary: String(a.description || '').trim(),
          source: String(a.source?.name || 'News Source'),
          imageUrl: safeHttpsUrl(a.urlToImage),
          url: safeHttpsUrl(a.url) || '',
          publishedAt: String(a.publishedAt || ''),
        }))
        .filter((a) => Boolean(a.url));

      const payload = { configured: true, articles };
      footballCacheService.set(cacheKey, payload, CACHE_TTLS.NEWS_MS);
      return payload;
    } catch {
      return {
        configured: true,
        articles: [],
        message: 'Verified football news feed is temporarily unavailable.',
      };
    }
  },
};
