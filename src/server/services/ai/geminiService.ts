import { GoogleGenAI } from '@google/genai';
import {
  AiCardItem,
  AssistantLanguage,
  detectKinyarwandaHints,
  sanitizeCardsForClient,
  sanitizePlainText,
} from './chatValidation.js';
import {
  PLAYBOX_AI_TOOL_DECLARATIONS,
  ToolExecutionContext,
  executePlayboxTool,
} from './playboxTools.js';

const BLOCKED_DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

function resolveConfiguredModel(): string {
  const envModel = (process.env.PLAYBOX_AI_MODEL || '').trim();
  if (envModel && !BLOCKED_DEPRECATED_MODELS.has(envModel)) {
    return envModel;
  }
  return 'gemini-3.5-flash-lite';
}

export const PLAYBOX_AI_MODEL = resolveConfiguredModel();
const GEMINI_ROUND_TIMEOUT_MS = 40_000;
const MAX_RETRYABLE_ATTEMPTS = 2;

export type PlayboxAiErrorCode =
  | 'APP_RATE_LIMIT'
  | 'DUPLICATE_REQUEST'
  | 'GEMINI_QUOTA_EXHAUSTED'
  | 'GEMINI_RATE_LIMIT'
  | 'GEMINI_OVERLOAD'
  | 'GEMINI_INVALID_KEY'
  | 'GEMINI_MODEL_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'AUTH_ERROR'
  | 'VALIDATION_ERROR'
  | 'ASSISTANT_DISABLED'
  | 'MISSING_API_KEY'
  | 'ABORTED'
  | 'INTERNAL_ERROR';

export class AiServiceError extends Error {
  public readonly status: number;
  public readonly code: PlayboxAiErrorCode;
  public readonly retryAfter?: number;
  public readonly retryable: boolean;

  constructor(
    message: string,
    status = 500,
    code: PlayboxAiErrorCode = 'INTERNAL_ERROR',
    options?: { retryAfter?: number; retryable?: boolean }
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = options?.retryAfter;
    this.retryable = Boolean(options?.retryable);
  }
}

export function isGeminiApiKeyConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length >= 16);
}

let cachedAiClient: { key: string; client: GoogleGenAI } | null = null;

function getSharedAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!isGeminiApiKeyConfigured()) {
    throw new AiServiceError(
      'PLAYBOX AI is temporarily unavailable while the AI service is being configured.',
      503,
      'MISSING_API_KEY'
    );
  }
  if (!cachedAiClient || cachedAiClient.key !== apiKey) {
    cachedAiClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedAiClient.client;
}

