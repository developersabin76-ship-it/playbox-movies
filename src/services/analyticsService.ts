import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  orderBy,
  limit,
  startAfter,
  documentId,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  AgasoUserProfile,
  normalizeUserProfile,
  sanitizeDocId,
} from './firebaseUserService';
import { AnalyticsSectionKey, MembershipAccountStatus, MembershipPlanType, UserSessionRecord } from '../types';

const TAB_LOCK_KEY = 'playbox_hb_lock_v1';

export function detectDeviceCategory(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function formatDurationSeconds(totalSeconds: number = 0): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

// ==========================================
// ANONYMOUS SECTION ANALYTICS QUEUE (SQLITE)
// ==========================================
interface QueuedSectionEvent {
  section: AnalyticsSectionKey;
  isAuthenticated: boolean;
}

const sectionQueue: QueuedSectionEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

export function enqueueSectionVisit(section: AnalyticsSectionKey, isAuthenticated: boolean): void {
  sectionQueue.push({ section, isAuthenticated });
  if (sectionQueue.length >= 6) {
    void flushSectionQueue();
    return;
  }
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushSectionQueue();
    }, 8000);
  }
}

export async function flushSectionQueue(): Promise<void> {
  if (sectionQueue.length === 0) return;
  const batch = sectionQueue.splice(0, 25);
  try {
    await fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });
  } catch {
    // Drop quietly if network is unavailable
  }
}

// ==========================================
// AUTHENTICATED SESSION TRACKING (FIRESTORE)
// ==========================================
export async function createOrResumeUserSession(
  uid: string,
  sessionId: string,
  initialSection: AnalyticsSectionKey
): Promise<UserSessionRecord> {
  const now = new Date().toISOString();
  const cleanId = sanitizeDocId(sessionId);
  const record: UserSessionRecord = {
    id: cleanId,
    uid,
    sessionStart: now,
    lastActivity: now,
    sessionEnd: now,
    activeDurationSeconds: 0,
    deviceCategory: detectDeviceCategory(),
    sectionsVisited: [initialSection],
    dayKey: now.slice(0, 10),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'UserSessions', cleanId), record);
  } catch {
    // Non-blocking analytics failure
  }
  return record;
}

function tryAcquireUserTotalHeartbeatLock(tabId: string, deltaSeconds: number): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const raw = window.localStorage.getItem(TAB_LOCK_KEY);
    const now = Date.now();
    if (raw) {
      const parsed = JSON.parse(raw) as { tabId: string; ts: number };
      if (parsed.tabId !== tabId && now - parsed.ts < 55000) {
        return false; // Another open tab is already crediting active time
      }
    }
    window.localStorage.setItem(TAB_LOCK_KEY, JSON.stringify({ tabId, ts: now, delta: deltaSeconds }));
    return true;
  } catch {
    return true;
  }
}

export async function pushSessionHeartbeat(params: {
  uid: string;
  sessionId: string;
  sessionStart: string;
  totalSessionSeconds: number;
  deltaSeconds: number;
  sectionsVisited: string[];
  tabId: string;
}): Promise<void> {
  const cleanSessionId = sanitizeDocId(params.sessionId);
  const now = new Date().toISOString();
  const safeSessionSecs = Math.max(0, Math.min(86400, Math.floor(params.totalSessionSeconds)));
  const safeDelta = Math.max(0, Math.min(280, Math.floor(params.deltaSeconds)));
  const uniqueSections = Array.from(new Set(params.sectionsVisited)).slice(0, 20);

  try {
    await updateDoc(doc(db, 'UserSessions', cleanSessionId), {
      lastActivity: now,
      sessionEnd: now,
      activeDurationSeconds: safeSessionSecs,
      sectionsVisited: uniqueSections,
      updatedAt: now,
    });
  } catch {
    // Ignore transient errors or expired session
  }

  // Only credit Users/{uid}.totalActiveSeconds if we win the cross-tab heartbeat lock
  if (safeDelta > 0 && tryAcquireUserTotalHeartbeatLock(params.tabId, safeDelta)) {
    try {
      const userRef = doc(db, 'Users', params.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const currentTotal = Number(userSnap.data()?.totalActiveSeconds || 0);
        const nextTotal = Math.min(100000000, currentTotal + safeDelta);
        await updateDoc(userRef, {
          lastSeen: now,
          updatedAt: now,
          totalActiveSeconds: nextTotal,
        });
      }
    } catch {
      // Non-blocking heartbeat failure
    }
  }
}

