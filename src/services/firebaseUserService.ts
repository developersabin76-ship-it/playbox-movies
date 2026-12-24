import {
  User,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  linkWithPopup,
  linkWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithCredential,
  deleteUser,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  auth,
  db,
  storage,
  googleProvider,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  writeBatch,
  handleFirestoreError,
  OperationType,
} from './firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'developersabin76@gmail.com';
export const BOOTSTRAPPED_OWNER_EMAILS = [
  'developersabin76@gmail.com',
  'irakozelionelsabin191@gmail.com',
] as const;

export function isBootstrappedOwnerEmail(email?: string | null): boolean {
  const lower = String(email || '').trim().toLowerCase();
  return Boolean(lower && BOOTSTRAPPED_OWNER_EMAILS.some((e) => e.toLowerCase() === lower));
}
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];

export interface AgasoUserProfile {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  photoURL: string;
  photoStoragePath: string;
  preferredLanguage: string;
  contentLanguage: string;
  movieGenres: string[];
  seriesGenres: string[];
  favoriteTeams: string[];
  favoriteTeamIds: string[];
  favoriteLeagues: string[];
  favoriteLeagueIds: string[];
  favoriteTVChannels: string[];
  favoriteRadioStations: string[];
  newsInterests: string[];
  dismissedRecommendationIds: string[];
  onboardingCompleted: boolean;
  accountStatus: 'ACTIVE' | 'SUSPENDED';
  registrationDate?: string;
  lastSeen?: string;
  membershipType?: 'FREE' | 'PLUS';
  membershipStatus?: 'ACTIVE' | 'COMING_SOON' | 'EXPIRED' | 'CANCELLED';
  authProvider?: 'google' | 'password';
  totalActiveSeconds?: number;
  createdAt: string;
  updatedAt: string;
}

export function detectAuthProvider(fbUser: User): 'google' | 'password' {
  const providers = fbUser.providerData || [];
  return providers.some((p) => p.providerId === 'google.com') ? 'google' : 'password';
}

export function normalizeUserProfile(raw: Record<string, any>): AgasoUserProfile {
  const createdAt = raw.createdAt || raw.registrationDate || new Date().toISOString();
  return {
    ...(raw as AgasoUserProfile),
    registrationDate: raw.registrationDate || createdAt,
    lastSeen: raw.lastSeen || raw.updatedAt || createdAt,
    membershipType: raw.membershipType === 'PLUS' ? 'PLUS' : 'FREE',
    membershipStatus: raw.membershipStatus || 'ACTIVE',
    authProvider: raw.authProvider === 'google' ? 'google' : raw.authProvider === 'password' ? 'password' : undefined,
    totalActiveSeconds: typeof raw.totalActiveSeconds === 'number' ? raw.totalActiveSeconds : 0,
    createdAt,
    updatedAt: raw.updatedAt || createdAt,
  };
}

export interface SavedPreferenceItem {
  itemId: string;
  uid: string;
  itemType: 'movie' | 'series' | 'team' | 'league' | 'channel' | 'radio' | 'news';
  title: string;
  subtitle?: string;
  imageUrl?: string;
  createdAt: string;
}

export interface CloudHistoryEntry {
  contentId: string;
  uid: string;
  type: 'movie' | 'series' | 'episode' | 'channel';
  title: string;
  posterUrl?: string;
  videoUrl?: string;
  seriesId?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  currentTime?: number;
  duration?: number;
  progressPercent: number;
  lastWatched: string;
}

export function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `item_${Date.now()}`;
}

export function sanitizeSafeUrl(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/')) {
    return s.slice(0, 2000);
  }
  return '';
}

function clampStringList(list: unknown, maxItems: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const t = item.trim().slice(0, 120);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function formatAuthError(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in or linking with Google.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again.';
    case 'auth/user-not-found':
      return 'No account found for this email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Go to Firebase Console → Authentication → Sign-in method → enable Email/Password.';
    case 'auth/credential-already-in-use':
      return 'That credential is already linked to another account.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using another sign-in method. Sign in first, then link your accounts in Settings.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign back in before performing this security action.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Google Sign-In is blocked on "${host}" because it is not listed under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    default:
      return err?.message || 'Google Sign-In failed. Please try again.';
  }
}

