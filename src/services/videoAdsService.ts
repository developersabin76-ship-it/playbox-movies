import { increment } from 'firebase/firestore';
import {
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { uploadContentImage, deleteStorageFile } from './firebaseCatalogService';
import { sanitizeDocId } from './firebaseUserService';
import {
  HeaderAdAccentTheme,
  HeaderAdButtonStyle,
  HeaderAdCtaEffect,
  HeaderAdTransitionStyle,
} from './headerAdsService';

export type VideoAdCategory = 'trailer' | 'football' | 'tv' | 'movie' | 'other';

export type VideoAdTemplateId =
  | 'playbox_plus'
  | 'neon_cinema'
  | 'live_sports'
  | 'sponsored_brand'
  | 'flash_deal'
  | 'app_promo'
  | 'music_radio'
  | 'announcement_bar';

export type VideoAdDisplayStyle =
  | 'slim_bar'
  | 'ticker_strip'
  | 'split_cta'
  | 'neon_card';

export interface VideoAdTemplateMeta {
  id: VideoAdTemplateId;
  name: string;
  badge: string;
  tagline: string;
  defaultTheme: HeaderAdAccentTheme;
  defaultTransition: HeaderAdTransitionStyle;
  defaultDisplay: VideoAdDisplayStyle;
  defaultCtaEffect: HeaderAdCtaEffect;
  defaultCtaStyle: HeaderAdButtonStyle;
  defaultTitle: string;
  defaultText: string;
  defaultCtaLabel: string;
}

export const VIDEO_AD_DISPLAY_STYLES: Array<{
  id: VideoAdDisplayStyle;
  label: string;
  desc: string;
}> = [
  { id: 'slim_bar', label: 'Slim Bar', desc: 'Sleek single-row neon bar docked under the video' },
  { id: 'ticker_strip', label: 'Scrolling Ticker', desc: 'Smooth moving promo ticker strip with fixed CTA' },
  { id: 'split_cta', label: 'Split Spotlight', desc: 'Two-column card with badge, headline & bold button' },
  { id: 'neon_card', label: 'Neon Banner Card', desc: 'Rich aurora gradient bar with thumbnail & glow' },
];

export const VIDEO_AD_TEMPLATES: VideoAdTemplateMeta[] = [
  {
    id: 'playbox_plus',
    name: 'PLAYBOX Plus',
    badge: 'SUBSCRIPTION',
    tagline: 'Crown upgrade banner below video to convert free viewers',
    defaultTheme: 'gold_emerald',
    defaultTransition: 'slide_up',
    defaultDisplay: 'neon_card',
    defaultCtaEffect: 'pulse_glow',
    defaultCtaStyle: 'gold',
    defaultTitle: 'Upgrade to PLAYBOX PLUS',
    defaultText: 'Enjoy ad-free trailers, Live TV, FM radio & live football for 1,400 RWF/month.',
    defaultCtaLabel: 'Upgrade Now',
  },
  {
    id: 'neon_cinema',
    name: 'Neon Cinema',
    badge: 'FEATURED',
    tagline: 'Crisp spotlight for trending movie previews & series drops',
    defaultTheme: 'cyan_blue',
    defaultTransition: 'zoom',
    defaultDisplay: 'slim_bar',
    defaultCtaEffect: 'pop',
    defaultCtaStyle: 'cyan',
    defaultTitle: 'Trending Previews Tonight',
    defaultText: 'Discover the hottest new movie trailers & series picked for you on PLAYBOX.',
    defaultCtaLabel: 'Explore Now',
  },
  {
    id: 'live_sports',
    name: 'Live Match Alert',
    badge: 'FOOTBALL',
    tagline: 'High-energy sports bar for fixtures, scores & highlights',
    defaultTheme: 'emerald_cyan',
    defaultTransition: 'slide',
    defaultDisplay: 'ticker_strip',
    defaultCtaEffect: 'shake',
    defaultCtaStyle: 'emerald',
    defaultTitle: 'Live Football Center',
    defaultText: 'Catch live match updates, league standings, breaking news & HD highlights!',
    defaultCtaLabel: 'Open Scores',
  },
  {
    id: 'sponsored_brand',
    name: 'Sponsored Brand',
    badge: 'SPONSORED',
    tagline: 'Clean partner showcase with thumbnail & external offer link',
    defaultTheme: 'purple_blue',
    defaultTransition: 'blur_in',
    defaultDisplay: 'split_cta',
    defaultCtaEffect: 'shimmer',
    defaultCtaStyle: 'cyan',
    defaultTitle: 'Partner Exclusive Offer',
    defaultText: 'Special discount available now for PLAYBOX viewers — limited availability.',
    defaultCtaLabel: 'Visit Offer',
  },
  {
    id: 'flash_deal',
    name: 'Flash Deal',
    badge: 'LIMITED TIME',
    tagline: 'Urgent ticker strip with attention-grabbing bouncing button',
    defaultTheme: 'gold_emerald',
    defaultTransition: 'flip',
    defaultDisplay: 'ticker_strip',
    defaultCtaEffect: 'bounce',
    defaultCtaStyle: 'gold',
    defaultTitle: '24-Hour Flash Offer',
    defaultText: 'Don’t miss today’s limited-time promotion — tap now before the timer ends!',
    defaultCtaLabel: 'Claim Offer',
  },
  {
    id: 'app_promo',
    name: 'App & Platform',
    badge: 'PLAYBOX',
    tagline: 'Highlight mobile viewing, watchlist & personal library perks',
    defaultTheme: 'cyan_blue',
    defaultTransition: 'slide_up',
    defaultDisplay: 'slim_bar',
    defaultCtaEffect: 'float',
    defaultCtaStyle: 'cyan',
    defaultTitle: 'Watch Anywhere on Mobile',
    defaultText: 'Save trailers, record clips & follow live matches on phone, tablet or desktop.',
    defaultCtaLabel: 'Get Started',
  },
  {
    id: 'music_radio',
    name: 'FM Radio Live',
    badge: 'ON AIR',
    tagline: 'Promote 24/7 Rwandan & global FM radio channels',
    defaultTheme: 'purple_blue',
    defaultTransition: 'fade',
    defaultDisplay: 'slim_bar',
    defaultCtaEffect: 'pulse_glow',
    defaultCtaStyle: 'emerald',
    defaultTitle: 'Listen to Live FM Radio',
    defaultText: 'Stream top local and international radio stations uninterrupted inside PLAYBOX.',
    defaultCtaLabel: 'Listen Live',
  },
  {
    id: 'announcement_bar',
    name: 'Announcement Bar',
    badge: 'UPDATE',
    tagline: 'Minimal sleek footer update notice with subtle outline CTA',
    defaultTheme: 'cyan_blue',
    defaultTransition: 'fade',
    defaultDisplay: 'slim_bar',
    defaultCtaEffect: 'none',
    defaultCtaStyle: 'ghost',
    defaultTitle: 'Platform Announcement',
    defaultText: 'Fresh channels, faster previews & new football fixtures are now live.',
    defaultCtaLabel: 'Learn More',
  },
];

export const VIDEO_AD_CATEGORY_OPTIONS: Array<{ id: VideoAdCategory; label: string }> = [
  { id: 'trailer', label: 'Movie Trailers' },
  { id: 'football', label: 'Football Highlights' },
  { id: 'tv', label: 'Live TV' },
  { id: 'movie', label: 'Movies & Series' },
  { id: 'other', label: 'Other Videos' },
];

export interface VideoAd {
  id: string;
  title: string;
  text: string;
  imageUrl?: string;
  imageStoragePath?: string;
  destinationUrl?: string;
  ctaLabel?: string;
  ctaStyle?: HeaderAdButtonStyle;
  ctaEffect?: HeaderAdCtaEffect;
  templateId?: VideoAdTemplateId;
  accentTheme?: HeaderAdAccentTheme;
  transitionStyle?: HeaderAdTransitionStyle;
  displayStyle?: VideoAdDisplayStyle;
  triggerSeconds: number;
  durationSeconds: number;
  intervalSeconds?: number;
  cooldownMinutes: number;
  priority?: number;
  categories: VideoAdCategory[];
  isActive: boolean;
  impressions?: number;
  clicks?: number;
  createdAt?: string;
  updatedAt?: string;
}

const VIDEO_ADS_COLLECTION = 'VideoAds';
const SEEN_PREFIX = 'playbox_ad_seen_';

export function subscribeActiveVideoAds(
  onUpdate: (ads: VideoAd[]) => void
): () => void {
  try {
    const q = query(
      collection(db, VIDEO_ADS_COLLECTION),
      where('isActive', '==', true),
      limit(40)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: VideoAd[] = [];
        snap.forEach((d) => {
          const raw = d.data() as VideoAd;
          list.push({
            ...raw,
            id: d.id,
            categories: Array.isArray(raw.categories) ? raw.categories : [],
            priority: Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : 50,
            intervalSeconds: Number.isFinite(Number(raw.intervalSeconds)) ? Number(raw.intervalSeconds) : 8,
            impressions: Math.max(0, Math.floor(Number(raw.impressions || 0))),
            clicks: Math.max(0, Math.floor(Number(raw.clicks || 0))),
          });
        });
        list.sort(
          (a, b) =>
            Number(b.priority || 50) - Number(a.priority || 50) ||
            Number(a.triggerSeconds || 0) - Number(b.triggerSeconds || 0)
        );
        onUpdate(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, VIDEO_ADS_COLLECTION);
        onUpdate([]);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, VIDEO_ADS_COLLECTION);
    onUpdate([]);
    return () => {};
  }
}

export async function fetchAllVideoAdsAdmin(): Promise<VideoAd[]> {
  try {
    const snap = await getDocs(query(collection(db, VIDEO_ADS_COLLECTION), limit(100)));
    const list: VideoAd[] = [];
    snap.forEach((d) => {
      const raw = d.data() as VideoAd;
      list.push({
        ...raw,
        id: d.id,
        categories: Array.isArray(raw.categories) ? raw.categories : [],
        priority: Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : 50,
        intervalSeconds: Number.isFinite(Number(raw.intervalSeconds)) ? Number(raw.intervalSeconds) : 8,
        impressions: Math.max(0, Math.floor(Number(raw.impressions || 0))),
        clicks: Math.max(0, Math.floor(Number(raw.clicks || 0))),
      });
    });
    list.sort(
      (a, b) =>
        Number(b.priority || 50) - Number(a.priority || 50) ||
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, VIDEO_ADS_COLLECTION);
    throw err;
  }
}

export async function saveVideoAd(ad: VideoAd, isCreate: boolean): Promise<VideoAd> {
  const now = new Date().toISOString();
  const safeId = sanitizeDocId(ad.id || `ad_${Date.now()}`).slice(0, 128);
  const categories = (Array.isArray(ad.categories) ? ad.categories : []).filter((c): c is VideoAdCategory =>
    ['trailer', 'football', 'tv', 'movie', 'other'].includes(c)
  );
  if (categories.length === 0) {
    throw new Error('Select at least one video category.');
  }

  const cleanText = String(ad.text || '').trim().slice(0, 280);
  const cleanTitle = String(ad.title || '').trim().slice(0, 120);
  if (!cleanTitle) throw new Error('Campaign title is required.');
  if (!cleanText) throw new Error('Advertisement text is required.');

  const dest = String(ad.destinationUrl || '').trim();
  if (dest && !dest.startsWith('https://') && !dest.startsWith('http://')) {
    throw new Error('Destination link must start with https:// or http://');
  }

  const payload: Record<string, any> = {
    id: safeId,
    title: cleanTitle,
    text: cleanText,
    ctaLabel: String(ad.ctaLabel || 'Learn More').trim().slice(0, 32),
    ctaStyle: ad.ctaStyle || 'cyan',
    ctaEffect: ad.ctaEffect || 'pop',
    templateId: ad.templateId || 'playbox_plus',
    accentTheme: ad.accentTheme || 'cyan_blue',
    transitionStyle: ad.transitionStyle || 'slide_up',
    displayStyle: ad.displayStyle || 'slim_bar',
    triggerSeconds: Math.max(0, Math.min(7200, Math.round(Number(ad.triggerSeconds) || 0))),
    durationSeconds: Math.max(3, Math.min(120, Math.round(Number(ad.durationSeconds) || 10))),
    intervalSeconds: Math.max(0, Math.min(600, Math.round(Number(ad.intervalSeconds ?? 8)))),
    cooldownMinutes: Math.max(0, Math.min(1440, Math.round(Number(ad.cooldownMinutes) || 0))),
    priority: Math.max(1, Math.min(100, Math.round(Number(ad.priority || 50)))),
    categories,
    isActive: Boolean(ad.isActive),
    impressions: isCreate ? 0 : Math.max(0, Math.floor(Number(ad.impressions || 0))),
    clicks: isCreate ? 0 : Math.max(0, Math.floor(Number(ad.clicks || 0))),
    updatedAt: now,
  };

  if (ad.imageUrl && ad.imageUrl.trim()) payload.imageUrl = ad.imageUrl.trim();
  if (ad.imageStoragePath && ad.imageStoragePath.trim()) payload.imageStoragePath = ad.imageStoragePath.trim();
  if (dest) payload.destinationUrl = dest;
  if (isCreate) payload.createdAt = now;
  else if (ad.createdAt) payload.createdAt = ad.createdAt;

  try {
    await setDoc(doc(db, VIDEO_ADS_COLLECTION, safeId), payload);
    return payload as VideoAd;
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `${VIDEO_ADS_COLLECTION}/${safeId}`);
    throw err;
  }
}

