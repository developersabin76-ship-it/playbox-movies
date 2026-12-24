import React from 'react';
import { ShieldCheck, Code2, CreditCard, Sparkles, Megaphone } from 'lucide-react';
import { PlayBoxLogo } from './PlayBoxLogo';

interface FooterProps {
  onOpenAdmin: () => void;
  setActiveTab: (tab: string) => void;
  onOpenSubscribe: () => void;
  onOpenSettings?: () => void;
  onOpenDeveloper?: () => void;
  onReplayIntro?: () => void;
  onOpenPrivacyPreferences?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAdmin,
  setActiveTab,
  onOpenSubscribe,
  onReplayIntro,
  onOpenPrivacyPreferences,
}) => {
  return (
    <footer className="w-full mt-8 px-4 sm:px-6 lg:px-8 py-5 pb-6 border-t border-blue-500/15 bg-[#040814]/85 text-slate-400 text-xs select-none">
      <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1.5">
          <PlayBoxLogo size="sm" idSuffix="footer" />
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
          <span className="hidden sm:inline">Watch, Listen, Enjoy</span>
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
          <button onClick={() => setActiveTab('movies')} className="min-h-[36px] px-1.5 hover:text-sky-300 transition-colors cursor-pointer">
            Movies
          </button>
          <button onClick={() => setActiveTab('matches')} className="min-h-[36px] px-1.5 hover:text-emerald-300 transition-colors cursor-pointer">
            Football Portal
          </button>
          <button onClick={() => setActiveTab('channels')} className="min-h-[36px] px-1.5 hover:text-sky-300 transition-colors cursor-pointer">
            Live TV
          </button>
          <button onClick={() => setActiveTab('radio')} className="min-h-[36px] px-1.5 hover:text-violet-300 transition-colors cursor-pointer">
            FM Radio
          </button>
          <button
            onClick={() => setActiveTab('advertise')}
            className="min-h-[36px] px-2 text-cyan-300 hover:text-white font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Advertise With Us</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => setActiveTab('advertise')}
            className="min-h-[38px] px-3.5 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Advertise With Us</span>
          </button>
          <button
            onClick={onOpenSubscribe}
            className="min-h-[38px] px-3.5 py-2 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/35 text-violet-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>VIP Pass</span>
          </button>
          {onReplayIntro && (
            <button
              onClick={onReplayIntro}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>Intro</span>
            </button>
          )}
          {onOpenPrivacyPreferences && (
            <button
              type="button"
              onClick={onOpenPrivacyPreferences}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Privacy &amp; Analytics</span>
            </button>
          )}
          <button
            onClick={onOpenAdmin}
            className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>Admin</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
