import React from 'react';
import { FootballPortal } from './FootballPortal';

export interface LiveMatchItem {
  id: string;
  tournament: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string;
  awayLogo: string;
  homeScore?: number;
  awayScore?: number;
  time: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED' | 'POSTPONED' | 'CANCELLED';
  minute?: string;
  streamUrl?: string;
  commentaryLanguage?: string;
  serverCount?: number;
}

/**
 * Sample/fake matches permanently removed.
 * Live football fixtures are loaded exclusively from backend APIs.
 */
export const SAMPLE_LIVE_MATCHES: LiveMatchItem[] = [];

interface LiveMatchesPageProps {
  onBack?: () => void;
  initialMatchId?: string | null;
}

export const LiveMatchesPage: React.FC<LiveMatchesPageProps> = ({ onBack, initialMatchId }) => {
  return <FootballPortal initialSection="home" initialMatchId={initialMatchId} onBack={onBack} />;
};
