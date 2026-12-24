import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { db } from '../db/schema';
import { UserRepository } from '../db/userRepository';
import { AuditRepository } from '../db/auditRepository';
import {
  AuthenticatedRequest,
  requireAdmin,
  loginRateLimiter,
  issueAdminPortalToken,
  verifyAdminPortalToken,
} from '../middleware/auth';

export const adminRouter = Router();

const PORTAL_HASH_SETTING_KEY = 'admin_portal_password_hash';
const BOUND_OWNER_UID_KEY = 'verified_owner_uid';
const BOUND_OWNER_EMAIL_KEY = 'verified_owner_email';
const BOOTSTRAPPED_OWNER_EMAILS = ['developersabin76@gmail.com', 'irakozelionelsabin191@gmail.com'];

interface AppletFirebaseConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function readFirebaseAppletConfig(): AppletFirebaseConfig {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      projectId: String(parsed?.projectId || ''),
      firestoreDatabaseId: String(parsed?.firestoreDatabaseId || '(default)'),
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)' };
  }
}

// Per Firebase Admin SDK guidelines: verifyIdToken(token) needs no IAM when initialized with projectId only
function getFirebaseTokenVerifierAuth() {
  const cfg = readFirebaseAppletConfig();
  if (!cfg.projectId || cfg.projectId === 'remixed-project-id') {
    throw new Error('Firebase project configuration is missing or not provisioned.');
  }
  const fbApp = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
  return { fbAuth: getAuth(fbApp), cfg };
}

function getSystemSetting(key: string): string | null {
  const row = db
    .prepare(`SELECT setting_value FROM system_settings WHERE setting_key = ? LIMIT 1`)
    .get(key) as { setting_value?: string } | undefined;
  return row?.setting_value || null;
}

function upsertSystemSetting(id: string, key: string, value: string): void {
  db.prepare(`
    INSERT INTO system_settings (id, setting_key, setting_value, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = CURRENT_TIMESTAMP
  `).run(id, key, value);
}

function getEnvPortalPassword(): string {
  return (process.env.ADMIN_PORTAL_PASSWORD || '').trim();
}

function getStoredPortalHash(): string | null {
  const row = db
    .prepare(`SELECT setting_value FROM system_settings WHERE setting_key = ? LIMIT 1`)
    .get(PORTAL_HASH_SETTING_KEY) as { setting_value?: string } | undefined;
  return row?.setting_value || null;
}

