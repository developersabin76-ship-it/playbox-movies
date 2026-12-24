import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  AgasoUserProfile,
  AdminVerificationDetails,
  SavedPreferenceItem,
  CloudHistoryEntry,
  ensureUserProfileDocument,
  fetchUserProfile,
  verifyAdminAccessDetails,
  listUserWatchlistPage,
  listUserFavoritesPage,
  listUserViewingHistoryPage,
  saveUserWatchlistItem,
  removeUserWatchlistItem,
  saveUserFavoriteItem,
  removeUserFavoriteItem,
  saveUserViewingHistoryEntry,
  clearUserViewingHistory,
  updateUserPreferences,
  signOutCurrentUser,
  deleteCurrentUserAccountAndData,
} from '../services/firebaseUserService';

export type AuthModalMode = 'login' | 'register' | 'reset';

const DEFAULT_ADMIN_DETAILS: AdminVerificationDetails = {
  isAdmin: false,
  isOwner: false,
  role: null,
  uidDocExists: false,
  emailVerified: false,
  isBootstrappedEmail: false,
  autoInitialized: false,
};

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: AgasoUserProfile | null;
  isAdmin: boolean;
  isOwner: boolean;
  adminDetails: AdminVerificationDetails;
  watchlist: SavedPreferenceItem[];
  favorites: SavedPreferenceItem[];
  viewingHistory: CloudHistoryEntry[];
  hasMoreWatchlist: boolean;
  hasMoreFavorites: boolean;
  hasMoreHistory: boolean;
  loadMoreWatchlist: () => Promise<void>;
  loadMoreFavorites: () => Promise<void>;
  loadMoreHistory: () => Promise<void>;
  isAuthModalOpen: boolean;
  authModalMode: AuthModalMode;
  isOnboardingOpen: boolean;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  refreshUserState: (targetUser?: User | null) => Promise<void>;
  signOut: () => Promise<void>;
  toggleWatchlist: (item: Omit<SavedPreferenceItem, 'uid' | 'createdAt'>) => Promise<void>;
  toggleFavorite: (item: Omit<SavedPreferenceItem, 'uid' | 'createdAt'>) => Promise<void>;
  recordViewingProgress: (entry: Omit<CloudHistoryEntry, 'uid'>) => Promise<void>;
  clearViewingHistory: () => Promise<void>;
  dismissRecommendation: (itemId: string) => Promise<void>;
  saveProfilePatch: (patch: Partial<AgasoUserProfile>) => Promise<void>;
  deleteAccount: (currentPassword?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AgasoUserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [adminDetails, setAdminDetails] = useState<AdminVerificationDetails>(DEFAULT_ADMIN_DETAILS);
  const [watchlist, setWatchlist] = useState<SavedPreferenceItem[]>([]);
  const [favorites, setFavorites] = useState<SavedPreferenceItem[]>([]);
  const [viewingHistory, setViewingHistory] = useState<CloudHistoryEntry[]>([]);
  const [watchlistCursor, setWatchlistCursor] = useState<any | null>(null);
  const [favoritesCursor, setFavoritesCursor] = useState<any | null>(null);
  const [historyCursor, setHistoryCursor] = useState<any | null>(null);
  const [hasMoreWatchlist, setHasMoreWatchlist] = useState(false);
  const [hasMoreFavorites, setHasMoreFavorites] = useState(false);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const lastProgressWriteRef = useRef<Map<string, number>>(new Map());

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  const hydrateUser = useCallback(async (u: User | null) => {
    if (!u) {
      setProfile(null);
      setIsAdmin(false);
      setIsOwner(false);
      setAdminDetails(DEFAULT_ADMIN_DETAILS);
      setWatchlist([]);
      setFavorites([]);
      setViewingHistory([]);
      setWatchlistCursor(null);
      setFavoritesCursor(null);
      setHistoryCursor(null);
      setHasMoreWatchlist(false);
      setHasMoreFavorites(false);
      setHasMoreHistory(false);
      lastProgressWriteRef.current.clear();
      return;
    }

    const loadedProfile = (await fetchUserProfile(u.uid)) || (await ensureUserProfileDocument(u, { skipExistenceCheck: true }));
    const [adminVerification, wlPage, favPage, histPage] = await Promise.all([
      verifyAdminAccessDetails(u, { autoBootstrap: true }),
      listUserWatchlistPage(u.uid, 30),
      listUserFavoritesPage(u.uid, 30),
      listUserViewingHistoryPage(u.uid, 20),
    ]);

    setProfile(loadedProfile);
    setAdminDetails(adminVerification);
    setIsAdmin(adminVerification.isAdmin);
    setIsOwner(adminVerification.isOwner);
    setWatchlist(wlPage.items);
    setWatchlistCursor(wlPage.lastDoc);
    setHasMoreWatchlist(wlPage.hasMore);
    setFavorites(favPage.items);
    setFavoritesCursor(favPage.lastDoc);
    setHasMoreFavorites(favPage.hasMore);
    setViewingHistory(histPage.items);
    setHistoryCursor(histPage.lastDoc);
    setHasMoreHistory(histPage.hasMore);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      try {
        await hydrateUser(u);
      } catch {
        // Non-blocking error handling handled in services
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [hydrateUser]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const openOnboarding = useCallback(() => {
    setIsOnboardingOpen(true);
  }, []);

  const closeOnboarding = useCallback(() => {
    setIsOnboardingOpen(false);
  }, []);

  const refreshUserState = useCallback(
    async (targetUser?: User | null) => {
      const u = targetUser !== undefined ? targetUser : auth.currentUser;
      setFirebaseUser(u);
      await hydrateUser(u);
    },
    [hydrateUser]
  );

  const handleSignOut = useCallback(async () => {
    await signOutCurrentUser();
    setFirebaseUser(null);
    setProfile(null);
    setIsAdmin(false);
    setIsOwner(false);
    setAdminDetails(DEFAULT_ADMIN_DETAILS);
    setWatchlist([]);
    setFavorites([]);
    setViewingHistory([]);
    setIsOnboardingOpen(false);
  }, []);

  const toggleWatchlist = useCallback(
    async (item: Omit<SavedPreferenceItem, 'uid' | 'createdAt'>) => {
      if (!firebaseUser) return;
      const exists = watchlist.some((w) => w.itemId === item.itemId);
      if (exists) {
        setWatchlist((prev) => prev.filter((w) => w.itemId !== item.itemId));
        await removeUserWatchlistItem(firebaseUser.uid, item.itemId);
      } else {
        const entry: SavedPreferenceItem = {
          ...item,
          uid: firebaseUser.uid,
          createdAt: new Date().toISOString(),
        };
        setWatchlist((prev) => [entry, ...prev]);
        await saveUserWatchlistItem(firebaseUser.uid, item);
      }
    },
    [firebaseUser, watchlist]
  );

  const toggleFavorite = useCallback(
    async (item: Omit<SavedPreferenceItem, 'uid' | 'createdAt'>) => {
      if (!firebaseUser) return;
      const exists = favorites.some((f) => f.itemId === item.itemId);
      if (exists) {
        setFavorites((prev) => prev.filter((f) => f.itemId !== item.itemId));
        await removeUserFavoriteItem(firebaseUser.uid, item.itemId);
      } else {
        const entry: SavedPreferenceItem = {
          ...item,
          uid: firebaseUser.uid,
          createdAt: new Date().toISOString(),
        };
        setFavorites((prev) => [entry, ...prev]);
        await saveUserFavoriteItem(firebaseUser.uid, item);
      }
    },
    [firebaseUser, favorites]
  );

  const loadMoreWatchlist = useCallback(async () => {
    if (!firebaseUser || !hasMoreWatchlist || !watchlistCursor) return;
    const page = await listUserWatchlistPage(firebaseUser.uid, 30, watchlistCursor);
    setWatchlist((prev) => [...prev, ...page.items]);
    setWatchlistCursor(page.lastDoc);
    setHasMoreWatchlist(page.hasMore);
  }, [firebaseUser, hasMoreWatchlist, watchlistCursor]);

  const loadMoreFavorites = useCallback(async () => {
    if (!firebaseUser || !hasMoreFavorites || !favoritesCursor) return;
    const page = await listUserFavoritesPage(firebaseUser.uid, 30, favoritesCursor);
    setFavorites((prev) => [...prev, ...page.items]);
    setFavoritesCursor(page.lastDoc);
    setHasMoreFavorites(page.hasMore);
  }, [firebaseUser, hasMoreFavorites, favoritesCursor]);

  const loadMoreHistory = useCallback(async () => {
    if (!firebaseUser || !hasMoreHistory || !historyCursor) return;
    const page = await listUserViewingHistoryPage(firebaseUser.uid, 20, historyCursor);
    setViewingHistory((prev) => [...prev, ...page.items]);
    setHistoryCursor(page.lastDoc);
    setHasMoreHistory(page.hasMore);
  }, [firebaseUser, hasMoreHistory, historyCursor]);

  const recordViewingProgress = useCallback(
    async (entry: Omit<CloudHistoryEntry, 'uid'>) => {
      if (!firebaseUser) return;
      const full: CloudHistoryEntry = { ...entry, uid: firebaseUser.uid };
      setViewingHistory((prev) => [full, ...prev.filter((h) => h.contentId !== entry.contentId)].slice(0, 60));

      // Throttle Firestore writes to at most once every 15s per contentId (unless >=95% complete)
      const now = Date.now();
      const lastWrite = lastProgressWriteRef.current.get(entry.contentId) || 0;
      const isCompletion = (entry.progressPercent || 0) >= 95;
      if (!isCompletion && now - lastWrite < 15000) return;

      lastProgressWriteRef.current.set(entry.contentId, now);
      await saveUserViewingHistoryEntry(firebaseUser.uid, entry);
    },
    [firebaseUser]
  );

  const handleClearHistory = useCallback(async () => {
    if (!firebaseUser) return;
    setViewingHistory([]);
    setHistoryCursor(null);
    setHasMoreHistory(false);
    lastProgressWriteRef.current.clear();
    await clearUserViewingHistory(firebaseUser.uid);
  }, [firebaseUser]);

  const dismissRecommendation = useCallback(
    async (itemId: string) => {
      if (!firebaseUser || !profile) return;
      const next = Array.from(new Set([...(profile.dismissedRecommendationIds || []), itemId])).slice(-60);
      setProfile((prev) => (prev ? { ...prev, dismissedRecommendationIds: next } : prev));
      await updateUserPreferences(firebaseUser.uid, { dismissedRecommendationIds: next });
    },
    [firebaseUser, profile]
  );

  const saveProfilePatch = useCallback(
    async (patch: Partial<AgasoUserProfile>) => {
      if (!firebaseUser) return;
      await updateUserPreferences(firebaseUser.uid, patch);
      setProfile((prev) => (prev ? { ...prev, ...patch, updatedAt: new Date().toISOString() } : prev));
    },
    [firebaseUser]
  );

  const handleDeleteAccount = useCallback(
    async (currentPassword?: string) => {
      if (!firebaseUser) return;
      await deleteCurrentUserAccountAndData(profile?.photoStoragePath, currentPassword);
      setFirebaseUser(null);
      setProfile(null);
      setIsAdmin(false);
      setIsOwner(false);
      setAdminDetails(DEFAULT_ADMIN_DETAILS);
      setWatchlist([]);
      setFavorites([]);
      setViewingHistory([]);
      setIsOnboardingOpen(false);
    },
    [firebaseUser, profile]
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        isOwner,
        adminDetails,
        watchlist,
        favorites,
        viewingHistory,
        hasMoreWatchlist,
        hasMoreFavorites,
        hasMoreHistory,
        loadMoreWatchlist,
        loadMoreFavorites,
        loadMoreHistory,
        isAuthModalOpen,
        authModalMode,
        isOnboardingOpen,
        openAuthModal,
        closeAuthModal,
        openOnboarding,
        closeOnboarding,
        refreshUserState,
        signOut: handleSignOut,
        toggleWatchlist,
        toggleFavorite,
        recordViewingProgress,
        clearViewingHistory: handleClearHistory,
        dismissRecommendation,
        saveProfilePatch,
        deleteAccount: handleDeleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
