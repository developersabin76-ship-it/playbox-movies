import { useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { AnalyticsSectionKey } from '../types';
import {
  createOrResumeUserSession,
  enqueueSectionVisit,
  flushSectionQueue,
  pushSessionHeartbeat,
} from '../services/analyticsService';

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useActivityTracker(
  activeTab: string,
  firebaseUser: User | null,
  hasSearchQuery: boolean
) {
  const sectionKey: AnalyticsSectionKey = hasSearchQuery
    ? 'search'
    : activeTab === 'movies'
    ? 'movies'
    : activeTab === 'series'
    ? 'series'
    : activeTab === 'football' || activeTab === 'sports'
    ? 'football'
    : activeTab === 'tv' || activeTab === 'livetv'
    ? 'livetv'
    : activeTab === 'radio'
    ? 'radio'
    : activeTab === 'watchlist' || activeTab === 'favorites'
    ? 'watchlist'
    : activeTab === 'membership' || activeTab === 'premium'
    ? 'membership'
    : activeTab === 'account' || activeTab === 'profile'
    ? 'account'
    : 'home';

  const tabIdRef = useRef<string>(generateId('tab'));
  const sessionRef = useRef<{
    uid: string;
    sessionId: string;
    sessionStart: string;
    activeSeconds: number;
    unflushedDelta: number;
    lastTickMs: number;
    sectionsVisited: string[];
  } | null>(null);
  const lastTrackedSectionRef = useRef<string>('');

  // Track section transitions for aggregate analytics (zero PII)
  useEffect(() => {
    const key = `${sectionKey}:${firebaseUser ? 'auth' : 'guest'}`;
    if (lastTrackedSectionRef.current === key) return;
    lastTrackedSectionRef.current = key;

    enqueueSectionVisit(sectionKey, Boolean(firebaseUser));

    if (sessionRef.current && firebaseUser && sessionRef.current.uid === firebaseUser.uid) {
      if (!sessionRef.current.sectionsVisited.includes(sectionKey)) {
        sessionRef.current.sectionsVisited = [...sessionRef.current.sectionsVisited, sectionKey].slice(0, 20);
      }
    }
  }, [sectionKey, firebaseUser]);

  // Authenticated session lifecycle & throttled 75s heartbeat (pauses when hidden)
  useEffect(() => {
    if (!firebaseUser) {
      sessionRef.current = null;
      return;
    }

    const uid = firebaseUser.uid;
    const sessionId = generateId('sess');
    const sessionStart = new Date().toISOString();
    let cancelled = false;

    sessionRef.current = {
      uid,
      sessionId,
      sessionStart,
      activeSeconds: 0,
      unflushedDelta: 0,
      lastTickMs: Date.now(),
      sectionsVisited: [sectionKey],
    };

    void createOrResumeUserSession(uid, sessionId, sectionKey);

    const accumulateElapsed = () => {
      const s = sessionRef.current;
      if (!s) return;
      const nowMs = Date.now();
      if (document.visibilityState === 'visible') {
        const diffSec = Math.max(0, Math.min(180, Math.floor((nowMs - s.lastTickMs) / 1000)));
        s.activeSeconds += diffSec;
        s.unflushedDelta += diffSec;
      }
      s.lastTickMs = nowMs;
    };

    const flushSession = () => {
      if (cancelled) return;
      accumulateElapsed();
      const s = sessionRef.current;
      if (!s) return;
      const delta = s.unflushedDelta;
      s.unflushedDelta = 0;
      void pushSessionHeartbeat({
        uid: s.uid,
        sessionId: s.sessionId,
        sessionStart: s.sessionStart,
        totalSessionSeconds: s.activeSeconds,
        deltaSeconds: delta,
        sectionsVisited: s.sectionsVisited,
        tabId: tabIdRef.current,
      });
    };

    const heartbeatTimer = setInterval(flushSession, 75000);

    const onVisibilityChange = () => {
      const s = sessionRef.current;
      if (!s) return;
      if (document.visibilityState === 'hidden') {
        flushSession();
        void flushSectionQueue();
      } else {
        s.lastTickMs = Date.now();
      }
    };

    const onPageHide = () => {
      flushSession();
      void flushSectionQueue();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      flushSession();
      void flushSectionQueue();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid]);
}
