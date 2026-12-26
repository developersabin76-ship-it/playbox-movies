import React from 'react';
import { Crown, Check, ArrowRight } from 'lucide-react';
import { MembershipCardPayload } from '../../../services/aiAssistantService';

interface Props {
  card: MembershipCardPayload;
  onOpenMembership: () => void;
}

export const MembershipInfoCard: React.FC<Props> = ({ card, onOpenMembership }) => {
  return (
    <div className="rounded-xl bg-[#0a162d]/95 border border-amber-400/30 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crown className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="text-xs font-black text-white">PLAYBOX Membership</span>
        </div>
        <span className="text-[10px] font-bold text-amber-300">
          {card.launchMode || !card.plusAvailable ? 'Launch Mode · Free Active' : 'PLUS Active'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="p-2 rounded-lg bg-slate-950/70 border border-white/10">
          <p className="font-bold text-white">{card.freePlanName}</p>
          <p className="text-emerald-300 font-mono font-bold mt-0.5">$0 · 0 RWF</p>
        </div>
        <div className="p-2 rounded-lg bg-slate-950/70 border border-amber-400/25">
          <p className="font-bold text-amber-200">{card.plusPlanName}</p>
          <p className="text-amber-300 font-mono font-bold mt-0.5">
            ${card.plusPriceUsd} · {card.plusPriceRwf.toLocaleString()} RWF / {card.plusBillingPeriod}
          </p>
        </div>
      </div>

      {card.plusBenefits.length > 0 && (
        <ul className="space-y-1 text-[11px] text-slate-300">
          {card.plusBenefits.slice(0, 3).map((b, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={onOpenMembership}
        className="w-full py-2 rounded-lg bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 font-black text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
      >
        <span>View Membership Plans</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
