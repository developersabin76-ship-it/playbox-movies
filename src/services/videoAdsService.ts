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

export type VideoAdCategory = 'trailer' | 'football' | 'tv' | 'movie' | 'other';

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
  triggerSeconds: number;
  durationSeconds: number;
  cooldownMinutes: number;
  categories: VideoAdCategory[];
  isActive: boolean;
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
          });
        });
        list.sort((a, b) => Number(a.triggerSeconds || 0) - Number(b.triggerSeconds || 0));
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
      list.push({ ...(d.data() as VideoAd), id: d.id });
    });
    list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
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
    imageUrl: String(ad.imageUrl || '').trim(),
    destinationUrl: dest,
    ctaLabel: String(ad.ctaLabel || 'Learn More').trim().slice(0, 32),
    triggerSeconds: Math.max(0, Math.min(7200, Math.round(Number(ad.triggerSeconds) || 0))),
    durationSeconds: Math.max(3, Math.min(60, Math.round(Number(ad.durationSeconds) || 8))),
    cooldownMinutes: Math.max(0, Math.min(1440, Math.round(Number(ad.cooldownMinutes) || 15))),
    categories,
    isActive: Boolean(ad.isActive),
    updatedAt: now,
  };
  if (ad.imageStoragePath) payload.imageStoragePath = ad.imageStoragePath;
  if (isCreate) payload.createdAt = now;

  try {
    if (isCreate) {
      await setDoc(doc(db, VIDEO_ADS_COLLECTION, safeId), payload);
    } else {
      await setDoc(doc(db, VIDEO_ADS_COLLECTION, safeId), payload, { merge: true });
    }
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
