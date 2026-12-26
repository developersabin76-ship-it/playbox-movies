import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  RefreshCw,
  RotateCcw,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AssistantLanguage, ChatMessageRecord } from '../../services/aiAssistantService';
import { AiCardNavigationHandlers, AiCardRenderer } from './cards/AiCardRenderer';

interface ChatMessageProps {
  message: ChatMessageRecord;
  language: AssistantLanguage;
  voiceEnabled: boolean;
  isLastAssistant: boolean;
  isStreaming: boolean;
  cardHandlers: AiCardNavigationHandlers;
  onRegenerate: () => void;
  onRetryFailed: (prompt: string) => void;
  onSelectFollowUp: (prompt: string) => void;
}

/**
 * Render plain text safely with React elements only (no dangerouslySetInnerHTML).
 * Supports clean paragraph breaks, bullet points, and bold **segments**.
 */
function renderSafeFormattedLines(text: string): React.ReactNode {
  const lines = text.split('\n');

  const renderInlineBold = (segment: string, keyPrefix: string) => {
    const parts = segment.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
    });
  };

  return lines.map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={`sp-${index}`} className="h-2" />;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      return (
        <div key={`li-${index}`} className="flex items-start gap-2 pl-1">
          <span className="text-cyan-400 font-bold leading-relaxed select-none">&bull;</span>
          <span className="leading-relaxed">{renderInlineBold(bulletMatch[1], `li-${index}`)}</span>
        </div>
      );
    }

    return (
      <p key={`p-${index}`} className="leading-relaxed">
        {renderInlineBold(line, `p-${index}`)}
      </p>
    );
  });
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  language,
  voiceEnabled,
  isLastAssistant,
  isStreaming,
  cardHandlers,
  onRegenerate,
  onRetryFailed,
  onSelectFollowUp,
}) => {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const isUser = message.role === 'user';
  const speechSupported =
    voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts; ignore silently
    }
  };

  const handleToggleSpeak = () => {
    if (!speechSupported) return;
    try {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message.text);
      utterance.lang = message.detectedLanguage === 'rw' ? 'rw-RW' : 'en-US';
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="flex items-end gap-2 max-w-[86%]">
          <div className="rounded-2xl rounded-br-md bg-gradient-to-br from-cyan-500/20 to-blue-600/25 border border-cyan-400/35 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-100 whitespace-pre-wrap break-words">
            {message.text}
          </div>
          <div className="w-7 h-7 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-slate-300" />
          </div>
        </div>
      </div>
    );
  }

  const timeLabel = (() => {
    try {
      return new Date(message.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  })();

  const langTag = message.detectedLanguage === 'rw' ? 'RW' : 'EN';

  return (
    <div className="flex items-start gap-2.5 max-w-[96%]">
      <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0 mt-0.5">
        <Bot className="w-4 h-4 text-cyan-300" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 px-0.5">
          <span className="font-semibold text-cyan-300/90">
            PLAYBOX AI &middot; {langTag}
          </span>
          {timeLabel && <span className="tabular-nums">{timeLabel}</span>}
        </div>

        <div
          className={`rounded-2xl rounded-tl-md px-3.5 py-2.5 text-xs sm:text-[13px] border ${
            message.error
              ? 'bg-rose-950/35 border-rose-500/40 text-rose-100'
              : 'bg-[#0b162f]/95 border-slate-800 text-slate-200'
          }`}
        >
          {message.error ? (
            <div className="space-y-2">
              <div className="flex items-start gap-2 text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{message.error}</p>
              </div>
              {message.failedPrompt && (
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => onRetryFailed(message.failedPrompt!)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{language === 'rw' ? 'Ongera ugerageze' : 'Retry'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1 break-words">
              {message.text ? renderSafeFormattedLines(message.text) : null}
            </div>
          )}

          {message.cards && message.cards.length > 0 && (
            <AiCardRenderer
              cards={message.cards}
              language={language}
              handlers={cardHandlers}
            />
          )}
        </div>

        {!message.error && message.text && !isStreaming && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5">
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy response"
              className="px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white hover:bg-slate-800/80 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleSpeak}
                aria-label={isSpeaking ? 'Stop reading aloud' : 'Read aloud'}
                className="px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white hover:bg-slate-800/80 inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="w-3 h-3 text-cyan-300" />
                    <span className="text-cyan-300">Stop audio</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3 h-3" />
                    <span>Listen</span>
                  </>
                )}
              </button>
            )}

            {isLastAssistant && (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate response"
                className="px-2 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white hover:bg-slate-800/80 inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{language === 'rw' ? 'Ongera' : 'Regenerate'}</span>
              </button>
            )}
          </div>
        )}

        {!isStreaming &&
          isLastAssistant &&
          message.suggestedFollowUps &&
          message.suggestedFollowUps.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {message.suggestedFollowUps.slice(0, 3).map((followUp) => (
                <button
                  key={followUp}
                  type="button"
                  onClick={() => onSelectFollowUp(followUp)}
                  className="text-left rounded-lg bg-slate-900/90 hover:bg-[#10203d] border border-slate-800 hover:border-cyan-500/45 px-2.5 py-1.5 text-[11px] text-cyan-200 transition-colors cursor-pointer"
                >
                  {followUp}
                </button>
              ))}
            </div>
          )}
      </div>
    </div>
  );
};
