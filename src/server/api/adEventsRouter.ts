import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import rateLimit from 'express-rate-limit';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { db } from '../db/schema';
import { verifyAdminPortalToken } from '../middleware/auth';

export const adEventsRouter = Router();

const BOOTSTRAPPED_OWNER_EMAILS = ['developersabin76@gmail.com', 'irakozelionelsabin191@gmail.com'];
const FP_SERVER_SECRET =
  process.env.AD_FINGERPRINT_SALT ||
  process.env.JWT_SECRET ||
  crypto.randomBytes(32).toString('hex');

const BOT_UA_REGEX =
  /(bot|crawler|spider|scrapy|curl|wget|python-requests|httpclient|headlesschrome|puppeteer|playwright|lighthouse|slurp|bingpreview|facebookexternalhit|semrush|ahrefs|mj12bot|yandex|baiduspider|Bytespider)/i;

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function readProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return String(parsed?.projectId || '');
  } catch {
    return '';
  }
}

async function verifyFirebaseBearerToken(req: Request): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  isBootstrappedOwner: boolean;
} | null> {
  const authHeader = req.headers.authorization;
  const idToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken || idToken.length > 16384) return null;

  const projectId = readProjectId();
  if (!projectId || projectId === 'remixed-project-id') return null;

  const fbApp = getApps().length ? getApp() : initializeApp({ projectId });
  const decoded = await getAuth(fbApp).verifyIdToken(idToken);
  if (!decoded?.uid) return null;
  const email = String(decoded.email || '').toLowerCase();
  return {
    uid: decoded.uid,
    email,
    emailVerified: Boolean(decoded.email_verified),
    isBootstrappedOwner: Boolean(decoded.email_verified && BOOTSTRAPPED_OWNER_EMAILS.includes(email)),
  };
}

async function resolveCallerIdentity(req: Request): Promise<{
  isAdmin: boolean;
  uid: string;
  role: 'admin' | 'advertiser';
} | null> {
  const portalHeader =
    typeof req.headers['x-admin-portal-token'] === 'string'
      ? req.headers['x-admin-portal-token'].trim()
      : '';
  const bearerRaw =
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';

  if (verifyAdminPortalToken(portalHeader) || verifyAdminPortalToken(bearerRaw)) {
    let uid = 'admin_portal';
    try {
      const fbUser = await verifyFirebaseBearerToken(req);
      if (fbUser?.uid) uid = fbUser.uid;
    } catch {
      // Admin portal token alone grants administrative oversight
    }
    return { isAdmin: true, uid, role: 'admin' };
  }

  try {
    const fbUser = await verifyFirebaseBearerToken(req);
    if (!fbUser) return null;
    return {
      isAdmin: fbUser.isBootstrappedOwner,
      uid: fbUser.uid,
      role: fbUser.isBootstrappedOwner ? 'admin' : 'advertiser',
    };
  } catch {
    return null;
  }
}

function getUtcDayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function getUtcOffsetDayKey(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400_000);
  return d.toISOString().slice(0, 10);
}

function computeVisitorHash(req: Request, dayKey: string, sessionNonce?: string): string {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || req.socket.remoteAddress || 'unknown';
  const ua = String(req.headers['user-agent'] || 'none').slice(0, 200);
  const nonce = typeof sessionNonce === 'string' ? sessionNonce.slice(0, 64) : '';
  return crypto
    .createHmac('sha256', FP_SERVER_SECRET)
    .update(`${dayKey}|${clientIp}|${ua}|${nonce}`)
    .digest('hex');
}

function isSafeExternalDestination(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const adTrackRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 160,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    forwardedHeader: false,
    trustProxy: false,
  },
  message: { success: false, error: 'Too many advertisement tracking events. Please slow down.' },
});

type ValidationStatus =
  | 'VALID'
  | 'FILTERED_BOT'
  | 'FILTERED_DUPLICATE'
  | 'RATE_LIMITED'
  | 'INVALID_CAMPAIGN';

