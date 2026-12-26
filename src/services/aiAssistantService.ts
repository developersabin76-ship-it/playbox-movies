import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  handleFirestoreError,
  OperationType,
} from './firebase';

export type AssistantLanguage = 'auto' | 'en' | 'rw';

export type PlayboxNavTab =
  | 'home'
  | 'movies'
  | 'series'
  | 'channels'
  | 'matches'
  | 'news'
  | 'radio'
  | 'trending'
  | 'search'
  | 'categories'
  | 'watchlist'
  | 'membership'
  | 'advertise'
  | 'account';

export interface MovieCardPayload {
  kind: 'movie';
  id: string;
  title: string;
  posterUrl?: string;
  backdropUrl?: string;
  year?: number | string;
  rating?: number;
  genres?: string[];
  language?: string;
  director?: string;
  access?: 'FREE' | 'PREMIUM';
  isAgasobanuye?: boolean;
  onPlaybox: boolean;
  description?: string;
}

export interface SeriesCardPayload {
  kind: 'series';
  id: string;
  title: string;
  posterUrl?: string;
  year?: number | string;
  rating?: number;
  genres?: string[];
  language?: string;
  seasonsCount?: number;
  episodesCount?: number;
  onPlaybox: boolean;
  description?: string;
}

export interface TvChannelCardPayload {
  kind: 'channel';
  id: string;
  name: string;
  logo?: string;
  country?: string;
  countryCode?: string;
  category?: string;
  streamUrl?: string;
  isLive?: boolean;
}

export interface RadioStationCardPayload {
  kind: 'radio';
  stationuuid: string;
  name: string;
  favicon?: string;
  frequency?: string;
  country?: string;
  category?: string;
  url_resolved: string;
  description?: string;
}

export interface FootballMatchCardPayload {
  kind: 'football_match';
  id: string;
  competition: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: number | null;
  awayScore?: number | null;
  status: 'LIVE' | 'SCHEDULED' | 'FINISHED';
  minuteOrTime?: string;
  homeLogo?: string;
  awayLogo?: string;
}

export interface MembershipCardPayload {
  kind: 'membership';
  freePlanName: string;
  freePlanTagline: string;
  freeBenefits: string[];
  plusPlanName: string;
  plusPlanTagline: string;
  plusPriceUsd: number;
  plusPriceRwf: number;
  plusBillingPeriod: string;
  plusAvailable: boolean;
  launchMode: boolean;
  comingSoonMessage: string;
  plusBenefits: string[];
}

export interface NavigationCardPayload {
  kind: 'navigation';
  tab: PlayboxNavTab;
  routePath: string;
  label: string;
  labelRw: string;
  description: string;
}

export type AiCardItem =
  | MovieCardPayload
  | SeriesCardPayload
  | TvChannelCardPayload
  | RadioStationCardPayload
  | FootballMatchCardPayload
  | MembershipCardPayload
  | NavigationCardPayload;

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  cards?: AiCardItem[];
  suggestedFollowUps?: string[];
  detectedLanguage?: 'en' | 'rw';
  toolsUsed?: string[];
  error?: string;
  errorCode?: string;
  retryAfter?: number;
  failedPrompt?: string;
}