function constantTimeCompare(candidate: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

// GET /api/admin/portal-status
adminRouter.get('/portal-status', (req: Request, res: Response) => {
  try {
    const envPass = getEnvPortalPassword();
    const storedHash = getStoredPortalHash();
    const configured = Boolean(envPass || storedHash);
    const token = extractBearerToken(req);
    const unlocked = configured && verifyAdminPortalToken(token);
    res.json({
      configured,
      usesEnvOverride: Boolean(envPass),
      unlocked,
    });
  } catch {
    res.status(500).json({ error: 'Unable to check admin portal status.' });
  }
});

// POST /api/admin/portal-setup (One-time atomic first-run claim when env secret is unset)
adminRouter.post('/portal-setup', loginRateLimiter, (req: Request, res: Response) => {
  try {
    const envPass = getEnvPortalPassword();
    if (envPass) {
      return res.status(409).json({
        error: 'Admin portal password is already managed by server configuration.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        error: 'Password must be between 8 and 128 characters.',
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const passwordHash = bcrypt.hashSync(password, 12);

    const claimTx = db.transaction((hash: string) => {
      const existing = db
        .prepare(`SELECT setting_value FROM system_settings WHERE setting_key = ? LIMIT 1`)
        .get(PORTAL_HASH_SETTING_KEY) as { setting_value?: string } | undefined;
      if (existing?.setting_value) {
        return false;
      }
      db.prepare(`
        INSERT INTO system_settings (id, setting_key, setting_value, updated_at)
        VALUES ('set_admin_portal_pw', ?, ?, CURRENT_TIMESTAMP)
      `).run(PORTAL_HASH_SETTING_KEY, hash);
      return true;
    });

    const claimed = claimTx(passwordHash);
    if (!claimed) {
      return res.status(409).json({
        error: 'Admin portal password has already been claimed. Enter your password to unlock.',
      });
    }

    AuditRepository.logSecurityEvent({
      eventType: 'admin_portal_password_claimed',
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'] as string,
      details: 'One-time admin portal password claimed and hashed on server',
      severity: 'info',
    });

    return res.json({
      unlocked: true,
      token: issueAdminPortalToken(),
    });
  } catch {
    return res.status(500).json({ error: 'Failed to set admin portal password.' });
  }
});

// POST /api/admin/portal-unlock
adminRouter.post('/portal-unlock', loginRateLimiter, (req: Request, res: Response) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || password.length > 128) {
      return res.status(400).json({ error: 'Please enter your admin portal password.' });
    }

    const envPass = getEnvPortalPassword();
    let isValid = false;

    if (envPass) {
      isValid = constantTimeCompare(password, envPass);
    } else {
      const storedHash = getStoredPortalHash();
      if (!storedHash) {
        return res.status(412).json({
          error: 'No admin portal password is configured yet. Complete first-run setup below.',
        });
      }
      isValid = bcrypt.compareSync(password, storedHash);
    }

    if (!isValid) {
      AuditRepository.logSecurityEvent({
        eventType: 'admin_portal_unlock_failed',
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.headers['user-agent'] as string,
        details: 'Incorrect admin portal unlock password attempt',
        severity: 'warning',
      });
      return res.status(401).json({ error: 'Incorrect admin portal password.' });
    }

    AuditRepository.logAction({
      action: 'ADMIN_PORTAL_UNLOCKED',
      entityType: 'admin_portal',
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'] as string,
    });

    return res.json({
      unlocked: true,
      token: issueAdminPortalToken(),
    });
  } catch {
    return res.status(500).json({ error: 'Unable to verify admin portal password.' });
  }
});

// POST /api/admin/portal-change-password (requires active unlocked portal Bearer token)
adminRouter.post('/portal-change-password', loginRateLimiter, (req: Request, res: Response) => {
  try {
    const token = extractBearerToken(req);
    if (!verifyAdminPortalToken(token)) {
      return res.status(401).json({ error: 'Unlock the admin portal before changing its password.' });
    }

    if (getEnvPortalPassword()) {
      return res.status(409).json({
        error: 'Portal password is managed via ADMIN_PORTAL_PASSWORD in server secrets.',
      });
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    }

    const storedHash = getStoredPortalHash();
    if (!storedHash || !bcrypt.compareSync(currentPassword, storedHash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = bcrypt.hashSync(newPassword, 12);
    db.prepare(`
      UPDATE system_settings SET setting_value = ?, updated_at = CURRENT_TIMESTAMP WHERE setting_key = ?
    `).run(nextHash, PORTAL_HASH_SETTING_KEY);

    AuditRepository.logSecurityEvent({
      eventType: 'admin_portal_password_changed',
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'] as string,
      details: 'Admin portal password rotated',
      severity: 'info',
    });

    return res.json({ message: 'Admin portal password updated.' });
  } catch {
    return res.status(500).json({ error: 'Failed to update admin portal password.' });
  }
});

// GET /api/admin/owner-status (requires unlocked Admin Portal Bearer token)
adminRouter.get('/owner-status', (req: Request, res: Response) => {
  try {
    const token = extractBearerToken(req);
    if (!verifyAdminPortalToken(token)) {
      return res.status(401).json({ error: 'Unlock the admin portal first.' });
    }
    const cfg = readFirebaseAppletConfig();
    const boundOwnerUid = getSystemSetting(BOUND_OWNER_UID_KEY);
    const boundOwnerEmail = getSystemSetting(BOUND_OWNER_EMAIL_KEY);
    return res.json({
      projectId: cfg.projectId,
      databaseId: cfg.firestoreDatabaseId || '(default)',
      boundOwnerUid,
      boundOwnerEmail,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to read owner verification status.' });
  }
});

// POST /api/admin/verify-owner (requires unlocked Admin Portal token + signed Firebase ID token; zero IAM needed)
adminRouter.post('/verify-owner', loginRateLimiter, async (req: Request, res: Response) => {
  try {
    const portalToken = extractBearerToken(req);
    if (!verifyAdminPortalToken(portalToken)) {
      return res.status(401).json({ error: 'Unlock the admin portal with your administrator password first.' });
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length > 16384) {
      return res.status(400).json({ error: 'Valid Firebase ID token is required.' });
    }

    const { fbAuth } = getFirebaseTokenVerifierAuth();
    const decoded = await fbAuth.verifyIdToken(idToken);
    if (!decoded?.uid) {
      return res.status(401).json({ error: 'Invalid Firebase authentication token.' });
    }
    if (!decoded.email_verified) {
      return res.status(403).json({
        error: 'Your Firebase account email must be verified before initializing owner privileges.',
      });
    }

    const emailLower = String(decoded.email || '').toLowerCase();
    const isBootstrappedOwner = BOOTSTRAPPED_OWNER_EMAILS.includes(emailLower);
    const existingBoundUid = getSystemSetting(BOUND_OWNER_UID_KEY);

    if (!existingBoundUid || existingBoundUid === decoded.uid || isBootstrappedOwner) {
      upsertSystemSetting('set_owner_uid', BOUND_OWNER_UID_KEY, decoded.uid);
      if (emailLower) {
        upsertSystemSetting('set_owner_email', BOUND_OWNER_EMAIL_KEY, emailLower);
      }

      AuditRepository.logAction({
        action: 'OWNER_UID_VERIFIED',
        entityType: 'firebase_owner',
        entityId: decoded.uid,
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.headers['user-agent'] as string,
        metadata: {
          uid: decoded.uid,
          email: emailLower,
          isBootstrappedOwner,
        },
      });
    } else {
      AuditRepository.logSecurityEvent({
        eventType: 'owner_uid_mismatch',
        ipAddress: req.ip || req.socket.remoteAddress,
        userAgent: req.headers['user-agent'] as string,
        details: `Verified Firebase UID ${decoded.uid} (${emailLower}) differs from bound owner UID ${existingBoundUid}`,
        severity: 'warning',
      });
    }

    return res.json({
      verified: true,
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      isBootstrappedOwner,
      boundOwnerUid: getSystemSetting(BOUND_OWNER_UID_KEY),
    });
  } catch (err: any) {
    return res.status(401).json({
      error: err?.message || 'Unable to verify Firebase ID token on server.',
    });
  }
});

// GET /api/admin/metrics
adminRouter.get('/metrics', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const moviesCount = (db.prepare(`SELECT COUNT(*) as count FROM movies WHERE is_deleted = 0`).get() as any)?.count || 0;
    const tvShowsCount = (db.prepare(`SELECT COUNT(*) as count FROM tv_shows WHERE is_deleted = 0`).get() as any)?.count || 0;
    const usersCount = (db.prepare(`SELECT COUNT(*) as count FROM users`).get() as any)?.count || 0;
    const videoSourcesCount = (db.prepare(`SELECT COUNT(*) as count FROM video_sources WHERE status = 'active'`).get() as any)?.count || 0;
    const moviesWithVideo = (db.prepare(`
      SELECT COUNT(DISTINCT movie_id) as count FROM video_sources WHERE movie_id IS NOT NULL AND status = 'active'
    `).get() as any)?.count || 0;
    const securityEventsCount = (db.prepare(`SELECT COUNT(*) as count FROM security_events`).get() as any)?.count || 0;

    res.json({
      moviesCount,
      tvShowsCount,
      usersCount,
      videoSourcesCount,
      moviesWithVideo,
      moviesWithoutVideo: moviesCount - moviesWithVideo,
      securityEventsCount,
      databaseType: 'SQLite3 WAL Relational Database Engine',
      storageLocation: 'data/production_streaming.db'
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute admin metrics' });
  }
});

// GET /api/admin/audit-logs
adminRouter.get('/audit-logs', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string, 10) || 50;
    const logs = AuditRepository.getRecentAuditLogs(limit);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve audit logs' });
  }
});

// GET /api/admin/security-events
adminRouter.get('/security-events', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string, 10) || 50;
    const events = AuditRepository.getRecentSecurityEvents(limit);
    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve security events' });
  }
});

