import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from 'firebase/storage';
import { increment } from 'firebase/firestore';
import {
  db,
  storage,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
} from './firebase';
import { uploadContentImage, deleteStorageFile } from './firebaseCatalogService';
import { formatStorageError, sanitizeDocId } from './firebaseUserService';

export type HeaderAdTemplateId =
  | 'playbox_premium'
  | 'neon_cinema'
  | 'sponsored_business'
  | 'live_event'
  | 'product_spotlight'
  | 'announcement_pulse';

export type HeaderAdAccentTheme =
  | 'cyan_blue'
  | 'emerald_cyan'
  | 'purple_blue'
  | 'gold_emerald';

export type HeaderAdTransitionStyle =
  | 'fade'
  | 'zoom'
  | 'slide'
  | 'slide_up'
  | 'blur_in'
  | 'flip';

export type HeaderAdCtaEffect =
  | 'none'
  | 'pop'
  | 'shake'
  | 'pulse_glow'
  | 'shimmer'
  | 'bounce'
  | 'float';

export type HeaderAdActionType =
  | 'premium'
  | 'movie'
  | 'series'
  | 'url'
  | 'route'
  | 'info';

export type HeaderAdButtonStyle = 'gold' | 'cyan' | 'emerald' | 'ghost';

export const AD_TRANSITION_OPTIONS: Array<{ id: HeaderAdTransitionStyle; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'slide', label: 'Slide' },
  { id: 'slide_up', label: 'Slide Up' },
  { id: 'blur_in', label: 'Blur In' },
  { id: 'flip', label: '3D Flip' },
];

export const AD_CTA_EFFECT_OPTIONS: Array<{ id: HeaderAdCtaEffect; label: string; desc: string }> = [
  { id: 'none', label: 'Static', desc: 'Clean button with no looping motion' },
  { id: 'pop', label: 'Pop', desc: 'Gentle heartbeat scale pop' },
  { id: 'shake', label: 'Shake', desc: 'Brief attention-grabbing wiggle' },
  { id: 'pulse_glow', label: 'Pulse Glow', desc: 'Breathing neon glow halo' },
  { id: 'shimmer', label: 'Shimmer', desc: 'Sweeping glossy light streak' },
  { id: 'bounce', label: 'Bounce', desc: 'Subtle vertical hop' },
  { id: 'float', label: 'Nudge', desc: 'Smooth horizontal nudge' },
];

export function getAdTransitionClass(style?: HeaderAdTransitionStyle): string {
  switch (style) {
    case 'zoom':
      return 'pb-ad-enter-zoom';
    case 'slide':
      return 'pb-ad-enter-slide';
    case 'slide_up':
      return 'pb-ad-enter-slide-up';
    case 'blur_in':
      return 'pb-ad-enter-blur';
    case 'flip':
      return 'pb-ad-enter-flip';
    case 'fade':
    default:
      return 'pb-ad-enter-fade';
  }
}

export function getAdCtaEffectClass(effect?: HeaderAdCtaEffect): string {
  switch (effect) {
    case 'pop':
      return 'pb-cta-pop';
    case 'shake':
      return 'pb-cta-shake';
    case 'pulse_glow':
      return 'pb-cta-pulse-glow';
    case 'shimmer':
      return 'pb-cta-shimmer';
    case 'bounce':
      return 'pb-cta-bounce';
    case 'float':
      return 'pb-cta-float';
    case 'none':
    default:
      return '';
  }
}

export interface HeaderAdButton {
  id: string;
  label: string;
  actionType: HeaderAdActionType;
  style: HeaderAdButtonStyle;
  destination?: string;
}

