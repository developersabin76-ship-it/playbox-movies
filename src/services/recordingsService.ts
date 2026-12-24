import {
  db,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  query,
  limit,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { sanitizeDocId } from './firebaseUserService';

export type RecordingMediaType = 'tv-video' | 'radio-audio' | 'trailer' | 'highlight';

export interface RecordingRecord {
  id: string;
  uid: string;
  title: string;
  sourceName?: string;
  mediaType: RecordingMediaType;
  durationSeconds: number;
  sizeBytes: number;
  mimeType: string;
  storageMode: 'device-library';
  createdAt: string;
}

const DB_NAME = 'playbox_recordings_db';
const STORE_NAME = 'blobs';
const DB_VERSION = 1;
const LOCAL_META_KEY = 'playbox_recordings_meta_v1';

function openRecordingsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not support saving recordings locally.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Unable to open recordings library.'));
  });
}

async function putRecordingBlob(id: string, blob: Blob): Promise<void> {
  const database = await openRecordingsDb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save recording data.'));
  });
}

export async function getRecordingBlob(id: string): Promise<Blob | null> {
  try {
    const database = await openRecordingsDb();
    return await new Promise((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function deleteRecordingBlob(id: string): Promise<void> {
  try {
    const database = await openRecordingsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup error
  }
}

function readLocalMeta(): RecordingRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalMeta(list: RecordingRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_META_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

export async function saveRecordingToLibrary(params: {
  uid?: string | null;
  title: string;
  sourceName?: string;
  mediaType: RecordingMediaType;
  durationSeconds: number;
  blob: Blob;
}): Promise<RecordingRecord> {
  const id = sanitizeDocId(`rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 128);
  const createdAt = new Date().toISOString();
  const mimeType = params.blob.type || (params.mediaType === 'radio-audio' ? 'audio/webm' : 'video/webm');
  const record: RecordingRecord = {
    id,
    uid: params.uid || 'local',
    title: params.title.trim().slice(0, 200) || 'Saved Recording',
    sourceName: params.sourceName ? params.sourceName.trim().slice(0, 160) : undefined,
    mediaType: params.mediaType,
    durationSeconds: Math.max(0, Math.round(params.durationSeconds)),
    sizeBytes: params.blob.size,
    mimeType: mimeType.slice(0, 100),
    storageMode: 'device-library',
    createdAt,
  };

  await putRecordingBlob(id, params.blob);

  // Save local metadata index for fast offline playback
  const local = readLocalMeta().filter((x) => x.id !== id);
  writeLocalMeta([record, ...local]);

  // If user is signed in, sync metadata record securely to /Users/{uid}/Recordings/{id}
  if (params.uid) {
    try {
      const firestorePayload: Record<string, any> = { ...record };
      if (!firestorePayload.sourceName) delete firestorePayload.sourceName;
      await setDoc(doc(db, 'Users', params.uid, 'Recordings', id), firestorePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `Users/${params.uid}/Recordings/${id}`);
    }
  }

  return record;
}

export async function listUserRecordings(uid?: string | null): Promise<RecordingRecord[]> {
  const local = readLocalMeta();
  if (!uid) return local;

  try {
    const snap = await getDocs(query(collection(db, 'Users', uid, 'Recordings'), limit(100)));
    const cloud: RecordingRecord[] = [];
    snap.forEach((d) => cloud.push({ ...(d.data() as RecordingRecord), id: d.id }));
    const mergedMap = new Map<string, RecordingRecord>();
    for (const r of [...cloud, ...local.filter((x) => x.uid === uid || x.uid === 'local')]) {
      mergedMap.set(r.id, r);
    }
    return Array.from(mergedMap.values()).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `Users/${uid}/Recordings`);
    return local;
  }
}

export async function deleteRecordingFromLibrary(id: string, uid?: string | null): Promise<void> {
  await deleteRecordingBlob(id);
  writeLocalMeta(readLocalMeta().filter((x) => x.id !== id));
  if (uid) {
    try {
      await deleteDoc(doc(db, 'Users', uid, 'Recordings', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `Users/${uid}/Recordings/${id}`);
    }
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
