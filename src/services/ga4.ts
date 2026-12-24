import {
  db,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  handleFirestoreError,
  OperationType,
} from './firebase';

export const ANALYTICS_SETTINGS_COLLECTION = 'AnalyticsSettings';
export const ANALYTICS_SETTINGS_DOC_ID = 'google_analytics';
export const DEFAULT_FALLBACK_GA4_ID = 'G-NQBR2FXPZ0';
export const GA4_CONSENT_STORAGE_KEY = 'playbox_ga_consent_v1';
export const GA4_RUNTIME_CACHE_KEY = 'playbox_ga_runtime_cfg_v1';
export const GA4_MEASUREMENT_ID_REGEX = /^G-[A-Z0-9]{6,20}$/;

export type GaConsentChoice = 'granted' | 'denied';
export type GaTrackingStatus = 'Connected' | 'Not Connected' | 'Configuration Error';
export type GaScriptLoadState = 'idle' | 'loading' | 'loaded' | 'error';

export interface AnalyticsSettingsConfig {
  id: string;
  measurementId: string;
  enabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
  source?: 'firestore' | 'cache' | 'default_fallback';
}

export interface GaRuntimeDiagnostics {
  activeMeasurementId: string;
  configuredMeasurementId: string;
  enabled: boolean;
  scriptState: GaScriptLoadState;
  consentChoice: GaConsentChoice | null;
  hostname: string;
  trackingStatus: GaTrackingStatus;
  statusDetail: string;
  configSource: AnalyticsSettingsConfig['source'];
  updatedAt?: string;
  updatedBy?: string;
  lastError?: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: any[]) => void;
    __PLAYBOX_GA4_BASE_INIT__?: boolean;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

let currentConfig: AnalyticsSettingsConfig = {
  id: ANALYTICS_SETTINGS_DOC_ID,
  measurementId: '',
  enabled: false,
  source: 'cache',
};

let activeMeasurementId = '';
let lastConfigError = '';
let lastPageKey = '';
let lastPageSentAt = 0;
let lastMediaEventKey = '';
let lastMediaEventAt = 0;

let lastViewParams: {
  pagePath: string;
  pageTitle: string;
  section: string;
  contentType?: string;
  contentId?: string;
  authState?: 'signed_in' | 'guest';
} | null = null;

// Track per-stream progress milestones and script/config registrations without duplicates
const reportedMilestones = new Map<string, Set<number>>();
const startedStreams = new Set<string>();
const completedStreams = new Set<string>();
const configuredIds = new Set<string>();
const scriptStatusMap = new Map<string, GaScriptLoadState>();
const diagnosticsListeners = new Set<(diag: GaRuntimeDiagnostics) => void>();

export function validateGaMeasurementId(
  raw: string,
  allowEmpty: boolean = false
): { valid: boolean; normalized: string; error?: string } {
  const normalized = String(raw || '').trim().toUpperCase();
  if (!normalized) {
    return allowEmpty
      ? { valid: true, normalized: '' }
      : {
          valid: false,
          normalized: '',
          error: 'Enter a GA4 Measurement ID (for example: G-NQBR2FXPZ0).',
        };
  }
  if (normalized.length > 32 || !GA4_MEASUREMENT_ID_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'Invalid GA4 Measurement ID format. Use "G-" followed by 6–20 uppercase letters or numbers (e.g. G-NQBR2FXPZ0).',
    };
  }
  return { valid: true, normalized };
}

function isDebugRequested(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const qs = new URLSearchParams(window.location.search);
    return qs.get('debug_mode') === '1' || qs.get('ga_debug') === '1';
  } catch {
    return false;
  }
}

function readCachedConfig(): AnalyticsSettingsConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GA4_RUNTIME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AnalyticsSettingsConfig>;
    if (typeof parsed.measurementId !== 'string' || typeof parsed.enabled !== 'boolean') {
      return null;
    }
    return {
      id: ANALYTICS_SETTINGS_DOC_ID,
      measurementId: parsed.measurementId.trim().toUpperCase(),
      enabled: parsed.enabled,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : undefined,
      source: 'cache',
    };
  } catch {
    return null;
  }
}

