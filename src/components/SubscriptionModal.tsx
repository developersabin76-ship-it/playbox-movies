import React from 'react';
import { X, Crown, Clock, Check, Sparkles, ArrowRight } from 'lucide-react';
import { MembershipConfig, SubscriptionPlan, UserProfile, UserSubscription } from '../types';
import {
  DEFAULT_COMING_SOON_MESSAGE,
  DEFAULT_MEMBERSHIP_CONFIG,
  formatBillingPeriodLabel,
  getEffectiveLaunchModeStatus,
} from '../services/membershipService';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  plans?: SubscriptionPlan[];
  user?: UserProfile;
  onSuccess?: (subscription?: UserSubscription) => void;
  membershipConfig?: MembershipConfig;
  onOpenMembershipPage?: () => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  membershipConfig = DEFAULT_MEMBERSHIP_CONFIG,
  onOpenMembershipPage,
}) => {
  if (!isOpen) return null;

  const { subscriptionsActive } = getEffectiveLaunchModeStatus(membershipConfig);
  const billingLabel = formatBillingPeriodLabel(membershipConfig.plusPlanBillingPeriod);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PLAYBOX Membership Plans"
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl rounded-3xl bg-[#000000] border border-cyan-500/40 shadow-[0_0_50px_rgba(37,99,235,0.25)] overflow-hidden"
      >
        <div className="h-1 bg-gradient-to-r from-cyan-400 via-blue-600 to-purple-500" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close membership dialog"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-600/20 border border-purple-400/40 text-purple-200 text-[11px] font-bold">
              <Crown className="w-3.5 h-3.5 text-cyan-400" />
              <span>PLAYBOX MEMBERSHIP PLANS</span>
            </div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              {membershipConfig.freePlanName} &amp; {membershipConfig.plusPlanName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {!subscriptionsActive
                ? membershipConfig.comingSoonMessage || DEFAULT_COMING_SOON_MESSAGE
                : 'Choose the discovery membership level that fits your PLAYBOX experience.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#060a14] border border-blue-500/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-white">{membershipConfig.freePlanName}</span>
                <span className="text-xs font-mono font-bold text-cyan-300">
                  {membershipConfig.freePlanPriceRwf.toLocaleString()} RWF
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {membershipConfig.freePlanBenefits.slice(0, 4).map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl bg-[#09081a] border border-purple-500/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  {membershipConfig.plusPlanName}
                </span>
                <span className="text-xs font-mono font-bold text-purple-300">
                  {membershipConfig.plusPlanPriceUsd} USD / {billingLabel}
                </span>
              </div>
              <p className="text-[11px] font-mono text-cyan-300">
                {membershipConfig.plusPlanPriceRwf.toLocaleString()} RWF / {billingLabel}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {membershipConfig.plusPlanBenefits.slice(0, 4).map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl bg-purple-950/30 border border-purple-500/30 px-4 py-3 flex items-center gap-2.5 text-xs text-purple-200">
            <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              {!subscriptionsActive
                ? 'Launch Mode active — no payment is required and all available features stay unlocked.'
                : 'Payments activate only once a verified payment gateway is enabled by the administrator.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              Continue Free
            </button>
            {onOpenMembershipPage && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMembershipPage();
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View Full Membership Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
