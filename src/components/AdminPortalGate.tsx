import React, { useEffect, useState } from 'react';
import { Shield, Lock, Eye, EyeOff, Loader2, AlertCircle, ArrowLeft, KeyRound, CheckCircle2 } from 'lucide-react';
import { PlayBoxLogo } from './PlayBoxLogo';

interface AdminPortalGateProps {
  portalToken: string | null;
  onUnlock: (token: string) => void;
  onExit: () => void;
}

export const AdminPortalGate: React.FC<AdminPortalGateProps> = ({
  portalToken,
  onUnlock,
  onExit,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [usesEnvOverride, setUsesEnvOverride] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      setStatusLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/admin/portal-status', {
          headers: portalToken ? { Authorization: `Bearer ${portalToken}` } : undefined,
        });
        const data = await res.json();
        if (!active) return;
        setConfigured(Boolean(data?.configured));
        setUsesEnvOverride(Boolean(data?.usesEnvOverride));
        if (data?.unlocked && portalToken) {
          onUnlock(portalToken);
        }
      } catch {
        if (active) {
          setError('Unable to reach server verification endpoint.');
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, [portalToken, onUnlock]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your admin portal password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/portal-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token) {
        if (res.status === 412) {
          setConfigured(false);
        }
        setError(data?.error || 'Incorrect admin portal password.');
        return;
      }
      setPassword('');
      onUnlock(data.token);
    } catch {
      setError('Network error while verifying admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/portal-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.token) {
        if (res.status === 409) {
          setConfigured(true);
        }
        setError(data?.error || 'Unable to set admin portal password.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onUnlock(data.token);
    } catch {
      setError('Network error while saving admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-[#070d1d]/95 border border-cyan-500/35 shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <PlayBoxLogo size="sm" idSuffix="admin-gate" />
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>

        {statusLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs text-slate-300">
            <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
            <span>Checking Admin Portal Security...</span>
          </div>
        ) : !configured ? (
          <form onSubmit={handleClaimSetupSubmit} className="space-y-4">
            <div className="space-y-1.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center mx-auto text-cyan-300">
                <KeyRound className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-black text-white">Set Admin Portal Password</h1>
              <p className="text-xs text-slate-300">
                First-time setup: enter your admin portal password once. It is hashed securely on the server and required every time you open Admin.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/45 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-200 block">Admin Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin portal password"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl bg-slate-950 border border-blue-500/30 focus:border-cyan-400 text-sm text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-200 block">Confirm Password</label>
                <div className="relative">
                  <CheckCircle2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm admin portal password"
                    className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-2xl bg-slate-950 border border-blue-500/30 focus:border-cyan-400 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              <span>{submitting ? 'Saving...' : 'Save Password & Enter Admin Portal'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <div className="space-y-1.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-sky-400/45 flex items-center justify-center mx-auto text-sky-300">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-black text-white">Admin Portal Protected</h1>
              <p className="text-xs text-slate-300">
                Enter your PLAYBOX administrator password to unlock the management console.
              </p>
              {usesEnvOverride && (
                <p className="text-[11px] text-cyan-300/90 font-semibold">
                  Verified against configured server secret
                </p>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/45 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-200 block">Admin Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-2xl bg-slate-950 border border-blue-500/30 focus:border-cyan-400 text-sm text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              <span>{submitting ? 'Verifying...' : 'Unlock Admin Portal'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