function writeCachedConfig(config: AnalyticsSettingsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GA4_RUNTIME_CACHE_KEY,
      JSON.stringify({
        id: ANALYTICS_SETTINGS_DOC_ID,
        measurementId: config.measurementId,
        enabled: config.enabled,
        updatedAt: config.updatedAt || '',
        updatedBy: config.updatedBy || '',
      })
    );
  } catch {
    // Storage restricted
  }
}

function ensureGtagQueue(): void {
  if (typeof window === 'undefined') return;
  if (!Array.isArray(window.dataLayer)) {
    window.dataLayer = [];
  }
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtagProxy(...args: any[]) {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments.length > 1 ? arguments : args[0]);
    };
  }
  if (!window.__PLAYBOX_GA4_BASE_INIT__) {
    window.__PLAYBOX_GA4_BASE_INIT__ = true;
    const consent = getGaConsentChoice() === 'denied' ? 'denied' : 'granted';
    sendGtagCommand('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: consent,
      wait_for_update: 500,
    });
    sendGtagCommand('js', new Date());
  }
}

function ensureGtagScript(measurementId: string): void {
  if (typeof document === 'undefined') {
    scriptStatusMap.set(measurementId, 'loaded');
    return;
  }

  const existingScript = document.querySelector<HTMLScriptElement>(
    `script[data-playbox-ga-id="${measurementId}"], script[src*="googletagmanager.com/gtag/js?id=${measurementId}"]`
  );

  if (existingScript) {
    if (!scriptStatusMap.has(measurementId)) {
      scriptStatusMap.set(measurementId, 'loaded');
    }
    return;
  }

  scriptStatusMap.set(measurementId, 'loading');
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  script.setAttribute('data-playbox-ga-id', measurementId);

  script.onload = () => {
    scriptStatusMap.set(measurementId, 'loaded');
    if (activeMeasurementId === measurementId) {
      lastConfigError = '';
    }
    notifyDiagnostics();
  };

  script.onerror = () => {
    scriptStatusMap.set(measurementId, 'error');
    if (activeMeasurementId === measurementId) {
      lastConfigError = `Failed to load Google Analytics script for ${measurementId}. Verify the Measurement ID and check for network/ad-blocker restrictions.`;
    }
    notifyDiagnostics();
  };

  (document.head || document.documentElement).appendChild(script);
}

function notifyDiagnostics(): void {
  const snapshot = getGaRuntimeDiagnostics();
  for (const listener of diagnosticsListeners) {
    try {
      listener(snapshot);
    } catch {
      // Never let UI listener failure affect runtime tracking
    }
  }
}

export function getGaConsentChoice(): GaConsentChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(GA4_CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'denied') return val;
  } catch {
    // Storage restricted
  }
  return null;
}

export function getActiveGaMeasurementId(): string {
  return activeMeasurementId;
}

export function isGaTrackingDisabled(): boolean {
  if (typeof window === 'undefined') return true;
  if (!activeMeasurementId) return true;
  if (window[`ga-disable-${activeMeasurementId}`] === true) return true;
  return getGaConsentChoice() === 'denied';
}

function sendGtagCommand(...args: any[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.gtag === 'function') {
      window.gtag(...args);
    }
  } catch {
    // Never let analytics throw or impact UI playback
  }
}

export function setGaConsentChoice(choice: GaConsentChoice): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GA4_CONSENT_STORAGE_KEY, choice);
  } catch {
    // Storage restricted
  }

  if (activeMeasurementId) {
    window[`ga-disable-${activeMeasurementId}`] = choice === 'denied';
  }

  sendGtagCommand('consent', 'update', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: choice,
  });

  if (choice === 'denied') {
    // Clear existing _ga cookies on current host when user explicitly opts out
    try {
      const cookies = document.cookie ? document.cookie.split(';') : [];
      for (const rawCookie of cookies) {
        const name = rawCookie.split('=')[0]?.trim();
        if (name && (name === '_ga' || name.startsWith('_ga_') || name === '_gid')) {
          document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
        }
      }
    } catch {
      // Ignore cookie clearance errors
    }
  }

  notifyDiagnostics();
}