export interface ChatThreadRecord {
  id: string;
  uid: string;
  title: string;
  language: AssistantLanguage;
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    text: string;
    createdAt: string;
    detectedLanguage?: 'en' | 'rw';
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface AiAssistantSettingsConfig {
  id: string;
  enabled: boolean;
  voiceEnabled: boolean;
  persistenceEnabled: boolean;
  welcomeMessageEn: string;
  welcomeMessageRw: string;
  defaultLanguage: AssistantLanguage;
  maxTurnsPerThread: number;
  quickSuggestions: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface AiChatStatusResponse {
  configured: boolean;
  model: string;
  assistantEnabled: boolean;
  voiceEnabled: boolean;
  persistenceEnabled: boolean;
  defaultLanguage: AssistantLanguage;
  maxTurnsPerThread: number;
}

export interface AiUsageResponse {
  configured: boolean;
  model: string;
  summary: {
    totalRequests: number;
    totalToolCalls: number;
    totalErrors: number;
    estimatedTokens: number;
    rwRequests: number;
    enRequests: number;
  };
  daily: Array<{
    day_key: string;
    total_requests: number;
    tool_calls: number;
    error_count: number;
    estimated_tokens: number;
    rw_requests: number;
    en_requests: number;
  }>;
}

export const AI_SETTINGS_COLLECTION = 'AiAssistantSettings';
export const AI_SETTINGS_DOC_ID = 'global';
const GUEST_THREADS_STORAGE_KEY = 'playbox_ai_guest_threads_v1';

export const DEFAULT_AI_ASSISTANT_SETTINGS: AiAssistantSettingsConfig = {
  id: AI_SETTINGS_DOC_ID,
  enabled: true,
  voiceEnabled: true,
  persistenceEnabled: true,
  welcomeMessageEn:
    'Ask me about movies, Agasobanuye releases, Live TV, FM radio, live football scores, or how to navigate PLAYBOX.',
  welcomeMessageRw:
    'Mbaza ibijyanye na filime, Agasobanuye, Televiziyo zikora, Radiyo FM, imikino y’umupira iri kuba, cyangwa uko ukoresha PLAYBOX.',
  defaultLanguage: 'auto',
  maxTurnsPerThread: 24,
  quickSuggestions: [
    'Recommend top Agasobanuye movies',
    'Any live football matches right now?',
    'Show Rwandan FM radio stations',
    'Nyereka filime zigezweho ubu',
    'Tell me about PLAYBOX PLUS pricing',
    'How do I advertise on PLAYBOX?',
  ],
};

export function normalizeAiAssistantSettings(
  raw?: Partial<AiAssistantSettingsConfig> | null
): AiAssistantSettingsConfig {
  if (!raw) return DEFAULT_AI_ASSISTANT_SETTINGS;
  const suggestions = Array.isArray(raw.quickSuggestions)
    ? raw.quickSuggestions
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 120))
        .slice(0, 8)
    : DEFAULT_AI_ASSISTANT_SETTINGS.quickSuggestions;

  return {
    id: AI_SETTINGS_DOC_ID,
    enabled:
      typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_AI_ASSISTANT_SETTINGS.enabled,
    voiceEnabled:
      typeof raw.voiceEnabled === 'boolean'
        ? raw.voiceEnabled
        : DEFAULT_AI_ASSISTANT_SETTINGS.voiceEnabled,
    persistenceEnabled:
      typeof raw.persistenceEnabled === 'boolean'
        ? raw.persistenceEnabled
        : DEFAULT_AI_ASSISTANT_SETTINGS.persistenceEnabled,
    welcomeMessageEn:
      String(raw.welcomeMessageEn || DEFAULT_AI_ASSISTANT_SETTINGS.welcomeMessageEn).slice(0, 400),
    welcomeMessageRw:
      String(raw.welcomeMessageRw || DEFAULT_AI_ASSISTANT_SETTINGS.welcomeMessageRw).slice(0, 400),
    defaultLanguage:
      raw.defaultLanguage === 'en' || raw.defaultLanguage === 'rw' ? raw.defaultLanguage : 'auto',
    maxTurnsPerThread:
      typeof raw.maxTurnsPerThread === 'number' &&
      raw.maxTurnsPerThread >= 4 &&
      raw.maxTurnsPerThread <= 40
        ? raw.maxTurnsPerThread
        : DEFAULT_AI_ASSISTANT_SETTINGS.maxTurnsPerThread,
    quickSuggestions:
      suggestions.length > 0 ? suggestions : DEFAULT_AI_ASSISTANT_SETTINGS.quickSuggestions,
    updatedAt: raw.updatedAt ? String(raw.updatedAt).slice(0, 64) : undefined,
    updatedBy: raw.updatedBy ? String(raw.updatedBy).slice(0, 128) : undefined,
  };
}

