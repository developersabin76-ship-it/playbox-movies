import React from 'react';
import { Radio, Play, Pause } from 'lucide-react';
import { RadioStationCardPayload } from '../../../services/aiAssistantService';
import { useRadio } from '../../../context/RadioContext';

interface Props {
  card: RadioStationCardPayload;
}

export const RadioStationCard: React.FC<Props> = ({ card }) => {
  const { activeStation, isPlaying, playStation } = useRadio();
  const isThisPlaying =
    activeStation?.stationuuid === card.stationuuid && isPlaying;

  const metaParts = [card.frequency, card.country, card.category].filter(Boolean);

  const handlePlay = () => {
    playStation({
      stationuuid: card.stationuuid,
      name: card.name,
      favicon: card.favicon || '',
      country: card.country || 'Rwanda',
      tags: card.category || 'radio',
      url_resolved: card.url_resolved,
      frequency: card.frequency,
      description: card.description,
    });
  };

  return (
    <div className="rounded-xl bg-[#081a24]/95 border border-emerald-400/25 p-2.5 flex items-center gap-3 hover:border-emerald-300/50 transition-colors">
      <div className="w-11 h-11 rounded-lg bg-white/95 p-1 flex items-center justify-center shrink-0 overflow-hidden">
        {card.favicon ? (
          <img
            src={card.favicon}
            alt={card.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : (
          <Radio className="w-5 h-5 text-emerald-600" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-white truncate">{card.name}</p>
        <p className="text-[11px] text-slate-300 truncate mt-0.5">
          {metaParts.join(' · ') || 'Live FM Stream'}
        </p>
      </div>

      <button
        type="button"
        onClick={handlePlay}
        className={`px-3 py-1.5 min-h-[34px] rounded-lg font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
          isThisPlaying
            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
        }`}
      >
        {isThisPlaying ? (
          <>
            <Pause className="w-3 h-3 fill-slate-950" />
            <span>Pause</span>
          </>
        ) : (
          <>
            <Play className="w-3 h-3 fill-slate-950" />
            <span>Listen</span>
          </>
        )}
      </button>
    </div>
  );
};
