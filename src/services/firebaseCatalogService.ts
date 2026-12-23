import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  db,
  storage,
  collection,
  doc,
  getDocs,
  setDoc,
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

export type ManagedCollectionName =
  | 'Movies'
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
  | 'Notifications'
  | 'AppSettings'
  | 'ContentReports'
  | 'UserFeedback'
  | 'Users'
  | 'AdminUsers';

export async function uploadContentImage(
  folder: 'movies' | 'series' | 'channels' | 'radio' | 'football',
  file: File
): Promise<{ url: string; storagePath: string }> {
  const err = validateProfileImageFile(file);
  if (err) throw new Error(err);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `content_images/${folder}/${Date.now()}_${safeName}`;
  try {
    const sRef = ref(storage, storagePath);
    await uploadBytes(sRef, file, { contentType: file.type });
    const url = await getDownloadURL(sRef);
    return { url, storagePath };
  } catch (e) {
    throw new Error(formatStorageError(e));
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

export async function fetchCollectionCount(colName: ManagedCollectionName): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, colName));
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function saveManagedDocument(
  colName: ManagedCollectionName,
  rawId: string,
  data: Record<string, any>,
  isCreate: boolean = false
): Promise<string> {
  const id = sanitizeDocId(rawId);
  const now = new Date().toISOString();
  const clean: Record<string, any> = { ...data, id, updatedAt: now };
  if (isCreate && !clean.createdAt && colName !== 'AppSettings' && colName !== 'AdminUsers') {
    clean.createdAt = now;
  } else if (!isCreate) {
    // Preserve server-stored createdAt on updates so createdAtImmutable() rule always passes
    delete clean.createdAt;
  }
  Object.keys(clean).forEach((k) => {
    if (clean[k] === undefined) delete clean[k];
  });
  try {
    await setDoc(doc(db, colName, id), clean, { merge: true });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${id}`);
    throw err;
  }
}

export async function deleteManagedDocument(
  colName: ManagedCollectionName,
  rawId: string
): Promise<void> {
  const id = sanitizeDocId(rawId);
  try {
    await deleteDoc(doc(db, colName, id));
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
        batch.update(doc(db, colName, id), { status, updatedAt });
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, colName);
    throw err;
  }
}

export async function grantAdminByUid(uid: string, email: string): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  await setDoc(doc(db, 'AdminUsers', cleanUid), {
    uid: cleanUid,
    email: email.trim().slice(0, 200),
    grantedAt: new Date().toISOString(),
  });
}

export async function revokeAdminByUid(uid: string): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  await deleteDoc(doc(db, 'AdminUsers', cleanUid));
}
