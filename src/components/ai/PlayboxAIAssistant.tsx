import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { MovieItem, SeriesItem, TVChannelItem } from '../../types';
import {
  AiAssistantSettingsConfig,
  AssistantLanguage,
  ChatMessageRecord,
  ChatThreadRecord,
  DEFAULT_AI_ASSISTANT_SETTINGS,
  MovieCardPayload,
  PlayboxNavTab,
  SeriesCardPayload,
  TvChannelCardPayload,
  deleteUserChatThread,
  fetchAiChatStatus,
  listUserChatThreads,
  loadGuestChatThreads,
  saveGuestChatThreads,
  saveUserChatThread,
  streamPlayboxAiChat,
  subscribeAiAssistantSettings,
} from '../../services/aiAssistantService';
import { ChatWindow } from './ChatWindow';
import { AiCardNavigationHandlers } from './cards/AiCardRenderer';

interface PlayboxAIAssistantProps {
  currentPage: string;
  currentContentTitle?: string;
  hasRadioMiniPlayer?: boolean;
  movies: MovieItem[];
  series: SeriesItem[];
  channels: TVChannelItem[];
  onOpenMovie: (movie: MovieItem) => void;
  onOpenSeries: (seriesItem: SeriesItem) => void;
  onOpenChannel: (channel: TVChannelItem) => void;
  onOpenMatch: (matchId: string) => void;
  onNavigateTab: (tab: PlayboxNavTab) => void;
  onSearchMovie: (query: string) => void;
}

