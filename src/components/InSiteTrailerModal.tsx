import React, { useEffect } from 'react';
import { X, Film, Play, Sparkles } from 'lucide-react';
import { getInSiteTrailerStream } from '../utils/trailerUtils';

interface InSiteTrailerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  trailerUrl?: string;
  posterUrl?: string;
  onWatchFullMovie?: () => void;
}

export const InSiteTrailerModal: React.FC<InSiteTrailerModalProps> = ({
  isOpen,
  onClose,
  title,
  trailerUrl,
  posterUrl,
  onWatchFullMovie,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const stream = getInSiteTrailerStream(trailerUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} Official Trailer`}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl bg-[#070d1c] border border-cyan-500/40 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(0,240,255,0.25)] flex flex-col"
      >
        {/* Top Header Strip */}
        <div className="p-4 sm:px-6 bg-[#040814] border-b border-cyan-900/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white truncate drop-shadow">
                {title} — Official Trailer
              </h3>
              <p className="text-[11px] text-cyan-300 font-mono flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_#00f0ff]" />
                In-App HD Stream • LIONEL STREAM
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
            title="Close Trailer (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Video Player Frame (16:9 Aspect Ratio) */}
        <div className="relative aspect-video w-full bg-black overflow-hidden flex items-center justify-center">
          {stream.isEmbed ? (
            <iframe
              src={stream.src}
              title={`${title} Trailer`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video
              src={stream.src}
              poster={posterUrl}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
          )}
        </div>

        {/* Bottom Actions Bar */}
        <div className="p-4 sm:px-6 bg-[#040814] border-t border-cyan-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-400">
            Streamed directly within website without leaving page.
          </span>

          <div className="flex items-center gap-2">
            {onWatchFullMovie && (
              <button
                onClick={() => {
                  onClose();
                  onWatchFullMovie();
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-xs shadow-lg shadow-cyan-500/30 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-slate-950" />
                <span>Watch Full Movie Now</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs transition-colors cursor-pointer"
            >
              Close Trailer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
