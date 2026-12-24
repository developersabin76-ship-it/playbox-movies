import React, { useState, useRef, useEffect } from 'react';
import {
  MoreHorizontal,
  Download,
  Circle,
  Pause,
  Play,
  Square,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info,
} from 'lucide-react';
import { RecorderState } from '../hooks/useMediaRecorder';
import { formatDuration } from '../services/recordingsService';

interface MediaActionsMenuProps {
  /** Direct HTTPS media URL when downloading is permitted by source. */
  downloadUrl?: string;
  downloadFilename?: string;
  /** Optional explanation when download isn't permitted (e.g. YouTube embeds / DRM). */
  downloadUnavailableReason?: string;
  /** Enable recording controls (TV / Radio). */
  canRecord?: boolean;
  recordLabel?: string;
  recorderState?: RecorderState;
  elapsedSeconds?: number;
  recorderError?: string | null;
  onStartRecord?: () => void;
  onPauseRecord?: () => void;
  onResumeRecord?: () => void;
  onStopRecord?: () => void;
  onResetNotice?: () => void;
}

export const MediaActionsMenu: React.FC<MediaActionsMenuProps> = ({
  downloadUrl,
  downloadFilename = 'playbox-media.mp4',
  downloadUnavailableReason,
  canRecord = false,
  recordLabel = 'Record',
  recorderState = 'idle',
  elapsedSeconds = 0,
  recorderError,
  onStartRecord,
  onPauseRecord,
  onResumeRecord,
  onStopRecord,
  onResetNotice,
}) => {
  const [open, setOpen] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const isDirectDownloadable = Boolean(
    downloadUrl &&
      (downloadUrl.startsWith('https://') || downloadUrl.startsWith('http://') || downloadUrl.startsWith('/api/')) &&
      !downloadUrl.includes('youtube.com') &&
      !downloadUrl.includes('youtu.be') &&
      !downloadUrl.includes('youtube-nocookie.com') &&
      !downloadUrl.includes('vimeo.com') &&
      !downloadUrl.includes('.m3u8')
  );

  const handleDownload = async () => {
    if (!isDirectDownloadable || !downloadUrl) {
      setDownloadMsg(
        downloadUnavailableReason || 'This media cannot be downloaded directly due to source terms.'
      );
      return;
    }
    setIsDownloading(true);
    setDownloadMsg(null);
    try {
      const resp = await fetch(downloadUrl);
      if (!resp.ok) throw new Error('Source denied direct download');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setDownloadMsg('Download started.');
    } catch {
      setDownloadMsg('This source does not permit direct file downloads.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div ref={menuRef} className="relative inline-flex items-center gap-2">
      {/* Subtle non-obstructing status pill outside video frame */}
      {recorderState === 'recording' && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[10px] font-black font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
          REC {formatDuration(elapsedSeconds)}
        </span>
      )}
      {recorderState === 'paused' && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black font-mono">
          PAUSED {formatDuration(elapsedSeconds)}
        </span>
      )}
      {recorderState === 'saving' && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[10px] font-bold">
          <Loader2 className="w-3 h-3 animate-spin" /> Saving...
        </span>
      )}
      {recorderState === 'saved' && (
        <button
          type="button"
          onClick={onResetNotice}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold cursor-pointer"
          title="Saved to Account → Recordings"
        >
          <CheckCircle2 className="w-3 h-3" /> Saved to Library
        </button>
      )}

      {/* Discreet More Options button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More media options"
        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/10 hover:border-cyan-400/40 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <MoreHorizontal className="w-4 h-4 text-cyan-300" />
        <span className="hidden sm:inline">Options</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-[#071022]/98 backdrop-blur-xl border border-blue-500/35 shadow-2xl p-2 z-50 space-y-1 text-xs">
          {/* Recording Controls */}
          {canRecord && (
            <div className="p-2 rounded-xl bg-slate-950/70 border border-white/5 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {recordLabel}
              </p>

              {recorderState === 'idle' || recorderState === 'saved' || recorderState === 'error' ? (
                <button
                  type="button"
                  onClick={() => {
                    onStartRecord?.();
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Circle className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                  Start Recording
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  {recorderState === 'recording' ? (
                    <button
                      type="button"
                      onClick={onPauseRecord}
                      className="flex-1 px-2.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  ) : recorderState === 'paused' ? (
                    <button
                      type="button"
                      onClick={onResumeRecord}
                      className="flex-1 px-2.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      onStopRecord?.();
                      setOpen(false);
                    }}
                    className="flex-1 px-2.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-white" /> Stop &amp; Save
                  </button>
                </div>
              )}

              {recorderError && (
                <p className="text-[11px] text-rose-300 flex items-start gap-1 leading-snug">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{recorderError}</span>
                </p>
              )}

              <p className="text-[10px] text-slate-500 leading-snug">
                Saved to your Account → Recordings library when supported by the broadcast.
              </p>
            </div>
          )}

          {/* Download Action */}
          <button
            type="button"
            disabled={isDownloading}
            onClick={handleDownload}
            className={`w-full px-3 py-2.5 rounded-xl font-bold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              isDirectDownloadable
                ? 'hover:bg-white/10 text-slate-100'
                : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {isDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
              ) : (
                <Download className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span>{isDirectDownloadable ? 'Download Video' : 'Download Unavailable'}</span>
            </span>
          </button>

          {downloadMsg && (
            <div className="px-2.5 py-2 rounded-lg bg-slate-950/80 border border-white/10 text-[11px] text-slate-300 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <span>{downloadMsg}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
