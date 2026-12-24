import React from 'react';
import {
  Check,
  ShieldCheck,
  Sparkles,
  Crown,
  Film,
  Info,
  Clock,
  Calendar,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { MembershipConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_COMING_SOON_MESSAGE,
  formatBillingPeriodLabel,
  getEffectiveLaunchModeStatus,
} from '../services/membershipService';
import { signInWithGoogleAccount } from '../services/firebaseUserService';

interface MembershipPageProps {
  config: MembershipConfig;
  onNavigateHome?: () => void;
  onNavigateAccount?: () => void;
}

export const MembershipPage: React.FC<MembershipPageProps> = ({
  config,
  onNavigateHome,
  onNavigateAccount,
}) => {
  const { firebaseUser, profile, openAuthModal, refreshUserState } = useAuth();
  const { isLaunchMode, subscriptionsActive, plusPurchasingReady } = getEffectiveLaunchModeStatus(config);

  const currentPlan: 'FREE' | 'PLUS' = profile?.membershipType === 'PLUS' ? 'PLUS' : 'FREE';
  const billingLabel = formatBillingPeriodLabel(config.plusPlanBillingPeriod);

  const handleGoogleContinue = async () => {
    try {
      const res = await signInWithGoogleAccount();
      await refreshUserState(res.user);
    } catch {
      openAuthModal('login');
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white px-4 sm:px-6 lg:px-8 py-6 sm:py-10 select-none">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero Header */}
        <section className="relative overflow-hidden rounded-3xl bg-[#04070f] border border-cyan-500/30 p-6 sm:p-10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-600/20 border border-cyan-400/40 text-cyan-300 text-xs font-bold tracking-wide">
                <Crown className="w-3.5 h-3.5 text-purple-400" />
                <span>PLAYBOX MEMBERSHIP</span>
                {isLaunchMode && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-600/30 text-purple-200 border border-purple-400/40 text-[10px] font-extrabold">
                    LAUNCH MODE ACTIVE
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Two Clear Plans.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400">
                  Built For Discovery.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Explore trending movie trailers, Live TV, FM Radio, and live football scores.{' '}
                <span className="text-cyan-300 font-medium">
                  PLAYBOX is a movie trailer and entertainment discovery platform and does not provide full movies.
                </span>
              </p>
            </div>

            {/* Active Plan Summary Card */}
            <div className="shrink-0 rounded-2xl bg-[#000000] border border-blue-500/30 p-4 sm:p-5 min-w-[230px] space-y-2">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Your Current Access
              </p>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold text-white">
                  {currentPlan === 'PLUS' ? config.plusPlanName : config.freePlanName}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[10px] font-bold">
                  ACTIVE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {firebaseUser
                  ? `Signed in as ${profile?.displayName || firebaseUser.email}`
                  : 'Browsing as Guest — create a free account to sync preferences.'}
              </p>
            </div>
          </div>
        </section>

        {/* Launch Mode Coming Soon Notice — No Payment Buttons Shown When Disabled */}
        {!subscriptionsActive && (
          <section
            aria-label="PLAYBOX Launch Mode Notice"
            className="rounded-2xl bg-[#050914] border border-purple-500/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_24px_rgba(168,85,247,0.12)]"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-400/40 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-bold text-white">
                  {config.comingSoonMessage || DEFAULT_COMING_SOON_MESSAGE}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 text-cyan-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    All discovery features remain open without payment during Launch Mode.
                  </span>
                  {config.scheduledLaunchDate && (
                    <span className="inline-flex items-center gap-1.5 text-purple-300">
                      <Calendar className="w-3.5 h-3.5" />
                      Target rollout: {config.scheduledLaunchDate}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="shrink-0 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Explore Free</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </section>
        )}

        {/* Two Plan Cards: PLAYBOX FREE & PLAYBOX PLUS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* PLAN ONE: PLAYBOX FREE */}
          <div className="rounded-3xl bg-[#050811] border border-blue-500/35 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-white tracking-tight">
                  {config.freePlanName}
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/40 text-cyan-300 text-[11px] font-bold">
                  OPEN ACCESS
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-black text-white font-mono tabular-nums">
                  {config.freePlanPriceRwf.toLocaleString()} RWF
                </span>
                <span className="text-sm text-slate-400 font-medium">/ forever free</span>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{config.freePlanTagline}</p>

              <div className="border-t border-white/10 pt-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Included Benefits
                </p>
                <ul className="space-y-2.5">
                  {config.freePlanBenefits.map((benefit, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200">
                      <Check className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {config.freePlanRestrictions.length > 0 && (
                <div className="border-t border-white/10 pt-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Notes &amp; Limits
                  </p>
                  <ul className="space-y-1.5">
                    {config.freePlanRestrictions.map((note, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                        <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="pt-2">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={onNavigateAccount || onNavigateHome}
                  className="w-full min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 border border-blue-400/40 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <span>{currentPlan === 'FREE' ? 'Your Active Free Plan' : 'Included With Your Account'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleContinue}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_0_20px_rgba(34,211,238,0.25)]"
                >
                  <span>Continue with Google (Free)</span>
                </button>
              )}
            </div>
          </div>

          {/* PLAN TWO: PLAYBOX PLUS */}
          <div className="rounded-3xl bg-gradient-to-b from-[#080d22] via-[#050814] to-[#000000] border-2 border-purple-500/50 p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-[0_0_32px_rgba(168,85,247,0.16)]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-purple-400" />
                  <span>{config.plusPlanName}</span>
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-purple-600/25 border border-purple-400/50 text-purple-200 text-[11px] font-extrabold">
                  {subscriptionsActive && config.plusPlanAvailable
                    ? config.plusPlanPromoBadge || 'AVAILABLE'
                    : 'COMING SOON'}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="text-4xl font-black text-cyan-300 font-mono tabular-nums">
                  {config.plusPlanPriceUsd} USD
                </span>
                <span className="text-lg font-bold text-purple-300 font-mono tabular-nums">
                  / {config.plusPlanPriceRwf.toLocaleString()} RWF
                </span>
                <span className="text-sm text-slate-400 font-medium">per {billingLabel}</span>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{config.plusPlanTagline}</p>

              <div className="border-t border-white/10 pt-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-purple-300">
                  PLUS Membership Benefits
                </p>
                <ul className="space-y-2.5">
                  {config.plusPlanBenefits.map((benefit, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm text-slate-100">
                      <Check className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {config.plusPlanRestrictions.length > 0 && (
                <div className="border-t border-white/10 pt-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Membership Disclosures
                  </p>
                  <ul className="space-y-1.5">
                    {config.plusPlanRestrictions.map((note, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                        <Info className="w-3.5 h-3.5 text-purple-400/70 shrink-0 mt-0.5" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="pt-2">
              {!subscriptionsActive || !plusPurchasingReady ? (
                <div className="w-full rounded-xl bg-purple-950/35 border border-purple-500/35 px-4 py-3 text-center space-y-1">
                  <p className="text-xs font-bold text-purple-200 flex items-center justify-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Coming Soon — No Payment Required</span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Enjoy full discovery access free while Launch Mode is active.
                  </p>
                </div>
              ) : (
                <div className="w-full rounded-xl bg-cyan-950/30 border border-cyan-500/40 px-4 py-3 text-center space-y-1">
                  <p className="text-xs font-bold text-cyan-200 flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-cyan-400" />
                    <span>PLUS Checkout Activation Pending Payment Provider</span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Verified payment processing will appear here once configured by the administrator.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Comparison Table */}
        <section className="rounded-3xl bg-[#040710] border border-white/10 overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-cyan-400" />
              <span>Plan Comparison</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              1 USD = {config.exchangeRateRwfPerUsd.toLocaleString()} RWF reference
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-3 px-6 font-semibold">Feature</th>
                  <th className="py-3 px-4 font-semibold text-cyan-300">{config.freePlanName}</th>
                  <th className="py-3 px-4 font-semibold text-purple-300">{config.plusPlanName}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                <tr>
                  <td className="py-3 px-6 text-slate-200 font-medium">Monthly Cost</td>
                  <td className="py-3 px-4 text-white font-mono tabular-nums">
                    {config.freePlanPriceRwf.toLocaleString()} RWF
                  </td>
                  <td className="py-3 px-4 text-cyan-300 font-mono tabular-nums">
                    {config.plusPlanPriceUsd} USD / {config.plusPlanPriceRwf.toLocaleString()} RWF
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-200 font-medium">Movie Trailers, Series &amp; Live TV</td>
                  <td className="py-3 px-4 text-cyan-400 font-semibold">Included</td>
                  <td className="py-3 px-4 text-purple-300 font-semibold">Included + Priority</td>
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-200 font-medium">Live Football &amp; FM Radio</td>
                  <td className="py-3 px-4 text-cyan-400 font-semibold">Included</td>
                  <td className="py-3 px-4 text-purple-300 font-semibold">Included + Alerts</td>
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-200 font-medium">Cloud Watchlist &amp; Favorites Sync</td>
                  <td className="py-3 px-4 text-slate-300">Standard Sync</td>
                  <td className="py-3 px-4 text-purple-300 font-semibold">Unlimited Collections</td>
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-200 font-medium">Availability Status</td>
                  <td className="py-3 px-4 text-emerald-400 font-semibold">Active Now</td>
                  <td className="py-3 px-4 text-slate-300 font-semibold">
                    {subscriptionsActive && config.plusPlanAvailable ? 'Available' : 'Coming Soon (Launch Mode)'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