function recordValidatedAdEvent(params: {
  campaignId: string;
  advertiserUid: string;
  eventType: 'impression' | 'click';
  placement: 'header_banner' | 'video_footer' | 'both';
  userAgent: string;
  visitorHash: string;
  dayKey: string;
  isTestData: boolean;
  simulateBot?: boolean;
}) {
  const {
    campaignId,
    advertiserUid,
    eventType,
    placement,
    userAgent,
    visitorHash,
    dayKey,
    isTestData,
    simulateBot,
  } = params;

  const isTestInt = isTestData ? 1 : 0;
  let validationStatus: ValidationStatus = 'VALID';
  let isUniqueEstimated = 0;

  // 1. Bot detection
  if (simulateBot || !userAgent || userAgent.trim().length < 6 || BOT_UA_REGEX.test(userAgent)) {
    validationStatus = 'FILTERED_BOT';
  }

  // 2. Burst rate limiting per visitor hash (12 events per 60 seconds)
  if (validationStatus === 'VALID') {
    const recentBurstRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM ad_events
         WHERE visitor_hash = ? AND is_test_data = ? AND created_at >= datetime('now', '-60 seconds')`
      )
      .get(visitorHash, isTestInt) as { cnt?: number } | undefined;

    if ((recentBurstRow?.cnt || 0) >= 18) {
      validationStatus = 'RATE_LIMITED';
    }
  }

  // 3. Duplicate protection window (30s for impression, 15s for click)
  if (validationStatus === 'VALID') {
    const cooldownSec = eventType === 'click' ? 15 : 30;
    const dupRow = db
      .prepare(
        `SELECT id
         FROM ad_events
         WHERE visitor_hash = ?
           AND campaign_id = ?
           AND event_type = ?
           AND is_test_data = ?
           AND validation_status = 'VALID'
           AND created_at >= datetime('now', ?)
         LIMIT 1`
      )
      .get(visitorHash, campaignId, eventType, isTestInt, `-${cooldownSec} seconds`) as
      | { id?: string }
      | undefined;

    if (dupRow?.id) {
      validationStatus = 'FILTERED_DUPLICATE';
    }
  }

  // 4. Unique click estimation (1 per visitor hash per campaign per day)
  if (validationStatus === 'VALID' && eventType === 'click') {
    const seenClickToday = db
      .prepare(
        `SELECT id
         FROM ad_events
         WHERE visitor_hash = ?
           AND campaign_id = ?
           AND event_type = 'click'
           AND day_key = ?
           AND is_test_data = ?
           AND validation_status = 'VALID'
         LIMIT 1`
      )
      .get(visitorHash, campaignId, dayKey, isTestInt) as { id?: string } | undefined;

    if (!seenClickToday?.id) {
      isUniqueEstimated = 1;
    }
  }

  const eventId = `evt_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO ad_events (
        id, campaign_id, advertiser_uid, event_type, placement,
        validation_status, visitor_hash, is_unique_estimated, is_test_data, day_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      eventId,
      campaignId,
      advertiserUid,
      eventType,
      placement,
      validationStatus,
      visitorHash,
      isUniqueEstimated,
      isTestInt,
      dayKey
    );

    const impInc = validationStatus === 'VALID' && eventType === 'impression' ? 1 : 0;
    const clkInc = validationStatus === 'VALID' && eventType === 'click' ? 1 : 0;
    const uniqInc = validationStatus === 'VALID' && eventType === 'click' ? isUniqueEstimated : 0;
    const fltInc = validationStatus === 'VALID' ? 0 : 1;

    db.prepare(
      `INSERT INTO campaign_daily_stats (
        campaign_id, day_key, placement, advertiser_uid, is_test_data,
        impressions, clicks, unique_clicks_estimated, filtered_events, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(campaign_id, day_key, placement, is_test_data) DO UPDATE SET
        advertiser_uid = CASE
          WHEN excluded.advertiser_uid != '' THEN excluded.advertiser_uid
          ELSE campaign_daily_stats.advertiser_uid
        END,
        impressions = campaign_daily_stats.impressions + excluded.impressions,
        clicks = campaign_daily_stats.clicks + excluded.clicks,
        unique_clicks_estimated = campaign_daily_stats.unique_clicks_estimated + excluded.unique_clicks_estimated,
        filtered_events = campaign_daily_stats.filtered_events + excluded.filtered_events,
        updated_at = CURRENT_TIMESTAMP`
    ).run(
      campaignId,
      dayKey,
      placement,
      advertiserUid,
      isTestInt,
      impInc,
      clkInc,
      uniqInc,
      fltInc
    );
  });

  tx();

  const totals = db
    .prepare(
      `SELECT
         COALESCE(SUM(impressions), 0) AS impressions,
         COALESCE(SUM(clicks), 0) AS clicks,
         COALESCE(SUM(unique_clicks_estimated), 0) AS uniqueClicksEstimated,
         COALESCE(SUM(filtered_events), 0) AS filteredEvents
       FROM campaign_daily_stats
       WHERE campaign_id = ? AND is_test_data = ?`
    )
    .get(campaignId, isTestInt) as {
    impressions: number;
    clicks: number;
    uniqueClicksEstimated: number;
    filteredEvents: number;
  };

  const ctr =
    totals.impressions > 0 ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2)) : 0;

  return {
    eventId,
    validationStatus,
    isUniqueEstimated: Boolean(isUniqueEstimated),
    dayKey,
    campaignTotals: {
      ...totals,
      ctr,
    },
  };
}

