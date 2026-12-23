import React, { useState } from 'react';
import { Play, Pause, X, Radio, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { useRadio } from '../context/RadioContext';

interface RadioMiniPlayerProps {
  onOpenRadioPage: () => void;
  hideOnRadioPage?: boolean;
}

export const RadioMiniPlayer: React.FC<RadioMiniPlayerProps> = ({
  onOpenRadioPage,
  hideOnRadioPage = false,
}) => {
  const {
    activeStation,
    isPlaying,
    isBuffering,
    isMuted,
    volume,
    streamError,
    isMiniDismissed,
    togglePlay,
    toggleMute,
    stop,
  } = useRadio();
  const [brokenLogo, setBrokenLogo] = useState(false);

  if (hideOnRadioPage || isMiniDismissed || !activeStation) return null;

  return (
    <div
      role="region"
      aria-label="Radio mini player"
      className="fixed left-2 right-2 md:left-auto md:right-5 md:w-96 z-40 rounded-2xl bg-[#071022]/96 backdrop-blur-xl border border-emerald-400/40 shadow-[0_8px_32px_rgba(0,0,0,0.65)] px-3 py-2 flex items-center gap-2.5 bottom-[calc(68px+env(safe-area-inset-bottom,0px))] md:bottom-5"
    >
      {/* Logo + Station info (tap to open full Radio page) */}
      <button
        type="button"
        onClick={onOpenRadioPage}
        className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
        aria-label={`Open ${activeStation.name} in FM Radio`}
      >
        <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
          {activeStation.favicon && !brokenLogo ? (
            <img
              src={activeStation.favicon}
              alt={activeStation.name}
              referrerPolicy="no-referrer"
              onError={() => setBrokenLogo(true)}
              className="w-full h-full object-contain"
            />
          ) : (
            <Radio className="w-5 h-5 text-emerald-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-white truncate">{activeStation.name}</p>
          <p className="text-[11px] truncate flex items-center gap-1.5">
            {streamError ? (
              <span className="text-rose-300">Offline · tap to change</span>
            ) : isBuffering ? (
              <span className="text-amber-300">Connecting...</span>
            ) : isPlaying ? (
              <span className="text-emerald-300 inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Live FM · {activeStation.country || 'On Air'}
              </span>
            ) : (
              <span className="text-slate-400">Paused · {activeStation.country || 'Radio'}</span>
            )}
          </p>
        </div>
      </button>

      {/* Controls (44px tap targets) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute radio' : 'Mute radio'}
          className="hidden sm:flex w-10 h-10 items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          {isMuted || volume === 0 ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-emerald-300" />
          )}
        </button>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
          className="w-11 h-11 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {isBuffering ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-slate-950" />
          ) : (
            <Play className="w-4 h-4 fill-slate-950 ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={stop}
          aria-label="Close radio player"
          className="w-10 h-10 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
