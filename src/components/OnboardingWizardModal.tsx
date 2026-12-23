import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Check,
  Sparkles,
  Camera,
  Loader2,
  Search,
  Tv,
  Radio as RadioIcon,
  Newspaper,
  Film,
  Layers,
  Trophy,
  User as UserIcon,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  UI_LANGUAGES,
  CONTENT_LANGUAGES,
  MOVIE_GENRES,
  SERIES_GENRES,
  FOOTBALL_COMPETITIONS,
  POPULAR_FOOTBALL_TEAMS,
  NEWS_INTERESTS,
} from '../data/personalizationOptions';
import {
  uploadUserProfilePicture,
  removeUserProfilePicture,
  validateProfileImageFile,
} from '../services/firebaseUserService';
import { fetchDefaultRadioStations, RadioBrowserStation } from '../services/radioBrowserService';
import { TVChannelItem } from '../types';

interface OnboardingWizardModalProps {
  channels: TVChannelItem[];
}

const TOTAL_STEPS = 7;

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({ channels }) => {
  const {
    isOnboardingOpen,
    closeOnboarding,
    firebaseUser,
    profile,
    saveProfilePatch,
    refreshUserState,
  } = useAuth();

  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [contentLanguage, setContentLanguage] = useState('Kinyarwanda');
  const [photoURL, setPhotoURL] = useState('');
  const [photoStoragePath, setPhotoStoragePath] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Steps 2–6
  const [movieGenres, setMovieGenres] = useState<string[]>([]);
  const [seriesGenres, setSeriesGenres] = useState<string[]>([]);
  const [selectedLeagueIds, setSelectedLeagueIds] = useState<string[]>([]);
  const [selectedLeagueNames, setSelectedLeagueNames] = useState<string[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [selectedTeamNames, setSelectedTeamNames] = useState<string[]>([]);
  const [teamQuery, setTeamQuery] = useState('');
  const [favoriteTVChannels, setFavoriteTVChannels] = useState<string[]>([]);
  const [favoriteRadioStations, setFavoriteRadioStations] = useState<string[]>([]);
  const [newsInterests, setNewsInterests] = useState<string[]>([]);
  const [radioStations, setRadioStations] = useState<RadioBrowserStation[]>([]);

  useEffect(() => {
    if (!isOnboardingOpen || !profile) return;
    setStep(1);
    setErrorMsg(null);
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setPreferredLanguage(profile.preferredLanguage || 'English');
    setContentLanguage(profile.contentLanguage || 'Kinyarwanda');
    setPhotoURL(profile.photoURL || firebaseUser?.photoURL || '');
    setPhotoStoragePath(profile.photoStoragePath || '');
    setMovieGenres(profile.movieGenres || []);
    setSeriesGenres(profile.seriesGenres || []);
    setSelectedLeagueIds(profile.favoriteLeagueIds || []);
    setSelectedLeagueNames(profile.favoriteLeagues || []);
    setSelectedTeamIds(profile.favoriteTeamIds || []);
    setSelectedTeamNames(profile.favoriteTeams || []);
    setFavoriteTVChannels(profile.favoriteTVChannels || []);
    setFavoriteRadioStations(profile.favoriteRadioStations || []);
    setNewsInterests(profile.newsInterests || []);
  }, [isOnboardingOpen, profile, firebaseUser]);

  useEffect(() => {
    if (!isOnboardingOpen) return;
    const ctrl = new AbortController();
    fetchDefaultRadioStations(ctrl.signal)
      .then((list) => setRadioStations(list))
      .catch(() => {});
    return () => ctrl.abort();
  }, [isOnboardingOpen]);

  if (!isOnboardingOpen || !firebaseUser || !profile) return null;

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const toggleLeague = (id: string, name: string) => {
    if (selectedLeagueIds.includes(id)) {
      setSelectedLeagueIds((prev) => prev.filter((x) => x !== id));
      setSelectedLeagueNames((prev) => prev.filter((x) => x !== name));
    } else {
      setSelectedLeagueIds((prev) => [...prev, id]);
      setSelectedLeagueNames((prev) => [...prev, name]);
    }
  };

  const toggleTeam = (id: string, name: string) => {
    if (selectedTeamIds.includes(id)) {
      setSelectedTeamIds((prev) => prev.filter((x) => x !== id));
      setSelectedTeamNames((prev) => prev.filter((x) => x !== name));
    } else {
      setSelectedTeamIds((prev) => [...prev, id]);
      setSelectedTeamNames((prev) => [...prev, name]);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateProfileImageFile(file);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setIsUploadingPhoto(true);
    try {
      const uploaded = await uploadUserProfilePicture(firebaseUser.uid, file, photoStoragePath);
      setPhotoURL(uploaded.photoURL);
      setPhotoStoragePath(uploaded.photoStoragePath);
      await saveProfilePatch({
        photoURL: uploaded.photoURL,
        photoStoragePath: uploaded.photoStoragePath,
      });
    } catch (uploadErr: any) {
      setErrorMsg(uploadErr?.message || 'Unable to upload photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setErrorMsg(null);
    setIsUploadingPhoto(true);
    try {
      const res = await removeUserProfilePicture(
        firebaseUser.uid,
        photoStoragePath,
        firebaseUser.photoURL || ''
      );
      setPhotoURL(res.photoURL);
      setPhotoStoragePath(res.photoStoragePath);
      await refreshUserState(firebaseUser);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not remove photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleFinish = async (skipped = false) => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      await saveProfilePatch({
        displayName: displayName.trim() || profile.displayName,
        username: username.trim() || profile.username,
        preferredLanguage,
        contentLanguage,
        photoURL,
        photoStoragePath,
        ...(skipped
          ? {}
          : {
              movieGenres,
              seriesGenres,
              favoriteLeagues: selectedLeagueNames,
              favoriteLeagueIds: selectedLeagueIds,
              favoriteTeams: selectedTeamNames,
              favoriteTeamIds: selectedTeamIds,
              favoriteTVChannels,
              favoriteRadioStations,
              newsInterests,
            }),
        onboardingCompleted: true,
      });
      await refreshUserState(firebaseUser);
      closeOnboarding();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save preferences. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredTeams = POPULAR_FOOTBALL_TEAMS.filter(
    (t) =>
      t.name.toLowerCase().includes(teamQuery.trim().toLowerCase()) ||
      t.country.toLowerCase().includes(teamQuery.trim().toLowerCase())
  );

  const stepMeta = [
    { num: 1, title: 'Personal Profile', icon: UserIcon },
    { num: 2, title: 'Movie Interests', icon: Film },
    { num: 3, title: 'Series Interests', icon: Layers },
    { num: 4, title: 'Football Interests', icon: Trophy },
    { num: 5, title: 'TV & Radio', icon: Tv },
    { num: 6, title: 'News Interests', icon: Newspaper },
    { num: 7, title: 'All Set!', icon: Sparkles },
  ];

  const CurrentIcon = stepMeta[step - 1].icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalize PLAYBOX"
      className="fixed inset-0 z-[125] bg-[#020512]/90 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#0b163e]/98 via-[#070e29]/98 to-[#05091d]/98 border border-blue-500/50 shadow-[0_0_60px_rgba(99,102,241,0.32)] overflow-hidden my-auto flex flex-col max-h-[92dvh]">
        {/* Header & Progress Bar */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 sm:pb-4 border-b border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500/30 to-violet-600/40 border border-sky-400/50 flex items-center justify-center shrink-0">
                <CurrentIcon className="w-4 h-4 text-sky-200" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Step {step} of {TOTAL_STEPS}
                </p>
                <h2 className="text-base sm:text-lg font-black text-white leading-tight truncate">
                  {stepMeta[step - 1].title}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleFinish(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/15 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={closeOnboarding}
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close wizard"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {stepMeta.map((s) => (
              <div
                key={s.num}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  s.num <= step
                    ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-violet-500'
                    : 'bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/45 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: PERSONAL INFORMATION */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-slate-950/70 border border-white/10">
                <div className="w-20 h-20 rounded-2xl bg-slate-900 border-2 border-sky-400/50 overflow-hidden flex items-center justify-center shrink-0">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserIcon className="w-8 h-8 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <p className="text-sm font-bold text-white">Your Profile Picture</p>
                  <p className="text-xs text-slate-400">
                    Upload a JPG, PNG, WebP, or GIF up to 5 MB (stored in Firebase Storage).
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      disabled={isUploadingPhoto}
                      onClick={() => fileRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      {photoURL ? 'Change Photo' : 'Upload Photo'}
                    </button>
                    {photoURL && (
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={handleRemovePhoto}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Display Name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 focus:border-sky-400 text-base sm:text-sm text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 focus:border-sky-400 text-base sm:text-sm text-white outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Preferred Language</label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 focus:border-sky-400 text-base sm:text-sm text-white outline-none"
                  >
                    {UI_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Preferred Content Language
                  </label>
                  <select
                    value={contentLanguage}
                    onChange={(e) => setContentLanguage(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-blue-500/25 focus:border-sky-400 text-base sm:text-sm text-white outline-none"
                  >
                    {CONTENT_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: MOVIE INTERESTS */}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Choose the movie genres you love most so we can personalize your recommendations.
              </p>
              <div className="flex flex-wrap gap-2">
                {MOVIE_GENRES.map((g) => {
                  const active = movieGenres.includes(g);
                  return (
                    <button
                      type="button"
                      key={g}
                      onClick={() => toggleItem(movieGenres, g, setMovieGenres)}
                      className={`px-4 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white border-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                          : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-sky-400/50'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: SERIES INTERESTS */}
          {step === 3 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">Pick your favourite TV series genres.</p>
              <div className="flex flex-wrap gap-2">
                {SERIES_GENRES.map((g) => {
                  const active = seriesGenres.includes(g);
                  return (
                    <button
                      type="button"
                      key={g}
                      onClick={() => toggleItem(seriesGenres, g, setSeriesGenres)}
                      className={`px-4 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white border-violet-300 shadow-[0_0_16px_rgba(168,85,247,0.45)]'
                          : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-violet-400/50'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: FOOTBALL INTERESTS */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Preferred Competitions
                </p>
                <div className="flex flex-wrap gap-2">
                  {FOOTBALL_COMPETITIONS.map((c) => {
                    const active = selectedLeagueIds.includes(c.id);
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => toggleLeague(c.id, c.name)}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                            : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-emerald-400/50'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Favourite Teams ({selectedTeamIds.length} selected)
                </p>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={teamQuery}
                    onChange={(e) => setTeamQuery(e.target.value)}
                    placeholder="Search Real Madrid, Arsenal, APR FC, Rayon Sports..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/80 border border-blue-500/25 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pr-1">
                  {filteredTeams.map((t) => {
                    const active = selectedTeamIds.includes(t.id);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => toggleTeam(t.id, t.name)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-blue-600/35 text-white border-sky-400'
                            : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-sky-400/45'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 text-emerald-300" />}
                        <span>{t.name}</span>
                        <span className="text-[10px] text-slate-400">{t.country}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: TV & RADIO */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Tv className="w-3.5 h-3.5" /> Favourite TV Channels
                </p>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                  {channels.slice(0, 20).map((ch) => {
                    const active = favoriteTVChannels.includes(ch.name);
                    return (
                      <button
                        type="button"
                        key={ch.id}
                        onClick={() =>
                          toggleItem(favoriteTVChannels, ch.name, setFavoriteTVChannels)
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-violet-600/40 text-white border-violet-400'
                            : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-violet-400/50'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        {ch.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <RadioIcon className="w-3.5 h-3.5" /> Favourite Radio Stations
                </p>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                  {radioStations.map((st) => {
                    const active = favoriteRadioStations.includes(st.name);
                    return (
                      <button
                        type="button"
                        key={st.stationuuid}
                        onClick={() =>
                          toggleItem(favoriteRadioStations, st.name, setFavoriteRadioStations)
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400'
                            : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-emerald-400/50'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: NEWS INTERESTS */}
          {step === 6 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                Choose the news topics you want prioritized on your dashboard.
              </p>
              <div className="flex flex-wrap gap-2">
                {NEWS_INTERESTS.map((topic) => {
                  const active = newsInterests.includes(topic);
                  return (
                    <button
                      type="button"
                      key={topic}
                      onClick={() => toggleItem(newsInterests, topic, setNewsInterests)}
                      className={`px-4 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white border-sky-300 shadow-[0_0_16px_rgba(99,102,241,0.45)]'
                          : 'bg-slate-950/75 text-slate-300 border-white/10 hover:border-sky-400/50'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 7: COMPLETE */}
          {step === 7 && (
            <div className="py-4 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-emerald-400/30 via-sky-500/30 to-violet-600/35 border border-emerald-400/60 flex items-center justify-center shadow-[0_0_30px_rgba(16,185,129,0.4)]">
                <Sparkles className="w-8 h-8 text-emerald-300" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-2xl font-black text-white">
                  Welcome, {displayName || profile.displayName}!
                </h3>
                <p className="text-xs text-slate-300 max-w-md mx-auto">
                  Your personalized PLAYBOX profile is ready. You can update or reset these
                  interests anytime from your Account Settings.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left pt-2">
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Movies</p>
                  <p className="text-lg font-black text-sky-300">{movieGenres.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Series</p>
                  <p className="text-lg font-black text-violet-300">{seriesGenres.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Teams</p>
                  <p className="text-lg font-black text-emerald-300">{selectedTeamIds.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-white/10">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">TV &amp; Radio</p>
                  <p className="text-lg font-black text-amber-300">
                    {favoriteTVChannels.length + favoriteRadioStations.length}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-white/10 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={step === 1 || isSaving}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-35"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
              className="min-h-[44px] px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_0_20px_rgba(99,102,241,0.4)] cursor-pointer"
            >
              Next Step <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleFinish(false)}
              className="min-h-[44px] px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-violet-600 text-white text-xs font-black flex items-center gap-2 shadow-[0_0_22px_rgba(16,185,129,0.4)] cursor-pointer disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save &amp; Start Watching
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
