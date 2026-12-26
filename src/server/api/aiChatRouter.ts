import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { db } from '../db/schema.js';
import { AuthenticatedRequest, verifyAdminPortalToken } from '../middleware/auth.js';
import { ChatRequestSchema } from '../services/ai/chatValidation.js';
import {
  PLAYBOX_AI_MODEL,
  AiServiceError,
  PlayboxAiErrorCode,
  isGeminiApiKeyConfigured,
  mapGeminiError,
  runPlayboxAiChat,
} from '../services/ai/geminiService.js';
import {
  fetchPublicFirestoreDocument,
  getPublicAiSettingsFromFirestore,
} from '../services/ai/playboxKnowledge.js';
import { ToolExecutionContext, resolveVerifiedFirebaseCaller } from '../services/ai/playboxTools.js';

export const aiChatRouter = Router();

const BOOTSTRAPPED_OWNER_EMAILS = new Set([
  'developersabin76@gmail.com',
  'irakozelionelsabin191@gmail.com',
]);

function sendStructuredAiError(
  res: Response,
  status: number,
  code: PlayboxAiErrorCode,
  message: string,
  retryAfter?: number
) {
  res.locals.aiRequestFailed = true;
  if (typeof retryAfter === 'number' && retryAfter > 0) {
    res.setHeader('Retry-After', String(Math.ceil(retryAfter)));
  }
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(typeof retryAfter === 'number' && retryAfter > 0 ? { retryAfter: Math.ceil(retryAfter) } : {}),
    },
  });
}

function resolveAiCallerKey(req: Request, res: Response): string {
  const verifiedUid = res.locals?.aiVerifiedUid;
  if (typeof verifiedUid === 'string' && verifiedUid) {
    return `uid:${verifiedUid}`;
  }
  const rawIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return `ip:${ipKeyGenerator(rawIp)}`;
}

// Verify Firebase caller before rate limiting so authenticated users get fair per-UID quotas
async function attachVerifiedAiCaller(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    if (req.user?.id) {
      res.locals.aiVerifiedUid = `sql_${req.user.id}`;
      res.locals.aiCaller = {
        verifiedEmail: req.user.email,
        verifiedName: req.user.username,
      };
      return next();
    }

    const caller = await resolveVerifiedFirebaseCaller(authHeader);
    if (!caller.verifiedUid) {
      return sendStructuredAiError(
        res,
        401,
        'AUTH_ERROR',
        'Your session could not be verified. Please refresh or sign in again.',
        5
      );
    }
    res.locals.aiVerifiedUid = caller.verifiedUid;
    res.locals.aiCaller = caller;
    return next();
  }

  res.locals.aiCaller = {};
  return next();
}

// Dedicated AI rate limiter: keyed per verified UID (45 req / 5m) or per client IP behind Render proxy (20 req / 5m).
// Failed internal/Gemini requests (including SSE stream errors) are NOT counted against the visitor's rate limit.
const aiChatRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: (_req, res) => (res.locals?.aiVerifiedUid ? 45 : 20),
  keyGenerator: (req, res) => resolveAiCallerKey(req, res),
  skipFailedRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode < 400 && !res.locals?.aiRequestFailed,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    forwardedHeader: false,
    trustProxy: false,
  },
  handler: (_req, res, _next, options) => {
    const resetTime = (res as any).rateLimit?.resetTime;
    const retryAfterSec =
      resetTime instanceof Date
        ? Math.max(5, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil((options.windowMs || 60_000) / 1000);

    console.warn('[PLAYBOX AI] Application rate limit triggered:', {
      callerKey: resolveAiCallerKey(_req, res),
      retryAfter: retryAfterSec,
    });

    return sendStructuredAiError(
      res,
      429,
      'APP_RATE_LIMIT',
      "You're sending messages too quickly. Please wait a moment.",
      retryAfterSec
    );
  },
});

// Prevent duplicate rapid submissions / concurrent double-submits from burning AI quota
const activeRequestsByCaller = new Map<string, number>();
const recentPromptByCaller = new Map<string, { hash: string; ts: number }>();
const DUPLICATE_COOLDOWN_MS = 1500;

