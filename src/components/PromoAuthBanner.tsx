import React, { useState } from 'react';
import { X, Sparkles, Loader2, Film, Trophy, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { signInWithGoogleAccount } from '../services/firebaseUserService';
import heroBg from '../assets/images/playbox_entertainment_hero_1798095417838.jpg';
import footballBg from '../assets/images/playbox_football_promo_1798095419270.jpg';

export type PromoBannerVariant = 'home' | 'movies' | 'football' | 'profile';

interface PromoAuthBannerProps {
  variant: PromoBannerVariant;
  dismissible?: boolean;
  className?: string;
}

const BANNER_COPY: Record<
  PromoBannerVariant,
  {
    badge: string;
    headline: string;
    body: string;
    accent: 'blue' | 'emerald' | 'purple';
    image?: string;
  }
> = {
  home: {
    badge: 'PLAYBOX PERSONALIZED ACCESS',
    headline: 'YOUR ENTERTAINMENT. YOUR WORLD. YOUR PLAYBOX.',
    body: 'Join PLAYBOX for a more personalized entertainment experience. Save your favourites, follow your favourite teams and stay updated with the latest discoveries.',
    accent: 'blue',
    image: heroBg,
  },
  movies: {
    badge: 'WATCHLIST & TRAILER UPDATES',
    headline: 'Keep your favourite discoveries close.',
    body: 'Create your free account to save movies, organize your watchlist and receive new trailer updates.',
    accent: 'purple',
  },
  football: {
    badge: 'MATCHDAY PERSONALIZATION',
    headline: 'Your favourite teams. Your favourite competitions. All in one place.',
    body: 'Join PLAYBOX and personalize your football experience.',
    accent: 'emerald',
    image: footballBg,
  },
  profile: {
    badge: 'SYNC YOUR PLAYBOX ACCOUNT',
    headline: 'Make PLAYBOX yours.',
    body: 'Sign in to synchronize your preferences and saved entertainment.',
    accent: 'blue',
  },
};

export const PromoAuthBanner: React.FC<PromoAuthBannerProps> = ({
  variant,
  dismissible = variant !== 'profile',
  className = '',
}) => {
  const { firebaseUser, openAuthModal, refreshUserState, openOnboarding } = useAuth();
  const storageKey = `playbox_promo_dismissed_${variant}_v1`;

  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (!dismissible || typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState(false);

  if (firebaseUser || dismissed) return null;

  const copy = BANNER_COPY[variant];

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      const res = await signInWithGoogleAccount();
      await refreshUserState(res.user);
      if (res.isNewProfile) {
        openOnboarding();
      }
    } catch {
      openAuthModal('login');
    } finally {
      setBusy(false);
    }
  };

  const borderClass =
    copy.accent === 'emerald'
      ? 'border-emerald-500/35'
      : copy.accent === 'purple'
      ? 'border-purple-500/35'
      : 'border-cyan-500/35';

  const badgeClass =
    copy.accent === 'emerald'
      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
      : copy.accent === 'purple'
      ? 'bg-purple-500/15 border-purple-400/40 text-purple-200'
      : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300';

  const IconComp =
    variant === 'football' ? Trophy : variant === 'movies' ? Film : variant === 'profile' ? UserCheck : Sparkles;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[#040712] border ${borderClass} shadow-[0_12px_36px_rgba(0,0,0,0.45)] ${className}`}
    >
      {copy.image && (
        <>
          <img
            src={copy.image}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#02040a] via-[#040816]/90 to-[#040816]/65 pointer-events-none"
          />
        </>
      )}

      {dismissible && (
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss promotion"
          className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 pr-12 lg:pr-14">
        <div className="space-y-2 max-w-2xl">
          <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${badgeClass}`}>
            <IconComp className="w-3.5 h-3.5 shrink-0" />
            <span>{copy.badge}</span>
          </div>

          <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-snug">
            {copy.headline}
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{copy.body}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.94 0 3.51.68 4.6 1.72l3.43-3.43C17.95 1.19 15.23 0 12 0 7.31 0 3.26 2.69 1.25 6.62l4.02 3.12C6.24 6.96 8.87 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.87 3c2.26-2.09 3.55-5.17 3.55-8.82z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.26c-.24-.72-.38-1.49-.38-2.26s.14-1.54.38-2.26L1.25 6.62C.45 8.24 0 10.07 0 12s.45 3.76 1.25 5.38l4.02-3.12z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.87-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.76-1.92-6.73-4.69l-4.02 3.12C3.26 21.31 7.31 24 12 24z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            Sign Up Free
          </button>
        </div>
      </div>
    </div>
  );
};
