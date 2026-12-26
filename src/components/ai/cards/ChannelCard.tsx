import React from 'react';
import { Tv, Play } from 'lucide-react';
import { TvChannelCardPayload } from '../../../services/aiAssistantService';

interface Props {
  card: TvChannelCardPayload;
  onSelectChannel: (card: TvChannelCardPayload) => void;
}

export const ChannelCard: React.FC<Props> = ({ card, onSelectChannel }) => {
  const metaParts = [card.country, card.category, 'Live TV'].filter(Boolean);

  return (
    <div className="rounded-xl bg-[#0b1730]/95 border border-indigo-400/25 p-2.5 flex items-center gap-3 hover:border-indigo-300/50 transition-colors">
      <div className="w-11 h-11 rounded-lg bg-white/95 p-1 flex items-center justify-center shrink-0 overflow-hidden">
        {card.logo ? (
          <img
            src={card.logo}
            alt={card.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : (
          <Tv className="w-5 h-5 text-indigo-600" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-white truncate">{card.name}</p>
        <p className="text-[11px] text-slate-300 truncate mt-0.5">{metaParts.join(' · ')}</p>
      </div>

      <button
        type="button"
        onClick={() => onSelectChannel(card)}
        className="px-3 py-1.5 min-h-[34px] rounded-lg bg-indigo-400 hover:bg-indigo-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
      >
        <Play className="w-3 h-3 fill-slate-950" />
        <span>Watch</span>
      </button>
    </div>
  );
};