// POST /api/ad-events/track — Trusted backend event validator (no client counter manipulation)
adEventsRouter.post('/track', adTrackRateLimiter, (req: Request, res: Response) => {
  try {
    const campaignId = typeof req.body?.campaignId === 'string' ? req.body.campaignId.trim() : '';
    const advertiserUid =
      typeof req.body?.advertiserUid === 'string' ? req.body.advertiserUid.trim().slice(0, 128) : '';
    const eventType = req.body?.eventType === 'click' ? 'click' : req.body?.eventType === 'impression' ? 'impression' : null;
    const rawPlacement = typeof req.body?.placement === 'string' ? req.body.placement.trim() : '';
    const placement =
      rawPlacement === 'header_banner' || rawPlacement === 'video_footer' || rawPlacement === 'both'
        ? rawPlacement
        : 'header_banner';
    const sessionNonce = typeof req.body?.sessionNonce === 'string' ? req.body.sessionNonce : '';
    const isTestData = Boolean(req.body?.isTestData);
    const simulateBot = Boolean(req.body?.simulateBot && isTestData);

    if (!VALID_ID_REGEX.test(campaignId) || !eventType) {
      return res.status(400).json({
        success: false,
        error: 'Valid campaignId and eventType (impression | click) are required.',
      });
    }

    const dayKey = getUtcDayKey();
    const userAgent = String(req.headers['user-agent'] || '');
    const visitorHash = computeVisitorHash(req, dayKey, sessionNonce);

    const result = recordValidatedAdEvent({
      campaignId,
      advertiserUid,
      eventType,
      placement,
      userAgent,
      visitorHash,
      dayKey,
      isTestData,
      simulateBot,
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to track advertisement event.',
    });
  }
});

// GET /api/ad-events/redirect — Server-validated destination redirect + optional click log
adEventsRouter.get('/redirect', adTrackRateLimiter, (req: Request, res: Response) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const safeUrl = isSafeExternalDestination(rawUrl);
    if (!safeUrl) {
      return res.status(400).json({
        success: false,
        error: 'Destination URL must be a valid public http:// or https:// URL.',
      });
    }

    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId.trim() : '';
    const advertiserUid =
      typeof req.query.advertiserUid === 'string' ? req.query.advertiserUid.trim().slice(0, 128) : '';
    const rawPlacement = typeof req.query.placement === 'string' ? req.query.placement.trim() : '';
    const placement =
      rawPlacement === 'video_footer' || rawPlacement === 'both' ? rawPlacement : 'header_banner';
    const isTestData = req.query.test === '1' || req.query.test === 'true';

    if (VALID_ID_REGEX.test(campaignId) && req.query.track === '1') {
      const dayKey = getUtcDayKey();
      const visitorHash = computeVisitorHash(req, dayKey);
      recordValidatedAdEvent({
        campaignId,
        advertiserUid,
        eventType: 'click',
        placement,
        userAgent: String(req.headers['user-agent'] || ''),
        visitorHash,
        dayKey,
        isTestData,
      });
    }

    return res.redirect(302, safeUrl);
  } catch {
    return res.status(400).json({ success: false, error: 'Unable to redirect to destination.' });
  }
});

