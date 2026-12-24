import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  handleFirestoreError,
  OperationType
} from './firebase';
import { MediaItem, ContentItem, TvChannel } from '../types';
import {
  addContentItem,
  updateContentItem,
  deleteContentItem,
  getStoredContent,
  convertContentToMediaItem,
  convertContentToTvChannel,
  getDeletedChannelIds
} from './contentStorage';
import { INITIAL_TV_CHANNELS } from '../data/mockData';
import { NO_POSTER_PLACEHOLDER, NO_BACKDROP_PLACEHOLDER } from './tmdbService';

const MOVIES_COLLECTION = 'movies';
const CHANNELS_COLLECTION = 'channels';

export interface UploadMoviePayload {
  id: string;
  slug?: string;
  title: string;
  videoUrl: string;
  lowVideoUrl?: string;
  midVideoUrl?: string;
  hdVideoUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  backdropUrl?: string;
  trailerUrl?: string;
  umusobanuzi?: string;
  type?: string;
  type_category?: string;
  genres?: string[];
  language?: string;
  country?: string;
  description?: string;
  streamType?: string;
  isLive?: boolean;
  isEnabled?: boolean;
  isVerified?: boolean;
  isHeroFeatured?: boolean;
  isFeatured?: boolean;
  isPopular?: boolean;
  isTrending?: boolean;
  isNew?: boolean;
  downloadEnabled?: boolean;
  rating?: number;
  ageRating?: string;
  year?: number;
  quality?: string;
  duration?: string;
  status?: 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED';
  access?: 'FREE' | 'PREMIUM';
  source?: 'tmdb' | 'manual';
  tmdbId?: number;
  posterStoragePath?: string;
  backdropStoragePath?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SaveMovieResult {
  ok: boolean;
  persistedToFirestore: boolean;
  id: string;
  error?: string;
}

/**
 * Looks up an existing movie in canonical Firestore 'movies' collection by TMDB ID.
 */
export async function findMovieByTmdbId(tmdbId: number): Promise<UploadMoviePayload | null> {
  if (!tmdbId || !Number.isFinite(tmdbId)) return null;
  try {
    const directRef = doc(db, MOVIES_COLLECTION, `mov_tmdb_${tmdbId}`);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) {
      return { id: directSnap.id, ...(directSnap.data() as any) } as UploadMoviePayload;
    }
    const q = query(collection(db, MOVIES_COLLECTION), where('tmdbId', '==', tmdbId), limit(1));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      return { id: d.id, ...(d.data() as any) } as UploadMoviePayload;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${MOVIES_COLLECTION}/tmdb_${tmdbId}`);
    return null;
  }
}

/**
 * Saves or updates a movie document in canonical Firebase Firestore 'movies' collection.
 * Always reports whether the Firestore write actually succeeded (no silent fake success).
 */
export async function saveMovieToFirestoreDetailed(
  payload: UploadMoviePayload,
  isCreate: boolean = false
): Promise<SaveMovieResult> {
  const now = new Date().toISOString();
  const status = payload.status || (payload.isEnabled === false ? 'UNPUBLISHED' : 'PUBLISHED');
  const isEnabled = payload.isEnabled !== undefined ? payload.isEnabled : status === 'PUBLISHED';

  const cleanPayload: Record<string, any> = {
    ...payload,
    updatedAt: now,
    isLive: payload.isLive ?? false,
    isEnabled,
    status,
    isVerified: payload.isVerified ?? true,
    rating: payload.rating ?? 9.2,
    year: payload.year ?? new Date().getFullYear(),
    quality: payload.quality || '1080p FHD',
    duration: payload.duration || '01:45:00',
    type: payload.type || 'movie',
    type_category: payload.type_category || 'Action',
    source: payload.source || (payload.id.startsWith('mov_tmdb_') || payload.tmdbId ? 'tmdb' : 'manual'),
  };

  if (isCreate) {
    cleanPayload.createdAt = payload.createdAt || now;
  } else {
    // Preserve server-side createdAt if document already exists
    try {
      const existingSnap = await getDoc(doc(db, MOVIES_COLLECTION, payload.id));
      if (!existingSnap.exists()) {
        cleanPayload.createdAt = payload.createdAt || now;
      } else {
        delete cleanPayload.createdAt;
      }
    } catch {
      delete cleanPayload.createdAt;
    }
  }

  Object.keys(cleanPayload).forEach((k) => {
    if (cleanPayload[k] === undefined) delete cleanPayload[k];
  });

  const contentItemPayload: ContentItem = {
    id: payload.id,
    title: payload.title,
    type: 'movie',
    mediaType: 'video',
    country: payload.country || 'Rwanda',
    countryCode: 'RW',
    category: payload.type_category || 'Agasobanuye',
    language: payload.language || 'Kinyarwanda',
    poster: payload.posterUrl || payload.logoUrl || NO_POSTER_PLACEHOLDER,
    logo: payload.logoUrl || payload.posterUrl,
    description: payload.description || `${payload.title} - Agasobanuye translated by ${payload.umusobanuzi || 'Top Umusobanuzi'}`,
    streamUrl: payload.videoUrl,
    streamType: 'video',
    isLive: false,
    isEnabled,
    isVerified: cleanPayload.isVerified,
    year: cleanPayload.year,
    rating: cleanPayload.rating,
    createdAt: payload.createdAt || now,
    updatedAt: now
  };

  try {
    const movieDocRef = doc(db, MOVIES_COLLECTION, payload.id);
    await setDoc(movieDocRef, cleanPayload, { merge: true });
    addContentItem(contentItemPayload);
    return { ok: true, persistedToFirestore: true, id: payload.id };
  } catch (error: any) {
    const errInfo = handleFirestoreError(error, OperationType.WRITE, `${MOVIES_COLLECTION}/${payload.id}`);
    // Cache locally only as offline cache, NEVER claim Firestore succeeded
    addContentItem(contentItemPayload);
    return {
      ok: false,
      persistedToFirestore: false,
      id: payload.id,
      error: errInfo.error || 'Failed to save movie to Firestore.',
    };
  }
}

export async function saveMovieToFirestore(payload: UploadMoviePayload): Promise<boolean> {
  const result = await saveMovieToFirestoreDetailed(payload);
  return result.persistedToFirestore;
}

const DEFAULT_MOVIES_LIMIT = 50;
const DEFAULT_CHANNELS_LIMIT = 25;

/**
 * Fetches a bounded, deterministically ordered page of uploaded movies from Firestore.
 */
export async function getMoviesPageFromFirestore(
  pageSize: number = 24,
  cursor?: any
): Promise<{ items: MediaItem[]; lastDoc: any | null; hasMore: boolean }> {
  const safeSize = Math.max(1, Math.min(pageSize, 50));
  try {
    const constraints = [
      where('isEnabled', '==', true),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize),
    ];
    const snap = await getDocs(query(collection(db, MOVIES_COLLECTION), ...constraints));
    const items: MediaItem[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as UploadMoviePayload;
      const mediaItem: MediaItem = {
        id: data.id,
        title: data.title,
        type: (data.type as any) || 'movie',
        posterUrl: data.posterUrl || data.logoUrl || NO_POSTER_PLACEHOLDER,
        backdropUrl: data.backdropUrl || data.posterUrl || data.logoUrl || NO_BACKDROP_PLACEHOLDER,
        logoUrl: data.logoUrl || data.posterUrl,
        videoUrl: data.videoUrl,
        streamUrl: data.videoUrl,
        description: data.description || `${data.title} - Agasobanuye translated by ${data.umusobanuzi || 'Top Umusobanuzi'}`,
        releaseYear: data.year || new Date().getFullYear(),
        rating: data.rating || 9.2,
        genres: data.genres && data.genres.length > 0 ? data.genres : [data.type_category || 'Action'],
        isRwandan: true,
        isAfrican: true,
        isAgasobanuye: true,
        director: data.umusobanuzi || 'Agasobanuye',
        duration: data.duration || '01:43:10'
      };
      (mediaItem as any).umusobanuzi = data.umusobanuzi || 'Agasobanuye';
      (mediaItem as any).type_category = data.type_category || 'Action';
      (mediaItem as any).isHeroFeatured = data.isHeroFeatured ?? true;
      items.push(mediaItem);
    });
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return { items, lastDoc, hasMore: snap.docs.length === safeSize };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MOVIES_COLLECTION);
    return { items: [], lastDoc: null, hasMore: false };
  }
}

/**
 * Fetches a bounded set of uploaded movies from Firestore (capped to avoid unbounded reads).
 */
export async function getMoviesFromFirestore(maxItems: number = DEFAULT_MOVIES_LIMIT): Promise<MediaItem[]> {
  try {
    const safeLimit = Math.max(1, Math.min(maxItems, 100));
    const colRef = query(
      collection(db, MOVIES_COLLECTION),
      where('isEnabled', '==', true),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId()),
      limit(safeLimit)
    );
    const snapPromise = getDocs(colRef);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Firestore timeout fallback')), 3000)
    );
    const snap = await Promise.race([snapPromise, timeoutPromise]);
    const results: MediaItem[] = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data() as UploadMoviePayload;
      const mediaItem: MediaItem = {
        id: data.id,
        title: data.title,
        type: (data.type as any) || 'movie',
        posterUrl: data.posterUrl || data.logoUrl || NO_POSTER_PLACEHOLDER,
        backdropUrl: data.backdropUrl || data.posterUrl || data.logoUrl || NO_BACKDROP_PLACEHOLDER,
        logoUrl: data.logoUrl || data.posterUrl,
        videoUrl: data.videoUrl,
        streamUrl: data.videoUrl,
        description: data.description || `${data.title} - Agasobanuye translated by ${data.umusobanuzi || 'Top Umusobanuzi'}`,
        releaseYear: data.year || new Date().getFullYear(),
        rating: data.rating || 9.2,
        genres: data.genres && data.genres.length > 0 ? data.genres : [data.type_category || 'Action'],
        isRwandan: true,
        isAfrican: true,
        isAgasobanuye: true,
        director: data.umusobanuzi || 'Agasobanuye',
        duration: data.duration || '01:43:10'
      };
      (mediaItem as any).umusobanuzi = data.umusobanuzi || 'Agasobanuye';
      (mediaItem as any).type_category = data.type_category || 'Action';
      (mediaItem as any).isHeroFeatured = data.isHeroFeatured ?? true;
      results.push(mediaItem);
    });

    if (results.length > 0) {
      return results;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MOVIES_COLLECTION);
  }

  // Fallback to local storage content
  const stored = getStoredContent();
  return stored
    .filter((i) => i.isEnabled !== false && i.type === 'movie')
    .map(convertContentToMediaItem);
}

/**
 * Subscribes to real-time updates for movies from Firestore.
 */
export function subscribeToFirestoreMovies(
  onUpdate: (movies: MediaItem[]) => void,
  maxItems: number = DEFAULT_MOVIES_LIMIT
): () => void {
  try {
    const safeLimit = Math.max(1, Math.min(maxItems, 100));
    const colRef = query(
      collection(db, MOVIES_COLLECTION),
      where('isEnabled', '==', true),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId()),
      limit(safeLimit)
    );
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const movies: MediaItem[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as UploadMoviePayload;
          const mediaItem: MediaItem = {
            id: data.id,
            title: data.title,
            type: (data.type as any) || 'movie',
            posterUrl: data.posterUrl || data.logoUrl || NO_POSTER_PLACEHOLDER,
            backdropUrl: data.backdropUrl || data.posterUrl || data.logoUrl || NO_BACKDROP_PLACEHOLDER,
            logoUrl: data.logoUrl || data.posterUrl,
            videoUrl: data.videoUrl,
            streamUrl: data.videoUrl,
            description: data.description || `${data.title} - Agasobanuye translated by ${data.umusobanuzi || 'Top Umusobanuzi'}`,
            releaseYear: data.year || new Date().getFullYear(),
            rating: data.rating || 9.2,
            genres: data.genres && data.genres.length > 0 ? data.genres : [data.type_category || 'Action'],
            isRwandan: true,
            isAfrican: true,
            isAgasobanuye: true,
            director: data.umusobanuzi || 'Agasobanuye',
            duration: data.duration || '01:43:10'
          };
          (mediaItem as any).umusobanuzi = data.umusobanuzi || 'Agasobanuye';
          (mediaItem as any).type_category = data.type_category || 'Action';
          (mediaItem as any).isHeroFeatured = data.isHeroFeatured ?? true;
          movies.push(mediaItem);
        });

        if (movies.length > 0) {
          onUpdate(movies);
        } else {
          // If Firestore is empty, get from localStorage
          const stored = getStoredContent();
          const localMovies = stored
            .filter((i) => i.isEnabled !== false && i.type === 'movie')
            .map(convertContentToMediaItem);
          onUpdate(localMovies);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, MOVIES_COLLECTION);
        const stored = getStoredContent();
        const localMovies = stored
          .filter((i) => i.isEnabled !== false && i.type === 'movie')
          .map(convertContentToMediaItem);
        onUpdate(localMovies);
      }
    );

    return unsubscribe;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, MOVIES_COLLECTION);
    return () => {};
  }
}

/**
 * Subscribes strictly to canonical published/enabled movies in Firestore (`movies`).
 * Does NOT inject mock/localStorage items so callers always know what is genuinely saved in PLAYBOX.
 */
export function subscribePublishedFirestoreMovies(
  onUpdate: (movies: Array<UploadMoviePayload & { id: string }>) => void,
  onError?: (err: Error) => void,
  maxItems: number = 100
): () => void {
  try {
    const safeLimit = Math.max(1, Math.min(maxItems, 100));
    const q = query(
      collection(db, MOVIES_COLLECTION),
      where('isEnabled', '==', true),
      limit(safeLimit)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const docs: Array<UploadMoviePayload & { id: string }> = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as UploadMoviePayload;
          if (raw.status === 'UNPUBLISHED' || raw.status === 'DRAFT') return;
          docs.push({
            ...raw,
            id: docSnap.id,
          });
        });
        docs.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        onUpdate(docs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, MOVIES_COLLECTION);
        onError?.(error instanceof Error ? error : new Error('Unable to read Firestore movies.'));
        onUpdate([]);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MOVIES_COLLECTION);
    onError?.(error instanceof Error ? error : new Error('Unable to initialize Firestore listener.'));
    onUpdate([]);
    return () => {};
  }
}

/**
 * Deletes a movie from Firestore and local cache.
 */
export async function deleteMovieFromFirestore(id: string): Promise<boolean> {
  try {
    const movieDocRef = doc(db, MOVIES_COLLECTION, id);
    await deleteDoc(movieDocRef);
    deleteContentItem(id);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${MOVIES_COLLECTION}/${id}`);
    return false;
  }
}

