import React, { useState, useEffect, useCallback } from 'react';
import {
  Video,
  Radio,
  Download,
  Trash2,
  Play,
  X,
  Loader2,
  FolderOpen,
} from 'lucide-react';
import {
  RecordingRecord,
  listUserRecordings,
  getRecordingBlob,
  deleteRecordingFromLibrary,
  triggerBlobDownload,
  formatBytes,
  formatDuration,
} from '../services/recordingsService';

interface RecordingsLibrarySectionProps {
  uid?: string | null;
}

export const RecordingsLibrarySection: React.FC<RecordingsLibrarySectionProps> = ({ uid }) => {
  const [recordings, setRecordings] = useState<RecordingRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [playing, setPlaying] = useState<{ rec: RecordingRecord; url: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    const list = await listUserRecordings(uid);
    setRecordings(list);
    setIsLoading(false);
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (playing?.url) URL.revokeObjectURL(playing.url);
    };
  }, [playing]);

  const handlePlay = async (rec: RecordingRecord) => {
    setNotice(null);
    const blob = await getRecordingBlob(rec.id);
    if (!blob) {
      setNotice('This recording file is stored on the device where it was recorded.');
      return;
    }
    if (playing?.url) URL.revokeObjectURL(playing.url);
    setPlaying({ rec, url: URL.createObjectURL(blob) });
  };

  const handleDownload = async (rec: RecordingRecord) => {
    setNotice(null);
    const blob = await getRecordingBlob(rec.id);
    if (!blob) {
      setNotice('Recording file not found on this device.');
      return;
    }
    const ext = rec.mimeType.includes('mp4')
      ? 'mp4'
      : rec.mimeType.includes('ogg')
      ? 'ogg'
      : 'webm';
    triggerBlobDownload(blob, `${rec.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`);
  };

  const handleDelete = async (rec: RecordingRecord) => {
    await deleteRecordingFromLibrary(rec.id, uid);
    setRecordings((prev) => prev.filter((x) => x.id !== rec.id));
    if (playing?.rec.id === rec.id) {
      URL.revokeObjectURL(playing.url);
      setPlaying(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-white">My Recordings</h3>
          <p className="text-xs text-slate-400">
            Your saved Live TV clips and FM Radio audio recordings.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400">{recordings.length} saved</span>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-400/35 text-xs text-amber-200">
          {notice}
        </div>
      )}

      {playing && (
        <div className="rounded-2xl bg-slate-950 border border-cyan-400/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-white truncate">{playing.rec.title}</p>
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(playing.url);
                setPlaying(null);
              }}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {playing.rec.mediaType === 'radio-audio' ? (
            <audio src={playing.url} controls autoPlay className="w-full" />
          ) : (
            <video src={playing.url} controls autoPlay playsInline className="w-full max-h-80 rounded-xl bg-black" />
          )}
        </div>
      )}

      {isLoading ? (
        <div className="p-10 flex justify-center">
          <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
        </div>
      ) : recordings.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-950/60 border border-white/10 text-center space-y-2">
          <FolderOpen className="w-7 h-7 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-white">No recordings saved yet</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Use the Options menu under Live TV or FM Radio to record supported broadcasts directly to your personal library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {recordings.map((rec) => {
            const isAudio = rec.mediaType === 'radio-audio';
            return (
              <div
                key={rec.id}
                className="p-3.5 rounded-2xl bg-slate-950/75 border border-white/10 flex items-center gap-3"
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isAudio
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-400/30'
                      : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                  }`}
                >
                  {isAudio ? <Radio className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{rec.title}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                    {formatDuration(rec.durationSeconds)} · {formatBytes(rec.sizeBytes)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePlay(rec)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/25 text-cyan-300 cursor-pointer"
                    title="Play"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(rec)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                    title="Download"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rec)}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
