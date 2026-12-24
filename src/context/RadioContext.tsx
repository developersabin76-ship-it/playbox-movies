import React, { createContext, useContext, useRef, useState, useEffect, useCallback } from 'react';
import {
  RadioBrowserStation,
  getPlayableRadioUrl,
} from '../services/radioBrowserService';
import { trackRadioListenStart } from '../services/ga4';

interface RadioContextValue {
  activeStation: RadioBrowserStation | null;
  isPlaying: boolean;
  isBuffering: boolean;
  volume: number;
  isMuted: boolean;
  streamError: string | null;
  isMiniDismissed: boolean;
  playStation: (station: RadioBrowserStation) => void;
  selectStationOnly: (station: RadioBrowserStation) => void;
  togglePlay: () => void;
  pause: () => void;
  stop: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  clearError: () => void;
  getAudioElement: () => HTMLAudioElement | null;
}

const RadioContext = createContext<RadioContextValue | null>(null);

export const RadioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeStation, setActiveStation] = useState<RadioBrowserStation | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [isMiniDismissed, setIsMiniDismissed] = useState(false);
  const lastTrackedStationIdRef = useRef<string>('');

  // Keep element volume synced
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setIsPlaying(false);
    setIsBuffering(false);
    setStreamError(null);
    setIsMiniDismissed(true);
    setActiveStation(null);
  }, []);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio) audio.pause();
    setIsPlaying(false);
    setIsBuffering(false);
  }, []);

  const selectStationOnly = useCallback((station: RadioBrowserStation) => {
    setActiveStation((prev) => prev ?? station);
  }, []);

  const playStation = useCallback(
    (station: RadioBrowserStation) => {
      const audio = audioRef.current;
      if (!audio) return;

      // Toggle pause if tapping the currently playing station
      if (activeStation?.stationuuid === station.stationuuid && isPlaying) {
        audio.pause();
        setIsPlaying(false);
        setIsBuffering(false);
        return;
      }

      const url = getPlayableRadioUrl(station.url_resolved);
      if (!url) {
        setActiveStation(station);
        setIsPlaying(false);
        setIsBuffering(false);
        setIsMiniDismissed(false);
        setStreamError('Stream offline — try another station');
        return;
      }

      setActiveStation(station);
      setIsMiniDismissed(false);
      setStreamError(null);
      setIsBuffering(true);

      if (audio.getAttribute('src') !== url) {
        audio.src = url;
        audio.load();
      }
      audio.volume = isMuted ? 0 : volume;

      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setStreamError('Stream temporarily unavailable — try another station');
        });
    },
    [activeStation?.stationuuid, isPlaying, isMuted, volume]
  );

  const togglePlay = useCallback(() => {
    if (!activeStation) return;
    if (isPlaying) {
      pause();
    } else {
      playStation(activeStation);
    }
  }, [activeStation, isPlaying, pause, playStation]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const clearError = useCallback(() => setStreamError(null), []);
  const getAudioElement = useCallback(() => audioRef.current, []);

  return (
    <RadioContext.Provider
      value={{
        activeStation,
        isPlaying,
        isBuffering,
        volume,
        isMuted,
        streamError,
        isMiniDismissed,
        playStation,
        selectStationOnly,
        togglePlay,
        pause,
        stop,
        setVolume,
        toggleMute,
        clearError,
        getAudioElement,
      }}
    >
      {/* Single global audio element prevents multiple radio streams playing simultaneously */}
      <audio
        ref={audioRef}
        preload="none"
        playsInline
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          setStreamError(null);
          if (activeStation && lastTrackedStationIdRef.current !== activeStation.stationuuid) {
            lastTrackedStationIdRef.current = activeStation.stationuuid;
            trackRadioListenStart({
              stationId: activeStation.stationuuid,
              stationName: activeStation.name,
              country: activeStation.countrycode || activeStation.country,
              bitrate: activeStation.bitrate,
            });
          }
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onError={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsPlaying(false);
          setIsBuffering(false);
          if (activeStation) {
            setStreamError('Stream offline — try another station');
          }
        }}
      />
      {children}
    </RadioContext.Provider>
  );
};

export function useRadio(): RadioContextValue {
  const ctx = useContext(RadioContext);
  if (!ctx) {
    throw new Error('useRadio must be used inside RadioProvider');
  }
  return ctx;
}