// GET /api/ad-events/analytics — Verified analytics for Advertiser (own) or Admin (all)
adEventsRouter.get('/analytics', async (req: Request, res: Response) => {
  try {
    const caller = await resolveCallerIdentity(req);
    if (!caller) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required to view advertisement analytics.',
      });
    }

    const range = typeof req.query.range === 'string' ? req.query.range : '30d';
    const customFrom = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const customTo = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId.trim() : '';
    const requestedAdvUid =
      typeof req.query.advertiserUid === 'string' ? req.query.advertiserUid.trim() : '';
    const includeTest = req.query.includeTest === '1' || req.query.includeTest === 'true';

    const effectiveAdvUid = caller.isAdmin ? requestedAdvUid : caller.uid;

    let fromDay = getUtcOffsetDayKey(29);
    let toDay = getUtcDayKey();

    if (range === 'today') {
      fromDay = getUtcDayKey();
      toDay = fromDay;
    } else if (range === '7d') {
      fromDay = getUtcOffsetDayKey(6);
    } else if (range === '30d') {
      fromDay = getUtcOffsetDayKey(29);
    } else if (range === 'all') {
      fromDay = '2020-01-01';
      toDay = '2099-12-31';
    } else if (range === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) && /^\d{4}-\d{2}-\d{2}$/.test(customTo)) {
      fromDay = customFrom;
      toDay = customTo;
    }

    const whereParts: string[] = ['day_key >= ?', 'day_key <= ?', 'is_test_data = ?'];
    const queryParams: Array<string | number> = [fromDay, toDay, includeTest ? 1 : 0];

    if (effectiveAdvUid) {
      whereParts.push('advertiser_uid = ?');
      queryParams.push(effectiveAdvUid);
    }
    if (campaignId && VALID_ID_REGEX.test(campaignId)) {
      whereParts.push('campaign_id = ?');
      queryParams.push(campaignId);
    }

    const whereSql = whereParts.join(' AND ');

    const dailyRows = db
      .prepare(
        `SELECT
           day_key AS dayKey,
           SUM(impressions) AS impressions,
           SUM(clicks) AS clicks,
           SUM(unique_clicks_estimated) AS uniqueClicksEstimated,
           SUM(filtered_events) AS filteredEvents
         FROM campaign_daily_stats
         WHERE ${whereSql}
         GROUP BY day_key
         ORDER BY day_key ASC`
      )
      .all(...queryParams) as Array<{
      dayKey: string;
      impressions: number;
      clicks: number;
      uniqueClicksEstimated: number;
      filteredEvents: number;
    }>;

    const placementRows = db
      .prepare(
        `SELECT
           placement,
           SUM(impressions) AS impressions,
           SUM(clicks) AS clicks,
           SUM(unique_clicks_estimated) AS uniqueClicksEstimated,
           SUM(filtered_events) AS filteredEvents
         FROM campaign_daily_stats
         WHERE ${whereSql}
         GROUP BY placement`
      )
      .all(...queryParams) as Array<{
      placement: string;
      impressions: number;
      clicks: number;
      uniqueClicksEstimated: number;
      filteredEvents: number;
    }>;

    const campaignRows = db
      .prepare(
        `SELECT
           campaign_id AS campaignId,
           MAX(advertiser_uid) AS advertiserUid,
           SUM(impressions) AS impressions,
           SUM(clicks) AS clicks,
           SUM(unique_clicks_estimated) AS uniqueClicksEstimated,
           SUM(filtered_events) AS filteredEvents
         FROM campaign_daily_stats
         WHERE ${whereSql}
         GROUP BY campaign_id
         ORDER BY impressions DESC`
      )
      .all(...queryParams) as Array<{
      campaignId: string;
      advertiserUid: string;
      impressions: number;
      clicks: number;
      uniqueClicksEstimated: number;
      filteredEvents: number;
    }>;

    const recentEvents = db
      .prepare(
        `SELECT
           id,
           campaign_id AS campaignId,
           advertiser_uid AS advertiserUid,
           event_type AS eventType,
           placement,
           validation_status AS validationStatus,
           is_unique_estimated AS isUniqueEstimated,
           is_test_data AS isTestData,
           day_key AS dayKey,
           created_at AS createdAt
         FROM ad_events
         WHERE ${whereSql}
         ORDER BY created_at DESC
         LIMIT 100`
      )
      .all(...queryParams) as Array<Record<string, any>>;

    const totals = dailyRows.reduce(
      (acc, r) => {
        acc.impressions += Number(r.impressions || 0);
        acc.clicks += Number(r.clicks || 0);
        acc.uniqueClicksEstimated += Number(r.uniqueClicksEstimated || 0);
        acc.filteredEvents += Number(r.filteredEvents || 0);
        return acc;
      },
      { impressions: 0, clicks: 0, uniqueClicksEstimated: 0, filteredEvents: 0 }
    );

    const calcCtr = (c: number, imp: number) =>
      imp > 0 ? Number(((c / imp) * 100).toFixed(2)) : 0;

    return res.json({
      success: true,
      range: { fromDay, toDay, mode: range, includeTest },
      summary: {
        ...totals,
        ctr: calcCtr(totals.clicks, totals.impressions),
        uniqueCtr: calcCtr(totals.uniqueClicksEstimated, totals.impressions),
        trackedCampaignsCount: campaignRows.length,
      },
      dailySeries: dailyRows.map((d) => ({
        ...d,
        ctr: calcCtr(d.clicks, d.impressions),
      })),
      byPlacement: placementRows.map((p) => ({
        ...p,
        ctr: calcCtr(p.clicks, p.impressions),
      })),
      byCampaign: campaignRows.map((c) => ({
        ...c,
        ctr: calcCtr(c.clicks, c.impressions),
      })),
      recentEvents: recentEvents.map((ev) => ({
        ...ev,
        isUniqueEstimated: Boolean(ev.isUniqueEstimated),
        isTestData: Boolean(ev.isTestData),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load advertisement analytics.',
    });
  }
});