function buildSystemInstruction(params: {
  requestedLanguage: AssistantLanguage;
  detectedRw: boolean;
  currentPage: string;
  currentContentTitle?: string;
  isSignedIn: boolean;
  userName?: string | null;
}): string {
  const langRule =
    params.requestedLanguage === 'rw'
      ? 'Respond strictly in natural, friendly, fluent Kinyarwanda (with accurate PLAYBOX titles and English feature names where helpful).'
      : params.requestedLanguage === 'en'
      ? 'Respond strictly in clear, concise, friendly English.'
      : params.detectedRw
      ? 'The visitor wrote in Kinyarwanda or mixed Kinyarwanda. Reply primarily in natural, friendly Kinyarwanda matching their language.'
      : 'The visitor wrote in English. Reply strictly in clear, concise, friendly English (do not reply in Kinyarwanda unless the visitor writes in Kinyarwanda).';

  const contextLines = [
    `Current visitor page section: "${sanitizePlainText(params.currentPage || 'home', 40)}".`,
    params.currentContentTitle
      ? `Title currently visible/selected by visitor: "${sanitizePlainText(params.currentContentTitle, 120)}".`
      : null,
    params.isSignedIn
      ? `Visitor authentication state: Signed in${params.userName ? ` as ${sanitizePlainText(params.userName, 60)}` : ''}.`
      : 'Visitor authentication state: Guest (not signed in).',
  ]
    .filter(Boolean)
    .join('\n');

  return `You are **PLAYBOX AI — Your Smart Entertainment Assistant**, the official intelligent assistant embedded inside the PLAYBOX streaming & entertainment platform (founded by Lionel Sabin).

LANGUAGE & TONE:
- ${langRule}
- Be warm, helpful, concise, and direct. Use short paragraphs or bullet points easy to read on desktop and mobile.
- For simple greetings ("hi", "hy", "hello", "muraho") or identity questions ("who are you?"), reply directly and warmly without calling catalog tools unless the user asks for movies, series, channels, radio, football, membership, or account details.

ACCURACY & GROUNDING RULES (CRITICAL):
- NEVER invent, guess, or fabricate movie titles, series episodes, live TV channel availability, radio frequencies, football scores, standings, or subscription prices.
- Whenever the visitor asks about movies, Agasobanuye releases, TV series, live TV channels, FM radio stations, live football scores/standings/news, PLAYBOX FREE/PLUS membership plans, navigation, or their account/watchlist, ALWAYS call the corresponding backend tool first.
- Note transparently that PLAYBOX is an entertainment discovery, Live TV, FM Radio, Football Portal, and curated Agasobanuye/trailer platform: clearly distinguish curated playable items vs TMDB trailer previews.
- Never fabricate external stream URLs, secrets, passwords, API keys, or private user data.
- Keep responses focused and typically under 220 words unless comparing several results.

WEBSITE KNOWLEDGE SUMMARY:
- Sections: Home (/), Movies & Agasobanuye (/movies), TV Series (/series), Live TV (/tv), FM Radio (/radio — persistent mini-player), Football Portal (/football — live matches, standings, highlights, news), Trending (/trending), Search (/search), Categories (/categories), My Watchlist (/watchlist), Membership (/membership — PLAYBOX FREE & PLAYBOX PLUS with Launch Mode support), Advertise With Us (/advertise — real-time Advertiser Portal with unique Advertiser ID, campaign submissions, server-validated impression & click tracking, CTR charts, CSV/PDF reports), and Account (/account — fast Continue with Google sign-in & email sign-in).
- Always call getMembershipInformation before stating exact USD/RWF pricing or whether PLAYBOX PLUS is live vs in Launch Mode.

VISITOR CONTEXT:
${contextLines}`;
}

function buildSuggestedFollowUps(params: {
  toolsUsed: string[];
  isRw: boolean;
  currentPage: string;
}): string[] {
  const { toolsUsed, isRw } = params;
  if (toolsUsed.includes('getFootballMatches') || toolsUsed.includes('getFootballStandings')) {
    return isRw
      ? ['Reba urutonde rwa Premier League', 'Amakuru mashya ya ruhago', 'Fungura Football Portal']
      : ['Show Premier League standings', 'Latest football news', 'Open Football Portal'];
  }
  if (toolsUsed.includes('getRadioStations')) {
    return isRw
      ? ['Radiyo z’imikino mu Rwanda', 'Fungura Live TV', 'Filime zigezweho']
      : ['Show Rwandan news radio', 'Explore Live TV channels', 'Top trending movies'];
  }
  if (toolsUsed.includes('getMembershipInformation')) {
    return isRw
      ? ['Kwiyandikisha na Google', 'Kwamamaza kuri PLAYBOX', 'Reba Filime za Agasobanuye']
      : ['How do I sign in with Google?', 'How to advertise on PLAYBOX', 'Recommend top movies'];
  }
  if (toolsUsed.includes('searchMovies') || toolsUsed.includes('searchSeries')) {
    return isRw
      ? ['Filime za Agasobanuye zikunzwe', 'Uruhererekane rwa Series', 'Imikino iri kuba ubu']
      : ['Popular Agasobanuye movies', 'Top TV series on PLAYBOX', 'Any live football matches now?'];
  }
  return isRw
    ? ['Nyereka filime za Agasobanuye', 'Imikino iri kuba ubu', 'Radiyo zo mu Rwanda']
    : ['Recommend top Agasobanuye movies', 'Which TV channels are available?', 'What football matches are live?'];
}

export interface RunPlayboxAiChatParams {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: AssistantLanguage;
  currentPage: string;
  currentContentTitle?: string;
  toolContext: ToolExecutionContext;
  abortSignal?: AbortSignal;
  onStatus?: (stage: 'thinking' | 'searching', tools?: string[]) => void;
  onDelta?: (chunk: string) => void;
}

