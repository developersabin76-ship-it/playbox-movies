import React, { useState, useRef } from 'react';
import {
  User as UserIcon,
  Camera,
  Trash2,
  MailCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sliders,
  RotateCcw,
  LogOut,
  Shield,
  Bookmark,
  Heart,
  Clock,
  Link2,
  MessageSquare,
  Send,
  KeyRound,
  Crown,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PlayBoxLogo } from './PlayBoxLogo';
import { PromoAuthBanner } from './PromoAuthBanner';
import { RecordingsLibrarySection } from './RecordingsLibrarySection';
import { MembershipConfig } from '../types';
import { DEFAULT_MEMBERSHIP_CONFIG, getEffectiveLaunchModeStatus } from '../services/membershipService';
import {
  uploadUserProfilePicture,
  removeUserProfilePicture,
  validateProfileImageFile,
  sendVerificationEmailToCurrentUser,
  sendPasswordReset,
  linkGoogleToCurrentUser,
  linkEmailPasswordToCurrentUser,
  resetUserInterests,
  submitUserFeedbackDoc,
} from '../services/firebaseUserService';
import { UI_LANGUAGES, CONTENT_LANGUAGES } from '../data/personalizationOptions';

interface FirebaseAccountPageProps {
  onOpenAdmin?: () => void;
  onOpenMembership?: () => void;
  membershipConfig?: MembershipConfig;
}

