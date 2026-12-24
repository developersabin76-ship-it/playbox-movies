import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  PowerOff,
  Radio,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Unplug,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminOwnerRecoveryCard } from './AdminOwnerRecoveryCard';
import {
  ANALYTICS_SETTINGS_COLLECTION,
  ANALYTICS_SETTINGS_DOC_ID,
  AnalyticsSettingsConfig,
  GaRuntimeDiagnostics,
  applyDynamicGaConfig,
  fetchAnalyticsSettings,
  getGaRuntimeDiagnostics,
  saveAnalyticsSettings,
  sendGaTestPing,
  subscribeGaRuntimeDiagnostics,
  validateGaMeasurementId,
} from '../services/ga4';

interface AdminAnalyticsConfigPanelProps {
  portalToken?: string | null;
}

export const AdminAnalyticsConfigPanel: React.FC<AdminAnalyticsConfigPanelProps> = ({
  portalToken,
}) => {
  const { firebaseUser, isAdmin } = useAuth();
  const [measurementIdInput, setMeasurementIdInput] = useState('');
  const [enabledInput, setEnabledInput] = useState(true);
  const [savedConfig, setSavedConfig] = useState<AnalyticsSettingsConfig | null>(null);
  const [diagnostics, setDiagnostics] = useState<GaRuntimeDiagnostics>(() =>
    getGaRuntimeDiagnostics()
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubDiag = subscribeGaRuntimeDiagnostics((diag) => {
      setDiagnostics(diag);
    });
    return () => unsubDiag();
  }, []);

  const loadConfig = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const cfg = await fetchAnalyticsSettings();
      setSavedConfig(cfg);
      setMeasurementIdInput(cfg.measurementId);
      setEnabledInput(cfg.enabled);
      applyDynamicGaConfig(cfg);
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to read AnalyticsSettings from Cloud Firestore.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadConfig();
    } else {
      setLoading(false);
    }
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <AdminOwnerRecoveryCard
        portalToken={portalToken}
        contextLabel="Google Analytics Configuration"
      />
    );
  }

  const liveValidation = validateGaMeasurementId(measurementIdInput, !enabledInput);
  const showInlineValidation =
    measurementIdInput.trim().length > 0 || (enabledInput && !liveValidation.valid);

  // Combine Firestore fetch failure with runtime GA4 status
  const effectiveStatus = loadError ? 'Configuration Error' : diagnostics.trackingStatus;
  const effectiveStatusDetail = loadError || diagnostics.statusDetail;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const check = validateGaMeasurementId(measurementIdInput, !enabledInput);
    if (!check.valid) {
      setNotice({ type: 'err', text: check.error || 'Invalid GA4 Measurement ID.' });
      return;
    }

    setSaving(true);
    try {
      const prevId = diagnostics.activeMeasurementId;
      const saved = await saveAnalyticsSettings({
        measurementId: check.normalized,
        enabled: enabledInput,
        adminUid: firebaseUser?.uid,
      });
      setSavedConfig(saved);
      setMeasurementIdInput(saved.measurementId);
      setEnabledInput(saved.enabled);

      if (!saved.enabled || !saved.measurementId) {
        setNotice({
          type: 'ok',
          text: 'Google Analytics tracking has been paused across PLAYBOX.',
        });
      } else if (prevId && prevId !== saved.measurementId) {
        setNotice({
          type: 'ok',
          text: `Switched site-wide tracking cleanly from ${prevId} to ${saved.measurementId} with zero duplicate tags.`,
        });
      } else {
        setNotice({
          type: 'ok',
          text: `GA4 Measurement ID ${saved.measurementId} saved and activated across PLAYBOX.`,
        });
      }
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Permission denied or network error saving GA4 configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setNotice(null);
    setSaving(true);
    try {
      const saved = await saveAnalyticsSettings({
        measurementId: '',
        enabled: false,
        adminUid: firebaseUser?.uid,
      });
      setSavedConfig(saved);
      setMeasurementIdInput('');
      setEnabledInput(false);
      setNotice({
        type: 'ok',
        text: 'Google Analytics disconnected. No tracking hits will be sent until a Measurement ID is re-activated.',
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Could not disconnect Google Analytics.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestPing = () => {
    setNotice(null);
    const res = sendGaTestPing();
    if (res.sent) {
      setNotice({
        type: 'ok',
        text: `Test event (playbox_admin_test_ping) sent to ${res.measurementId}. Check GA4 Realtime or DebugView within ~15 seconds.`,
      });
    } else {
      setNotice({
        type: 'err',
        text: res.reason || 'Unable to send test event.',
      });
    }
  };

  const statusBadgeClasses =
    effectiveStatus === 'Connected'
      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
      : effectiveStatus === 'Configuration Error'
      ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
      : 'bg-amber-500/15 border-amber-400/40 text-amber-300';

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span>Loading Google Analytics configuration from Cloud Firestore...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header & Live Status Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#07152f] via-[#091b3a] to-[#081529] border border-cyan-500/35 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <Activity className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight">
                Google Analytics Configuration
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Manage your Google Analytics 4 property dynamically across the entire PLAYBOX
                platform without editing source code or redeploying for domain changes.
              </p>
            </div>
          </div>

          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-black inline-flex items-center gap-2 shrink-0 ${statusBadgeClasses}`}
          >
            {effectiveStatus === 'Connected' && <CheckCircle2 className="w-4 h-4" />}
            {effectiveStatus === 'Not Connected' && <Unplug className="w-4 h-4" />}
            {effectiveStatus === 'Configuration Error' && <AlertTriangle className="w-4 h-4" />}
            <span>{effectiveStatus}</span>
          </div>
        </div>

        <p className="text-xs text-slate-300 bg-slate-950/60 border border-white/10 rounded-xl px-4 py-2.5 leading-relaxed">
          {effectiveStatusDetail}
        </p>

        {/* Live Diagnostics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Active Measurement ID
            </span>
            <span className="text-sm font-mono font-black text-cyan-300 mt-1 block">
              {diagnostics.activeMeasurementId || 'None'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Google Tag Runtime
            </span>
            <span className="text-sm font-black text-white mt-1 flex items-center gap-1.5 capitalize">
              <Radio
                className={`w-3.5 h-3.5 ${
                  diagnostics.scriptState === 'loaded'
                    ? 'text-emerald-400'
                    : diagnostics.scriptState === 'error'
                    ? 'text-rose-400'
                    : 'text-amber-300'
                }`}
              />
              {diagnostics.scriptState === 'loaded'
                ? 'gtag.js Loaded'
                : diagnostics.scriptState === 'loading'
                ? 'Loading Tag...'
                : diagnostics.scriptState === 'error'
                ? 'Script Load Failed'
                : 'Inactive'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Domain Independence
            </span>
            <span className="text-xs font-bold text-slate-200 mt-1 flex items-center gap-1.5 truncate">
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{diagnostics.hostname}</span>
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Database Access Control
            </span>
            <span className="text-xs font-bold text-emerald-300 mt-1 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Verified Admin Write Only
            </span>
          </div>
        </div>
      </div>

      {/* Main Configuration Form */}
      <form
        onSubmit={handleSave}
        className="p-6 sm:p-8 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>Property Measurement Setup</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Stored securely in Cloud Firestore (
              <code className="text-cyan-300 font-mono">
                {ANALYTICS_SETTINGS_COLLECTION}/{ANALYTICS_SETTINGS_DOC_ID}
              </code>
              ) and synced instantly to all active visitors.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync from Database</span>
          </button>
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
              notice.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
            }`}
          >
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="ga4-measurement-id"
              className="block text-xs font-black text-slate-200 uppercase tracking-wider mb-2"
            >
              GA4 Measurement ID
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="ga4-measurement-id"
                type="text"
                value={measurementIdInput}
                onChange={(e) => setMeasurementIdInput(e.target.value.toUpperCase())}
                placeholder="G-NQBR2FXPZ0"
                maxLength={32}
                autoComplete="off"
                spellCheck={false}
                className={`flex-1 px-4 py-3 rounded-xl bg-slate-950 border text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none transition-colors ${
                  showInlineValidation && !liveValidation.valid
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-slate-700 focus:border-cyan-400'
                }`}
              />

              <label className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 flex items-center gap-2.5 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={enabledInput}
                  onChange={(e) => setEnabledInput(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-200">
                  Enable GA4 Tracking
                </span>
              </label>
            </div>

            {showInlineValidation && !liveValidation.valid ? (
              <p className="text-xs text-rose-400 mt-2 flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{liveValidation.error}</span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 mt-2">
                Find your Measurement ID in Google Analytics Admin &rarr; Data Streams &rarr; Web
                Stream (starts with <code className="text-cyan-300 font-mono">G-</code>). Replacing
                the ID automatically disables the old property flag to avoid duplicate events.
              </p>
            )}
          </div>

          {savedConfig && (
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  Source:{' '}
                  <strong className="text-slate-200">
                    {savedConfig.source === 'firestore'
                      ? 'Saved Cloud Firestore Config'
                      : 'Default Fallback Config (click Save to write to Firestore)'}
                  </strong>
                </span>
              </div>
              {savedConfig.updatedAt && (
                <span className="font-mono text-slate-400">
                  Updated: {new Date(savedConfig.updatedAt).toLocaleString()}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <PowerOff className="w-4 h-4" />
              <span>Disconnect Tracking</span>
            </button>

            <button
              type="button"
              onClick={handleSendTestPing}
              disabled={saving || !diagnostics.activeMeasurementId}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Radio className="w-4 h-4 text-cyan-400" />
              <span>Send Test Ping</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={saving || !liveValidation.valid}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-xs shadow-lg shadow-cyan-950/40 inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save & Activate Measurement ID'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