function recordAiDailyStat(params: {
  toolCallsCount: number;
  isError: boolean;
  estimatedTokens: number;
  language: 'en' | 'rw';
}) {
  try {
    const dayKey = new Date().toISOString().slice(0, 10);
    db.prepare(
      `
      INSERT INTO ai_assistant_daily_stats (
        day_key, total_requests, tool_calls, error_count, estimated_tokens, rw_requests, en_requests, updated_at
      )
      VALUES (?, 1, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(day_key) DO UPDATE SET
        total_requests = total_requests + 1,
        tool_calls = tool_calls + excluded.tool_calls,
        error_count = error_count + excluded.error_count,
        estimated_tokens = estimated_tokens + excluded.estimated_tokens,
        rw_requests = rw_requests + excluded.rw_requests,
        en_requests = en_requests + excluded.en_requests,
        updated_at = CURRENT_TIMESTAMP
    `
    ).run(
      dayKey,
      params.toolCallsCount,
      params.isError ? 1 : 0,
      params.estimatedTokens,
      params.language === 'rw' ? 1 : 0,
      params.language === 'en' ? 1 : 0
    );
  } catch {
    // Non-blocking telemetry write
  }
}

async function isVerifiedAdminCaller(req: AuthenticatedRequest): Promise<boolean> {
  if (req.user?.role === 'admin') return true;
  const portalHeader = req.headers['x-admin-portal-token'];
  if (typeof portalHeader === 'string' && verifyAdminPortalToken(portalHeader)) {
    return true;
  }
  const caller = await resolveVerifiedFirebaseCaller(req.headers.authorization);
  if (!caller.verifiedUid || !caller.firebaseIdToken) return false;
  if (caller.verifiedEmail && BOOTSTRAPPED_OWNER_EMAILS.has(caller.verifiedEmail.toLowerCase())) {
    return true;
  }
  const adminDoc = await fetchPublicFirestoreDocument(
    'AdminUsers',
    caller.verifiedUid,
    caller.firebaseIdToken
  );
  return Boolean(adminDoc && adminDoc.uid === caller.verifiedUid);
}

// Public non-secret AI status probe
aiChatRouter.get('/chat/status', async (_req: Request, res: Response) => {
  try {
    const settings = await getPublicAiSettingsFromFirestore();
    return res.json({
      configured: isGeminiApiKeyConfigured(),
      model: PLAYBOX_AI_MODEL,
      assistantEnabled: settings.enabled,
      voiceEnabled: settings.voiceEnabled,
      persistenceEnabled: settings.persistenceEnabled,
      defaultLanguage: settings.defaultLanguage,
      maxTurnsPerThread: settings.maxTurnsPerThread,
    });
  } catch {
    return res.json({
      configured: isGeminiApiKeyConfigured(),
      model: PLAYBOX_AI_MODEL,
      assistantEnabled: true,
      voiceEnabled: true,
      persistenceEnabled: true,
      defaultLanguage: 'auto',
      maxTurnsPerThread: 24,
    });
  }
});

// Admin-only aggregated anonymous usage telemetry (never exposes private user messages or API keys)
aiChatRouter.get('/chat/usage', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ok = await isVerifiedAdminCaller(req);
    if (!ok) {
      return sendStructuredAiError(res, 403, 'AUTH_ERROR', 'Verified administrator privileges required.');
    }

    const days = db
      .prepare(
        `SELECT day_key, total_requests, tool_calls, error_count, estimated_tokens, rw_requests, en_requests, updated_at
         FROM ai_assistant_daily_stats
         ORDER BY day_key DESC
         LIMIT 30`
      )
      .all() as any[];

    const summary = days.reduce(
      (acc, row) => {
        acc.totalRequests += Number(row.total_requests || 0);
        acc.totalToolCalls += Number(row.tool_calls || 0);
        acc.totalErrors += Number(row.error_count || 0);
        acc.estimatedTokens += Number(row.estimated_tokens || 0);
        acc.rwRequests += Number(row.rw_requests || 0);
        acc.enRequests += Number(row.en_requests || 0);
        return acc;
      },
      {
        totalRequests: 0,
        totalToolCalls: 0,
        totalErrors: 0,
        estimatedTokens: 0,
        rwRequests: 0,
        enRequests: 0,
      }
    );

    return res.json({
      configured: isGeminiApiKeyConfigured(),
      model: PLAYBOX_AI_MODEL,
      summary,
      daily: days,
    });
  } catch {
    return sendStructuredAiError(res, 500, 'INTERNAL_ERROR', 'Failed to load AI usage metrics.');
  }
});

