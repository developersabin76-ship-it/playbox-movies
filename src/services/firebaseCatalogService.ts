import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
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
  orderBy,
  limit,
  startAfter,
  documentId,
  writeBatch,
  getCountFromServer,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  validateProfileImageFile,
  formatStorageError,
  sanitizeDocId,
} from './firebaseUserService';

/**
 * Canonical Firestore collection names (single source of truth).
 * Note: 'movies' is lowercase to match the existing live Firebase Console collection
 * containing imported movie documents such as mov_tmdb_1288445.
 */
export const COLLECTION_NAMES = {
  MOVIES: 'movies',
  LEGACY_MOVIES: 'Movies',
  SERIES: 'Series',
  SEASONS: 'Seasons',
  EPISODES: 'Episodes',
  TV_CHANNELS: 'TVChannels',
  LEGACY_CHANNELS: 'channels',
  RADIO_STATIONS: 'RadioStations',
  CATEGORIES: 'Categories',
  FOOTBALL_MATCHES: 'FootballMatches',
  FOOTBALL_LEAGUES: 'FootballLeagues',
  FOOTBALL_TEAMS: 'FootballTeams',
  FOOTBALL_VIDEOS: 'FootballVideos',
  FOOTBALL_NEWS: 'FootballNews',
  ANNOUNCEMENTS: 'Announcements',
  NOTIFICATIONS: 'Notifications',
  APP_SETTINGS: 'AppSettings',
  MEMBERSHIP_SETTINGS: 'MembershipSettings',
  USER_SESSIONS: 'UserSessions',
  CONTENT_REPORTS: 'ContentReports',
  USER_FEEDBACK: 'UserFeedback',
  USERS: 'Users',
  ADMIN_USERS: 'AdminUsers',
} as const;

export type ManagedCollectionName =
  | 'movies'
  | 'Series'
  | 'Seasons'
  | 'Episodes'
  | 'TVChannels'
  | 'RadioStations'
  | 'Categories'
  | 'FootballMatches'
  | 'FootballLeagues'
  | 'FootballTeams'
  | 'FootballVideos'
  | 'FootballNews'
  | 'Announcements'
  | 'Notifications'
  | 'AppSettings'
  | 'ContentReports'
  | 'UserFeedback'
  | 'Users'
  | 'AdminUsers';

export type StorageContentFolder =
  | 'movies'
  | 'series'
  | 'episodes'
  | 'channels'
  | 'radio'
  | 'football'
  | 'admin';

export function getStorageFolderForCollection(colName: ManagedCollectionName): StorageContentFolder {
  if (colName === 'TVChannels') return 'channels';
  if (colName === 'RadioStations') return 'radio';
  if (colName === 'Episodes') return 'episodes';
  if (colName === 'Series' || colName === 'Seasons') return 'series';
  if (colName.startsWith('Football')) return 'football';
  if (colName === 'Announcements' || colName === 'Notifications' || colName === 'AppSettings') return 'admin';
  return 'movies';
}

export async function uploadContentImage(
  folder: StorageContentFolder,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; storagePath: string }> {
  const err = validateProfileImageFile(file);
  if (err) throw new Error(err);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `content_images/${folder}/${Date.now()}_${safeName}`;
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
        } catch (error) {
          reject(new Error(formatStorageError(error)));
        }
      }
    );
  });
}

/**
 * Safely deletes a previously uploaded Storage object.
 * Silently ignores missing files so document updates/deletes are never blocked.
 */
export async function deleteStorageFile(storagePath?: string | null): Promise<void> {
  if (!storagePath || !storagePath.startsWith('content_images/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err: any) {
    if (err?.code !== 'storage/object-not-found') {
      console.warn('Storage cleanup skipped:', err?.message || err);
    }
  }
}

export async function fetchCollectionPage<T = Record<string, any>>(
  colName: ManagedCollectionName,
  pageSize: number = 25,
  cursor?: any,
  orderByField?: string
): Promise<{ items: T[]; lastDoc: any | null; hasMore: boolean }> {
  const safeSize = Math.max(1, Math.min(pageSize, 100));
  try {
    const orderConstraints = orderByField
      ? [orderBy(orderByField, 'desc'), orderBy(documentId())]
      : [orderBy(documentId())];
    const q = cursor
      ? query(collection(db, colName), ...orderConstraints, startAfter(cursor), limit(safeSize))
      : query(collection(db, colName), ...orderConstraints, limit(safeSize));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as T[];
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return { items, lastDoc, hasMore: snap.docs.length === safeSize };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
    throw err;
  }
}

export async function fetchCollectionCount(colName: ManagedCollectionName | string): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, colName));
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function fetchCollectionInventory(
  colNames: string[]
): Promise<{ counts: Record<string, number>; errors: Record<string, string>; checkedAt: string }> {
  const counts: Record<string, number> = {};
  const errors: Record<string, string> = {};
  await Promise.all(
    colNames.map(async (name) => {
      try {
        const snap = await getCountFromServer(collection(db, name));
        counts[name] = snap.data().count;
      } catch (err: any) {
        counts[name] = -1;
        errors[name] = err?.message || 'Unable to count collection';
      }
    })
  );
  return { counts, errors, checkedAt: new Date().toISOString() };
}

