import { useState, useRef, useCallback, useEffect } from 'react';
import {
  RecordingMediaType,
  RecordingRecord,
  saveRecordingToLibrary,
} from '../services/recordingsService';

export type RecorderState = 'idle' | 'recording' | 'paused' | 'saving' | 'saved' | 'error';

interface StartOptions {
  element: HTMLMediaElement | null;
  title: string;
  sourceName?: string;
  mediaType: RecordingMediaType;
  uid?: string | null;
}

function getBestMimeType(isAudioOnly: boolean): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = isAudioOnly
    ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
  return candidates.find((m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  });
}

export function useMediaRecorder() {
  const [state, setState] = useState<RecorderState>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<RecordingRecord | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const metaRef = useRef<{
    title: string;
    sourceName?: string;
    mediaType: RecordingMediaType;
    uid?: string | null;
  } | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer();
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // ignore unmount stop errors
      }
    };
  }, []);

  const startRecording = useCallback((opts: StartOptions): boolean => {
    setErrorMessage(null);
    setLastSaved(null);

    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      setState('error');
      setErrorMessage('Recording is not supported in this browser.');
      return false;
    }

    const el = opts.element as (HTMLMediaElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    }) | null;

    if (!el) {
      setState('error');
      setErrorMessage('Start playing the broadcast before recording.');
      return false;
    }

    const captureFn = el.captureStream || el.mozCaptureStream;
    if (typeof captureFn !== 'function') {
      setState('error');
      setErrorMessage('This browser does not allow capturing live media streams.');
      return false;
    }

    let stream: MediaStream;
    try {
      stream = captureFn.call(el);
    } catch {
      setState('error');
      setErrorMessage('This broadcast cannot be recorded due to source permissions or DRM protection.');
      return false;
    }

    const isAudioOnly = opts.mediaType === 'radio-audio';
    const tracks = isAudioOnly ? stream.getAudioTracks() : stream.getTracks();
    if (!tracks || tracks.length === 0) {
      setState('error');
      setErrorMessage('No recordable stream track detected. Start playback first or try another channel.');
      return false;
    }

    try {
      const mimeType = getBestMimeType(isAudioOnly);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      metaRef.current = {
        title: opts.title,
        sourceName: opts.sourceName,
        mediaType: opts.mediaType,
        uid: opts.uid,
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        clearTimer();
        setState('error');
        setErrorMessage('Recording stopped unexpectedly due to stream restrictions.');
      };

      recorder.onstop = async () => {
        clearTimer();
        const meta = metaRef.current;
        const mime = recorder.mimeType || (isAudioOnly ? 'audio/webm' : 'video/webm');
        const blob = new Blob(chunksRef.current, { type: mime });
        if (!meta || blob.size === 0) {
          setState('error');
          setErrorMessage('Nothing could be captured from this protected broadcast.');
          return;
        }
        setState('saving');
        try {
          const saved = await saveRecordingToLibrary({
            uid: meta.uid,
            title: meta.title,
            sourceName: meta.sourceName,
            mediaType: meta.mediaType,
            durationSeconds: elapsedRef.current,
            blob,
          });
          setLastSaved(saved);
          setState('saved');
        } catch (err: any) {
          setState('error');
          setErrorMessage(err?.message || 'Could not save recording to your library.');
        }
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setState('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
      return true;
    } catch {
      setState('error');
      setErrorMessage('This media source blocks recording due to browser security or copyright rules.');
      return false;
    }
  }, []);

  const pauseRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      clearTimer();
      setState('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      setState('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
    }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && (rec.state === 'recording' || rec.state === 'paused')) {
      rec.stop();
    }
  }, []);

  const resetNotice = useCallback(() => {
    if (state === 'saved' || state === 'error') {
      setState('idle');
      setErrorMessage(null);
      setLastSaved(null);
      setElapsedSeconds(0);
    }
  }, [state]);

  return {
    state,
    elapsedSeconds,
    errorMessage,
    lastSaved,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetNotice,
  };
}
