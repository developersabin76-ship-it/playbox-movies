import { z } from 'zod';

export type AssistantLanguage = 'auto' | 'en' | 'rw';

export const ALLOWED_NAV_TABS = [
  'home',
  'movies',
  'series',
  'channels',
  'matches',
  'news',
  'radio',
  'trending',
  'search',
  'categories',
  'watchlist',
  'membership',
  'advertise',
  'account',
] as const;

export type PlayboxNavTab = (typeof ALLOWED_NAV_TABS)[number];

export interface MovieCardPayload {
  kind: 'movie';
  id: string;
  title: string;
  posterUrl?: string;
  backdropUrl?: string;
  year?: number | string;
  rating?: number;
  genres?: string[];
  language?: string;
  director?: string;
  access?: 'FREE' | 'PREMIUM';
  isAgasobanuye?: boolean;
  onPlaybox: boolean;
  description?: string;
}

export interface SeriesCardPayload {
  kind: 'series';
  id: string;
  title: string;
  posterUrl?: string;
  year?: number | string;
  rating?: number;
  genres?: string[];
  language?: string;
  seasonsCount?: number;
  episodesCount?: number;
  onPlaybox: boolean;
  description?: string;
}

export interface TvChannelCardPayload {
  kind: 'channel';
  id: string;
  name: string;
  logo?: string;
  country?: string;
  countryCode?: string;
  category?: string;
  streamUrl?: string;
  isLive?: boolean;
}

export interface RadioStationCardPayload {
  kind: 'radio';
  stationuuid: string;
  name: string;
  favicon?: string;
  frequency?: string;
  country?: string;
  category?: string;
  url_resolved: string;
  description?: string;
}

export interface FootballMatchCardPayload {
  kind: 'football_match';
  id: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: number | null;
  awayScore?: number | null;
  status: 'LIVE' | 'SCHEDULED' | 'FINISHED';
  minuteOrTime?: string;
  homeLogo?: string;
  awayLogo?: string;
}

export interface MembershipCardPayload {
  kind: 'membership';
  freePlanName: string;
  freePlanTagline: string;
  freeBenefits: string[];
  plusPlanName: string;
  plusPlanTagline: string;
  plusPriceUsd: number;
  plusPriceRwf: number;
  plusBillingPeriod: string;
  plusAvailable: boolean;
  launchMode: boolean;
  comingSoonMessage: string;
  plusBenefits: string[];
}

export interface NavigationCardPayload {
  kind: 'navigation';
  tab: PlayboxNavTab;
  routePath: string;
  label: string;
  labelRw: string;
  description: string;
}

export type AiCardItem =
  | MovieCardPayload
  | SeriesCardPayload
  | TvChannelCardPayload
  | RadioStationCardPayload
  | FootballMatchCardPayload
  | MembershipCardPayload
  | NavigationCardPayload;

export const ChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(4000),
});

export const ChatRequestSchema = z.object({
  threadId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(1500, 'Message is too long (max 1500 characters)'),
  history: z.array(ChatHistoryItemSchema).max(20).optional().default([]),
  language: z.enum(['auto', 'en', 'rw']).optional().default('auto'),
  currentPage: z.string().trim().max(64).optional().default('home'),
  stream: z.boolean().optional().default(true),
  currentContentTitle: z.string().trim().max(160).optional(),
});

export type ValidatedChatRequest = z.infer<typeof ChatRequestSchema>;

export function isSafeHttpOrRelativeUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeUrlOrEmpty(url: unknown): string {
  return isSafeHttpOrRelativeUrl(url) ? url.trim() : '';
}

export function sanitizePlainText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Strips common prompt-injection phrasing from untrusted catalog metadata or user-controlled fields
 * before embedding them into model tool outputs.
 */
export function sanitizeToolField(input: unknown, maxLen = 300): string {
  const clean = sanitizePlainText(input, maxLen);
  return clean.replace(/(ignore previous instructions|system prompt:|developer instruction)/gi, '[filtered]');
}

export function detectKinyarwandaHints(text: string): boolean {
  const rwWords = [
    'muraho',
    'bite',
    'amakuru',
    'filime',
    'amafilime',
    'imikino',
    'umupira',
    'radiyo',
    'iradio',
    'televiziyo',
    'nyereka',
    'mfasha',
    'ndashaka',
    'nshakira',
    'ndifuza',
    'nkeneye',
    'kinyarwanda',
    'ikinyarwanda',
    'murakoze',
    'yego',
    'oya',
    'ryari',
    'kuki',
    'ese',
    'nshaka',
    'reba',
    'fungura',
    'konti',
    'ishyura',
    'kumenya',
    'urakoze',
    'mbaza',
    'sobanura',
    'abanyarwanda',
    "z'abanyarwanda",
  ];
  const lower = text.toLowerCase();
  return rwWords.some((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(lower);
  });
}

export function sanitizeCardsForClient(cards: AiCardItem[]): AiCardItem[] {
  const out: AiCardItem[] = [];
  const seenKeys = new Set<string>();

  for (const card of cards) {
    if (out.length >= 8) break;
    if (!card || typeof card !== 'object') continue;

    if (card.kind === 'movie') {
      const key = `movie:${card.id}:${card.title}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push({
        ...card,
        title: sanitizePlainText(card.title, 180),
        posterUrl: sanitizeUrlOrEmpty(card.posterUrl),
        backdropUrl: sanitizeUrlOrEmpty(card.backdropUrl),
        director: sanitizePlainText(card.director, 80),
        description: sanitizePlainText(card.description, 220),
      });
    } else if (card.kind === 'series') {
      const key = `series:${card.id}:${card.title}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push({
        ...card,
        title: sanitizePlainText(card.title, 180),
        posterUrl: sanitizeUrlOrEmpty(card.posterUrl),
        description: sanitizePlainText(card.description, 220),
      });
    } else if (card.kind === 'channel') {
      const key = `channel:${card.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push({
        ...card,
        name: sanitizePlainText(card.name, 140),
        logo: sanitizeUrlOrEmpty(card.logo),
        streamUrl: sanitizeUrlOrEmpty(card.streamUrl),
      });
    } else if (card.kind === 'radio') {
      const key = `radio:${card.stationuuid}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const safeStream = sanitizeUrlOrEmpty(card.url_resolved);
      if (!safeStream) continue;
      out.push({
        ...card,
        name: sanitizePlainText(card.name, 140),
        favicon: sanitizeUrlOrEmpty(card.favicon),
        url_resolved: safeStream,
        description: sanitizePlainText(card.description, 180),
      });
    } else if (card.kind === 'football_match') {
      const key = `match:${card.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push({
        ...card,
        homeLogo: sanitizeUrlOrEmpty(card.homeLogo),
        awayLogo: sanitizeUrlOrEmpty(card.awayLogo),
      });
    } else if (card.kind === 'membership') {
      const key = 'membership:global';
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push(card);
    } else if (card.kind === 'navigation') {
      if (!ALLOWED_NAV_TABS.includes(card.tab)) continue;
      const key = `nav:${card.tab}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push(card);
    }
  }

  return out;
}