export function sanitizeFirestoreFields(data: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  Object.keys(data).forEach((k) => {
    const val = data[k];
    if (val === undefined) return;
    clean[k] = val;
  });
  return clean;
}

export async function saveManagedDocument(
  colName: ManagedCollectionName,
  rawId: string,
  data: Record<string, any>,
  isCreate: boolean = false
): Promise<string> {
  const id = sanitizeDocId(rawId);
  const now = new Date().toISOString();
  const clean: Record<string, any> = sanitizeFirestoreFields({ ...data, id, updatedAt: now });

  if (isCreate && !clean.createdAt && colName !== 'AppSettings' && colName !== 'AdminUsers') {
    clean.createdAt = now;
  } else if (!isCreate) {
    // Preserve server-stored createdAt on updates so createdAtImmutable() rule always passes
    delete clean.createdAt;
  }

  // Keep movies status and isEnabled in sync for both public queries and CMS filters
  if (colName === 'movies') {
    if (typeof clean.status === 'string') {
      clean.isEnabled = clean.status === 'PUBLISHED';
    } else if (typeof clean.isEnabled === 'boolean') {
      clean.status = clean.isEnabled ? 'PUBLISHED' : 'UNPUBLISHED';
    }
  }

  try {
    await setDoc(doc(db, colName, id), clean, { merge: true });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${id}`);
    throw err;
  }
}

export async function updateManagedDocumentFields(
  colName: ManagedCollectionName,
  rawId: string,
  fields: Record<string, any>
): Promise<void> {
  const id = sanitizeDocId(rawId);
  const payload = sanitizeFirestoreFields({
    ...fields,
    updatedAt: new Date().toISOString(),
  });
  try {
    await updateDoc(doc(db, colName, id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colName}/${id}`);
    throw err;
  }
}

export async function deleteManagedDocument(
  colName: ManagedCollectionName,
  rawId: string,
  storagePathsToClean?: Array<string | undefined | null>
): Promise<void> {
  const id = sanitizeDocId(rawId);
  try {
    await deleteDoc(doc(db, colName, id));
    if (storagePathsToClean && storagePathsToClean.length > 0) {
      await Promise.all(storagePathsToClean.map((p) => deleteStorageFile(p)));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    throw err;
  }
}

export async function batchDeleteManagedDocuments(
  colName: ManagedCollectionName,
  rawIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(rawIds.map((id) => sanitizeDocId(id))));
  const CHUNK_SIZE = 450;
  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      uniqueIds.slice(i, i + CHUNK_SIZE).forEach((id) => {
        batch.delete(doc(db, colName, id));
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, colName);
    throw err;
  }
}

export async function batchUpdateManagedStatus(
  colName: ManagedCollectionName,
  rawIds: string[],
  status: string
): Promise<void> {
  const uniqueIds = Array.from(new Set(rawIds.map((id) => sanitizeDocId(id))));
  const updatedAt = new Date().toISOString();
  const CHUNK_SIZE = 450;
  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      uniqueIds.slice(i, i + CHUNK_SIZE).forEach((id) => {
        const updatePayload: Record<string, any> = { status, updatedAt };
        if (colName === 'movies') {
          updatePayload.isEnabled = status === 'PUBLISHED';
        }
        batch.update(doc(db, colName, id), updatePayload);
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, colName);
    throw err;
  }
}

export async function grantAdminByUid(
  uid: string,
  email: string,
  role: 'owner' | 'admin' | 'editor' | 'moderator' = 'admin',
  addedBy?: string
): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  const payload: Record<string, any> = {
    uid: cleanUid,
    email: email.trim().slice(0, 200),
    role,
    grantedAt: new Date().toISOString(),
  };
  if (addedBy) {
    payload.addedBy = addedBy.slice(0, 128);
  }
  await setDoc(doc(db, 'AdminUsers', cleanUid), payload, { merge: true });
}

export async function revokeAdminByUid(uid: string): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  await deleteDoc(doc(db, 'AdminUsers', cleanUid));
}