// ==========================================
// ADMIN ANALYTICS QUERIES (BOUNDED)
// ==========================================
export interface ServerAnalyticsSummary {
  windowDays: number;
  totalGuestHits: number;
  totalAuthHits: number;
  totalHits: number;
  sections: Array<{ section: string; guestHits: number; authHits: number; totalHits: number }>;
  daily: Array<{ dayKey: string; guestHits: number; authHits: number; totalHits: number }>;
}

export async function fetchServerSectionAnalytics(): Promise<ServerAnalyticsSummary> {
  try {
    const res = await fetch('/api/analytics/summary');
    if (!res.ok) throw new Error('Analytics summary fetch failed');
    return (await res.json()) as ServerAnalyticsSummary;
  } catch {
    return {
      windowDays: 30,
      totalGuestHits: 0,
      totalAuthHits: 0,
      totalHits: 0,
      sections: [],
      daily: [],
    };
  }
}

export async function fetchAdminUsersBatch(
  pageSize: number = 150,
  cursor?: any
): Promise<{ items: AgasoUserProfile[]; lastDoc: any | null; hasMore: boolean }> {
  const safeSize = Math.max(1, Math.min(pageSize, 200));
  try {
    // Order strictly by documentId() so Firestore never drops docs missing createdAt
    // or fails with a missing composite index error.
    const q = cursor
      ? query(collection(db, 'Users'), orderBy(documentId()), startAfter(cursor), limit(safeSize))
      : query(collection(db, 'Users'), orderBy(documentId()), limit(safeSize));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => normalizeUserProfile({ uid: d.id, ...d.data() }))
      .sort((a, b) =>
        (b.registrationDate || b.createdAt || '').localeCompare(a.registrationDate || a.createdAt || '')
      );
    return {
      items,
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === safeSize,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'Users');
    return { items: [], lastDoc: null, hasMore: false };
  }
}

export async function fetchAdminRoleMap(): Promise<Record<string, 'owner' | 'admin' | 'editor' | 'moderator'>> {
  try {
    const snap = await getDocs(query(collection(db, 'AdminUsers'), limit(200)));
    const map: Record<string, 'owner' | 'admin' | 'editor' | 'moderator'> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as any;
      const role =
        data?.role === 'owner' || data?.role === 'editor' || data?.role === 'moderator'
          ? data.role
          : 'admin';
      map[d.id] = role;
    });
    return map;
  } catch {
    return {};
  }
}

export async function fetchRecentUserSessions(maxCount: number = 250): Promise<UserSessionRecord[]> {
  const safeSize = Math.max(1, Math.min(maxCount, 300));
  try {
    const q = query(collection(db, 'UserSessions'), orderBy('lastActivity', 'desc'), limit(safeSize));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as UserSessionRecord[];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'UserSessions');
    return [];
  }
}

export async function updateUserMembershipAdmin(
  uid: string,
  patch: {
    membershipType?: MembershipPlanType;
    membershipStatus?: MembershipAccountStatus;
    accountStatus?: 'ACTIVE' | 'SUSPENDED';
  }
): Promise<void> {
  const cleanUid = sanitizeDocId(uid);
  const now = new Date().toISOString();
  const payload: Record<string, any> = { updatedAt: now };
  if (patch.membershipType) payload.membershipType = patch.membershipType;
  if (patch.membershipStatus) payload.membershipStatus = patch.membershipStatus;
  if (patch.accountStatus) payload.accountStatus = patch.accountStatus;
  try {
    await updateDoc(doc(db, 'Users', cleanUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `Users/${cleanUid}`);
    throw err;
  }
}
