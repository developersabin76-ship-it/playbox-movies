import React from 'react';
import { Trophy, ArrowUpRight } from 'lucide-react';
import { FootballMatchCardPayload } from '../../../services/aiAssistantService';

interface Props {
  card: FootballMatchCardPayload;
  onOpenMatch: (matchId: string) => void;
}

export const FootballMatchCard: React.FC<Props> = ({ card, onOpenMatch }) => {
  const hasScore =
    typeof card.homeScore === 'number' && typeof card.awayScore === 'number';
  const statusLabel =
    card.status === 'LIVE'
      ? card.minuteOrTime || 'LIVE'
      : card.status === 'FINISHED'
      ? 'Full Time'
      : card.minuteOrTime || 'Upcoming';

  return (
    <div className="rounded-xl bg-[#0a162b]/95 border border-sky-400/25 p-2.5 space-y-2 hover:border-sky-300/50 transition-colors">
      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1 truncate font-semibold text-sky-300">
          <Trophy className="w-3 h-3 shrink-0" />
          <span className="truncate">{card.competition}</span>
        </span>
        <span
          className={`font-mono font-bold ${
            card.status === 'LIVE' ? 'text-emerald-400' : 'text-slate-300'
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
        <span className="truncate flex-1">{card.homeTeam}</span>
        <span className="px-2 py-0.5 rounded bg-slate-900 border border-white/10 font-mono text-xs shrink-0 tabular-nums">
          {hasScore ? `${card.homeScore} - ${card.awayScore}` : 'vs'}
        </span>
        <span className="truncate flex-1 text-right">{card.awayTeam}</span>
      </div>

      <button
        type="button"
        onClick={() => onOpenMatch(card.id)}
        className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
      >
        <span>Open in Football Portal</span>
        <ArrowUpRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