export function applyDynamicGaConfig(config: AnalyticsSettingsConfig): void {
  const normalizedId = String(config.measurementId || '').trim().toUpperCase();
  const prevId = activeMeasurementId;

  currentConfig = {
    id: ANALYTICS_SETTINGS_DOC_ID,
    measurementId: normalizedId,
    enabled: Boolean(config.enabled),
    updatedAt: config.updatedAt,
    updatedBy: config.updatedBy,
    source: config.source || 'firestore',
  };

  if (normalizedId && !GA4_MEASUREMENT_ID_REGEX.test(normalizedId)) {
    if (typeof window !== 'undefined' && prevId) {
      window[`ga-disable-${prevId}`] = true;
    }
    activeMeasurementId = '';
    lastConfigError = `Invalid Measurement ID "${normalizedId}". Expected format G-XXXXXXXXXX.`;
    notifyDiagnostics();
    return;
  }

  if (!currentConfig.enabled || !normalizedId) {
    if (typeof window !== 'undefined' && prevId) {
      window[`ga-disable-${prevId}`] = true;
    }
    activeMeasurementId = '';
    lastConfigError = '';
    notifyDiagnostics();
    return;
  }

  // Valid enabled GA4 property: cleanly retire any prior property first so zero duplicate hits occur
  if (typeof window !== 'undefined' && prevId && prevId !== normalizedId) {
    window[`ga-disable-${prevId}`] = true;
  }

  lastConfigError = '';
  ensureGtagQueue();

  if (typeof window !== 'undefined') {
    window[`ga-disable-${normalizedId}`] = getGaConsentChoice() === 'denied';
  }

  ensureGtagScript(normalizedId);

  if (!configuredIds.has(normalizedId)) {
    configuredIds.add(normalizedId);
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    sendGtagCommand('config', normalizedId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      transport_type: 'beacon',
      cookie_flags: isHttps ? 'SameSite=Lax;Secure' : 'SameSite=Lax',
      ...(isDebugRequested() ? { debug_mode: true } : {}),
    });
  }

  activeMeasurementId = normalizedId;
  notifyDiagnostics();

  // If the user is already viewing a route when GA4 connects or switches properties,
  // emit one clean page_view targeted exclusively to the newly active property.
  if (prevId !== normalizedId && lastViewParams) {
    trackGaPageView(lastViewParams);
  }
}

export function getGaRuntimeDiagnostics(): GaRuntimeDiagnostics {
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'server';
  const consentChoice = getGaConsentChoice();
  const scriptState: GaScriptLoadState = activeMeasurementId
    ? scriptStatusMap.get(activeMeasurementId) || 'idle'
    : 'idle';

  let trackingStatus: GaTrackingStatus = 'Not Connected';
  let statusDetail = 'Analytics tracking is disabled or no GA4 Measurement ID is configured.';

  if (lastConfigError || scriptState === 'error') {
    trackingStatus = 'Configuration Error';
    statusDetail =
      lastConfigError ||
      `Google Analytics script failed to load for ${currentConfig.measurementId || 'active property'}.`;
  } else if (currentConfig.enabled && activeMeasurementId) {
    trackingStatus = 'Connected';
    if (consentChoice === 'denied') {
      statusDetail = `Connected to ${activeMeasurementId}, but tracking is paused on this browser because Analytics Consent is set to Declined.`;
    } else if (scriptState === 'loaded') {
      statusDetail = `Actively sending events to ${activeMeasurementId} on ${hostname} (domain-independent).`;
    } else {
      statusDetail = `Tag initialized for ${activeMeasurementId}; finalizing Google tag script download.`;
    }
  }

  return {
    activeMeasurementId,
    configuredMeasurementId: currentConfig.measurementId,
    enabled: currentConfig.enabled,
    scriptState,
    consentChoice,
    hostname,
    trackingStatus,
    statusDetail,
    configSource: currentConfig.source,
    updatedAt: currentConfig.updatedAt,
    updatedBy: currentConfig.updatedBy,
    lastError: lastConfigError || undefined,
  };
}

