import React from 'react';
import { Film, Play, Sparkles } from 'lucide-react';
import { MovieCardPayload } from '../../../services/aiAssistantService';

interface Props {
  card: MovieCardPayload;
  onSelectMovie: (card: MovieCardPayload) => void;
}

export const MovieRecommendationCard: React.FC<Props> = ({ card, onSelectMovie }) => {
  const metaParts = [
    card.year ? String(card.year) : null,
    typeof card.rating === 'number' && card.rating > 0 ? `★ ${card.rating.toFixed(1)}` : null,
    card.isAgasobanuye ? 'Agasobanuye' : card.language || null,
    card.director && card.director !== 'PLAYBOX' ? card.director : null,
  ].filter(Boolean);

  return (
    <div className="rounded-xl bg-[#0b1730]/95 border border-cyan-500/25 p-2.5 flex items-center gap-3 hover:border-cyan-400/50 transition-colors">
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
          <Film className="w-5 h-5 text-cyan-400/70" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-white truncate">{card.title}</p>
        {metaParts.length > 0 && (
          <p className="text-[11px] text-slate-300 truncate mt-0.5">
            {metaParts.join(' · ')}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectMovie(card)}
            className="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {card.onPlaybox ? (
              <Play className="w-3 h-3 fill-slate-950" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            <span>{card.onPlaybox ? 'Watch Now' : 'Explore in Search'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
