import React, { useState, useEffect } from 'react';
import { PlayBoxLogo } from './PlayBoxLogo';
import {
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { signInWithGoogleAccount } from '../services/firebaseUserService';

export const FirebaseAuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    closeAuthModal,
    refreshUserState,
  } = useAuth();

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [isAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const res = await signInWithGoogleAccount();
      await refreshUserState(res.user);
      setSuccessMsg('Signed in! Welcome to PLAYBOX.');
      closeAuthModal();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Sign-In failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PLAYBOX Sign In"
      onClick={closeAuthModal}
      className="fixed inset-0 z-[120] bg-[#020512]/85 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#0b163c]/98 via-[#070e29]/98 to-[#05091d]/98 border border-blue-500/45 shadow-[0_0_55px_rgba(59,130,246,0.3)] overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-white/10">
          <div className="space-y-2.5 min-w-0">
            <PlayBoxLogo size="sm" idSuffix="auth" />
            <div>
              <h2 className="text-xl font-black text-white tracking-tight">
                Sign In to PLAYBOX
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Continue with your Google account in one click — no passwords or long forms.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="w-11 h-11 shrink-0 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close sign-in modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/45 text-rose-200 text-xs flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/45 text-emerald-200 text-xs flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* One-Tap Google Sign-In */}
          <button
            type="button"
            disabled={isLoading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[52px] py-3.5 px-5 rounded-2xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-900 font-extrabold text-sm flex items-center justify-center gap-3 shadow-[0_8px_28px_rgba(255,255,255,0.18)] transition-all cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-900 shrink-0" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>{isLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
          </button>

          <div className="p-3.5 rounded-2xl bg-slate-950/65 border border-white/10 space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Instant Account Creation</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              First time here? Choosing your Google account automatically creates your PLAYBOX profile, syncs your watchlist, and connects your membership access.
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 pt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Secured by Google Sign-In</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
