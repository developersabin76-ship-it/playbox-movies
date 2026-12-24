import React, { useEffect, useState } from 'react';
import {
  Crown,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowRightLeft,
  ShieldCheck,
  Clock,
  Users,
} from 'lucide-react';
import { MembershipConfig, PlusBillingPeriod } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_MEMBERSHIP_CONFIG,
  fetchMembershipConfig,
  saveMembershipConfig,
  getEffectiveLaunchModeStatus,
} from '../services/membershipService';
import { fetchAdminUsersBatch } from '../services/analyticsService';

export const AdminMembershipPanel: React.FC = () => {
  const { firebaseUser, isAdmin } = useAuth();
  const [config, setConfig] = useState<MembershipConfig>(DEFAULT_MEMBERSHIP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [freeBenefitsText, setFreeBenefitsText] = useState('');
  const [freeRestrictionsText, setFreeRestrictionsText] = useState('');
  const [plusBenefitsText, setPlusBenefitsText] = useState('');
  const [plusRestrictionsText, setPlusRestrictionsText] = useState('');

  const [stats, setStats] = useState({ totalUsers: 0, freeUsers: 0, plusUsers: 0 });

  const hydrateForm = (cfg: MembershipConfig) => {
    setConfig(cfg);
    setFreeBenefitsText(cfg.freePlanBenefits.join('\n'));
    setFreeRestrictionsText(cfg.freePlanRestrictions.join('\n'));
    setPlusBenefitsText(cfg.plusPlanBenefits.join('\n'));
    setPlusRestrictionsText(cfg.plusPlanRestrictions.join('\n'));
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, usersRes] = await Promise.all([fetchMembershipConfig(), fetchAdminUsersBatch(200)]);
      hydrateForm(cfg);
      const freeCount = usersRes.items.filter((u) => u.membershipType !== 'PLUS').length;
      const plusCount = usersRes.items.filter((u) => u.membershipType === 'PLUS').length;
      setStats({ totalUsers: usersRes.items.length, freeUsers: freeCount, plusUsers: plusCount });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not load membership configuration.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAll();
    } else {
      setLoading(false);
    }
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="p-6 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-3">
        <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
        <span>
          Sign in with your verified administrator Firebase account (`developersabin76@gmail.com`) to manage live Firestore membership configuration.
        </span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span>Loading live MembershipSettings from Cloud Firestore...</span>
      </div>
    );
  }

  const parseLines = (text: string): string[] =>
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 20);

  const handleExplicitConvertRwf = () => {
    const rate = Math.max(100, Number(config.exchangeRateRwfPerUsd) || 1400);
    const usd = Math.max(0, Number(config.plusPlanPriceUsd) || 0);
    setConfig((prev) => ({
      ...prev,
      plusPlanPriceRwf: Math.round(usd * rate),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const saved = await saveMembershipConfig(
        {
          ...config,
          freePlanBenefits: parseLines(freeBenefitsText),
          freePlanRestrictions: parseLines(freeRestrictionsText),
          plusPlanBenefits: parseLines(plusBenefitsText),
          plusPlanRestrictions: parseLines(plusRestrictionsText),
        },
        firebaseUser?.uid
      );
      hydrateForm(saved);
      setNotice({
        type: 'ok',
        text: 'Membership settings saved live to Firestore. Existing user accounts were preserved without auto-downgrade.',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save membership settings.' });
    } finally {
      setSaving(false);
    }
  };

  const { isLaunchMode } = getEffectiveLaunchModeStatus(config);
  const currentImpliedRate =
    config.plusPlanPriceUsd > 0 ? Math.round(config.plusPlanPriceRwf / config.plusPlanPriceUsd) : 0;

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-6xl">
      {/* Top Status & KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#050915] border border-cyan-500/30 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">System State</span>
          <div className="flex items-center gap-2 pt-1">
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                isLaunchMode
                  ? 'bg-purple-500/20 text-purple-200 border border-purple-400/50'
                  : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
              }`}
            >
              {isLaunchMode ? 'LAUNCH MODE (FREE)' : 'SUBSCRIPTIONS ENABLED'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#050915] border border-white/10 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" /> PLAYBOX FREE Users
          </span>
          <p className="text-2xl font-black text-white font-mono tabular-nums">{stats.freeUsers}</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#050915] border border-white/10 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-purple-400" /> PLAYBOX PLUS Users
          </span>
          <p className="text-2xl font-black text-purple-300 font-mono tabular-nums">{stats.plusUsers}</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#050915] border border-white/10 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">PLUS Pricing</span>
          <p className="text-lg font-black text-cyan-300 font-mono tabular-nums">
            {config.plusPlanPriceUsd} USD / {config.plusPlanPriceRwf.toLocaleString()} RWF
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/50 border-rose-500/45 text-rose-200'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Global Launch Mode Controls */}
      <section className="p-5 sm:p-6 rounded-3xl bg-[#050915] border border-cyan-500/30 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <span>Subscription Rollout &amp; Launch Mode Control</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes apply live without code edits and never delete or downgrade existing user accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reload
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.subscriptionSystemEnabled}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, subscriptionSystemEnabled: e.target.checked }))
              }
              className="mt-1 accent-cyan-400 w-4 h-4"
            />
            <div>
              <span className="block text-xs font-bold text-white">Enable Subscription System</span>
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Off by default. Keep unchecked during Launch Mode so everything remains freely accessible.
              </span>
            </div>
          </label>

          <label className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.subscriptionLaunchMode}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, subscriptionLaunchMode: e.target.checked }))
              }
              className="mt-1 accent-purple-400 w-4 h-4"
            />
            <div>
              <span className="block text-xs font-bold text-white">Launch Mode Active</span>
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Displays Coming Soon announcement and ensures no payment is requested.
              </span>
            </div>
          </label>

          <label className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.plusPlanAvailable}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, plusPlanAvailable: e.target.checked }))
              }
              className="mt-1 accent-emerald-400 w-4 h-4"
            />
            <div>
              <span className="block text-xs font-bold text-white">Mark PLAYBOX PLUS Available</span>
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Enable when ready to open PLAYBOX PLUS availability.
              </span>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-400" /> Scheduled Launch Date (Optional)
            </label>
            <input
              type="date"
              value={config.scheduledLaunchDate}
              onChange={(e) => setConfig((prev) => ({ ...prev, scheduledLaunchDate: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">Coming Soon Announcement Message</label>
            <input
              type="text"
              value={config.comingSoonMessage}
              onChange={(e) => setConfig((prev) => ({ ...prev, comingSoonMessage: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        </div>
      </section>

      {/* Two Plan Editors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PLAN ONE: PLAYBOX FREE */}
        <section className="p-5 sm:p-6 rounded-3xl bg-[#050915] border border-blue-500/35 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-sm font-extrabold text-cyan-300 uppercase tracking-wide">
              Plan 1 — PLAYBOX FREE
            </h3>
            <span className="text-xs font-mono text-white font-bold">0 RWF / 0 USD</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Plan Name</label>
              <input
                type="text"
                value={config.freePlanName}
                onChange={(e) => setConfig((prev) => ({ ...prev, freePlanName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Price (RWF)</label>
              <input
                type="number"
                min={0}
                value={config.freePlanPriceRwf}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, freePlanPriceRwf: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white font-mono outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">Promotional Tagline</label>
            <input
              type="text"
              value={config.freePlanTagline}
              onChange={(e) => setConfig((prev) => ({ ...prev, freePlanTagline: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              Benefits (one per line)
            </label>
            <textarea
              rows={5}
              value={freeBenefitsText}
              onChange={(e) => setFreeBenefitsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none resize-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              Restrictions &amp; Disclosures (one per line)
            </label>
            <textarea
              rows={3}
              value={freeRestrictionsText}
              onChange={(e) => setFreeRestrictionsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none resize-none"
            />
          </div>
        </section>

        {/* PLAN TWO: PLAYBOX PLUS */}
        <section className="p-5 sm:p-6 rounded-3xl bg-[#070817] border border-purple-500/45 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-sm font-extrabold text-purple-300 uppercase tracking-wide flex items-center gap-1.5">
              <Crown className="w-4 h-4" /> Plan 2 — PLAYBOX PLUS
            </h3>
            <span className="text-[11px] font-mono text-cyan-300">
              Rate displayed: 1 USD = {config.exchangeRateRwfPerUsd.toLocaleString()} RWF
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Plan Name</label>
              <input
                type="text"
                value={config.plusPlanName}
                onChange={(e) => setConfig((prev) => ({ ...prev, plusPlanName: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Promo Badge</label>
              <input
                type="text"
                value={config.plusPlanPromoBadge}
                onChange={(e) => setConfig((prev) => ({ ...prev, plusPlanPromoBadge: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
              />
            </div>
          </div>

          {/* Explicit Currency Inputs: Changing USD NEVER silently changes RWF */}
          <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-purple-500/25 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Price (USD)</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={config.plusPlanPriceUsd}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      plusPlanPriceUsd: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-cyan-300 font-mono outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">Price (RWF)</label>
                <input
                  type="number"
                  min={0}
                  step="50"
                  value={config.plusPlanPriceRwf}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      plusPlanPriceRwf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-purple-300 font-mono outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 block mb-1">
                  Reference Rate (RWF/USD)
                </label>
                <input
                  type="number"
                  min={100}
                  value={config.exchangeRateRwfPerUsd}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      exchangeRateRwfPerUsd: Math.max(100, Number(e.target.value) || 1400),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white font-mono outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Implied ratio: 1 USD = {currentImpliedRate.toLocaleString()} RWF (RWF is never altered without your click)
              </span>
              <button
                type="button"
                onClick={handleExplicitConvertRwf}
                className="px-3 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/40 text-purple-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>Apply 1 USD = {config.exchangeRateRwfPerUsd.toLocaleString()} RWF</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Billing Period</label>
              <select
                value={config.plusPlanBillingPeriod}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    plusPlanBillingPeriod: e.target.value as PlusBillingPeriod,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Promotional Tagline</label>
              <input
                type="text"
                value={config.plusPlanTagline}
                onChange={(e) => setConfig((prev) => ({ ...prev, plusPlanTagline: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              Benefits (one per line)
            </label>
            <textarea
              rows={5}
              value={plusBenefitsText}
              onChange={(e) => setPlusBenefitsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none resize-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              Restrictions &amp; Disclosures (one per line)
            </label>
            <textarea
              rows={3}
              value={plusRestrictionsText}
              onChange={(e) => setPlusRestrictionsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white outline-none resize-none"
            />
          </div>
        </section>
      </div>

      {/* Save Footer */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Save Membership Configuration</span>
        </button>
      </div>
    </form>
  );
};