/**
 * Saves or updates a TV Channel in Firebase Firestore.
 */
export async function saveChannelToFirestore(channel: TvChannel): Promise<boolean> {
  try {
    const channelDocRef = doc(db, CHANNELS_COLLECTION, channel.id);
    const cleanPayload = {
      id: channel.id,
      name: channel.name,
      logo: channel.logo || channel.logoUrl || '',
      streamUrl: channel.streamUrl || '',
      country: channel.country || 'Rwanda',
      countryCode: channel.countryCode || 'RW',
      category: channel.category || 'Rwandan TV',
      mediaType: channel.mediaType || 'video',
      streamType: channel.streamType || 'hls',
      isLive: true,
      isVerified: true,
      isEnabled: true,
      updatedAt: new Date().toISOString()
    };

    await setDoc(channelDocRef, cleanPayload, { merge: true });

    // Also update local content storage
    const contentPayload: ContentItem = {
      id: channel.id,
      title: channel.name,
      type: 'channel',
      mediaType: channel.mediaType || 'video',
      country: channel.country || 'Rwanda',
      countryCode: 'RW',
      category: channel.category || 'Rwandan TV',
      logo: channel.logo || channel.logoUrl,
      poster: channel.logo || channel.logoUrl,
      streamUrl: channel.streamUrl || undefined,
      streamType: (channel.streamType as any) || 'hls',
      isLive: true,
      isEnabled: true,
      isVerified: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    addContentItem(contentPayload);

    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${CHANNELS_COLLECTION}/${channel.id}`);
    // Fallback to local storage
    const contentPayload: ContentItem = {
      id: channel.id,
      title: channel.name,
      type: 'channel',
      mediaType: channel.mediaType || 'video',
      country: channel.country || 'Rwanda',
      countryCode: 'RW',
      category: channel.category || 'Rwandan TV',
      logo: channel.logo || channel.logoUrl,
      poster: channel.logo || channel.logoUrl,
      streamUrl: channel.streamUrl || undefined,
      streamType: (channel.streamType as any) || 'hls',
      isLive: true,
      isEnabled: true,
      isVerified: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    addContentItem(contentPayload);
    return true;
  }
}

/**
 * Subscribes to real-time updates for TV Channels from Firestore.
 */
export function subscribeToFirestoreChannels(
  onUpdate: (channels: TvChannel[]) => void,
  maxItems: number = DEFAULT_CHANNELS_LIMIT
): () => void {
  try {
    const safeLimit = Math.max(1, Math.min(maxItems, 50));
    const colRef = query(
      collection(db, CHANNELS_COLLECTION),
      where('isEnabled', '==', true),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId()),
      limit(safeLimit)
    );
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const firestoreChannels: TvChannel[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          firestoreChannels.push({
            id: data.id,
            name: data.name,
            number: 1,
            logo: data.logo || data.logoUrl || '',
            logoUrl: data.logo || data.logoUrl || '',
            streamUrl: data.streamUrl || '',
            country: data.country || 'Rwanda',
            countryCode: data.countryCode || 'RW',
            category: data.category || 'Rwandan TV',
            mediaType: data.mediaType || 'video',
            streamType: data.streamType || 'hls',
            isLive: true,
            isFeatured: true,
            isActive: true,
            sortOrder: 1,
            status: 'ONLINE',
            access: 'FREE',
            isVerified: true,
            viewers: 1420,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        });

        const deletedIds = getDeletedChannelIds();
        const stored = getStoredContent();
        const userChannels = stored
          .filter((i) => i.isEnabled !== false && (i.type === 'channel' || i.type === 'sports' || i.type === 'other'))
          .map(convertContentToTvChannel);

        // Merge INITIAL_TV_CHANNELS, firestoreChannels, and userChannels
        const mergedMap = new Map<string, TvChannel>();
        INITIAL_TV_CHANNELS.forEach((c) => mergedMap.set(c.id, c));
        userChannels.forEach((c) => mergedMap.set(c.id, c));
        firestoreChannels.forEach((c) => mergedMap.set(c.id, c));

        const finalChannels = Array.from(mergedMap.values())
          .filter((c) => !deletedIds.includes(c.id))
          .slice(0, 10);

        onUpdate(finalChannels);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, CHANNELS_COLLECTION);
      }
    );

    return unsubscribe;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, CHANNELS_COLLECTION);
    return () => {};
  }
}
