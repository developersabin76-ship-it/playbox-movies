import React from 'react';
import { Compass } from 'lucide-react';
import {
  AiCardItem,
  MovieCardPayload,
  PlayboxNavTab,
  SeriesCardPayload,
  TvChannelCardPayload,
} from '../../../services/aiAssistantService';
import { MovieRecommendationCard } from './MovieRecommendationCard';
import { SeriesRecommendationCard } from './SeriesRecommendationCard';
import { ChannelCard } from './ChannelCard';
import { RadioStationCard } from './RadioStationCard';
import { FootballMatchCard } from './FootballMatchCard';
import { MembershipInfoCard } from './MembershipInfoCard';

export interface AiCardNavigationHandlers {
  onSelectMovie: (card: MovieCardPayload) => void;
  onSelectSeries: (card: SeriesCardPayload) => void;
  onSelectChannel: (card: TvChannelCardPayload) => void;
  onOpenMatch: (matchId: string) => void;
  onOpenMembership: () => void;
  onNavigateTab: (tab: PlayboxNavTab) => void;
}

interface Props {
  cards: AiCardItem[];
  language?: 'auto' | 'en' | 'rw';
  handlers: AiCardNavigationHandlers;
}

export const AiCardRenderer: React.FC<Props> = ({ cards, language, handlers }) => {
  if (!cards || cards.length === 0) return null;

  return (
    <div className="mt-2.5 space-y-2">
      {cards.map((card, idx) => {
        if (card.kind === 'movie') {
          return (
            <MovieRecommendationCard
              key={`mov-${card.id}-${idx}`}
              card={card}
              onSelectMovie={handlers.onSelectMovie}
            />
          );
        }
        if (card.kind === 'series') {
          return (
            <SeriesRecommendationCard
              key={`ser-${card.id}-${idx}`}
              card={card}
              onSelectSeries={handlers.onSelectSeries}
            />
          );
        }
        if (card.kind === 'channel') {
          return (
            <ChannelCard
              key={`ch-${card.id}-${idx}`}
              card={card}
              onSelectChannel={handlers.onSelectChannel}
            />
          );
        }
        if (card.kind === 'radio') {
          return (
            <RadioStationCard key={`rad-${card.stationuuid}-${idx}`} card={card} />
          );
        }
        if (card.kind === 'football_match') {
          return (
            <FootballMatchCard
              key={`fb-${card.id}-${idx}`}
              card={card}
              onOpenMatch={handlers.onOpenMatch}
            />
          );
        }
        if (card.kind === 'membership') {
          return (
            <MembershipInfoCard
              key={`mem-${idx}`}
              card={card}
              onOpenMembership={handlers.onOpenMembership}
            />
          );
        }
        if (card.kind === 'navigation') {
          return (
            <button
              key={`nav-${card.tab}-${idx}`}
              type="button"
              onClick={() => handlers.onNavigateTab(card.tab)}
              className="w-full text-left rounded-xl bg-[#0a162b]/95 border border-cyan-500/25 hover:border-cyan-400/60 p-2.5 flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-cyan-300" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">
                  {language === 'rw' ? card.labelRw : card.label}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{card.description}</p>
              </div>
            </button>
          );
        }
        return null;
      })}
    </div>
  );
};