export async function fetchAiAssistantSettings(): Promise<AiAssistantSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID));
    if (!snap.exists()) return DEFAULT_AI_ASSISTANT_SETTINGS;
    return normalizeAiAssistantSettings(snap.data() as Partial<AiAssistantSettingsConfig>);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `${AI_SETTINGS_COLLECTION}/${AI_SETTINGS_DOC_ID}`
    );
    return DEFAULT_AI_ASSISTANT_SETTINGS;
  }
}

export function subscribeAiAssistantSettings(
  onUpdate: (cfg: AiAssistantSettingsConfig) => void
): () => void {
  return onSnapshot(
    doc(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_AI_ASSISTANT_SETTINGS);
      } else {
        onUpdate(normalizeAiAssistantSettings(snap.data() as Partial<AiAssistantSettingsConfig>));
      }
    },
    () => {
      onUpdate(DEFAULT_AI_ASSISTANT_SETTINGS);
    }
  );
}

export async function saveAiAssistantSettings(
  config: AiAssistantSettingsConfig,
  adminUid?: string
): Promise<AiAssistantSettingsConfig> {
  const payload = normalizeAiAssistantSettings({
    ...config,
    id: AI_SETTINGS_DOC_ID,
    updatedAt: new Date().toISOString(),
    ...(adminUid ? { updatedBy: adminUid } : {}),
  });
  const docPath = `${AI_SETTINGS_COLLECTION}/${AI_SETTINGS_DOC_ID}`;
  try {
    await setDoc(doc(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID), payload, { merge: true });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
    throw err;
  }
}

export async function fetchAiChatStatus(): Promise<AiChatStatusResponse> {
  try {
    const res = await fetch('/api/ai/chat/status');
    if (!res.ok) throw new Error('Status unavailable');
    return (await res.json()) as AiChatStatusResponse;
  } catch {
    return {
      configured: false,
      model: 'gemini-3.5-flash-lite',
      assistantEnabled: true,
      voiceEnabled: true,
      persistenceEnabled: true,
      defaultLanguage: 'auto',
      maxTurnsPerThread: 24,
    };
  }
}