export interface HeaderAd {
  id: string;
  campaignName: string;
  advertiser?: string;
  title: string;
  description?: string;
  promoMessage?: string;
  templateId: HeaderAdTemplateId;
  accentTheme: HeaderAdAccentTheme;
  transitionStyle: HeaderAdTransitionStyle;
  ctaEffect?: HeaderAdCtaEffect;
  videoUrl?: string;
  videoStoragePath?: string;
  posterUrl?: string;
  posterStoragePath?: string;
  logoUrl?: string;
  logoStoragePath?: string;
  durationSeconds: number;
  priority: number;
  rotationSeconds: number;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  buttons: HeaderAdButton[];
  impressions: number;
  clicks: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface HeaderAdTemplateMeta {
  id: HeaderAdTemplateId;
  name: string;
  badge: string;
  tagline: string;
  defaultTheme: HeaderAdAccentTheme;
  defaultTransition: HeaderAdTransitionStyle;
  defaultTitle: string;
  defaultMessage: string;
  defaultButton: HeaderAdButton;
}

export const HEADER_AD_COLLECTION = 'HeaderAds';
export const MAX_AD_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB
export const ALLOWED_AD_VIDEO_TYPES = ['video/mp4', 'video/webm'];

export const HEADER_AD_TEMPLATES: HeaderAdTemplateMeta[] = [
  {
    id: 'playbox_premium',
    name: 'PLAYBOX Plus',
    badge: 'SUBSCRIPTION',
    tagline: 'Neon aurora crown upgrade banner for membership conversions',
    defaultTheme: 'gold_emerald',
    defaultTransition: 'fade',
    defaultTitle: 'Upgrade to PLAYBOX PLUS',
    defaultMessage: 'Ad-Free Trailers, Live TV & Football!',
    defaultButton: {
      id: 'btn_sub',
      label: 'Subscribe Now',
      actionType: 'premium',
      style: 'gold',
      destination: 'membership',
    },
  },
  {
    id: 'neon_cinema',
    name: 'Neon Cinema',
    badge: 'FEATURED',
    tagline: 'High-contrast trailer spotlight with zoom motion sweep',
    defaultTheme: 'cyan_blue',
    defaultTransition: 'zoom',
    defaultTitle: 'Tonight’s Top Trailers',
    defaultMessage: 'Discover Trending 4K Previews Now',
    defaultButton: {
      id: 'btn_watch',
      label: 'Watch Now',
      actionType: 'route',
      style: 'cyan',
      destination: 'movies',
    },
  },
  {
    id: 'sponsored_business',
    name: 'Sponsored Brand',
    badge: 'SPONSORED',
    tagline: 'Sleek partner showcase with logo lockup and offer CTA',
    defaultTheme: 'emerald_cyan',
    defaultTransition: 'slide',
    defaultTitle: 'Partner Exclusive Deal',
    defaultMessage: 'Limited-Time Offer for PLAYBOX Viewers',
    defaultButton: {
      id: 'btn_offer',
      label: 'Explore Offer',
      actionType: 'url',
      style: 'emerald',
      destination: 'https://playbox.example',
    },
  },
  {
    id: 'live_event',
    name: 'Live Event',
    badge: 'LIVE EVENT',
    tagline: 'Electric sports & broadcast alert with kinetic light streaks',
    defaultTheme: 'emerald_cyan',
    defaultTransition: 'slide',
    defaultTitle: 'Big Match Tonight',
    defaultMessage: 'Live Scores, Fixtures & HD Highlights',
    defaultButton: {
      id: 'btn_live',
      label: 'Watch Live',
      actionType: 'route',
      style: 'emerald',
      destination: 'matches',
    },
  },
  {
    id: 'product_spotlight',
    name: 'Product Spotlight',
    badge: 'SPOTLIGHT',
    tagline: 'Clean floating card motion for launches and merchandise',
    defaultTheme: 'purple_blue',
    defaultTransition: 'zoom',
    defaultTitle: 'New Launch Spotlight',
    defaultMessage: 'See What’s Dropping This Week',
    defaultButton: {
      id: 'btn_more',
      label: 'Learn More',
      actionType: 'info',
      style: 'cyan',
      destination: 'movies',
    },
  },
  {
    id: 'announcement_pulse',
    name: 'Announcement Pulse',
    badge: 'UPDATE',
    tagline: 'Subtle cinematic bar for platform updates & FM radio specials',
    defaultTheme: 'cyan_blue',
    defaultTransition: 'fade',
    defaultTitle: 'PLAYBOX Live FM Radio',
    defaultMessage: 'Stream Rwandan & Global Stations 24/7',
    defaultButton: {
      id: 'btn_listen',
      label: 'Listen Now',
      actionType: 'route',
      style: 'ghost',
      destination: 'radio',
    },
  },
];

export const HEADER_AD_THEMES: Record<
  HeaderAdAccentTheme,
  {
    label: string;
    border: string;
    glow: string;
    gradient: string;
    titleAccent: string;
    badgeCls: string;
    swatch: string;
  }
> = {
  cyan_blue: {
    label: 'Electric Cyan',
    border: 'border-cyan-400/55',
    glow: 'shadow-[0_0_24px_rgba(34,211,238,0.28),inset_0_1px_0_rgba(125,211,252,0.3)]',
    gradient: 'from-[#04122d] via-[#0a2356] to-[#190e4a]',
    titleAccent: 'text-cyan-300',
    badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
    swatch: 'linear-gradient(135deg, #22d3ee, #3b82f6, #6366f1)',
  },
  emerald_cyan: {
    label: 'Neon Emerald',
    border: 'border-emerald-400/55',
    glow: 'shadow-[0_0_24px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(110,231,183,0.3)]',
    gradient: 'from-[#031b1c] via-[#07313d] to-[#08173c]',
    titleAccent: 'text-emerald-300',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    swatch: 'linear-gradient(135deg, #10b981, #06b6d4, #2563eb)',
  },
  purple_blue: {
    label: 'Prism Violet',
    border: 'border-violet-400/55',
    glow: 'shadow-[0_0_24px_rgba(139,92,246,0.32),inset_0_1px_0_rgba(196,181,253,0.3)]',
    gradient: 'from-[#0a0c2a] via-[#261152] to-[#061d40]',
    titleAccent: 'text-violet-300',
    badgeCls: 'bg-violet-500/20 text-violet-200 border-violet-400/50',
    swatch: 'linear-gradient(135deg, #a855f7, #6366f1, #22d3ee)',
  },
  gold_emerald: {
    label: 'Plus Gold & Blue',
    border: 'border-sky-400/55',
    glow: 'shadow-[0_0_26px_rgba(56,189,248,0.3),0_0_18px_rgba(250,204,21,0.16),inset_0_1px_0_rgba(255,255,255,0.25)]',
    gradient: 'from-[#05102b] via-[#0b1f52] to-[#2e1065]',
    titleAccent: 'text-amber-300',
    badgeCls: 'bg-amber-400/20 text-amber-200 border-amber-300/50',
    swatch: 'linear-gradient(135deg, #facc15, #38bdf8, #8b5cf6)',
  },
};

export const DEFAULT_HEADER_AD: HeaderAd = {
  id: 'default_playbox_plus',
  campaignName: 'PLAYBOX PLUS Default',
  advertiser: 'PLAYBOX',
  title: 'Upgrade to PLAYBOX PLUS',
  promoMessage: 'Enjoy Ad-Free Trailers, Live TV & More!',
  description: 'Unlock ad-free discovery across movie trailers, series, Live TV, FM radio, and live football.',
  templateId: 'playbox_premium',
  accentTheme: 'gold_emerald',
  transitionStyle: 'fade',
  ctaEffect: 'pulse_glow',
  durationSeconds: 12,
  priority: 100,
  rotationSeconds: 10,
  isActive: true,
  buttons: [
    {
      id: 'default_btn_sub',
      label: 'Subscribe Now',
      actionType: 'premium',
      style: 'gold',
      destination: 'membership',
    },
  ],
  impressions: 0,
  clicks: 0,
};

export function isSafeAdDestination(url?: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  if (/^[a-zA-Z0-9_-]{1,80}$/.test(trimmed)) return true; // internal tab or doc ID
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isHeaderAdEligibleNow(ad: HeaderAd, nowMs = Date.now()): boolean {
  if (!ad.isActive) return false;
  if (ad.startDate && ad.startDate.trim()) {
    const start = Date.parse(ad.startDate);
    if (!Number.isNaN(start) && nowMs < start) return false;
  }
  if (ad.endDate && ad.endDate.trim()) {
    const endRaw = ad.endDate.trim();
    const end = Date.parse(endRaw.length === 10 ? `${endRaw}T23:59:59.999Z` : endRaw);
    if (!Number.isNaN(end) && nowMs > end) return false;
  }
  return true;
}

export function validateAdVideoFile(file: File): string | null {
  if (!ALLOWED_AD_VIDEO_TYPES.includes(file.type)) {
    return 'Please upload an MP4 or WebM video file.';
  }
  if (file.size > MAX_AD_VIDEO_BYTES) {
    return 'Video must be 40 MB or smaller for fast header loading.';
  }
  return null;
}

export function subscribeActiveHeaderAds(
  onUpdate: (ads: HeaderAd[]) => void
): () => void {
  const q = query(
    collection(db, HEADER_AD_COLLECTION),
    where('isActive', '==', true)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const nowMs = Date.now();
      const items: HeaderAd[] = snapshot.docs
        .map((d) => normalizeHeaderAd({ id: d.id, ...(d.data() as Record<string, any>) }))
        .filter((ad) => isHeaderAdEligibleNow(ad, nowMs))
        .sort((a, b) => (b.priority || 1) - (a.priority || 1));
      onUpdate(items);
    },
    (err) => {
      console.warn('[HeaderAds] subscription error:', err?.message || err);
      onUpdate([]);
    }
  );
}

export async function fetchAllHeaderAdsAdmin(): Promise<HeaderAd[]> {
  const snap = await getDocs(collection(db, HEADER_AD_COLLECTION));
  return snap.docs
    .map((d) => normalizeHeaderAd({ id: d.id, ...(d.data() as Record<string, any>) }))
    .sort((a, b) => (b.priority || 1) - (a.priority || 1));
}

function normalizeHeaderAd(raw: Record<string, any>): HeaderAd {
  const rawButtons = Array.isArray(raw.buttons) ? raw.buttons.slice(0, 3) : [];
  return {
    id: String(raw.id || ''),
    campaignName: String(raw.campaignName || 'Untitled Campaign'),
    advertiser: raw.advertiser ? String(raw.advertiser) : '',
    title: String(raw.title || 'PLAYBOX Spotlight'),
    description: raw.description ? String(raw.description) : '',
    promoMessage: raw.promoMessage ? String(raw.promoMessage) : '',
    templateId: (raw.templateId as HeaderAdTemplateId) || 'playbox_premium',
    accentTheme: (raw.accentTheme as HeaderAdAccentTheme) || 'cyan_blue',
    transitionStyle: (raw.transitionStyle as HeaderAdTransitionStyle) || 'fade',
    ctaEffect: (raw.ctaEffect as HeaderAdCtaEffect) || 'pulse_glow',
    videoUrl: raw.videoUrl ? String(raw.videoUrl) : '',
    videoStoragePath: raw.videoStoragePath ? String(raw.videoStoragePath) : '',
    posterUrl: raw.posterUrl ? String(raw.posterUrl) : '',
    posterStoragePath: raw.posterStoragePath ? String(raw.posterStoragePath) : '',
    logoUrl: raw.logoUrl ? String(raw.logoUrl) : '',
    logoStoragePath: raw.logoStoragePath ? String(raw.logoStoragePath) : '',
    durationSeconds: clampNumber(Number(raw.durationSeconds), 3, 120, 12),
    priority: clampNumber(Number(raw.priority), 1, 100, 50),
    rotationSeconds: clampNumber(Number(raw.rotationSeconds), 4, 120, 10),
    startDate: raw.startDate ? String(raw.startDate) : '',
    endDate: raw.endDate ? String(raw.endDate) : '',
    isActive: Boolean(raw.isActive),
    buttons: rawButtons.map((b: any, i: number) => ({
      id: String(b?.id || `btn_${i + 1}`),
      label: String(b?.label || 'Learn More').slice(0, 30),
      actionType: (b?.actionType as HeaderAdActionType) || 'info',
      style: (b?.style as HeaderAdButtonStyle) || (i === 0 ? 'gold' : 'cyan'),
      destination: b?.destination ? String(b.destination) : '',
    })),
    impressions: Math.max(0, Math.floor(Number(raw.impressions || 0))),
    clicks: Math.max(0, Math.floor(Number(raw.clicks || 0))),
    createdAt: raw.createdAt ? String(raw.createdAt) : '',
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : '',
  };
}

function clampNumber(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export async function saveHeaderAd(ad: HeaderAd, isCreate: boolean): Promise<HeaderAd> {
  const safeId = sanitizeDocId(ad.id || `had_${Date.now()}`);
  const now = new Date().toISOString();

  const cleanButtons = (ad.buttons || [])
    .slice(0, 3)
    .filter((b) => b.label.trim().length > 0)
    .map((b, i) => ({
      id: sanitizeDocId(b.id || `btn_${i + 1}`),
      label: b.label.trim().slice(0, 30),
      actionType: b.actionType,
      style: b.style,
      destination: (b.destination || '').trim().slice(0, 400),
    }));

  const payload: Record<string, any> = {
    id: safeId,
    campaignName: ad.campaignName.trim().slice(0, 120) || 'Untitled Campaign',
    advertiser: (ad.advertiser || '').trim().slice(0, 100),
    title: ad.title.trim().slice(0, 100) || 'PLAYBOX Spotlight',
    description: (ad.description || '').trim().slice(0, 300),
    promoMessage: (ad.promoMessage || '').trim().slice(0, 180),
    templateId: ad.templateId,
    accentTheme: ad.accentTheme,
    transitionStyle: ad.transitionStyle,
    ctaEffect: ad.ctaEffect || 'pulse_glow',
    videoUrl: (ad.videoUrl || '').trim().slice(0, 2000),
    videoStoragePath: (ad.videoStoragePath || '').trim().slice(0, 500),
    posterUrl: (ad.posterUrl || '').trim().slice(0, 2000),
    posterStoragePath: (ad.posterStoragePath || '').trim().slice(0, 500),
    logoUrl: (ad.logoUrl || '').trim().slice(0, 2000),
    logoStoragePath: (ad.logoStoragePath || '').trim().slice(0, 500),
    durationSeconds: clampNumber(ad.durationSeconds, 3, 120, 12),
    priority: clampNumber(ad.priority, 1, 100, 50),
    rotationSeconds: clampNumber(ad.rotationSeconds, 4, 120, 10),
    startDate: (ad.startDate || '').trim().slice(0, 40),
    endDate: (ad.endDate || '').trim().slice(0, 40),
    isActive: Boolean(ad.isActive),
    buttons: cleanButtons,
    impressions: isCreate ? 0 : Math.max(0, Math.floor(ad.impressions || 0)),
    clicks: isCreate ? 0 : Math.max(0, Math.floor(ad.clicks || 0)),
    createdAt: isCreate ? now : ad.createdAt || now,
    updatedAt: now,
  };

  // Remove empty optional URL strings so isOptionalSafeUrl passes cleanly
  for (const urlField of ['videoUrl', 'posterUrl', 'logoUrl']) {
    if (!payload[urlField]) delete payload[urlField];
  }
  for (const optField of ['videoStoragePath', 'posterStoragePath', 'logoStoragePath', 'advertiser', 'description', 'promoMessage', 'startDate', 'endDate']) {
    if (!payload[optField]) delete payload[optField];
  }

  await setDoc(doc(db, HEADER_AD_COLLECTION, safeId), payload);
  return normalizeHeaderAd(payload);
}

export async function toggleHeaderAdActive(id: string, isActive: boolean): Promise<void> {
  await updateDoc(doc(db, HEADER_AD_COLLECTION, id), {
    isActive: Boolean(isActive),
    updatedAt: new Date().toISOString(),
  });
}

export async function bulkSetHeaderAdsActive(ids: string[], isActive: boolean): Promise<void> {
  await Promise.all(ids.map((id) => toggleHeaderAdActive(id, isActive)));
}

export async function deleteHeaderAd(ad: HeaderAd): Promise<void> {
  await deleteDoc(doc(db, HEADER_AD_COLLECTION, ad.id));
  const paths = [ad.videoStoragePath, ad.posterStoragePath, ad.logoStoragePath].filter(
    (p): p is string => Boolean(p && p.trim())
  );
  await Promise.allSettled(paths.map((p) => deleteStorageFile(p)));
}

export async function uploadHeaderAdVideo(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; storagePath: string }> {
  const err = validateAdVideoFile(file);
  if (err) throw new Error(err);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `ad_videos/${Date.now()}_${safeName}`;
  const sRef = ref(storage, storagePath);

  return new Promise<{ url: string; storagePath: string }>((resolve, reject) => {
    const task = uploadBytesResumable(sRef, file, { contentType: file.type });
    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        reject(new Error(formatStorageError(error)));
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve({ url, storagePath });
        } catch (error: any) {
          reject(new Error(formatStorageError(error)));
        }
      }
    );
  });
}

export async function uploadHeaderAdImage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; storagePath: string }> {
  return uploadContentImage('admin', file, onProgress);
}

const sessionRecordedImpressions = new Set<string>();

export function recordHeaderAdImpression(adId: string): void {
  if (!adId || adId === DEFAULT_HEADER_AD.id) return;
  if (sessionRecordedImpressions.has(adId)) return;
  sessionRecordedImpressions.add(adId);
  updateDoc(doc(db, HEADER_AD_COLLECTION, adId), {
    impressions: increment(1),
  }).catch(() => {
    // Non-fatal counter error (e.g. ad paused/deleted or offline)
  });
}

export function recordHeaderAdClick(adId: string): void {
  if (!adId || adId === DEFAULT_HEADER_AD.id) return;
  updateDoc(doc(db, HEADER_AD_COLLECTION, adId), {
    clicks: increment(1),
  }).catch(() => {
    // Non-fatal counter error
  });
}