export async function toggleVideoAdActive(id: string, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, VIDEO_ADS_COLLECTION, id), {
      isActive: Boolean(isActive),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${VIDEO_ADS_COLLECTION}/${id}`);
    throw err;
  }
}

export async function bulkSetVideoAdsActive(ids: string[], isActive: boolean): Promise<void> {
  await Promise.all(ids.map((id) => toggleVideoAdActive(id, isActive)));
}

export async function deleteVideoAd(id: string, imageStoragePath?: string): Promise<void> {
  try {
    await deleteDoc(doc(db, VIDEO_ADS_COLLECTION, id));
    if (imageStoragePath) {
      await deleteStorageFile(imageStoragePath);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${VIDEO_ADS_COLLECTION}/${id}`);
    throw err;
  }
}

export async function uploadVideoAdImage(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ url: string; storagePath: string }> {
  return uploadContentImage('admin', file, onProgress);
}

const sessionVideoImpressions = new Set<string>();

export function recordVideoAdImpression(adId: string): void {
  if (!adId || sessionVideoImpressions.has(adId)) return;
  sessionVideoImpressions.add(adId);
  updateDoc(doc(db, VIDEO_ADS_COLLECTION, adId), {
    impressions: increment(1),
  }).catch(() => {});
}

export function recordVideoAdClick(adId: string): void {
  if (!adId) return;
  updateDoc(doc(db, VIDEO_ADS_COLLECTION, adId), {
    clicks: increment(1),
  }).catch(() => {});
}

/**
 * Checks whether an ad is currently allowed to show based on per-browser cooldown.
 */
export function isAdOnCooldown(ad: VideoAd): boolean {
  if (typeof window === 'undefined') return false;
  if (!ad.cooldownMinutes || ad.cooldownMinutes <= 0) return false;
  try {
    const raw = window.localStorage.getItem(`${SEEN_PREFIX}${ad.id}`);
    if (!raw) return false;
    const seenAt = Number(raw);
    if (!Number.isFinite(seenAt)) return false;
    return Date.now() - seenAt < ad.cooldownMinutes * 60 * 1000;
  } catch {
    return false;
  }
}

export function markAdShown(adId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${SEEN_PREFIX}${adId}`, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
}