export async function fetchAiUsageStats(
  firebaseIdToken?: string | null,
  portalToken?: string | null
): Promise<AiUsageResponse> {
  const headers: Record<string, string> = {};
  if (firebaseIdToken) headers.Authorization = `Bearer ${firebaseIdToken}`;
  if (portalToken) headers['X-Admin-Portal-Token'] = portalToken;

  const res = await fetch('/api/ai/chat/usage', { headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Unable to load AI usage analytics.');
  }
  return (await res.json()) as AiUsageResponse;
}

// Guest local/session thread persistence
export function loadGuestChatThreads(): ChatThreadRecord[] {
  try {
    const raw = sessionStorage.getItem(GUEST_THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestChatThreads(threads: ChatThreadRecord[]): void {
  try {
    sessionStorage.setItem(GUEST_THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 12)));
  } catch {
    // Non-fatal
  }
}

// Authenticated owner-only Firestore chat thread persistence
export async function listUserChatThreads(uid: string): Promise<ChatThreadRecord[]> {
  const path = `Users/${uid}/ChatThreads`;
  try {
    const q = query(collection(db, 'Users', uid, 'ChatThreads'), orderBy('updatedAt', 'desc'), limit(15));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatThreadRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveUserChatThread(
  uid: string,
  thread: ChatThreadRecord
): Promise<void> {
  const safeId = thread.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `Users/${uid}/ChatThreads/${safeId}`;
  const cleanMessages = thread.messages.slice(-40).map((m) => ({
    id: m.id.slice(0, 80),
    role: m.role,
    text: m.text.slice(0, 3500),
    createdAt: m.createdAt.slice(0, 64),
    ...(m.detectedLanguage ? { detectedLanguage: m.detectedLanguage } : {}),
  }));
  const payload: ChatThreadRecord = {
    id: safeId,
    uid,
    title: (thread.title || 'PLAYBOX Chat').slice(0, 160),
    language: thread.language,
    messages: cleanMessages,
    createdAt: (thread.createdAt || new Date().toISOString()).slice(0, 64),
    updatedAt: new Date().toISOString().slice(0, 64),
  };
  try {
    await setDoc(doc(db, 'Users', uid, 'ChatThreads', safeId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserChatThread(uid: string, threadId: string): Promise<void> {
  const safeId = threadId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const path = `Users/${uid}/ChatThreads/${safeId}`;
  try {
    await deleteDoc(doc(db, 'Users', uid, 'ChatThreads', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function formatFriendlyAiError(params: {
  code?: string;
  rawMessage?: string;
  retryAfter?: number;
  language?: AssistantLanguage;
}): string {
  const { code, rawMessage, retryAfter, language } = params;
  const isRw = language === 'rw';
  const waitHint =
    typeof retryAfter === 'number' && retryAfter > 0 && retryAfter <= 120
      ? isRw
        ? ` (tegereza amasegonda ${retryAfter})`
        : ` (try again in ~${retryAfter}s)`
      : '';

  switch (code) {
    case 'APP_RATE_LIMIT':
    case 'DUPLICATE_REQUEST':
      return isRw
        ? `Uri kohereza ubutumwa vuba cyane. Nyamuneka tegereza akanya gato${waitHint}.`
        : `You're sending messages too quickly. Please wait a moment${waitHint}.`;
    case 'GEMINI_QUOTA_EXHAUSTED':
      return isRw
        ? 'Serivisi ya PLAYBOX AI yageze ku mubare ntarengwa w’ikoreshwa ry’agateganyo. Nyamuneka ongera ugerageze nyuma y’akanya.'
        : 'The AI service has temporarily reached its usage limit. Please try again later.';
    case 'GEMINI_RATE_LIMIT':
    case 'GEMINI_OVERLOAD':
      return isRw
        ? `PLAYBOX AI ifite abayikoresha benshi muri aka kanya. Ongera ugerageze nyuma y’akanya gato${waitHint}.`
        : `PLAYBOX AI is briefly busy right now. Please try again in a moment${waitHint}.`;
    case 'NETWORK_ERROR':
      return isRw
        ? 'Ntibishobotse guhuza na PLAYBOX AI. Genzura interineti yawe.'
        : 'Unable to connect to PLAYBOX AI. Check your internet connection.';
    case 'TIMEOUT_ERROR':
      return isRw
        ? 'PLAYBOX AI yatinze gusubiza. Nyamuneka ongera ugerageze.'
        : 'PLAYBOX AI took too long to respond. Please try again.';
    case 'MISSING_API_KEY':
    case 'GEMINI_INVALID_KEY':
    case 'GEMINI_MODEL_UNAVAILABLE':
      return isRw
        ? 'PLAYBOX AI ntabwo ibasha gukora muri aka kanya.'
        : 'PLAYBOX AI is temporarily unavailable.';
    case 'AUTH_ERROR':
      return isRw
        ? 'Kwinjira kwawe kwarangiye. Ongera winjire kugira ngo ukomeze.'
        : 'Your session expired. Please refresh or sign in again.';
    case 'VALIDATION_ERROR':
      return rawMessage || (isRw ? 'Andika ubutumwa bwemewe.' : 'Please enter a valid message.');
    default:
      return (
        rawMessage ||
        (isRw
          ? 'Ntibishobotse kubona igisubizo ubu. Ongera ugerageze.'
          : 'PLAYBOX AI could not process your request right now. Please try again.')
      );
  }
}

export interface StreamChatParams {
  threadId?: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: AssistantLanguage;
  currentPage: string;
  currentContentTitle?: string;
  firebaseIdToken?: string | null;
  signal: AbortSignal;
  onStatus?: (stage: 'thinking' | 'searching', tools?: string[]) => void;
  onDelta?: (deltaText: string) => void;
  onDone?: (payload: {
    text: string;
    cards: AiCardItem[];
    suggestedFollowUps: string[];
    detectedLanguage: 'en' | 'rw';
    toolsUsed: string[];
  }) => void;
  onError?: (err: { message: string; code?: string; retryAfter?: number }) => void;
}

export async function streamPlayboxAiChat(params: StreamChatParams): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (params.firebaseIdToken) {
    headers.Authorization = `Bearer ${params.firebaseIdToken}`;
  }

  const requestTimeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => {
    requestTimeoutController.abort(new Error('CLIENT_TIMEOUT'));
  }, 60_000);
  const forwardAbort = () => requestTimeoutController.abort();
  params.signal.addEventListener('abort', forwardAbort, { once: true });

  let response: Response;
  try {
    response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers,
      signal: requestTimeoutController.signal,
      body: JSON.stringify({
        threadId: params.threadId,
        message: params.message,
        history: params.history.slice(-16),
        language: params.language,
        currentPage: params.currentPage,
        currentContentTitle: params.currentContentTitle,
        stream: true,
      }),
    });
  } catch (err: any) {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', forwardAbort);
    if (params.signal.aborted) return;
    const isTimeout = requestTimeoutController.signal.aborted;
    const code = isTimeout ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR';
    params.onError?.({
      code,
      message: formatFriendlyAiError({
        code,
        language: params.language,
      }),
    });
    return;
  }

  if (!response.ok) {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', forwardAbort);
    const errBody = await response.json().catch(() => ({}));
    const code = errBody?.error?.code || errBody?.code || 'HTTP_ERROR';
    const rawMsg = errBody?.error?.message || errBody?.error || errBody?.message;
    const headerRetry = Number.parseInt(response.headers.get('Retry-After') || '', 10);
    const retryAfter =
      typeof errBody?.error?.retryAfter === 'number'
        ? errBody.error.retryAfter
        : Number.isFinite(headerRetry) && headerRetry > 0
        ? headerRetry
        : undefined;

    params.onError?.({
      code,
      retryAfter,
      message: formatFriendlyAiError({
        code,
        rawMessage: typeof rawMsg === 'string' ? rawMsg : undefined,
        retryAfter,
        language: params.language,
      }),
    });
    return;
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', forwardAbort);
    const json = await response.json().catch(() => null);
    if (json && typeof json.text === 'string') {
      params.onDone?.(json);
    } else {
      params.onError?.({
        code: 'INTERNAL_ERROR',
        message: formatFriendlyAiError({ code: 'INTERNAL_ERROR', language: params.language }),
      });
    }
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let receivedDone = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        if (!frame.trim()) continue;
        let eventName = 'message';
        const dataLines: string[] = [];

        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }

        if (dataLines.length === 0) continue;
        let parsed: any;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          continue;
        }

        if (eventName === 'status') {
          params.onStatus?.(parsed.stage, parsed.tools);
        } else if (eventName === 'delta' && typeof parsed.text === 'string') {
          params.onDelta?.(parsed.text);
        } else if (eventName === 'done') {
          receivedDone = true;
          params.onDone?.(parsed);
        } else if (eventName === 'error') {
          receivedDone = true;
          const code = parsed.code || 'INTERNAL_ERROR';
          const retryAfter = typeof parsed.retryAfter === 'number' ? parsed.retryAfter : undefined;
          params.onError?.({
            code,
            retryAfter,
            message: formatFriendlyAiError({
              code,
              rawMessage: parsed.message || parsed.error,
              retryAfter,
              language: params.language,
            }),
          });
        }
      }
    }

    if (!receivedDone && !params.signal.aborted) {
      params.onError?.({
        code: 'NETWORK_ERROR',
        message: formatFriendlyAiError({ code: 'NETWORK_ERROR', language: params.language }),
      });
    }
  } catch (err: any) {
    if (params.signal.aborted) return;
    if (!receivedDone) {
      const code = requestTimeoutController.signal.aborted ? 'TIMEOUT_ERROR' : 'NETWORK_ERROR';
      params.onError?.({
        code,
        message: formatFriendlyAiError({ code, language: params.language }),
      });
    }
  } finally {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', forwardAbort);
  }
}