export const FirebaseAccountPage: React.FC<FirebaseAccountPageProps> = ({
  onOpenAdmin,
  onOpenMembership,
  membershipConfig = DEFAULT_MEMBERSHIP_CONFIG,
}) => {
  const {
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    watchlist,
    favorites,
    viewingHistory,
    hasMoreWatchlist,
    hasMoreFavorites,
    hasMoreHistory,
    loadMoreWatchlist,
    loadMoreFavorites,
    loadMoreHistory,
    openAuthModal,
    openOnboarding,
    refreshUserState,
    signOut,
    saveProfilePatch,
    toggleWatchlist,
    toggleFavorite,
    clearViewingHistory,
    deleteAccount,
  } = useAuth();

  const [section, setSection] = useState<
    'profile' | 'interests' | 'saved' | 'recordings' | 'security' | 'feedback'
  >('profile');

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [preferredLanguage, setPreferredLanguage] = useState(profile?.preferredLanguage || 'English');
  const [contentLanguage, setContentLanguage] = useState(profile?.contentLanguage || 'Kinyarwanda');

  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [linkEmail, setLinkEmail] = useState(firebaseUser?.email || '');
  const [linkPassword, setLinkPassword] = useState('');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteAcknowledge, setDeleteAcknowledge] = useState(false);

  React.useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setUsername(profile.username || '');
      setPreferredLanguage(profile.preferredLanguage || 'English');
      setContentLanguage(profile.contentLanguage || 'Kinyarwanda');
    }
    if (firebaseUser?.email && !linkEmail) setLinkEmail(firebaseUser.email);
  }, [profile, firebaseUser, linkEmail]);

  if (!authReady) {
    return (
      <div className="min-h-[420px] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
        <PromoAuthBanner variant="profile" dismissible={false} />
        <div className="p-8 rounded-3xl ag-glass-blue border border-blue-500/40 space-y-5 text-center">
          <div className="flex justify-center">
            <PlayBoxLogo size="lg" layout="stacked" idSuffix="account" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-white">Your PLAYBOX Account</h1>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              Sign in with Google or email to sync your watchlist, favorite football teams, viewing history, and personalized recommendations across devices.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => openAuthModal('login')}
              className="min-h-[44px] px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-bold shadow-[0_0_24px_rgba(99,102,241,0.45)] cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="min-h-[44px] px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-sm font-bold cursor-pointer"
            >
              Create Account
            </button>
            {onOpenMembership && (
              <button
                onClick={onOpenMembership}
                className="min-h-[44px] px-5 py-3 rounded-2xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/40 text-purple-200 text-sm font-bold cursor-pointer"
              >
                View Membership Plans
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const providers = firebaseUser.providerData.map((p) => p.providerId);
  const hasGoogle = providers.includes('google.com');
  const hasPassword = providers.includes('password');
  const { isLaunchMode } = getEffectiveLaunchModeStatus(membershipConfig);
  const activePlanLabel =
    profile.membershipType === 'PLUS' ? membershipConfig.plusPlanName : membershipConfig.freePlanName;

  const handleDeleteOwnAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteAcknowledge) {
      setStatusMsg({ type: 'err', text: 'Please confirm that you want to permanently delete your account.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      await deleteAccount(deletePassword.trim() || undefined);
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not delete account right now.' });
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      await saveProfilePatch({
        displayName: displayName.trim() || profile.displayName,
        username: username.trim(),
        preferredLanguage,
        contentLanguage,
      });
      setStatusMsg({ type: 'ok', text: 'Profile settings saved to Firestore.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Failed to save profile.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateProfileImageFile(file);
    if (err) {
      setStatusMsg({ type: 'err', text: err });
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPendingFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setStatusMsg(null);
  };

  const handleUploadPendingPhoto = async () => {
    if (!pendingFile) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await uploadUserProfilePicture(
        firebaseUser.uid,
        pendingFile,
        profile.photoStoragePath
      );
      await saveProfilePatch({
        photoURL: res.photoURL,
        photoStoragePath: res.photoStoragePath,
      });
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview('');
      setPendingFile(null);
      setStatusMsg({ type: 'ok', text: 'Profile picture uploaded to Firebase Storage!' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Upload failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await removeUserProfilePicture(
        firebaseUser.uid,
        profile.photoStoragePath,
        firebaseUser.photoURL || ''
      );
      await refreshUserState(firebaseUser);
      setStatusMsg({
        type: 'ok',
        text: firebaseUser.photoURL
          ? 'Custom photo removed. Restored your Google profile photo.'
          : 'Profile picture removed.',
      });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not remove photo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetInterests = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await resetUserInterests(firebaseUser.uid);
      await refreshUserState(firebaseUser);
      setStatusMsg({ type: 'ok', text: 'Your entertainment interests have been reset.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not reset interests.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await sendVerificationEmailToCurrentUser();
      setStatusMsg({ type: 'ok', text: 'Verification email sent! Check your inbox.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not send verification email.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGoogle = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await linkGoogleToCurrentUser();
      await refreshUserState(firebaseUser);
      setStatusMsg({ type: 'ok', text: 'Google account linked!' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not link Google account.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (linkPassword.length < 6) {
      setStatusMsg({ type: 'err', text: 'Password must be at least 6 characters.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      await linkEmailPasswordToCurrentUser(linkEmail, linkPassword);
      setLinkPassword('');
      await refreshUserState(firebaseUser);
      setStatusMsg({ type: 'ok', text: 'Email & password sign-in linked to your account!' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not link email/password.' });
    } finally {
      setBusy(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbSubject.trim() || !fbMessage.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await submitUserFeedbackDoc(firebaseUser.uid, fbSubject, fbMessage);
      setFbSubject('');
      setFbMessage('');
      setStatusMsg({ type: 'ok', text: 'Thank you! Your feedback has been saved for the team.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Could not submit feedback.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Header Card */}
      <div className="p-4 sm:p-6 rounded-3xl ag-glass-blue border border-blue-500/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-slate-950 border-2 border-sky-400/60 overflow-hidden flex items-center justify-center shrink-0">
            {photoPreview || profile.photoURL ? (
              <img
                src={photoPreview || profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-8 h-8 text-sky-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-2xl font-black text-white break-words">{profile.displayName}</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 text-[10px] font-bold uppercase inline-flex items-center gap-1">
                <Crown className="w-3 h-3" /> {activePlanLabel}
              </span>
              {isLaunchMode && (
                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/40 text-purple-200 text-[10px] font-bold uppercase">
                  Launch Mode
                </span>
              )}
              {isAdmin && (
                <span className="px-2.5 py-0.5 rounded-full bg-violet-600/40 border border-violet-400/60 text-violet-100 text-[10px] font-bold uppercase">
                  Verified Admin
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-0.5 break-all">
              @{profile.username || 'member'} · {profile.email}
            </p>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {firebaseUser.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                  <MailCheck className="w-3.5 h-3.5" /> Email verified
                </span>
              ) : (
                <button
                  onClick={handleResendVerification}
                  className="min-h-[36px] inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5" /> Email not verified — Resend link
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {onOpenMembership && (
            <button
              onClick={onOpenMembership}
              className="flex-1 sm:flex-none min-h-[44px] justify-center px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" /> Membership Plans
            </button>
          )}
          {isAdmin && onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              className="flex-1 sm:flex-none min-h-[44px] justify-center px-4 py-2 rounded-xl bg-violet-600/35 hover:bg-violet-600/55 border border-violet-400/60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" /> Admin Dashboard
            </button>
          )}
          <button
            onClick={signOut}
            className="flex-1 sm:flex-none min-h-[44px] justify-center px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Status banner */}
      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/45 text-rose-200'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'profile' as const, label: 'Profile & Photo', icon: UserIcon },
          { id: 'interests' as const, label: 'Personalization', icon: Sliders },
          {
            id: 'saved' as const,
            label: `Saved (${watchlist.length + favorites.length})`,
            icon: Bookmark,
          },
          { id: 'recordings' as const, label: 'Recordings', icon: Video },
          { id: 'security' as const, label: 'Sign-in & Security', icon: KeyRound },
          { id: 'feedback' as const, label: 'Feedback', icon: MessageSquare },
        ].map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap flex items-center gap-1.5 border cursor-pointer transition-all shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white border-sky-400/70'
                  : 'bg-slate-950/75 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* SECTION: PROFILE & PHOTO */}
      {section === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-5 rounded-3xl ag-glass-purple space-y-4">
            <h2 className="text-sm font-black text-white">Profile Picture</h2>
            <p className="text-xs text-slate-300">
              Preview before uploading. Files are stored securely in Firebase Storage (max 5 MB, JPG/PNG/WebP/GIF).
            </p>
            <div className="w-36 h-36 mx-auto rounded-3xl bg-slate-950 border-2 border-violet-400/50 overflow-hidden flex items-center justify-center">
              {photoPreview || profile.photoURL ? (
                <img
                  src={photoPreview || profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-10 h-10 text-slate-500" />
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePickPhoto}
              className="hidden"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" /> Choose Image
              </button>
              {pendingFile && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleUploadPendingPhoto}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Upload &amp; Save
                </button>
              )}
              {(profile.photoStoragePath || profile.photoURL) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRemovePhoto}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Remove
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="lg:col-span-7 p-4 sm:p-5 rounded-3xl ag-glass-blue space-y-4">
            <h2 className="text-sm font-black text-white">Account Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none focus:border-sky-400"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none focus:border-sky-400"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Interface Language</label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none"
                >
                  {UI_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Content Language</label>
                <select
                  value={contentLanguage}
                  onChange={(e) => setContentLanguage(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none"
                >
                  {CONTENT_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] justify-center px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </form>
        </div>
      )}

      {/* SECTION: PERSONALIZATION */}
      {section === 'interests' && (
        <div className="p-5 rounded-3xl ag-glass-blue space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white">Your Entertainment Interests</h2>
              <p className="text-xs text-slate-400">
                Used strictly to rank movies, series, matches, TV channels &amp; radio on your homepage.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={openOnboarding}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" /> Edit Interests
              </button>
              <button
                onClick={handleResetInterests}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/15 text-slate-300 hover:text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Movie Genres', items: profile.movieGenres || [] },
              { label: 'Series Genres', items: profile.seriesGenres || [] },
              { label: 'Football Competitions', items: profile.favoriteLeagues || [] },
              { label: 'Favourite Teams', items: profile.favoriteTeams || [] },
              { label: 'TV Channels', items: profile.favoriteTVChannels || [] },
              { label: 'Radio Stations', items: profile.favoriteRadioStations || [] },
              { label: 'News Topics', items: profile.newsInterests || [] },
            ].map((group) => (
              <div key={group.label} className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  {group.label}
                </p>
                {group.items.length === 0 ? (
                  <p className="text-xs text-slate-500">None selected yet</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <span
                        key={item}
                        className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-200 font-semibold"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: SAVED & HISTORY */}
      {section === 'saved' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="p-5 rounded-3xl ag-glass-blue space-y-3">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-sky-400" /> Watchlist ({watchlist.length})
            </h2>
            {watchlist.length === 0 ? (
              <p className="text-xs text-slate-400">No watchlist items saved yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {watchlist.map((w) => (
                  <div
                    key={w.itemId}
                    className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{w.title}</p>
                      <p className="text-[10px] text-slate-400 uppercase">{w.itemType}</p>
                    </div>
                    <button
                      onClick={() => toggleWatchlist(w)}
                      className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                      aria-label="Remove from watchlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {hasMoreWatchlist && (
                  <button
                    onClick={loadMoreWatchlist}
                    className="w-full min-h-[42px] py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-sky-300 cursor-pointer"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 rounded-3xl ag-glass-purple space-y-3">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-fuchsia-400" /> Favorites ({favorites.length})
            </h2>
            {favorites.length === 0 ? (
              <p className="text-xs text-slate-400">No favorites saved yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {favorites.map((f) => (
                  <div
                    key={f.itemId}
                    className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{f.title}</p>
                      <p className="text-[10px] text-slate-400 uppercase">{f.itemType}</p>
                    </div>
                    <button
                      onClick={() => toggleFavorite(f)}
                      className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                      aria-label="Remove from favorites"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {hasMoreFavorites && (
                  <button
                    onClick={loadMoreFavorites}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-fuchsia-300 cursor-pointer"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="p-5 rounded-3xl ag-glass-emerald space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-300" /> History ({viewingHistory.length})
              </h2>
              {viewingHistory.length > 0 && (
                <button
                  onClick={clearViewingHistory}
                  className="text-[11px] font-bold text-rose-300 hover:text-white cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>
            {viewingHistory.length === 0 ? (
              <p className="text-xs text-slate-400">No viewing history synced yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {viewingHistory.map((h) => (
                  <div
                    key={h.contentId}
                    className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-1"
                  >
                    <p className="text-xs font-bold text-white truncate">{h.title}</p>
                    <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${Math.min(100, h.progressPercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
                {hasMoreHistory && (
                  <button
                    onClick={loadMoreHistory}
                    className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-emerald-300 cursor-pointer"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: PERSONAL RECORDINGS LIBRARY */}
      {section === 'recordings' && (
        <RecordingsLibrarySection uid={firebaseUser?.uid} />
      )}

      {/* SECTION: SIGN-IN & SECURITY */}
      {section === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-3xl ag-glass-blue space-y-4">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-sky-400" /> Connected Sign-In Methods
            </h2>
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/10 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-white">Google Sign-In</p>
                  <p className="text-[11px] text-slate-400">
                    {hasGoogle ? 'Connected' : 'Not linked'}
                  </p>
                </div>
                {!hasGoogle && (
                  <button
                    onClick={handleLinkGoogle}
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-bold cursor-pointer"
                  >
                    Link Google
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-white">Email &amp; Password</p>
                    <p className="text-[11px] text-slate-400">
                      {hasPassword ? 'Connected' : 'Not linked yet'}
                    </p>
                  </div>
                  {hasPassword && (
                    <button
                      onClick={() =>
                        sendPasswordReset(firebaseUser.email || '').then(() =>
                          setStatusMsg({ type: 'ok', text: 'Password reset link sent!' })
                        )
                      }
                      className="text-xs font-bold text-sky-400 hover:text-white cursor-pointer"
                    >
                      Send Reset Email
                    </button>
                  )}
                </div>

                {!hasPassword && (
                  <form onSubmit={handleLinkPassword} className="space-y-2 pt-2 border-t border-white/10">
                    <input
                      type="email"
                      value={linkEmail}
                      onChange={(e) => setLinkEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white outline-none"
                    />
                    <input
                      type="password"
                      value={linkPassword}
                      onChange={(e) => setLinkPassword(e.target.value)}
                      placeholder="Create a password (min 6 chars)"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Link Email &amp; Password
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="p-5 rounded-3xl ag-glass-purple space-y-3">
              <h2 className="text-sm font-black text-white">Privacy Notice &amp; Data Usage</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Passwords and login tokens are handled exclusively by Firebase Authentication and are never stored in Cloud Firestore.
                PLAYBOX stores your profile details, saved watchlist, favorites, viewing progress, and active session statistics (sections visited and active time while the tab is open) to personalize recommendations and measure platform health. Guest browsing counters are aggregated without personal identifiers.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={async () => {
                    await firebaseUser.reload();
                    await refreshUserState(firebaseUser);
                    setStatusMsg({ type: 'ok', text: 'Account status refreshed.' });
                  }}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  Refresh Status
                </button>
                {!firebaseUser.emailVerified && (
                  <button
                    onClick={handleResendVerification}
                    className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Send Verification Email
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 rounded-3xl bg-rose-950/20 border border-rose-500/35 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-rose-200">Delete Account &amp; Data</h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Permanently erase your PLAYBOX profile, watchlist, favorites, viewing history, session logs, and Firebase Auth account.
                  </p>
                </div>
                {!deleteDialogOpen && (
                  <button
                    type="button"
                    onClick={() => setDeleteDialogOpen(true)}
                    className="shrink-0 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    Delete Account
                  </button>
                )}
              </div>

              {deleteDialogOpen && (
                <form onSubmit={handleDeleteOwnAccount} className="pt-3 border-t border-rose-500/25 space-y-3">
                  {hasPassword && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-rose-200">
                        Confirm Password (if signed in earlier)
                      </label>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-rose-500/40 text-xs text-white outline-none"
                      />
                    </div>
                  )}
                  <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteAcknowledge}
                      onChange={(e) => setDeleteAcknowledge(e.target.checked)}
                      className="mt-0.5 accent-rose-500"
                    />
                    <span>I understand this permanently deletes my PLAYBOX account and cannot be undone.</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busy || !deleteAcknowledge}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Confirm Permanent Deletion</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteDialogOpen(false);
                        setDeleteAcknowledge(false);
                        setDeletePassword('');
                      }}
                      className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: FEEDBACK */}
      {section === 'feedback' && (
        <form onSubmit={handleFeedbackSubmit} className="max-w-xl p-5 rounded-3xl ag-glass-blue space-y-4">
          <h2 className="text-sm font-black text-white">Send Feedback or Request Content</h2>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Subject</label>
            <input
              type="text"
              required
              value={fbSubject}
              onChange={(e) => setFbSubject(e.target.value)}
              placeholder="e.g., Request movie or report an issue"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Message</label>
            <textarea
              required
              rows={4}
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              placeholder="Tell us how we can improve PLAYBOX..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 text-base sm:text-sm text-white outline-none resize-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full sm:w-auto min-h-[44px] justify-center px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 text-xs font-black inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Submit Feedback
          </button>
        </form>
      )}
    </div>
  );
};