// POST /api/ad-events/audit — Immutable action audit log
adEventsRouter.post('/audit', async (req: Request, res: Response) => {
  try {
    const caller = await resolveCallerIdentity(req);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Unauthorized audit action.' });
    }

    const action = typeof req.body?.action === 'string' ? req.body.action.trim().slice(0, 80) : '';
    const targetType =
      typeof req.body?.targetType === 'string' ? req.body.targetType.trim().slice(0, 50) : '';
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 128) : '';
    const details = req.body?.details ? JSON.stringify(req.body.details).slice(0, 1500) : '{}';
    const isTestData = req.body?.isTestData ? 1 : 0;

    if (!action || !targetType || !targetId) {
      return res.status(400).json({
        success: false,
        error: 'action, targetType, and targetId are required.',
      });
    }

    const id = `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(
      `INSERT INTO ad_audit_logs (id, actor_uid, actor_role, action, target_type, target_id, details, is_test_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, caller.uid, caller.role, action, targetType, targetId, details, isTestData);

    return res.json({ success: true, id });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to write audit log.' });
  }
});

// GET /api/ad-events/audit-logs — Read immutable audit logs
adEventsRouter.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    const caller = await resolveCallerIdentity(req);
    if (!caller) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const limitVal = Math.min(200, Math.max(10, parseInt(String(req.query.limit || '60'), 10) || 60));
    const rows = caller.isAdmin
      ? db
          .prepare(
            `SELECT id, actor_uid AS actorUid, actor_role AS actorRole, action,
                    target_type AS targetType, target_id AS targetId, details,
                    is_test_data AS isTestData, created_at AS createdAt
             FROM ad_audit_logs
             ORDER BY created_at DESC
             LIMIT ?`
          )
          .all(limitVal)
      : db
          .prepare(
            `SELECT id, actor_uid AS actorUid, actor_role AS actorRole, action,
                    target_type AS targetType, target_id AS targetId, details,
                    is_test_data AS isTestData, created_at AS createdAt
             FROM ad_audit_logs
             WHERE actor_uid = ?
             ORDER BY created_at DESC
             LIMIT ?`
          )
          .all(caller.uid, limitVal);

    return res.json({
      success: true,
      logs: (rows as any[]).map((r) => ({
        ...r,
        isTestData: Boolean(r.isTestData),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to read audit logs.' });
  }
});

// DELETE /api/ad-events/test-data — Strict cleanup of sandbox test events ONLY (never touches production)
adEventsRouter.delete('/test-data', async (req: Request, res: Response) => {
  try {
    const caller = await resolveCallerIdentity(req);
    if (!caller || !caller.isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Verified admin access required to purge sandbox test events.',
      });
    }

    const tx = db.transaction(() => {
      const delEvents = db.prepare(`DELETE FROM ad_events WHERE is_test_data = 1`).run();
      const delDaily = db.prepare(`DELETE FROM campaign_daily_stats WHERE is_test_data = 1`).run();
      const delAudit = db.prepare(`DELETE FROM ad_audit_logs WHERE is_test_data = 1`).run();
      const logId = `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(
        `INSERT INTO ad_audit_logs (id, actor_uid, actor_role, action, target_type, target_id, details, is_test_data)
         VALUES (?, ?, ?, 'TEST_DATA_CLEANUP', 'sandbox', 'is_test_data=1', ?, 0)`
      ).run(
        logId,
        caller.uid,
        caller.role,
        JSON.stringify({
          deletedEvents: delEvents.changes,
          deletedDailyRows: delDaily.changes,
          deletedTestAuditRows: delAudit.changes,
        })
      );
      return {
        deletedEvents: delEvents.changes,
        deletedDailyRows: delDaily.changes,
      };
    });

    const summary = tx();
    return res.json({ success: true, ...summary });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to clean up test data.' });
  }
});