function createNewThreadId(): string {
  return `thr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const PlayboxAIAssistant: React.FC<PlayboxAIAssistantProps> = ({
  currentPage,
  currentContentTitle,
  hasRadioMiniPlayer = false,
  movies,
  series,
  channels,
  onOpenMovie,
  onOpenSeries,
  onOpenChannel,
  onOpenMatch,
  onNavigateTab,
  onSearchMovie,
}) => {
  const { firebaseUser, profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [mascotImgFailed, setMascotImgFailed] = useState(false);
  const [settings, setSettings] = useState<AiAssistantSettingsConfig>(DEFAULT_AI_ASSISTANT_SETTINGS);
  const [isConfigured, setIsConfigured] = useState(true);
  const [language, setLanguage] = useState<AssistantLanguage>('auto');

  const [threads, setThreads] = useState<ChatThreadRecord[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(() => createNewThreadId());
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [inputValue, setInputValue] = useState('');

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStage, setStreamStage] = useState<'thinking' | 'searching'>('thinking');
  const [activeTools, setActiveTools] = useState<string[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);

  // Sync Firestore AI settings + backend status
  useEffect(() => {
    const unsub = subscribeAiAssistantSettings((cfg) => {
      setSettings(cfg);
    });
    fetchAiChatStatus()
      .then((status) => {
        setIsConfigured(status.configured);
      })
      .catch(() => {});

    return () => unsub();
  }, []);

  // Load saved threads for signed-in user or guest sessionStorage
  useEffect(() => {
    let active = true;
    if (!settings.persistenceEnabled) {
      setThreads([]);
      return;
    }

    if (firebaseUser) {
      listUserChatThreads(firebaseUser.uid)
        .then((loaded) => {
          if (active) setThreads(loaded);
        })
        .catch(() => {});
    } else {
      setThreads(loadGuestChatThreads());
    }
    return () => {
      active = false;
    };
  }, [firebaseUser, settings.persistenceEnabled]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      isSubmittingRef.current = false;
    };
  }, []);

  const persistCurrentMessages = useCallback(
    async (threadId: string, nextMessages: ChatMessageRecord[], lang: AssistantLanguage) => {
      if (!settings.persistenceEnabled) return;
      const validMsgs = nextMessages.filter((m) => !m.error && m.text.trim().length > 0);
      if (validMsgs.length === 0) return;

      const firstUserMsg = validMsgs.find((m) => m.role === 'user')?.text || 'PLAYBOX Chat';
      const now = new Date().toISOString();

      const record: ChatThreadRecord = {
        id: threadId,
        uid: firebaseUser?.uid || 'guest',
        title: firstUserMsg.slice(0, 70),
        language: lang,
        messages: validMsgs.slice(-40).map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          createdAt: m.createdAt,
          ...(m.detectedLanguage ? { detectedLanguage: m.detectedLanguage } : {}),
        })),
        createdAt: validMsgs[0]?.createdAt || now,
        updatedAt: now,
      };

      setThreads((prev) => {
        const filtered = prev.filter((t) => t.id !== threadId);
        const updated = [record, ...filtered].slice(0, 15);
        if (!firebaseUser) {
          saveGuestChatThreads(updated);
        }
        return updated;
      });

      if (firebaseUser) {
        await saveUserChatThread(firebaseUser.uid, record).catch(() => {});
      }
    },
    [firebaseUser, settings.persistenceEnabled]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    isSubmittingRef.current = false;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (overridePrompt?: string, baseMessagesOverride?: ChatMessageRecord[]) => {
      const prompt = (overridePrompt ?? inputValue).trim();
      if (!prompt || isStreaming || isSubmittingRef.current || !settings.enabled) return;

      isSubmittingRef.current = true;
      if (!overridePrompt) setInputValue('');

      const workingMessages = baseMessagesOverride ?? messages;
      const userMessage: ChatMessageRecord = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: prompt,
        createdAt: new Date().toISOString(),
      };

      const assistantId = `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const placeholderAssistant: ChatMessageRecord = {
        id: assistantId,
        role: 'assistant',
        text: '',
        createdAt: new Date().toISOString(),
      };

      const historyPayload = workingMessages
        .filter((m) => !m.error && m.text.trim().length > 0)
        .slice(-settings.maxTurnsPerThread)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages([...workingMessages, userMessage, placeholderAssistant]);
      setIsStreaming(true);
      setStreamStage('thinking');
      setActiveTools([]);

      const controller = new AbortController();
      abortRef.current = controller;

      let firebaseIdToken: string | null = null;
      if (firebaseUser) {
        try {
          firebaseIdToken = await firebaseUser.getIdToken();
        } catch {
          firebaseIdToken = null;
        }
      }

      let streamedText = '';

      try {
        await streamPlayboxAiChat({
          threadId: activeThreadId,
          message: prompt,
          history: historyPayload,
          language,
          currentPage,
          currentContentTitle,
          firebaseIdToken,
          signal: controller.signal,
          onStatus: (stage, tools) => {
            setStreamStage(stage);
            if (tools && tools.length > 0) {
              setActiveTools(tools);
            }
          },
          onDelta: (deltaText) => {
            streamedText += deltaText;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: streamedText } : m))
            );
          },
          onDone: (payload) => {
            const completedAssistant: ChatMessageRecord = {
              id: assistantId,
              role: 'assistant',
              text: payload.text || streamedText,
              createdAt: new Date().toISOString(),
              cards: payload.cards,
              suggestedFollowUps: payload.suggestedFollowUps,
              detectedLanguage: payload.detectedLanguage,
              toolsUsed: payload.toolsUsed,
            };

            const finalList = [...workingMessages, userMessage, completedAssistant];
            setMessages(finalList);
            setIsStreaming(false);
            abortRef.current = null;
            isSubmittingRef.current = false;
            void persistCurrentMessages(activeThreadId, finalList, language);
          },
          onError: (err) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      text: '',
                      error: err.message,
                      errorCode: err.code,
                      retryAfter: err.retryAfter,
                      failedPrompt: prompt,
                    }
                  : m
              )
            );
            if (err.code === 'MISSING_API_KEY') {
              setIsConfigured(false);
            }
            setIsStreaming(false);
            abortRef.current = null;
            isSubmittingRef.current = false;
          },
        });
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [
      activeThreadId,
      currentContentTitle,
      currentPage,
      firebaseUser,
      inputValue,
      isStreaming,
      language,
      messages,
      persistCurrentMessages,
      settings.enabled,
      settings.maxTurnsPerThread,
    ]
  );

  const handleRegenerate = useCallback(() => {
    if (isStreaming || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const prompt = messages[lastUserIdx].text;
    const priorMessages = messages.slice(0, lastUserIdx);
    void sendMessage(prompt, priorMessages);
  }, [isStreaming, messages, sendMessage]);

  const handleNewChat = useCallback(() => {
    handleStop();
    setActiveThreadId(createNewThreadId());
    setMessages([]);
  }, [handleStop]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      handleStop();
      const target = threads.find((t) => t.id === threadId);
      if (!target) return;
      setActiveThreadId(target.id);
      setLanguage(target.language || 'auto');
      setMessages(
        target.messages.map((m) => ({
          id: m.id,
          role: m.role,
          text: m.text,
          createdAt: m.createdAt,
          detectedLanguage: m.detectedLanguage,
        }))
      );
    },
    [handleStop, threads]
  );

  const handleDeleteThread = useCallback(
    async (threadId: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId);
        if (!firebaseUser) {
          saveGuestChatThreads(next);
        }
        return next;
      });
      if (activeThreadId === threadId) {
        setActiveThreadId(createNewThreadId());
        setMessages([]);
      }
      if (firebaseUser) {
        await deleteUserChatThread(firebaseUser.uid, threadId).catch(() => {});
      }
    },
    [activeThreadId, firebaseUser]
  );

  const handleClearHistory = useCallback(() => {
    handleStop();
    setMessages([]);
    if (activeThreadId) {
      void handleDeleteThread(activeThreadId);
    }
  }, [activeThreadId, handleDeleteThread, handleStop]);

  // Wire card navigation cleanly back into App.tsx
  const cardHandlers = useMemo<AiCardNavigationHandlers>(
    () => ({
      onSelectMovie: (card: MovieCardPayload) => {
        const localMatch =
          movies.find((m) => m.id === card.id) ||
          movies.find((m) => m.title.toLowerCase() === card.title.toLowerCase());
        if (localMatch) {
          onOpenMovie(localMatch);
        } else {
          onSearchMovie(card.title);
        }
        if (window.innerWidth < 640) setIsOpen(false);
      },
      onSelectSeries: (card: SeriesCardPayload) => {
        const localMatch =
          series.find((s) => s.id === card.id) ||
          series.find((s) => s.title.toLowerCase() === card.title.toLowerCase());
        if (localMatch) {
          onOpenSeries(localMatch);
        } else {
          onSearchMovie(card.title);
        }
        if (window.innerWidth < 640) setIsOpen(false);
      },
      onSelectChannel: (card: TvChannelCardPayload) => {
        const localMatch =
          channels.find((c) => c.id === card.id) ||
          channels.find((c) => c.name.toLowerCase() === card.name.toLowerCase());
        if (localMatch) {
          onOpenChannel(localMatch);
        } else {
          onNavigateTab('channels');
        }
        if (window.innerWidth < 640) setIsOpen(false);
      },
      onOpenMatch: (matchId: string) => {
        onOpenMatch(matchId);
        if (window.innerWidth < 640) setIsOpen(false);
      },
      onOpenMembership: () => {
        onNavigateTab('membership');
        if (window.innerWidth < 640) setIsOpen(false);
      },
      onNavigateTab: (tab: PlayboxNavTab) => {
        onNavigateTab(tab);
        if (window.innerWidth < 640) setIsOpen(false);
      },
    }),
    [
      channels,
      movies,
      onNavigateTab,
      onOpenChannel,
      onOpenMatch,
      onOpenMovie,
      onOpenSeries,
      onSearchMovie,
      series,
    ]
  );

  const activeWelcome =
    language === 'rw' ? settings.welcomeMessageRw : settings.welcomeMessageEn;

  const launcherBottomClass = hasRadioMiniPlayer
    ? 'bottom-24 right-4 md:bottom-24 md:right-5'
    : 'bottom-5 right-4 md:bottom-5 md:right-5';

  return (
    <>
      {!isOpen && (
        <div
          className={`fixed z-40 group flex items-center gap-3 ${launcherBottomClass}`}
        >
          {/* Hover-only label */}
          <span
            aria-hidden="true"
            className="pointer-events-none select-none opacity-0 translate-x-2 scale-95 group-hover:opacity-100 group-hover:translate-x-0 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:translate-x-0 group-focus-within:scale-100 transition-all duration-200 ease-out px-3.5 py-2 rounded-xl bg-[#071126]/95 backdrop-blur-xl border border-cyan-400/55 shadow-[0_10px_28px_rgba(0,0,0,0.7)] text-xs font-extrabold tracking-tight text-white whitespace-nowrap"
          >
            Ask PLAYBOX AI
          </span>

          {/* Popping Mascot Launcher Button */}
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Ask PLAYBOX AI"
            title="Ask PLAYBOX AI"
            className="relative w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-full p-[2px] bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-600 shadow-[0_10px_32px_rgba(6,182,212,0.5)] hover:shadow-[0_12px_38px_rgba(34,211,238,0.75)] transition-transform duration-200 hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 cursor-pointer animate-[bounce_3s_ease-in-out_infinite] group-hover:animate-none motion-reduce:animate-none"
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-cyan-400/25 animate-ping motion-reduce:animate-none pointer-events-none"
            />
            <div className="relative w-full h-full rounded-full overflow-hidden bg-[#060f24] flex items-center justify-center">
              {mascotImgFailed ? (
                <Bot className="w-7 h-7 text-cyan-300" />
              ) : (
                <img
                  src="/assets/aistudio/Neon_AI_Mascot_Showcase_Grid_496ede48.png"
                  alt="PLAYBOX AI"
                  onError={() => setMascotImgFailed(true)}
                  className="w-full h-full object-cover object-[50%_18%] scale-[1.14] select-none pointer-events-none"
                />
              )}
            </div>
          </button>
        </div>
      )}

      <ChatWindow
        isOpen={isOpen}
        isConfigured={isConfigured}
        assistantEnabled={settings.enabled}
        voiceEnabled={settings.voiceEnabled}
        persistenceEnabled={settings.persistenceEnabled}
        isSignedIn={Boolean(firebaseUser)}
        userDisplayName={profile?.displayName || firebaseUser?.displayName || undefined}
        currentPage={currentPage}
        currentContentTitle={currentContentTitle}
        language={language}
        onChangeLanguage={setLanguage}
        welcomeMessage={activeWelcome}
        quickSuggestions={settings.quickSuggestions}
        messages={messages}
        threads={threads}
        activeThreadId={activeThreadId}
        inputValue={inputValue}
        onChangeInput={setInputValue}
        isStreaming={isStreaming}
        streamStage={streamStage}
        activeTools={activeTools}
        onSend={(prompt) => void sendMessage(prompt)}
        onStop={handleStop}
        onRegenerate={handleRegenerate}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onDeleteThread={(id) => void handleDeleteThread(id)}
        onClearHistory={handleClearHistory}
        onMinimize={() => setIsOpen(false)}
        onClose={() => setIsOpen(false)}
        cardHandlers={cardHandlers}
      />
    </>
  );
};