export function subscribeGaRuntimeDiagnostics(
  listener: (diag: GaRuntimeDiagnostics) => void
): () => void {
  diagnosticsListeners.add(listener);
  listener(getGaRuntimeDiagnostics());
  return () => {
    diagnosticsListeners.delete(listener);
  };
}

export function normalizeAnalyticsSettingsDoc(
  raw?: Partial<AnalyticsSettingsConfig> | null
): AnalyticsSettingsConfig {
  if (!raw) {
    return {
      id: ANALYTICS_SETTINGS_DOC_ID,
      measurementId: DEFAULT_FALLBACK_GA4_ID,
      enabled: true,
      source: 'default_fallback',
    };
  }
  const measurementId = String(raw.measurementId || '').trim().toUpperCase();
  return {
    id: ANALYTICS_SETTINGS_DOC_ID,
    measurementId,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : Boolean(measurementId),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    source: 'firestore',
  };
}

export function subscribeAnalyticsSettings(
  onUpdate: (cfg: AnalyticsSettingsConfig) => void,
  onError?: (errMessage: string) => void
): () => void {
  // Automatically activate analytics consent on website visit without prompting users
  if (typeof window !== 'undefined' && getGaConsentChoice() === null) {
    try {
      window.localStorage.setItem(GA4_CONSENT_STORAGE_KEY, 'granted');
    } catch {
      // Storage restricted
    }
  }

  // Apply cached Firestore configuration synchronously if present so repeat page loads track immediately
  const cached = readCachedConfig();
  if (cached) {
    applyDynamicGaConfig(cached);
    onUpdate(cached);
  }

  const ref = doc(db, ANALYTICS_SETTINGS_COLLECTION, ANALYTICS_SETTINGS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      const cfg = snap.exists()
        ? normalizeAnalyticsSettingsDoc(snap.data() as Partial<AnalyticsSettingsConfig>)
        : normalizeAnalyticsSettingsDoc(null);
      writeCachedConfig(cfg);
      applyDynamicGaConfig(cfg);
      onUpdate(cfg);
    },
    (error) => {
      const info = handleFirestoreError(
        error,
        OperationType.GET,
        `${ANALYTICS_SETTINGS_COLLECTION}/${ANALYTICS_SETTINGS_DOC_ID}`
      );
      if (!activeMeasurementId) {
        const fallback = cached || normalizeAnalyticsSettingsDoc(null);
        applyDynamicGaConfig(fallback);
        onUpdate(fallback);
      }
      if (onError) {
        onError(info.error);
      }
    }
  );
}

export async function fetchAnalyticsSettings(): Promise<AnalyticsSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, ANALYTICS_SETTINGS_COLLECTION, ANALYTICS_SETTINGS_DOC_ID));
    const cfg = snap.exists()
      ? normalizeAnalyticsSettingsDoc(snap.data() as Partial<AnalyticsSettingsConfig>)
      : normalizeAnalyticsSettingsDoc(null);
    return cfg;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `${ANALYTICS_SETTINGS_COLLECTION}/${ANALYTICS_SETTINGS_DOC_ID}`
    );
    throw error;
  }
}