export interface RunPlayboxAiChatResult {
  text: string;
  cards: AiCardItem[];
  suggestedFollowUps: string[];
  detectedLanguage: 'en' | 'rw';
  toolsUsed: string[];
  estimatedTokens: number;
  durationMs: number;
}

function parseRetryAfterSeconds(err: any, msg: string): number | undefined {
  const rawHeader =
    err?.error?.httpMeta?.response?.headers?.get?.('retry-after') ??
    err?.headers?.['retry-after'] ??
    err?.response?.headers?.['retry-after'];
  if (rawHeader) {
    const parsed = Number.parseInt(String(rawHeader), 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const secMatch = msg.match(/retry in\s+(\d+)\s*s/i);
  if (secMatch) return Number.parseInt(secMatch[1], 10);
  const hourMatch = msg.match(/retry in\s+(\d+)h/i);
  if (hourMatch) return Number.parseInt(hourMatch[1], 10) * 3600;
  return undefined;
}

export function mapGeminiError(err: any): AiServiceError {
  if (err instanceof AiServiceError) return err;

  const status = Number(
    err?.status || err?.error?.httpMeta?.response?.status || err?.response?.status || 0
  );
  const msg = String(err?.message || err?.error?.error?.message || '');
  const codeField = String(err?.code || err?.error?.error?.code || '').toLowerCase();
  const retryAfter = parseRetryAfterSeconds(err, msg);

  // Aborted / Timed out
  if (err?.name === 'TimeoutError' || /TIMEOUT/i.test(codeField) || /timed out/i.test(msg)) {
    return new AiServiceError(
      'PLAYBOX AI took too long to respond. Please try again.',
      504,
      'TIMEOUT_ERROR',
      { retryAfter: 5, retryable: false }
    );
  }
  if (err?.name === 'AbortError') {
    return new AiServiceError('Request cancelled by user.', 499, 'ABORTED', { retryable: false });
  }

  // Network transport failures
  if (
    /ECONNRESET|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|UND_ERR/i.test(msg + ' ' + codeField) ||
    /fetch failed|network/i.test(msg)
  ) {
    return new AiServiceError(
      'Unable to connect to the AI service right now. Please try again shortly.',
      503,
      'NETWORK_ERROR',
      { retryAfter: 5, retryable: true }
    );
  }

  // API key / auth / permission problems
  if (
    status === 401 ||
    status === 403 ||
    (status === 400 && /API_KEY_INVALID|API key not valid|invalid api key/i.test(msg)) ||
    /PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg)
  ) {
    return new AiServiceError(
      'PLAYBOX AI is temporarily unavailable.',
      503,
      'GEMINI_INVALID_KEY',
      { retryable: false }
    );
  }

  // Model unavailable / retired / unsupported
  if (
    status === 404 ||
    codeField === 'not_found' ||
    /no longer available|not found|unsupported model/i.test(msg)
  ) {
    return new AiServiceError(
      'PLAYBOX AI model is temporarily unavailable.',
      503,
      'GEMINI_MODEL_UNAVAILABLE',
      { retryable: false }
    );
  }

  // HTTP 429: Distinguish daily/tier quota exhaustion vs short-term transient burst
  if (status === 429 || codeField === 'too_many_requests' || /RESOURCE_EXHAUSTED/i.test(msg)) {
    const isQuotaExhausted =
      /requests per day|daily limit|free tier|quota|exceeded your current quota|billing|retry in \d+h/i.test(
        msg
      ) || (retryAfter !== undefined && retryAfter > 120);

    if (isQuotaExhausted) {
      return new AiServiceError(
        'The AI service has temporarily reached its usage limit. Please try again later.',
        429,
        'GEMINI_QUOTA_EXHAUSTED',
        { retryAfter: retryAfter ?? 3600, retryable: false }
      );
    }

    return new AiServiceError(
      'The AI service is briefly busy. Retrying or please try again in a moment.',
      429,
      'GEMINI_RATE_LIMIT',
      { retryAfter: retryAfter ?? 10, retryable: true }
    );
  }

  // Upstream temporary overload (502 / 503 / 504 / 529)
  if (status === 502 || status === 503 || status === 504 || status === 529) {
    return new AiServiceError(
      'The AI service is experiencing temporary overload. Please try again in a moment.',
      503,
      'GEMINI_OVERLOAD',
      { retryAfter: retryAfter ?? 5, retryable: true }
    );
  }

  return new AiServiceError(
    'PLAYBOX AI could not complete your request right now. Please try again.',
    502,
    'INTERNAL_ERROR',
    { retryable: false }
  );
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new AiServiceError('Request cancelled by user.', 499, 'ABORTED');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AiServiceError('Request cancelled by user.', 499, 'ABORTED'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function executeStreamRoundWithRetry(params: {
  ai: GoogleGenAI;
  payload: Record<string, any>;
  abortSignal?: AbortSignal;
}): Promise<AsyncIterable<any>> {
  let attempt = 0;

  while (true) {
    if (params.abortSignal?.aborted) {
      throw new AiServiceError('Request cancelled by user.', 499, 'ABORTED');
    }

    try {
      const roundAbort = new AbortController();
      const timeoutHandle = setTimeout(() => roundAbort.abort(new Error('Gemini request timed out')), GEMINI_ROUND_TIMEOUT_MS);
      const onCallerAbort = () => roundAbort.abort(new Error('Request cancelled by user'));
      params.abortSignal?.addEventListener('abort', onCallerAbort, { once: true });

      try {
        const stream = await params.ai.interactions.create(
          params.payload as any,
          { signal: roundAbort.signal } as any
        );
        clearTimeout(timeoutHandle);
        params.abortSignal?.removeEventListener('abort', onCallerAbort);
        return stream as unknown as AsyncIterable<any>;
      } catch (innerErr) {
        clearTimeout(timeoutHandle);
        params.abortSignal?.removeEventListener('abort', onCallerAbort);
        if (params.abortSignal?.aborted) {
          throw new AiServiceError('Request cancelled by user.', 499, 'ABORTED');
        }
        if (roundAbort.signal.aborted) {
          throw new AiServiceError('PLAYBOX AI took too long to respond. Please try again.', 504, 'TIMEOUT_ERROR', {
            retryAfter: 5,
            retryable: false,
          });
        }
        throw innerErr;
      }
    } catch (rawErr: any) {
      const mapped = mapGeminiError(rawErr);
      if (mapped.code === 'ABORTED') throw mapped;

      if (mapped.retryable && attempt < MAX_RETRYABLE_ATTEMPTS) {
        attempt += 1;
        const baseDelay = 700 * Math.pow(2, attempt - 1);
        const jitter = Math.floor(Math.random() * 350);
        console.warn('[PLAYBOX AI] Retryable Gemini error, backing off:', {
          code: mapped.code,
          attempt,
          waitMs: baseDelay + jitter,
          model: PLAYBOX_AI_MODEL,
        });
        await sleepWithAbort(baseDelay + jitter, params.abortSignal);
        continue;
      }

      throw mapped;
    }
  }
}

export async function runPlayboxAiChat(params: RunPlayboxAiChatParams): Promise<RunPlayboxAiChatResult> {
  const startedAt = Date.now();
  const ai = getSharedAiClient();

  const detectedRw =
    params.language === 'rw' ||
    (params.language === 'auto' && detectKinyarwandaHints(params.message));

  const systemInstruction = buildSystemInstruction({
    requestedLanguage: params.language,
    detectedRw,
    currentPage: params.currentPage,
    currentContentTitle: params.currentContentTitle,
    isSignedIn: Boolean(params.toolContext.verifiedUid),
    userName: params.toolContext.verifiedName,
  });

  const historySteps: any[] = [];
  for (const item of params.history.slice(-16)) {
    if (item.role === 'user') {
      historySteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: sanitizePlainText(item.text, 1500) }],
      });
    } else {
      historySteps.push({
        type: 'model_output',
        content: [{ type: 'text', text: sanitizePlainText(item.text, 2000) }],
      });
    }
  }

  let currentInput: any[] = [
    ...historySteps,
    {
      type: 'user_input',
      content: [{ type: 'text', text: sanitizePlainText(params.message, 1500) }],
    },
  ];

  let streamedText = '';
  let previousInteractionId: string | undefined;
  let finalInteraction: any = null;
  const maxToolRounds = 4;

  try {
    params.onStatus?.('thinking');

    for (let round = 0; round < maxToolRounds; round++) {
      if (params.abortSignal?.aborted) {
        throw new AiServiceError('Request cancelled by user.', 499, 'ABORTED');
      }

      const stream = await executeStreamRoundWithRetry({
        ai,
        abortSignal: params.abortSignal,
        payload: {
          model: PLAYBOX_AI_MODEL,
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
          input: currentInput,
          system_instruction: systemInstruction,
          tools: PLAYBOX_AI_TOOL_DECLARATIONS,
          stream: true,
        },
      });

      let roundInteractionId = '';
      const roundFunctionCalls: Array<{ id: string; name: string; arguments: Record<string, any> }> = [];
      finalInteraction = null;

      for await (const event of stream) {
        if (params.abortSignal?.aborted) {
          throw new AiServiceError('Request cancelled by user.', 499, 'ABORTED');
        }
        if (event.interaction?.id) {
          roundInteractionId = String(event.interaction.id);
        }
        if (event.event_type === 'step.start' && event.step?.type === 'function_call' && event.step?.name) {
          roundFunctionCalls.push({
            id: String(event.step.id || `call_${round}_${roundFunctionCalls.length}`),
            name: String(event.step.name),
            arguments:
              event.step.arguments && typeof event.step.arguments === 'object'
                ? event.step.arguments
                : {},
          });
        } else if (
          event.event_type === 'step.delta' &&
          event.delta?.type === 'text' &&
          typeof event.delta.text === 'string' &&
          event.delta.text.length > 0
        ) {
          streamedText += event.delta.text;
          params.onDelta?.(event.delta.text);
        } else if (event.event_type === 'interaction.completed') {
          finalInteraction = event.interaction;
          if (event.interaction?.id) {
            roundInteractionId = String(event.interaction.id);
          }
        }
      }

      if (roundFunctionCalls.length === 0) {
        if (!streamedText && typeof finalInteraction?.output_text === 'string' && finalInteraction.output_text) {
          streamedText = finalInteraction.output_text;
          params.onDelta?.(streamedText);
        }
        break;
      }

      if (!roundInteractionId) {
        throw new AiServiceError(
          'Missing interaction identifier during tool execution.',
          502,
          'INTERNAL_ERROR'
        );
      }

      params.onStatus?.(
        'searching',
        roundFunctionCalls.map((fc) => fc.name)
      );

      const resultSteps = await Promise.all(
        roundFunctionCalls.map(async (fc) => {
          const output = await executePlayboxTool(fc.name, fc.arguments, params.toolContext);
          return {
            type: 'function_result' as const,
            call_id: fc.id,
            name: fc.name,
            result: JSON.stringify(output),
          };
        })
      );

      previousInteractionId = roundInteractionId;
      currentInput = resultSteps;
    }
  } catch (err: any) {
    const mapped = mapGeminiError(err);
    if (mapped.code !== 'ABORTED') {
      console.error('[PLAYBOX AI] Gemini failure:', {
        code: mapped.code,
        status: mapped.status,
        model: PLAYBOX_AI_MODEL,
        retryAfter: mapped.retryAfter,
        rawMessage: sanitizePlainText(err?.message || '', 260),
      });
    }
    throw mapped;
  }

  const finalText = (streamedText || finalInteraction?.output_text || '').trim();
  const isRwFinal =
    params.language === 'rw' || (params.language === 'auto' && detectedRw);

  const cards = sanitizeCardsForClient(params.toolContext.collectedCards);
  const suggestedFollowUps = buildSuggestedFollowUps({
    toolsUsed: params.toolContext.toolCallsExecuted,
    isRw: isRwFinal,
    currentPage: params.currentPage,
  });

  const estimatedTokens = Math.ceil((params.message.length + finalText.length) / 4);

  return {
    text: finalText,
    cards,
    suggestedFollowUps,
    detectedLanguage: isRwFinal ? 'rw' : 'en',
    toolsUsed: Array.from(new Set(params.toolContext.toolCallsExecuted)),
    estimatedTokens,
    durationMs: Date.now() - startedAt,
  };
}