// Main context-aware streaming AI chat endpoint
aiChatRouter.post(
  '/chat',
  attachVerifiedAiCaller,
  aiChatRateLimiter,
  async (req: Request, res: Response) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendStructuredAiError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid chat request payload.'
      );
    }

    const input = parsed.data;
    const callerKey = resolveAiCallerKey(req, res);
    const promptHash = crypto
      .createHash('sha256')
      .update(`${input.language}:${input.message.trim().toLowerCase()}`)
      .digest('hex')
      .slice(0, 16);

    const activeCount = activeRequestsByCaller.get(callerKey) || 0;
    const lastPrompt = recentPromptByCaller.get(callerKey);
    if (
      lastPrompt &&
      lastPrompt.hash === promptHash &&
      Date.now() - lastPrompt.ts < DUPLICATE_COOLDOWN_MS &&
      activeCount > 0
    ) {
      return sendStructuredAiError(
        res,
        429,
        'DUPLICATE_REQUEST',
        'A duplicate message is already being processed. Please wait a moment.',
        2
      );
    }

    const aiSettings = await getPublicAiSettingsFromFirestore().catch(() => ({
      enabled: true,
      voiceEnabled: true,
      persistenceEnabled: true,
      defaultLanguage: 'auto' as const,
      maxTurnsPerThread: 24,
    }));

    if (!aiSettings.enabled) {
      return sendStructuredAiError(
        res,
        503,
        'ASSISTANT_DISABLED',
        'PLAYBOX AI Assistant is currently paused by the platform administrator.',
        60
      );
    }

    if (!isGeminiApiKeyConfigured()) {
      return sendStructuredAiError(
        res,
        503,
        'MISSING_API_KEY',
        'PLAYBOX AI is temporarily unavailable while the AI service is being configured.'
      );
    }

    const caller = res.locals.aiCaller || {};
    const toolContext: ToolExecutionContext = {
      firebaseIdToken: caller.firebaseIdToken,
      verifiedUid: caller.verifiedUid,
      verifiedEmail: caller.verifiedEmail,
      verifiedName: caller.verifiedName,
      collectedCards: [],
      toolCallsExecuted: [],
    };

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    activeRequestsByCaller.set(callerKey, activeCount + 1);
    recentPromptByCaller.set(callerKey, { hash: promptHash, ts: Date.now() });

    const releaseLocks = () => {
      const curr = activeRequestsByCaller.get(callerKey) || 1;
      if (curr <= 1) activeRequestsByCaller.delete(callerKey);
      else activeRequestsByCaller.set(callerKey, curr - 1);
    };

    if (!input.stream) {
      try {
        const result = await runPlayboxAiChat({
          message: input.message,
          history: input.history,
          language: input.language,
          currentPage: input.currentPage,
          currentContentTitle: input.currentContentTitle,
          toolContext,
          abortSignal: abortController.signal,
        });

        recordAiDailyStat({
          toolCallsCount: result.toolsUsed.length,
          isError: false,
          estimatedTokens: result.estimatedTokens,
          language: result.detectedLanguage,
        });

        return res.json({ success: true, ...result });
      } catch (err: any) {
        const aiErr = err instanceof AiServiceError ? err : mapGeminiError(err);
        recordAiDailyStat({
          toolCallsCount: toolContext.toolCallsExecuted.length,
          isError: true,
          estimatedTokens: 0,
          language: input.language === 'rw' ? 'rw' : 'en',
        });
        return sendStructuredAiError(res, aiErr.status, aiErr.code, aiErr.message, aiErr.retryAfter);
      } finally {
        releaseLocks();
      }
    }

    // SSE Streaming Response
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded || abortController.signal.aborted) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await runPlayboxAiChat({
        message: input.message,
        history: input.history,
        language: input.language,
        currentPage: input.currentPage,
        currentContentTitle: input.currentContentTitle,
        toolContext,
        abortSignal: abortController.signal,
        onStatus: (stage, tools) => sendEvent('status', { stage, tools }),
        onDelta: (chunk) => sendEvent('delta', { text: chunk }),
      });

      recordAiDailyStat({
        toolCallsCount: result.toolsUsed.length,
        isError: false,
        estimatedTokens: result.estimatedTokens,
        language: result.detectedLanguage,
      });

      sendEvent('done', result);
      if (!res.writableEnded) res.end();
    } catch (err: any) {
      res.locals.aiRequestFailed = true;
      if (abortController.signal.aborted) {
        if (!res.writableEnded) res.end();
        return;
      }
      const aiErr = err instanceof AiServiceError ? err : mapGeminiError(err);

      recordAiDailyStat({
        toolCallsCount: toolContext.toolCallsExecuted.length,
        isError: true,
        estimatedTokens: 0,
        language: input.language === 'rw' ? 'rw' : 'en',
      });

      sendEvent('error', {
        success: false,
        code: aiErr.code,
        message: aiErr.message,
        error: aiErr.message,
        ...(aiErr.retryAfter ? { retryAfter: aiErr.retryAfter } : {}),
      });
      if (!res.writableEnded) res.end();
    } finally {
      releaseLocks();
    }
  }
);