export function formatStorageError(err: any): string {
  const code = err?.code || '';
  if (
    code === 'storage/unauthorized' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unknown'
  ) {
    return (
      'Firebase Storage is not enabled or its rules are not deployed yet. ' +
      'To enable it: open Firebase Console → Build → Storage → Get Started (select your region), then publish storage.rules from this project.'
    );
  }
  if (code === 'storage/canceled') return 'Image upload was canceled.';
  if (code === 'storage/quota-exceeded') return 'Storage quota exceeded. Please try a smaller image.';
  return err?.message || 'Unable to upload image to Firebase Storage.';
}

export function validateProfileImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    return 'Only JPG, PNG, WebP, or GIF images are allowed.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Image must be 5 MB or smaller.';
  }
  return null;
}

export async function uploadUserProfilePicture(
  uid: string,
  file: File,
  oldStoragePath?: string
): Promise<{ photoURL: string; photoStoragePath: string }> {
  const validationError = validateProfileImageFile(file);
  if (validationError) throw new Error(validationError);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `profile_pictures/${uid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  try {
    await uploadBytes(storageRef, file, { contentType: file.type });
    const photoURL = await getDownloadURL(storageRef);

    // Clean up previous uploaded image if owned by this user
    if (oldStoragePath && oldStoragePath.startsWith(`profile_pictures/${uid}/`)) {
      deleteObject(ref(storage, oldStoragePath)).catch(() => {});
    }

    return { photoURL, photoStoragePath: storagePath };
  } catch (err) {
    throw new Error(formatStorageError(err));
  }
}

export async function removeUserProfilePicture(
  uid: string,
  oldStoragePath?: string,
  fallbackGooglePhotoUrl?: string
): Promise<{ photoURL: string; photoStoragePath: string }> {
  if (oldStoragePath && oldStoragePath.startsWith(`profile_pictures/${uid}/`)) {
    try {
      await deleteObject(ref(storage, oldStoragePath));
    } catch {
      // Ignore missing object
    }
  }
  const safeFallback = sanitizeSafeUrl(fallbackGooglePhotoUrl);
  await updateUserPreferences(uid, {
    photoURL: safeFallback,
    photoStoragePath: '',
  });
  return { photoURL: safeFallback, photoStoragePath: '' };
}

export async function fetchUserProfile(uid: string): Promise<AgasoUserProfile | null> {
  const path = `Users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'Users', uid));
    if (!snap.exists()) return null;
    return normalizeUserProfile(snap.data() as Record<string, any>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export async function ensureUserProfileDocument(
  fbUser: User,
  overrides?: {
    displayName?: string;
    username?: string;
    photoURL?: string;
    photoStoragePath?: string;
    skipExistenceCheck?: boolean;
  }
): Promise<AgasoUserProfile> {
  const refDoc = doc(db, 'Users', fbUser.uid);
  if (!overrides?.skipExistenceCheck) {
    const existing = await getDoc(refDoc).catch(() => null);
    if (existing && existing.exists()) {
      return normalizeUserProfile(existing.data() as Record<string, any>);
    }
  }
  const now = new Date().toISOString();
  const authProvider = detectAuthProvider(fbUser);

  const displayName = (
    overrides?.displayName ||
    fbUser.displayName ||
    fbUser.email?.split('@')[0] ||
    'PLAYBOX Member'
  )
    .trim()
    .slice(0, 100);

  const defaultUsername = (
    overrides?.username ||
    (fbUser.email?.split('@')[0] || displayName).replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
  ).slice(0, 40);

  const profile: AgasoUserProfile = {
    uid: fbUser.uid,
    displayName,
    username: defaultUsername,
    email: (fbUser.email || '').slice(0, 200),
    photoURL: sanitizeSafeUrl(overrides?.photoURL || fbUser.photoURL || ''),
    photoStoragePath: (overrides?.photoStoragePath || '').slice(0, 500),
    preferredLanguage: 'English',
    contentLanguage: 'Kinyarwanda',
    movieGenres: [],
    seriesGenres: [],
    favoriteTeams: [],
    favoriteTeamIds: [],
    favoriteLeagues: [],
    favoriteLeagueIds: [],
    favoriteTVChannels: [],
    favoriteRadioStations: [],
    newsInterests: [],
    dismissedRecommendationIds: [],
    onboardingCompleted: true,
    accountStatus: 'ACTIVE',
    registrationDate: now,
    lastSeen: now,
    membershipType: 'FREE',
    membershipStatus: 'ACTIVE',
    authProvider,
    totalActiveSeconds: 0,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(refDoc, profile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `Users/${fbUser.uid}`);
    throw err;
  }
  return profile;
}

export async function updateUserPreferences(
  uid: string,
  patch: Partial<
    Pick<
      AgasoUserProfile,
      | 'displayName'
      | 'username'
      | 'photoURL'
      | 'photoStoragePath'
      | 'preferredLanguage'
      | 'contentLanguage'
      | 'movieGenres'
      | 'seriesGenres'
      | 'favoriteTeams'
      | 'favoriteTeamIds'
      | 'favoriteLeagues'
      | 'favoriteLeagueIds'
      | 'favoriteTVChannels'
      | 'favoriteRadioStations'
      | 'newsInterests'
      | 'dismissedRecommendationIds'
      | 'onboardingCompleted'
    >
  >
): Promise<void> {
  const sanitized: Record<string, any> = {
    updatedAt: new Date().toISOString(),
  };

  if (patch.displayName !== undefined) {
    const v = patch.displayName.trim().slice(0, 100);
    if (v.length >= 1) sanitized.displayName = v;
  }
  if (patch.username !== undefined) sanitized.username = patch.username.trim().slice(0, 40);
  if (patch.photoURL !== undefined) sanitized.photoURL = sanitizeSafeUrl(patch.photoURL);
  if (patch.photoStoragePath !== undefined)
    sanitized.photoStoragePath = String(patch.photoStoragePath || '').slice(0, 500);
  if (patch.preferredLanguage !== undefined)
    sanitized.preferredLanguage = String(patch.preferredLanguage || '').slice(0, 40);
  if (patch.contentLanguage !== undefined)
    sanitized.contentLanguage = String(patch.contentLanguage || '').slice(0, 40);
  if (patch.movieGenres !== undefined) sanitized.movieGenres = clampStringList(patch.movieGenres, 25);
  if (patch.seriesGenres !== undefined) sanitized.seriesGenres = clampStringList(patch.seriesGenres, 25);
  if (patch.favoriteTeams !== undefined) sanitized.favoriteTeams = clampStringList(patch.favoriteTeams, 40);
  if (patch.favoriteTeamIds !== undefined) sanitized.favoriteTeamIds = clampStringList(patch.favoriteTeamIds, 40);
  if (patch.favoriteLeagues !== undefined) sanitized.favoriteLeagues = clampStringList(patch.favoriteLeagues, 25);
  if (patch.favoriteLeagueIds !== undefined) sanitized.favoriteLeagueIds = clampStringList(patch.favoriteLeagueIds, 25);
  if (patch.favoriteTVChannels !== undefined)
    sanitized.favoriteTVChannels = clampStringList(patch.favoriteTVChannels, 40);
  if (patch.favoriteRadioStations !== undefined)
    sanitized.favoriteRadioStations = clampStringList(patch.favoriteRadioStations, 40);
  if (patch.newsInterests !== undefined) sanitized.newsInterests = clampStringList(patch.newsInterests, 25);
  if (patch.dismissedRecommendationIds !== undefined)
    sanitized.dismissedRecommendationIds = clampStringList(patch.dismissedRecommendationIds, 60);
  if (patch.onboardingCompleted !== undefined)
    sanitized.onboardingCompleted = Boolean(patch.onboardingCompleted);

  try {
    await updateDoc(doc(db, 'Users', uid), sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `Users/${uid}`);
    throw err;
  }
}

export async function resetUserInterests(uid: string): Promise<void> {
  await updateUserPreferences(uid, {
    movieGenres: [],
    seriesGenres: [],
    favoriteTeams: [],
    favoriteTeamIds: [],
    favoriteLeagues: [],
    favoriteLeagueIds: [],
    favoriteTVChannels: [],
    favoriteRadioStations: [],
    newsInterests: [],
    dismissedRecommendationIds: [],
  });
}

export interface AdminVerificationDetails {
  isAdmin: boolean;
  isOwner: boolean;
  role: 'owner' | 'admin' | 'editor' | 'moderator' | null;
  uidDocExists: boolean;
  emailVerified: boolean;
  isBootstrappedEmail: boolean;
  autoInitialized: boolean;
  errorReason?: string;
}

export async function verifyAdminAccessDetails(
  fbUser: User | null,
  options?: { autoBootstrap?: boolean }
): Promise<AdminVerificationDetails> {
  if (!fbUser) {
    return {
      isAdmin: false,
      isOwner: false,
      role: null,
      uidDocExists: false,
      emailVerified: false,
      isBootstrappedEmail: false,
      autoInitialized: false,
      errorReason: 'not_signed_in',
    };
  }

  const emailVerified = Boolean(fbUser.emailVerified);
  const bootstrapped = isBootstrappedOwnerEmail(fbUser.email);

  if (!emailVerified) {
    return {
      isAdmin: false,
      isOwner: false,
      role: null,
      uidDocExists: false,
      emailVerified: false,
      isBootstrappedEmail: bootstrapped,
      autoInitialized: false,
      errorReason: 'email_unverified',
    };
  }

  // 1. Primary check: authenticated Firebase User UID record in /AdminUsers/{uid}
  try {
    const adminRef = doc(db, 'AdminUsers', fbUser.uid);
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, any>;
      const rawRole = String(data?.role || 'admin');
      const role: 'owner' | 'admin' | 'editor' | 'moderator' =
        rawRole === 'owner' || rawRole === 'editor' || rawRole === 'moderator' ? rawRole : 'admin';
      return {
        isAdmin: true,
        isOwner: role === 'owner' || bootstrapped,
        role: bootstrapped && role !== 'owner' ? 'owner' : role,
        uidDocExists: true,
        emailVerified: true,
        isBootstrappedEmail: bootstrapped,
        autoInitialized: false,
      };
    }
  } catch (err: any) {
    if (!bootstrapped) {
      return {
        isAdmin: false,
        isOwner: false,
        role: null,
        uidDocExists: false,
        emailVerified: true,
        isBootstrappedEmail: false,
        autoInitialized: false,
        errorReason: err?.message || 'admin_lookup_denied',
      };
    }
  }

  // 2. If AdminUsers/{uid} is missing but user is a verified bootstrapped owner, auto-initialize their UID document
  if (bootstrapped && options?.autoBootstrap !== false) {
    try {
      await setDoc(doc(db, 'AdminUsers', fbUser.uid), {
        uid: fbUser.uid,
        email: (fbUser.email || '').trim().slice(0, 200),
        role: 'owner',
        addedBy: 'owner-bootstrap',
        grantedAt: new Date().toISOString(),
      });
      return {
        isAdmin: true,
        isOwner: true,
        role: 'owner',
        uidDocExists: true,
        emailVerified: true,
        isBootstrappedEmail: true,
        autoInitialized: true,
      };
    } catch (err: any) {
      // Rules allow bootstrapped owner access; return admin privileges even if doc write failed transiently
      return {
        isAdmin: true,
        isOwner: true,
        role: 'owner',
        uidDocExists: false,
        emailVerified: true,
        isBootstrappedEmail: true,
        autoInitialized: false,
        errorReason: err?.message || 'bootstrap_write_deferred',
      };
    }
  }

  if (bootstrapped) {
    return {
      isAdmin: true,
      isOwner: true,
      role: 'owner',
      uidDocExists: false,
      emailVerified: true,
      isBootstrappedEmail: true,
      autoInitialized: false,
      errorReason: 'missing_admin_doc',
    };
  }

  return {
    isAdmin: false,
    isOwner: false,
    role: null,
    uidDocExists: false,
    emailVerified: true,
    isBootstrappedEmail: false,
    autoInitialized: false,
    errorReason: 'missing_admin_doc',
  };
}

