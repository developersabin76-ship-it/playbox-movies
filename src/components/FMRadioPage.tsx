import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PlayBoxLoader } from './PlayBoxLoader';
import {
  Radio,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Search,
  MapPin,
  Loader2,
  AlertCircle,
  Globe,
  RefreshCw,
} from 'lucide-react';
import {
  RadioBrowserStation,
  RWANDA_VERIFIED_STATIONS,
  fetchDefaultRadioStations,
  fetchRadioStationsByCountry,
  searchRadioStationsByName,
} from '../services/radioBrowserService';
import { useRadio } from '../context/RadioContext';
import { useAuth } from '../context/AuthContext';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { MediaActionsMenu } from './MediaActionsMenu';

interface FMRadioPageProps {
  onBackToHome?: () => void;
}

type RadioCategoryFilter = 'ALL_RW' | 'NEWS' | 'MUSIC' | 'SPORTS' | 'GLOBAL';

export const FMRadioPage: React.FC<FMRadioPageProps> = () => {
  const {
    activeStation,
    isPlaying,
    isBuffering,
    volume,
    isMuted,
    streamError,
    playStation,
    selectStationOnly,
    togglePlay,
    setVolume,
    toggleMute,
    clearError,
    getAudioElement,
  } = useRadio();
  const { firebaseUser } = useAuth();
  const recorder = useMediaRecorder();

  const [category, setCategory] = useState<RadioCategoryFilter>('ALL_RW');
  const [stations, setStations] = useState<RadioBrowserStation[]>(RWANDA_VERIFIED_STATIONS);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoadingStations, setIsLoadingStations] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [failedFavicons, setFailedFavicons] = useState<Record<string, boolean>>({});

  // Default preview station without auto-playing or overriding an active stream
  useEffect(() => {
    if (!activeStation && RWANDA_VERIFIED_STATIONS[0]) {
      selectStationOnly(RWANDA_VERIFIED_STATIONS[0]);
    }
  }, [activeStation, selectStationOnly]);

  const loadStations = useCallback(
    async (cat: RadioCategoryFilter, query: string, signal?: AbortSignal) => {
      setIsLoadingStations(true);
      setFetchError(null);
      try {
        const trimmed = query.trim();
        let data: RadioBrowserStation[];
        if (trimmed.length > 0) {
          data = await searchRadioStationsByName(trimmed, signal);
        } else if (cat === 'GLOBAL') {
          data = await fetchDefaultRadioStations(signal);
        } else {
          data = await fetchRadioStationsByCountry('RW', signal);
        }
        if (signal?.aborted) return;
        setStations(data);
        if (!activeStation && data[0]) {
          selectStationOnly(data[0]);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
        setFetchError('Unable to load live stations right now.');
      } finally {
        if (!signal?.aborted) setIsLoadingStations(false);
      }
    },
    [activeStation, selectStationOnly]
  );

  useEffect(() => {
    const controller = new AbortController();
    const delay = searchQuery.trim().length > 0 ? 320 : 0;
    const t = window.setTimeout(() => {
      loadStations(category, searchQuery, controller.signal);
    }, delay);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [category, searchQuery, loadStations]);

  const filteredStations = useMemo(() => {
    if (searchQuery.trim().length > 0 || category === 'ALL_RW' || category === 'GLOBAL') {
      return stations;
    }
    return stations.filter((s) => {
      const cat = s.category || '';
      const hay = `${s.name} ${s.tags}`.toLowerCase();
      if (category === 'NEWS') return cat === 'News & Talk' || hay.includes('news') || hay.includes('talk');
      if (category === 'MUSIC') return cat === 'Music & Hits' || hay.includes('music') || hay.includes('hits');
      if (category === 'SPORTS') return cat === 'Sports' || hay.includes('sport') || hay.includes('radio 10');
      return true;
    });
  }, [stations, category, searchQuery]);

  const handleSelectStation = (station: RadioBrowserStation) => {
    if (activeStation?.stationuuid === station.stationuuid) {
      togglePlay();
      return;
    }
    clearError();
    playStation(station);
  };

  const stepStation = (dir: -1 | 1) => {
    if (filteredStations.length === 0) return;
    const idx = filteredStations.findIndex((s) => s.stationuuid === activeStation?.stationuuid);
    const nextIdx = (idx + dir + filteredStations.length) % filteredStations.length;
    const next = filteredStations[nextIdx];
    if (next) {
      clearError();
      playStation(next);
    }
  };

  const renderLogo = (station: RadioBrowserStation | null, sizeClass: string, iconClass: string) => {
    if (!station || !station.favicon || failedFavicons[station.stationuuid]) {
      return <Radio className={`${iconClass} text-emerald-600`} />;
    }
    return (
      <img
        src={station.favicon}
        alt={station.name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedFavicons((prev) => ({
            ...prev,
            [station.stationuuid]: true,
          }))
        }
        className={`${sizeClass} object-contain`}
      />
    );
  };

  const filterTabs: Array<{ id: RadioCategoryFilter; label: string }> = [
    { id: 'ALL_RW', label: 'All Rwandan' },
    { id: 'NEWS', label: 'News & Talk' },
    { id: 'MUSIC', label: 'Music & Hits' },
    { id: 'SPORTS', label: 'Sports' },
    { id: 'GLOBAL', label: 'Global' },
  ];

  const displayedStation = activeStation || filteredStations[0] || RWANDA_VERIFIED_STATIONS[0] || null;

  return (
    <div className="w-full max-w-[1560px] mx-auto px-3 sm:px-5 lg:px-6 pt-3 pb-8 md:pb-6 select-none">
      {/* Split Layout: Hero Player + Scrollable Station Directory (uses global RadioContext audio) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 rounded-2xl sm:rounded-3xl overflow-hidden border border-white/10 bg-[#050b16] shadow-2xl lg:h-[calc(100vh-112px)] min-h-[520px]">
        {/* LEFT PANE: Concentric Emerald Hero Display */}
        <div className="lg:col-span-7 xl:col-span-8 relative flex flex-col justify-between p-4 sm:p-8 bg-[radial-gradient(ellipse_60%_55%_at_50%_45%,rgba(16,185,129,0.16)_0%,rgba(6,22,28,0.6)_48%,#040914_100%)] border-b lg:border-b-0 lg:border-r border-white/10 overflow-hidden">
          {/* Lightweight responsive concentric radar rings */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-[180px] h-[180px] sm:w-[330px] sm:h-[330px] rounded-full border border-emerald-400/10" />
            <div className="absolute w-[250px] h-[250px] sm:w-[470px] sm:h-[470px] rounded-full border border-emerald-400/[0.07]" />
            <div className="hidden sm:block absolute w-[620px] h-[620px] rounded-full border border-emerald-400/[0.04]" />
          </div>

          {/* Top Status Pills */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1.5 rounded-full bg-slate-950/75 border border-emerald-400/35 text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-white flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  streamError
                    ? 'bg-rose-400'
                    : isPlaying
                    ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#10b981]'
                    : 'bg-emerald-500/60'
                }`}
              />
              {isBuffering ? 'CONNECTING STREAM...' : isPlaying ? 'ON AIR · LIVE FM' : 'LIVE FM BROADCAST'}
            </span>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-full bg-slate-950/75 border border-white/15 text-[10px] sm:text-[11px] font-bold text-slate-200 flex items-center gap-1.5 tabular-nums">
                <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {filteredStations.length} {category === 'GLOBAL' ? 'Live' : 'Rwandan'}
              </span>
              <MediaActionsMenu
                canRecord
                recordLabel="Record FM Radio"
                downloadUnavailableReason="Live radio broadcasts cannot be downloaded as a file. Use Record FM Radio when supported."
                recorderState={recorder.state}
                elapsedSeconds={recorder.elapsedSeconds}
                recorderError={recorder.errorMessage}
                onStartRecord={() =>
                  recorder.startRecording({
                    element: getAudioElement(),
                    title: displayedStation?.name || 'FM Radio Recording',
                    sourceName: displayedStation?.region || displayedStation?.country || 'FM Radio',
                    mediaType: 'radio-audio',
                    uid: firebaseUser?.uid,
                  })
                }
                onPauseRecord={recorder.pauseRecording}
                onResumeRecord={recorder.resumeRecording}
                onStopRecord={recorder.stopRecording}
                onResetNotice={recorder.resetNotice}
              />
            </div>
          </div>

          {/* Center White Rounded Logo Card + Title + Badges */}
          <div className="relative z-10 flex flex-col items-center text-center my-6 sm:my-6 gap-4 sm:gap-5">
            <div className="relative">
              <div
                className={`absolute -inset-3 sm:-inset-4 rounded-[32px] bg-emerald-400/20 blur-xl transition-opacity duration-500 ${
                  isPlaying ? 'opacity-100' : 'opacity-20'
                }`}
              />
              <div className="relative w-28 h-28 sm:w-44 sm:h-44 rounded-3xl bg-white p-3.5 sm:p-4 shadow-[0_18px_50px_rgba(0,0,0,0.65)] flex items-center justify-center overflow-hidden">
                {renderLogo(displayedStation, 'w-full h-full', 'w-12 h-12 sm:w-14 sm:h-14')}
              </div>
            </div>

            <div className="space-y-2.5 max-w-lg px-1">
              <h1 className="text-xl sm:text-4xl font-black tracking-wide text-white uppercase leading-tight break-words">
                {displayedStation?.name || 'Select a Radio Station'}
              </h1>

              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[10px] sm:text-[11px] font-black uppercase tracking-wider">
                  LIVE FM
                </span>
                {displayedStation?.country && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-900/90 border border-emerald-400/30 text-emerald-200 text-[10px] sm:text-[11px] font-bold flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                    {displayedStation.country}
                  </span>
                )}
                {(displayedStation?.region || displayedStation?.frequency) && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-900/90 border border-white/15 text-slate-200 text-[10px] sm:text-[11px] font-semibold">
                    {displayedStation.frequency || displayedStation.region}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-slate-400 line-clamp-2">
                {displayedStation?.description || 'Live FM broadcast streaming in HD audio.'}
              </p>

              {streamError && (
                <div
                  role="alert"
                  className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-rose-950/75 border border-rose-500/40 text-xs font-semibold text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{streamError}</span>
                  <button
                    type="button"
                    onClick={() => stepStation(1)}
                    className="min-h-[32px] px-2 underline text-emerald-300 hover:text-white cursor-pointer"
                  >
                    Try Next
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Emerald Player Bar (with mobile-accessible volume control) */}
          <div className="relative z-10 space-y-3">
            <div className="w-full h-1 rounded-full bg-emerald-950/90 overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 transition-all duration-500 ${
                  isPlaying ? 'w-full' : 'w-1/4 opacity-50'
                }`}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center justify-center sm:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => stepStation(-1)}
                  aria-label="Previous radio station"
                  className="w-11 h-11 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!activeStation && displayedStation) {
                      playStation(displayedStation);
                    } else {
                      togglePlay();
                    }
                  }}
                  disabled={!displayedStation}
                  aria-label={isPlaying ? 'Pause radio stream' : 'Play radio stream'}
                  className="w-14 h-14 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 flex items-center justify-center shadow-[0_0_24px_rgba(16,185,129,0.5)] active:scale-95 transition-all cursor-pointer disabled:opacity-40"
                >
                  {isBuffering ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-5 h-5 fill-slate-950" />
                  ) : (
                    <Play className="w-5 h-5 fill-slate-950 ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepStation(1)}
                  aria-label="Next radio station"
                  className="w-11 h-11 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              {/* Volume Control — visible on BOTH mobile and desktop */}
              <div className="flex items-center justify-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute radio' : 'Mute radio'}
                  className="w-10 h-10 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-300" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Radio volume"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="w-full max-w-[160px] sm:w-24 accent-emerald-400 cursor-pointer h-6"
                />
                <span className="hidden sm:flex text-[11px] font-black uppercase tracking-wider text-emerald-300 items-center gap-1.5 ml-2 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  LIVE FM
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Independently Scrollable Station Directory */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col bg-[#060d1c] p-3.5 sm:p-4 gap-3 lg:h-full lg:overflow-hidden">
          {/* Search Input */}
          <div className="relative shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search Rwandan radios, 100.7, Kigali..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/80 border border-white/15 text-base sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 shrink-0">
            {filterTabs.map((tab) => {
              const active = category === tab.id && !searchQuery.trim();
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategory(tab.id);
                    if (searchQuery.trim()) setSearchQuery('');
                  }}
                  className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.45)]'
                      : 'bg-slate-900/80 text-slate-300 border-white/15 hover:text-white hover:border-emerald-400/40'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Station List */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 max-h-[480px] lg:max-h-none">
            {isLoadingStations ? (
              <div className="py-16 flex flex-col items-center justify-center">
                <PlayBoxLoader label="Loading live radio stations..." />
              </div>
            ) : fetchError ? (
              <div className="py-10 px-4 text-center space-y-3 rounded-2xl bg-slate-900/50 border border-rose-500/30">
                <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
                <p className="text-xs text-slate-300">{fetchError}</p>
                <button
                  type="button"
                  onClick={() => loadStations(category, searchQuery)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : filteredStations.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No radio stations matched your filter.
              </div>
            ) : (
              filteredStations.map((station) => {
                const isCurrent = station.stationuuid === activeStation?.stationuuid;
                return (
                  <button
                    type="button"
                    key={station.stationuuid}
                    onClick={() => handleSelectStation(station)}
                    className={`w-full min-h-[64px] text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                      isCurrent
                        ? 'bg-emerald-950/55 border-emerald-400/75 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
                        : 'bg-[#0b1326] border-white/10 hover:border-emerald-400/45 hover:bg-slate-900'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow">
                      {renderLogo(station, 'w-full h-full', 'w-6 h-6')}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                          {station.name}
                        </h3>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 text-[9px] font-black uppercase tracking-wider shrink-0">
                            {isPlaying ? 'ON AIR' : 'READY'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-emerald-300/90 truncate mt-0.5">
                        LIVE FM · {station.region || station.country}
                        {station.frequency ? ` · ${station.frequency}` : ''}
                      </p>
                    </div>

                    {isCurrent && isPlaying ? (
                      <div className="flex items-end gap-0.5 h-5 shrink-0 px-1" aria-label="Playing">
                        <span className="w-1 h-3 bg-emerald-400 rounded-full animate-pulse" />
                        <span className="w-1 h-5 bg-emerald-300 rounded-full animate-pulse" />
                        <span className="w-1 h-2.5 bg-emerald-400 rounded-full animate-pulse" />
                      </div>
                    ) : (
                      <span className="w-9 h-9 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-center text-slate-300 shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