export async function saveAnalyticsSettings(params: {
  measurementId: string;
  enabled: boolean;
  adminUid?: string;
}): Promise<AnalyticsSettingsConfig> {
  const check = validateGaMeasurementId(params.measurementId, !params.enabled);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid GA4 Measurement ID.');
  }

  const payload: {
    id: string;
    measurementId: string;
    enabled: boolean;
    updatedAt: string;
    updatedBy: string;
  } = {
    id: ANALYTICS_SETTINGS_DOC_ID,
    measurementId: check.normalized,
    enabled: Boolean(params.enabled && check.normalized.length > 0),
    updatedAt: new Date().toISOString(),
    updatedBy: String(params.adminUid || 'admin').slice(0, 128),
  };

  try {
    await setDoc(doc(db, ANALYTICS_SETTINGS_COLLECTION, ANALYTICS_SETTINGS_DOC_ID), payload);
    const saved: AnalyticsSettingsConfig = { ...payload, source: 'firestore' };
    writeCachedConfig(saved);
    applyDynamicGaConfig(saved);
    return saved;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${ANALYTICS_SETTINGS_COLLECTION}/${ANALYTICS_SETTINGS_DOC_ID}`
    );
    throw error;
  }
}

export function sendGaTestPing(): { sent: boolean; measurementId: string; reason?: string } {
  if (!activeMeasurementId) {
    return {
      sent: false,
      measurementId: '',
      reason: 'No active GA4 Measurement ID connected. Save and enable a valid ID first.',
    };
  }
  if (isGaTrackingDisabled()) {
    return {
      sent: false,
      measurementId: activeMeasurementId,
      reason: 'Tracking is paused because visitor consent is set to Declined on this browser.',
    };
  }

  emitEvent('playbox_admin_test_ping', {
    ping_origin: typeof window !== 'undefined' ? window.location.hostname : 'unknown',
    debug_mode: true,
  });
  return { sent: true, measurementId: activeMeasurementId };
}

function emitEvent(eventName: string, params: Record<string, string | number | boolean | undefined>): void {
  if (!activeMeasurementId || isGaTrackingDisabled()) return;
  const payload: Record<string, string | number | boolean> = {
    send_to: activeMeasurementId,
  };
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      payload[k] = typeof v === 'string' ? v.slice(0, 120) : v;
    }
  }
  if (isDebugRequested()) {
    payload.debug_mode = true;
  }
  sendGtagCommand('event', eventName, payload);
}

/**
 * Emits a deduplicated SPA virtual page_view to the active GA4 property.
 * Scopes dedup key by activeMeasurementId so switching properties emits
 * one clean page_view to the new property without duplicating within the same property.
 */
export function trackGaPageView(params: {
  pagePath: string;
  pageTitle: string;
  section: string;
  contentType?: string;
  contentId?: string;
  authState?: 'signed_in' | 'guest';
}): void {
  lastViewParams = params;
  if (typeof window === 'undefined' || !activeMeasurementId || isGaTrackingDisabled()) return;

  const cleanPath = params.pagePath.startsWith('/') ? params.pagePath : `/${params.pagePath}`;
  const pageKey = `${activeMeasurementId}::${cleanPath}::${params.pageTitle}`;
  const now = Date.now();

  if (pageKey === lastPageKey && now - lastPageSentAt < 2500) {
    return;
  }
  if (pageKey === lastPageKey) {
    return;
  }

  lastPageKey = pageKey;
  lastPageSentAt = now;

  try {
    if (typeof document !== 'undefined' && document.title !== params.pageTitle) {
      document.title = params.pageTitle;
    }
  } catch {
    // Ignore title assignment restrictions
  }

  const origin = window.location?.origin || '';
  const pageLocation = origin ? `${origin}${cleanPath}` : cleanPath;
  emitEvent('page_view', {
    page_title: params.pageTitle,
    page_path: cleanPath,
    page_location: pageLocation,
    section: params.section,
    content_type: params.contentType,
    content_id: params.contentId,
    auth_state: params.authState || 'guest',
  });
}

export function trackVideoStart(params: {
  playbackKey: string;
  contentId?: string;
  title: string;
  mediaType: 'movie' | 'episode' | 'trailer' | 'live_tv' | 'video';
  quality?: string;
}): void {
  if (isGaTrackingDisabled()) return;
  const scopedKey = `${activeMeasurementId}::${params.playbackKey}`;
  if (startedStreams.has(scopedKey)) return;
  startedStreams.add(scopedKey);

  // Reset completion lock if re-playing from start
  completedStreams.delete(scopedKey);

  emitEvent('video_start', {
    video_title: params.title,
    content_id: params.contentId || params.playbackKey,
    media_type: params.mediaType,
    video_quality: params.quality || 'AUTO',
    video_provider: 'playbox',
  });
}

export function trackVideoProgress(params: {
  playbackKey: string;
  contentId?: string;
  title: string;
  mediaType: 'movie' | 'episode' | 'trailer' | 'live_tv' | 'video';
  currentTime: number;
  duration: number;
  percent: number;
}): void {
  if (isGaTrackingDisabled()) return;
  if (!Number.isFinite(params.duration) || params.duration <= 0) return;

  const scopedKey = `${activeMeasurementId}::${params.playbackKey}`;
  const thresholds = [25, 50, 75] as const;
  let reached = reportedMilestones.get(scopedKey);
  if (!reached) {
    reached = new Set<number>();
    reportedMilestones.set(scopedKey, reached);
  }

  for (const milestone of thresholds) {
    if (params.percent >= milestone && !reached.has(milestone)) {
      reached.add(milestone);
      emitEvent('video_progress', {
        video_title: params.title,
        content_id: params.contentId || params.playbackKey,
        media_type: params.mediaType,
        video_percent: milestone,
        video_current_time: Math.floor(params.currentTime),
        video_duration: Math.floor(params.duration),
        video_provider: 'playbox',
      });
    }
  }
}

export function trackVideoComplete(params: {
  playbackKey: string;
  contentId?: string;
  title: string;
  mediaType: 'movie' | 'episode' | 'trailer' | 'live_tv' | 'video';
  duration?: number;
}): void {
  if (isGaTrackingDisabled()) return;
  const scopedKey = `${activeMeasurementId}::${params.playbackKey}`;
  if (completedStreams.has(scopedKey)) return;
  completedStreams.add(scopedKey);

  emitEvent('video_complete', {
    video_title: params.title,
    content_id: params.contentId || params.playbackKey,
    media_type: params.mediaType,
    video_duration: params.duration ? Math.floor(params.duration) : undefined,
    video_provider: 'playbox',
  });
}

export function trackTvChannelOpen(params: {
  channelId: string;
  channelName: string;
  country?: string;
  category?: string;
}): void {
  if (isGaTrackingDisabled()) return;
  const dedupKey = `${activeMeasurementId}::tv:${params.channelId}`;
  const now = Date.now();
  if (dedupKey === lastMediaEventKey && now - lastMediaEventAt < 2500) return;
  lastMediaEventKey = dedupKey;
  lastMediaEventAt = now;

  emitEvent('tv_channel_open', {
    channel_id: params.channelId,
    channel_name: params.channelName,
    channel_country: params.country || 'INT',
    channel_category: params.category || 'Live TV',
  });
}

export function trackRadioListenStart(params: {
  stationId: string;
  stationName: string;
  country?: string;
  bitrate?: number;
}): void {
  if (isGaTrackingDisabled()) return;
  const dedupKey = `${activeMeasurementId}::radio:${params.stationId}`;
  const now = Date.now();
  if (dedupKey === lastMediaEventKey && now - lastMediaEventAt < 4000) return;
  lastMediaEventKey = dedupKey;
  lastMediaEventAt = now;

  emitEvent('radio_listen_start', {
    station_id: params.stationId,
    station_name: params.stationName,
    station_country: params.country || 'INT',
    bitrate: params.bitrate,
  });
}

export function resetGaRuntimeForTests(): void {
  currentConfig = {
    id: ANALYTICS_SETTINGS_DOC_ID,
    measurementId: '',
    enabled: false,
    source: 'cache',
  };
  activeMeasurementId = '';
  lastConfigError = '';
  lastPageKey = '';
  lastPageSentAt = 0;
  lastMediaEventKey = '';
  lastMediaEventAt = 0;
  lastViewParams = null;
  reportedMilestones.clear();
  startedStreams.clear();
  completedStreams.clear();
  configuredIds.clear();
  scriptStatusMap.clear();
}
