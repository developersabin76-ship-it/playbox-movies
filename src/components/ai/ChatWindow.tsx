import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  History,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssistantLanguage,
  ChatMessageRecord,
  ChatThreadRecord,
} from '../../services/aiAssistantService';
import { AiCardNavigationHandlers } from './cards/AiCardRenderer';
import { ChatMessage } from './ChatMessage';
import { ChatInput } from './ChatInput';
import { QuickActions } from './QuickActions';
import { TypingIndicator } from './TypingIndicator';

interface ChatWindowProps {
  isOpen: boolean;
  isConfigured: boolean;
  assistantEnabled: boolean;
  voiceEnabled: boolean;
  persistenceEnabled: boolean;
  isSignedIn: boolean;
  userDisplayName?: string;
  currentPage: string;
  currentContentTitle?: string;
  language: AssistantLanguage;
  onChangeLanguage: (lang: AssistantLanguage) => void;
  welcomeMessage: string;
  quickSuggestions: string[];
  messages: ChatMessageRecord[];
  threads: ChatThreadRecord[];
  activeThreadId: string;
  inputValue: string;
  onChangeInput: (val: string) => void;
  isStreaming: boolean;
  streamStage: 'thinking' | 'searching';
  activeTools: string[];
  onSend: (overridePrompt?: string) => void;
  onStop: () => void;
  onRegenerate: () => void;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onClearHistory: () => void;
  onMinimize: () => void;
  onClose: () => void;
  cardHandlers: AiCardNavigationHandlers;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  isOpen,
  isConfigured,
  assistantEnabled,
  voiceEnabled,
  persistenceEnabled,
  isSignedIn,
  userDisplayName,
  currentPage,
  currentContentTitle,
  language,
  onChangeLanguage,
  welcomeMessage,
  quickSuggestions,
  messages,
  threads,
  activeThreadId,
  inputValue,
  onChangeInput,
  isStreaming,
  streamStage,
  activeTools,
  onSend,
  onStop,
  onRegenerate,
  onNewChat,
  onSelectThread,
  onDeleteThread,
  onClearHistory,
  onMinimize,
  onClose,
  cardHandlers,
}) => {
  const [showHistory, setShowHistory] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const container = scrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [isOpen, messages, isStreaming, showHistory]);

  if (!isOpen) return null;

  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'assistant') {
      lastAssistantIdx = i;
      break;
    }
  }

  const statusText = !assistantEnabled
    ? 'Paused by Admin'
    : !isConfigured
    ? 'API Key Needed'
    : 'Online';

  const statusDotClass = !assistantEnabled
    ? 'bg-amber-400'
    : !isConfigured
    ? 'bg-rose-400'
    : 'bg-emerald-400';

  const pageLabel = currentContentTitle
    ? `${currentPage.toUpperCase()} · ${currentContentTitle}`
    : `Viewing: ${currentPage.toUpperCase()}`;

  return (
    <section
      role="dialog"
      aria-label="PLAYBOX AI Assistant"
      className={`fixed z-50 flex flex-col overflow-hidden bg-[#070d1d]/96 backdrop-blur-2xl border border-cyan-500/35 shadow-[0_20px_70px_rgba(0,0,0,0.85)] transition-all ${
        isExpanded
          ? 'inset-3 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[540px] sm:h-[min(86vh,760px)] rounded-2xl'
          : 'inset-x-2 bottom-2 top-16 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[410px] sm:h-[min(80vh,630px)] rounded-2xl'
      }`}
    >
      {/* Header */}
      <header className="px-3.5 py-3 bg-[#09142b]/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/20 to-blue-600/30 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-white tracking-tight truncate">
              PLAYBOX AI
            </h2>
            <p className="text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
              <span className="truncate">
                {statusText} &middot; {isSignedIn ? userDisplayName || 'Signed In' : 'Guest'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Language switcher */}
          <div
            role="group"
            aria-label="Assistant language"
            className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 mr-1"
          >
            {(['auto', 'en', 'rw'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onChangeLanguage(lang)}
                className={`px-1.5 py-1 rounded text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                  language === lang
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          {persistenceEnabled && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-label="Toggle chat history"
              title="Chat history"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                showHistory
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <History className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onNewChat}
            aria-label="Start new chat"
            title="New chat"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Compact size' : 'Expand size'}
            title={isExpanded ? 'Compact view' : 'Expand view'}
            className="hidden sm:flex w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 items-center justify-center transition-colors cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize assistant"
            title="Minimize"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            title="Close"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-rose-500/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Active Page Context Bar */}
      <div className="px-3.5 py-1.5 bg-[#060d1f] border-b border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
        <span className="truncate">{pageLabel}</span>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-slate-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>{language === 'rw' ? 'Siba' : 'Clear'}</span>
          </button>
        )}
      </div>

      {/* Body: Either Thread History Drawer or Active Messages */}
      {showHistory ? (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              {isSignedIn ? 'Saved Conversations' : 'Session Conversations'}
            </h3>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
            >
              Back to chat
            </button>
          </div>

          {threads.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No saved chats yet. Start a conversation and PLAYBOX AI will keep it here.
            </p>
          ) : (
            <div className="space-y-1.5">
              {threads.map((thread) => {
                const isSelected = thread.id === activeThreadId;
                return (
                  <div
                    key={thread.id}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400/50'
                        : 'bg-slate-900/75 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectThread(thread.id);
                        setShowHistory(false);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-xs font-bold text-white truncate">{thread.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {thread.messages.length} messages &middot;{' '}
                        {new Date(thread.updatedAt).toLocaleDateString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteThread(thread.id)}
                      aria-label={`Delete conversation ${thread.title}`}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {!assistantEnabled && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3 py-2.5 text-xs text-amber-200">
              PLAYBOX AI is currently paused by the site administrator.
            </div>
          )}

          {assistantEnabled && !isConfigured && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-2.5 text-xs text-rose-200">
              PLAYBOX AI backend is not configured with a server GEMINI_API_KEY yet. Set GEMINI_API_KEY in the server environment to enable live AI replies.
            </div>
          )}

          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#0b162f]/95 border border-cyan-500/25 p-3.5 space-y-1.5">
                <p className="text-xs font-black text-cyan-300">
                  PLAYBOX AI &mdash; Your Smart Entertainment Assistant
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">{welcomeMessage}</p>
              </div>

              <QuickActions
                suggestions={quickSuggestions}
                currentPage={currentPage}
                language={language}
                disabled={isStreaming || !assistantEnabled}
                onSelectPrompt={(prompt) => onSend(prompt)}
              />
            </div>
          ) : (
            messages.map((msg, idx) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                language={language}
                voiceEnabled={voiceEnabled}
                isLastAssistant={idx === lastAssistantIdx}
                isStreaming={isStreaming}
                cardHandlers={cardHandlers}
                onRegenerate={onRegenerate}
                onRetryFailed={(prompt) => onSend(prompt)}
                onSelectFollowUp={(prompt) => onSend(prompt)}
              />
            ))
          )}

          {isStreaming && (
            <TypingIndicator
              stage={streamStage}
              tools={activeTools}
              language={language}
            />
          )}
        </div>
      )}

      {/* Input Footer */}
      <ChatInput
        value={inputValue}
        onChange={onChangeInput}
        onSubmit={() => onSend()}
        onStop={onStop}
        isStreaming={isStreaming}
        disabled={!assistantEnabled}
        voiceEnabled={voiceEnabled}
        language={language}
      />
    </section>
  );
};
