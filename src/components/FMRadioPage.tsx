import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Radio,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Search,
  RadioTower,
  Headphones,
  Loader2,
  AlertCircle,
  Globe,
  RefreshCw
} from 'lucide-react';
import {
  RadioBrowserStation,
  RADIO_COUNTRY_OPTIONS,
  RadioCountryCode,
  fetchDefaultRadioStations,
  fetchRadioStationsByCountry,
  searchRadioStationsByName
} from '../services/radioBrowserService';

interface FMRadioPageProps {
  onBackToHome?: () => void;
}

export const FMRadioPage: React.FC<FMRadioPageProps> = () => {
  const [stations, setStations] = useState<RadioBrowserStation[]>([]);
  const [activeStation, setActiveStation] = useState<RadioBrowserStation | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<RadioCountryCode>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoadingStations, setIsLoadingStations] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [failedFavicons, setFailedFavicons] = useState<Record<string, boolean>>({});
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldAutoPlayOnStationChangeRef = useRef<boolean>(false);

  // Sync audio element volume whenever volume or mute state changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Load stations dynamically on mount, country change, or live search query
  const loadStations = useCallback(
    async (country: RadioCountryCode, query: string, signal?: AbortSignal) => {
      setIsLoadingStations(true);
      setFetchError(null);

      try {
        const trimmedQuery = query.trim();
        let data: RadioBrowserStation[];

        if (trimmedQuery.length > 0) {
          data = await searchRadioStationsByName(trimmedQuery, signal);
        } else if (country === 'ALL') {
          data = await fetchDefaultRadioStations(signal);
        } else {
          data = await fetchRadioStationsByCountry(country, signal);
        }

        if (signal?.aborted) return;

        setStations(data);
        setActiveStation((prev) => {
          if (prev) return prev;
          return data.length > 0 ? data[0] : null;
        });
      } catch (err: any) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
        setFetchError('Unable to load live stations right now. Please try again.');
      } finally {
        if (!signal?.aborted) {
          setIsLoadingStations(false);
        }
      }
    },
    []
  );

  // Debounced fetch when searchQuery or selectedCountry changes
  useEffect(() => {
    const controller = new AbortController();
    const delay = searchQuery.trim().length > 0 ? 350 : 0;

    const timer = setTimeout(() => {
      loadStations(selectedCountry, searchQuery, controller.signal);
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedCountry, searchQuery, loadStations]);

  // Play newly clicked station immediately when selected
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeStation?.url_resolved) return;

    audio.volume = isMuted ? 0 : volume;

    if (shouldAutoPlayOnStationChangeRef.current) {
      shouldAutoPlayOnStationChangeRef.current = false;
      setIsBuffering(true);
      audio.load();
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          setIsBuffering(false);
          setIsPlaying(false);
        });
      }
    }
  }, [activeStation?.stationuuid, activeStation?.url_resolved]);

  const handleSelectStation = (station: RadioBrowserStation) => {
    const isSameStation = activeStation?.stationuuid === station.stationuuid;
    setStreamError(null);

    if (isSameStation) {
      togglePlay();
      return;
    }

    shouldAutoPlayOnStationChangeRef.current = true;
    setActiveStation(station);
    setIsPlaying(true);
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !activeStation?.url_resolved) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      setStreamError(null);
      setIsBuffering(true);
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch(() => {
            setIsBuffering(false);
            setIsPlaying(false);
            setStreamError('Stream offline, try another station');
          });
      }
    }
  };

  const handleCountrySelect = (code: RadioCountryCode) => {
    setSelectedCountry(code);
    if (searchQuery.trim().length > 0) {
      setSearchQuery('');
    }
  };

  const formatSubtitle = (station: RadioBrowserStation): string => {
    const parts = [station.country, station.tags].filter(Boolean);
    return parts.length > 0 ? parts.join(' • ') : 'Live Internet Radio';
  };

  const renderStationLogo = (station: RadioBrowserStation | null, sizeClass: string, iconClass: string) => {
    if (!station || !station.favicon || failedFavicons[station.stationuuid]) {
      return <Radio className={`${iconClass} text-cyan-400`} />;
    }

    return (
      <img
        src={station.favicon}
        alt={station.name}
        onError={() =>
          setFailedFavicons((prev) => ({
            ...prev,
            [station.stationuuid]: true
          }))
        }
        className={`${sizeClass} object-contain rounded-xl`}
      />
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6 select-none">
      {/* Hidden HTML5 Audio Element */}
      <audio
        ref={audioRef}
        src={activeStation?.url_resolved || ''}
        preload="none"
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          if (activeStation?.url_resolved) {
            setStreamError('Stream offline, try another station');
          }
        }}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setStreamError(null);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
      />

      {/* Top Banner Header + Live Search */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-cyan-900/30 pb-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <RadioTower className="w-6 h-6 text-cyan-400 animate-pulse shadow-[0_0_10px_#00f0ff]" />
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-wide">
              LIVE INTERNET RADIO STATIONS
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-400">
            Stream live local &amp; global FM stations directly in HD audio
          </p>
        </div>

        {/* Live Search Radio Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search live radio stations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
          />
        </div>
      </div>

      {/* Country Filter Selector */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5 mr-1 shrink-0">
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          Country:
        </span>
        {RADIO_COUNTRY_OPTIONS.map((option) => {
          const isSelected = selectedCountry === option.code && searchQuery.trim().length === 0;
          return (
            <button
              key={option.code}
              type="button"
              onClick={() => handleCountrySelect(option.code)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60 shadow-[0_0_12px_rgba(0,229,255,0.2)]'
                  : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Main Grid: Active Tuner + Station Playlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN (Cols 1-7): ACTIVE RADIO TUNER DISPLAY */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#06101e] via-[#040a14] to-[#02050c] border border-cyan-500/30 p-6 sm:p-10 shadow-2xl flex flex-col items-center text-center justify-between min-h-[420px]">
            {/* Visualizer Background Glow */}
            <div className="absolute inset-0 bg-radial-at-c from-cyan-600/15 via-transparent to-transparent pointer-events-none" />

            {/* Top Live Status Badge */}
            <div className="flex items-center gap-3 z-10">
              <span className="px-3.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,229,255,0.3)]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    streamError
                      ? 'bg-red-400'
                      : isPlaying
                        ? 'bg-cyan-400 animate-ping shadow-[0_0_8px_#00f0ff]'
                        : 'bg-slate-400'
                  }`}
                />
                {streamError
                  ? 'STREAM OFFLINE'
                  : isBuffering
                    ? 'CONNECTING STREAM...'
                    : isPlaying
                      ? 'LIVE ON AIR'
                      : 'READY TO STREAM'}
                {activeStation?.bitrate ? ` • ${activeStation.bitrate}kbps` : ''}
              </span>
            </div>

            {/* Station Big Logo & Animated Rings */}
            <div className="relative my-6 z-10">
              <div
                className={`absolute -inset-4 rounded-full bg-cyan-500/20 blur-xl transition-opacity ${
                  isPlaying ? 'opacity-100 animate-pulse' : 'opacity-20'
                }`}
              />
              <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl bg-slate-950 border-2 border-cyan-500/50 p-4 shadow-2xl flex items-center justify-center relative overflow-hidden">
                {renderStationLogo(activeStation, 'w-full h-full', 'w-16 h-16')}
              </div>
            </div>

            {/* Title & Subtitle */}
            <div className="space-y-1.5 z-10 max-w-lg w-full">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide truncate">
                {activeStation ? activeStation.name : 'Select a Radio Station'}
              </h2>
              <p className="text-xs text-cyan-400 font-bold font-mono truncate">
                {activeStation ? formatSubtitle(activeStation) : 'Choose any station from the directory'}
              </p>

              {/* Stream Offline Error Banner */}
              {streamError && (
                <div
                  role="alert"
                  className="mt-3 px-4 py-2.5 rounded-xl bg-red-950/70 border border-red-500/50 text-red-200 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{streamError}</span>
                </div>
              )}
            </div>

            {/* Custom Interactive Player Bar */}
            <div className="w-full bg-slate-950/80 border border-slate-800/90 rounded-2xl p-4 mt-6 z-10 flex flex-wrap items-center justify-between gap-4">
              {/* Play / Pause Toggle Button */}
              <button
                type="button"
                onClick={togglePlay}
                disabled={!activeStation}
                className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-400 to-blue-500 text-slate-950 flex items-center justify-center shadow-lg shadow-cyan-500/30 hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label={isPlaying ? 'Pause radio stream' : 'Play radio stream'}
              >
                {isBuffering ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>

              {/* Equalizer Bars */}
              <div className="flex items-center gap-1.5 h-6">
                {[40, 75, 55, 90, 60, 85, 45, 70, 95, 65, 80, 50].map((h, i) => (
                  <div
                    key={i}
                    className={`w-1 rounded-full bg-gradient-to-t from-cyan-500 to-sky-300 transition-all duration-300 ${
                      isPlaying ? 'animate-pulse' : 'opacity-30'
                    }`}
                    style={{ height: isPlaying ? `${h}%` : '20%' }}
                  />
                ))}
              </div>

              {/* Volume Slider */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-red-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-cyan-400" />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    setVolume(parseFloat(e.target.value));
                    setIsMuted(false);
                  }}
                  className="w-20 sm:w-24 accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (Cols 8-12): STATION LISTING DIRECTORY */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white tracking-wider uppercase flex items-center gap-2">
              <Headphones className="w-4 h-4 text-cyan-400" />
              Live Radio Stations ({stations.length})
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">
              {searchQuery.trim()
                ? `Search: "${searchQuery.trim()}"`
                : RADIO_COUNTRY_OPTIONS.find((c) => c.code === selectedCountry)?.label || 'Global'}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1 no-scrollbar">
            {isLoadingStations ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
                <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
                <span className="text-xs font-semibold">Loading live radio stations...</span>
              </div>
            ) : fetchError ? (
              <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center bg-slate-900/50 border border-red-500/30 rounded-2xl">
                <AlertCircle className="w-6 h-6 text-red-400" />
                <p className="text-xs text-slate-300">{fetchError}</p>
                <button
                  type="button"
                  onClick={() => loadStations(selectedCountry, searchQuery)}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1.5 hover:bg-cyan-500/30 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : stations.length === 0 ? (
              <div className="py-12 px-4 text-center text-xs text-slate-400 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
                No stations found matching your filter. Try another country or search query.
              </div>
            ) : (
              stations.map((station) => {
                const isCurrent = station.stationuuid === activeStation?.stationuuid;
                return (
                  <div
                    key={station.stationuuid}
                    onClick={() => handleSelectStation(station)}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 group ${
                      isCurrent
                        ? 'bg-cyan-950/40 border-cyan-500/60 shadow-lg shadow-cyan-950/30'
                        : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="relative w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                      {renderStationLogo(station, 'w-full h-full', 'w-5 h-5')}
                      {isCurrent && isPlaying && (
                        <span className="absolute -top-1 -right-1 w-3 h-3 bg-cyan-400 rounded-full animate-ping shadow-[0_0_8px_#00f0ff]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <h4
                          className={`text-xs font-bold truncate ${
                            isCurrent ? 'text-cyan-300 font-black' : 'text-white group-hover:text-cyan-400'
                          }`}
                        >
                          {station.name}
                        </h4>
                        {station.countrycode && (
                          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-slate-950 text-cyan-400 border border-slate-800 shrink-0">
                            {station.countrycode}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">
                        {formatSubtitle(station)}
                      </p>
                    </div>

                    <div className="w-8 h-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 group-hover:text-cyan-400 group-hover:border-cyan-500/50 transition-colors shrink-0">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 text-cyan-400 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