// GET /api/admin/users
adminRouter.get('/users', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const users = UserRepository.listUsers(100, 0);
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve users' });
  }
});

// POST /api/admin/users/:id/role
adminRouter.post('/users/:id/role', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['admin', 'editor', 'moderator', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    UserRepository.updateUserRole(id, role);

    AuditRepository.logAction({
      userId: req.user?.id,
      username: req.user?.username,
      action: 'CHANGE_USER_ROLE',
      entityType: 'user',
      entityId: id,
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'] as string,
      metadata: { targetUserId: id, newRole: role }
    });

    res.json({ message: `User role updated to ${role}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

// GET /api/admin/backup - Database snapshot export
adminRouter.get('/backup/export', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const movies = db.prepare(`SELECT * FROM movies WHERE is_deleted = 0`).all();
    const videoSources = db.prepare(`SELECT * FROM video_sources`).all();
    const genres = db.prepare(`SELECT * FROM genres`).all();
    const movieGenres = db.prepare(`SELECT * FROM movie_genres`).all();
    const settings = db.prepare(`SELECT * FROM system_settings`).all();

    const backupData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      exportedBy: req.user?.username,
      database: {
        movies,
        videoSources,
        genres,
        movieGenres,
        settings
      }
    };

    AuditRepository.logAction({
      userId: req.user?.id,
      username: req.user?.username,
      action: 'DATABASE_BACKUP_EXPORTED',
      entityType: 'database',
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: req.headers['user-agent'] as string
    });

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="lionel_stream_backup_${Date.now()}.json"`);
    res.send(JSON.stringify(backupData, null, 2));
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate database backup' });
  }
});
