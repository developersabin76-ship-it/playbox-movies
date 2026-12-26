import React from 'react';
import { Layers, Play } from 'lucide-react';
import { SeriesCardPayload } from '../../../services/aiAssistantService';

interface Props {
  card: SeriesCardPayload;
  onSelectSeries: (card: SeriesCardPayload) => void;
}

export const SeriesRecommendationCard: React.FC<Props> = ({ card, onSelectSeries }) => {
  const metaParts = [
    card.year ? String(card.year) : null,
    card.seasonsCount ? `${card.seasonsCount} Season${card.seasonsCount > 1 ? 's' : ''}` : null,
    card.episodesCount ? `${card.episodesCount} Ep` : null,
    card.language || null,
  ].filter(Boolean);

  return (
    <div className="rounded-xl bg-[#0b1730]/95 border border-sky-500/25 p-2.5 flex items-center gap-3 hover:border-sky-400/50 transition-colors">
      <div className="w-12 h-16 rounded-lg bg-slate-900 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
        {card.posterUrl ? (
          <img
            src={card.posterUrl}
            alt={card.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <Layers className="w-5 h-5 text-sky-400/70" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-white truncate">{card.title}</p>
        {metaParts.length > 0 && (
          <p className="text-[11px] text-slate-300 truncate mt-0.5">
            {metaParts.join(' · ')}
          </p>
        )}
        <div className="mt-2">
          <button
            type="button"
            onClick={() => onSelectSeries(card)}
            className="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Play className="w-3 h-3 fill-slate-950" />
            <span>Open Series</span>
          </button>
        </div>
      </div>
    </div>
  );
};