export async function initializeOwnerAdminDocument(
  fbUser: User,
  portalToken?: string | null
): Promise<AdminVerificationDetails & { serverVerified: boolean; serverError?: string }> {
  let serverVerified = false;
  let serverError: string | undefined;

  if (portalToken) {
    try {
      const idToken = await fbUser.getIdToken(true);
      const resp = await fetch('/api/admin/verify-owner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portalToken}`,
        },
        body: JSON.stringify({ idToken }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.verified) {
        serverVerified = true;
      } else {
        serverError = data?.error || 'Server owner verification declined.';
      }
    } catch (err: any) {
      serverError = err?.message || 'Unable to contact server owner verification endpoint.';
    }
  }

  if (isBootstrappedOwnerEmail(fbUser.email) && fbUser.emailVerified) {
    try {
      await setDoc(
        doc(db, 'AdminUsers', fbUser.uid),
        {
          uid: fbUser.uid,
          email: (fbUser.email || '').trim().slice(0, 200),
          role: 'owner',
          addedBy: 'owner-recovery',
          grantedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err: any) {
      serverError = serverError || err?.message || 'Firestore rules require AdminUsers/{uid} initialization.';
    }
  }

  const details = await verifyAdminAccessDetails(fbUser, { autoBootstrap: false });
  return {
    ...details,
    serverVerified,
    serverError,
  };
}

export async function checkIsVerifiedAdmin(fbUser: User | null): Promise<boolean> {
  const details = await verifyAdminAccessDetails(fbUser, { autoBootstrap: true });
  return details.isAdmin;
}

// ==========================================
// AUTHENTICATION FLOWS
// ==========================================
export async function signInWithGoogleAccount(): Promise<{
  user: User;
  profile: AgasoUserProfile;
  isNewProfile: boolean;
}> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const existing = await fetchUserProfile(cred.user.uid);
    if (existing) {
      const now = new Date().toISOString();
      const freshDisplayName = (cred.user.displayName || existing.displayName || 'PLAYBOX Member')
        .trim()
        .slice(0, 100);
      const freshPhoto =
        !existing.photoStoragePath && cred.user.photoURL
          ? sanitizeSafeUrl(cred.user.photoURL)
          : existing.photoURL;
      const patch: Record<string, any> = {
        lastSeen: now,
        updatedAt: now,
        authProvider: 'google',
        displayName: freshDisplayName,
      };
      if (freshPhoto) {
        patch.photoURL = freshPhoto;
      }
      updateDoc(doc(db, 'Users', cred.user.uid), patch).catch(() => {});
      return {
        user: cred.user,
        profile: {
          ...existing,
          displayName: freshDisplayName,
          photoURL: freshPhoto || existing.photoURL,
          lastSeen: now,
          authProvider: 'google',
        },
        isNewProfile: false,
      };
    }
    const created = await ensureUserProfileDocument(cred.user, { skipExistenceCheck: true });
    return { user: cred.user, profile: created, isNewProfile: true };
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function registerWithEmailAccount(input: {
  fullName: string;
  username: string;
  email: string;
  password: string;
  photoFile?: File | null;
}): Promise<{ user: User; profile: AgasoUserProfile; storageWarning?: string }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    let photoURL = '';
    let photoStoragePath = '';
    let storageWarning: string | undefined;

    if (input.photoFile) {
      try {
        const uploaded = await uploadUserProfilePicture(cred.user.uid, input.photoFile);
        photoURL = uploaded.photoURL;
        photoStoragePath = uploaded.photoStoragePath;
      } catch (storageErr: any) {
        storageWarning = storageErr?.message || 'Profile picture could not be uploaded right now.';
      }
    }

    await updateProfile(cred.user, {
      displayName: input.fullName.trim().slice(0, 100),
      photoURL: photoURL || undefined,
    }).catch(() => {});

    const profile = await ensureUserProfileDocument(cred.user, {
      displayName: input.fullName,
      username: input.username,
      photoURL,
      photoStoragePath,
    });

    await sendEmailVerification(cred.user).catch(() => {});

    return { user: cred.user, profile, storageWarning };
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function signInWithEmailAccount(email: string, password: string): Promise<User> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const existing = await fetchUserProfile(cred.user.uid);
    if (existing) {
      const now = new Date().toISOString();
      updateDoc(doc(db, 'Users', cred.user.uid), {
        lastSeen: now,
        updatedAt: now,
        authProvider: detectAuthProvider(cred.user),
      }).catch(() => {});
    } else {
      await ensureUserProfileDocument(cred.user, { skipExistenceCheck: true });
    }
    return cred.user;
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function sendVerificationEmailToCurrentUser(): Promise<void> {
  if (!auth.currentUser) throw new Error('No signed-in user.');
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function linkGoogleToCurrentUser(): Promise<void> {
  if (!auth.currentUser) throw new Error('No signed-in user.');
  try {
    await linkWithPopup(auth.currentUser, googleProvider);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function linkEmailPasswordToCurrentUser(email: string, password: string): Promise<void> {
  if (!auth.currentUser) throw new Error('No signed-in user.');
  try {
    const credential = EmailAuthProvider.credential(email.trim(), password);
    await linkWithCredential(auth.currentUser, credential);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(auth);
}

async function deleteSubcollectionAll(uid: string, subcol: 'Watchlist' | 'Favorites' | 'ViewingHistory' | 'Notifications') {
  const BATCH_SIZE = 400;
  while (true) {
    const snap = await getDocs(query(collection(db, 'Users', uid, subcol), limit(BATCH_SIZE)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    if (snap.docs.length < BATCH_SIZE) break;
  }
}

export async function deleteCurrentUserAccountAndData(
  photoStoragePath?: string,
  currentPassword?: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('No signed-in user.');

  const uid = fbUser.uid;
  const provider = detectAuthProvider(fbUser);

  // Re-authenticate proactively if session is older than 4 minutes or password provided
  const lastSignInMs = fbUser.metadata?.lastSignInTime ? Date.parse(fbUser.metadata.lastSignInTime) : 0;
  const needsFreshAuth = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;

  try {
    if (currentPassword && fbUser.email) {
      const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
    } else if (needsFreshAuth) {
      if (provider === 'google') {
        await reauthenticateWithPopup(fbUser, googleProvider);
      } else {
        throw new Error('Please enter your current password to confirm account deletion.');
      }
    }
  } catch (err: any) {
    if (err?.code) throw new Error(formatAuthError(err));
    throw err;
  }

  // Delete all user subcollections and owned sessions BEFORE deleting Firebase Auth user
  await Promise.all([
    deleteSubcollectionAll(uid, 'Watchlist').catch(() => {}),
    deleteSubcollectionAll(uid, 'Favorites').catch(() => {}),
    deleteSubcollectionAll(uid, 'ViewingHistory').catch(() => {}),
    deleteSubcollectionAll(uid, 'Notifications').catch(() => {}),
  ]);

  try {
    while (true) {
      const sessSnap = await getDocs(
        query(collection(db, 'UserSessions'), where('uid', '==', uid), limit(300))
      );
      if (sessSnap.empty) break;
      const batch = writeBatch(db);
      sessSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (sessSnap.docs.length < 300) break;
    }
  } catch {
    // Non-blocking cleanup
  }

  if (photoStoragePath && photoStoragePath.startsWith(`profile_pictures/${uid}/`)) {
    await deleteObject(ref(storage, photoStoragePath)).catch(() => {});
  }

  await deleteDoc(doc(db, 'Users', uid)).catch(() => {});

  try {
    await deleteUser(fbUser);
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

// ==========================================
// SUBCOLLECTIONS: WATCHLIST / FAVORITES / HISTORY
// ==========================================
export interface PaginatedResult<T> {
  items: T[];
  lastDoc: any | null;
  hasMore: boolean;
}

export async function listUserWatchlistPage(
  uid: string,
  pageSize: number = 30,
  cursor?: any
): Promise<PaginatedResult<SavedPreferenceItem>> {
  const safeSize = Math.max(1, Math.min(pageSize, 100));
  try {
    const q = query(
      collection(db, 'Users', uid, 'Watchlist'),
      orderBy('createdAt', 'desc'),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as SavedPreferenceItem),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === safeSize,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `Users/${uid}/Watchlist`);
    return { items: [], lastDoc: null, hasMore: false };
  }
}

export async function listUserWatchlist(uid: string, pageSize: number = 30): Promise<SavedPreferenceItem[]> {
  const res = await listUserWatchlistPage(uid, pageSize);
  return res.items;
}

export async function saveUserWatchlistItem(
  uid: string,
  item: Omit<SavedPreferenceItem, 'uid' | 'createdAt' | 'itemId'> & { itemId: string }
): Promise<void> {
  const itemId = sanitizeDocId(item.itemId);
  const payload: SavedPreferenceItem = {
    itemId,
    uid,
    itemType: item.itemType,
    title: String(item.title || '').slice(0, 200) || 'Saved Item',
    subtitle: String(item.subtitle || '').slice(0, 200),
    imageUrl: sanitizeSafeUrl(item.imageUrl),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'Users', uid, 'Watchlist', itemId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `Users/${uid}/Watchlist/${itemId}`);
  }
}

export async function removeUserWatchlistItem(uid: string, rawItemId: string): Promise<void> {
  const itemId = sanitizeDocId(rawItemId);
  try {
    await deleteDoc(doc(db, 'Users', uid, 'Watchlist', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Users/${uid}/Watchlist/${itemId}`);
  }
}

export async function listUserFavoritesPage(
  uid: string,
  pageSize: number = 30,
  cursor?: any
): Promise<PaginatedResult<SavedPreferenceItem>> {
  const safeSize = Math.max(1, Math.min(pageSize, 100));
  try {
    const q = query(
      collection(db, 'Users', uid, 'Favorites'),
      orderBy('createdAt', 'desc'),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as SavedPreferenceItem),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === safeSize,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `Users/${uid}/Favorites`);
    return { items: [], lastDoc: null, hasMore: false };
  }
}

export async function listUserFavorites(uid: string, pageSize: number = 30): Promise<SavedPreferenceItem[]> {
  const res = await listUserFavoritesPage(uid, pageSize);
  return res.items;
}

export async function saveUserFavoriteItem(
  uid: string,
  item: Omit<SavedPreferenceItem, 'uid' | 'createdAt' | 'itemId'> & { itemId: string }
): Promise<void> {
  const itemId = sanitizeDocId(item.itemId);
  const payload: SavedPreferenceItem = {
    itemId,
    uid,
    itemType: item.itemType,
    title: String(item.title || '').slice(0, 200) || 'Favorite Item',
    subtitle: String(item.subtitle || '').slice(0, 200),
    imageUrl: sanitizeSafeUrl(item.imageUrl),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'Users', uid, 'Favorites', itemId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `Users/${uid}/Favorites/${itemId}`);
  }
}

export async function removeUserFavoriteItem(uid: string, rawItemId: string): Promise<void> {
  const itemId = sanitizeDocId(rawItemId);
  try {
    await deleteDoc(doc(db, 'Users', uid, 'Favorites', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Users/${uid}/Favorites/${itemId}`);
  }
}

export async function listUserViewingHistoryPage(
  uid: string,
  pageSize: number = 20,
  cursor?: any
): Promise<PaginatedResult<CloudHistoryEntry>> {
  const safeSize = Math.max(1, Math.min(pageSize, 100));
  try {
    const q = query(
      collection(db, 'Users', uid, 'ViewingHistory'),
      orderBy('lastWatched', 'desc'),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => d.data() as CloudHistoryEntry),
      lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === safeSize,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `Users/${uid}/ViewingHistory`);
    return { items: [], lastDoc: null, hasMore: false };
  }
}

export async function listUserViewingHistory(uid: string, pageSize: number = 20): Promise<CloudHistoryEntry[]> {
  const res = await listUserViewingHistoryPage(uid, pageSize);
  return res.items;
}

export async function saveUserViewingHistoryEntry(
  uid: string,
  entry: Omit<CloudHistoryEntry, 'uid' | 'contentId'> & { contentId: string }
): Promise<void> {
  const contentId = sanitizeDocId(entry.contentId);
  const pct = Math.max(0, Math.min(100, Number(entry.progressPercent) || 0));
  const payload: CloudHistoryEntry = {
    contentId,
    uid,
    type: entry.type,
    title: String(entry.title || 'Watching').slice(0, 200),
    posterUrl: sanitizeSafeUrl(entry.posterUrl),
    videoUrl: sanitizeSafeUrl(entry.videoUrl),
    seriesId: entry.seriesId ? sanitizeDocId(entry.seriesId) : undefined,
    seasonNumber: typeof entry.seasonNumber === 'number' ? entry.seasonNumber : undefined,
    episodeNumber: typeof entry.episodeNumber === 'number' ? entry.episodeNumber : undefined,
    currentTime: typeof entry.currentTime === 'number' ? entry.currentTime : 0,
    duration: typeof entry.duration === 'number' ? entry.duration : 0,
    progressPercent: pct,
    lastWatched: entry.lastWatched || new Date().toISOString(),
  };
  // Strip undefined keys for strict Firestore validation
  Object.keys(payload).forEach((k) => {
    if ((payload as any)[k] === undefined) delete (payload as any)[k];
  });
  try {
    await setDoc(doc(db, 'Users', uid, 'ViewingHistory', contentId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `Users/${uid}/ViewingHistory/${contentId}`);
  }
}

export async function clearUserViewingHistory(uid: string): Promise<void> {
  const BATCH_SIZE = 450;
  try {
    while (true) {
      const snap = await getDocs(query(collection(db, 'Users', uid, 'ViewingHistory'), limit(BATCH_SIZE)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.docs.length < BATCH_SIZE) break;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `Users/${uid}/ViewingHistory`);
    throw err;
  }
}

export async function submitUserFeedbackDoc(uid: string, subject: string, message: string): Promise<void> {
  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    id,
    uid,
    subject: subject.trim().slice(0, 160),
    message: message.trim().slice(0, 2000),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'UserFeedback', id), payload);
}

export async function submitContentReportDoc(uid: string, contentId: string, reason: string): Promise<void> {
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    id,
    uid,
    contentId: String(contentId).slice(0, 128),
    reason: reason.trim().slice(0, 1000),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'ContentReports', id), payload);
}

export async function fetchUserFeedbackOwn(uid: string, pageSize: number = 25) {
  const safeSize = Math.max(1, Math.min(pageSize, 50));
  try {
    const snap = await getDocs(
      query(
        collection(db, 'UserFeedback'),
        where('uid', '==', uid),
        orderBy('createdAt', 'desc'),
        orderBy(documentId()),
        limit(safeSize)
      )
    );
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'UserFeedback');
    return [];
  }
}
