import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { GaConsentChoice, getGaConsentChoice, setGaConsentChoice } from '../services/ga4';

interface AnalyticsConsentBannerProps {
  isOpenOverride?: boolean;
  onCloseOverride?: () => void;
  hideWhileLoading?: boolean;
}

export const AnalyticsConsentBanner: React.FC<AnalyticsConsentBannerProps> = ({
  isOpenOverride = false,
  onCloseOverride,
  hideWhileLoading = false,
}) => {
  const [choice, setChoice] = useState<GaConsentChoice | null>(() => getGaConsentChoice());
  const [dismissedThisSession, setDismissedThisSession] = useState(false);

  useEffect(() => {
    setChoice(getGaConsentChoice());
  }, [isOpenOverride]);

  if (hideWhileLoading) return null;

  const isVisible = isOpenOverride || (choice === null && !dismissedThisSession);
  if (!isVisible) return null;

  const handleSelect = (nextChoice: GaConsentChoice) => {
    setGaConsentChoice(nextChoice);
    setChoice(nextChoice);
    setDismissedThisSession(true);
    onCloseOverride?.();
  };

  return (
    <div
      role="dialog"
      aria-label="Analytics and privacy preferences"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-40 rounded-2xl bg-[#071127]/95 border border-cyan-500/35 p-4 shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md text-slate-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4 text-cyan-300" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-white">Privacy &amp; Audience Analytics</p>
            <p className="text-[11px] leading-relaxed text-slate-300">
              PLAYBOX uses privacy-safe Google Analytics 4 cookies (with ad personalization off and no personal profile data) to measure page views, countries, devices, and playback reliability.
            </p>
          </div>
        </div>
        {isOpenOverride && (
          <button
            type="button"
            onClick={() => onCloseOverride?.()}
            aria-label="Close privacy preferences"
            className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => handleSelect('denied')}
          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
            choice === 'denied'
              ? 'bg-slate-700 text-white border-slate-400'
              : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
          }`}
        >
          Decline (Essential Only)
        </button>
        <button
          type="button"
          onClick={() => handleSelect('granted')}
          className="px-3.5 py-1.5 rounded-xl text-[11px] font-black bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 hover:opacity-95 transition-opacity cursor-pointer"
        >
          Accept Analytics
        </button>
      </div>
    </div>
  );
};
