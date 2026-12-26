import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Languages,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminOwnerRecoveryCard } from './AdminOwnerRecoveryCard';
import {
  AI_SETTINGS_COLLECTION,
  AI_SETTINGS_DOC_ID,
  AiAssistantSettingsConfig,
  AiUsageResponse,
  AssistantLanguage,
  DEFAULT_AI_ASSISTANT_SETTINGS,
  fetchAiAssistantSettings,
  fetchAiUsageStats,
  saveAiAssistantSettings,
} from '../services/aiAssistantService';

interface AdminAIAssistantPanelProps {
  portalToken?: string | null;
}

export const AdminAIAssistantPanel: React.FC<AdminAIAssistantPanelProps> = ({
  portalToken,
}) => {
  const { firebaseUser, isAdmin } = useAuth();
  const [config, setConfig] = useState<AiAssistantSettingsConfig>(DEFAULT_AI_ASSISTANT_SETTINGS);
  const [quickPromptsText, setQuickPromptsText] = useState<string>(
    DEFAULT_AI_ASSISTANT_SETTINGS.quickSuggestions.join('\n')
  );
  const [usage, setUsage] = useState<AiUsageResponse | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setUsageError(null);
    try {
      const cfg = await fetchAiAssistantSettings();
      setConfig(cfg);
      setQuickPromptsText(cfg.quickSuggestions.join('\n'));
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Unable to load AI settings from Cloud Firestore.',
      });
    }

    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : null;
      const stats = await fetchAiUsageStats(idToken, portalToken);
      setUsage(stats);
    } catch (err: any) {
      setUsageError(err?.message || 'Unable to load AI usage metrics.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, portalToken]);

  useEffect(() => {
    if (isAdmin) {
      void loadData();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadData]);

  if (!isAdmin) {
    return (
      <AdminOwnerRecoveryCard
        portalToken={portalToken}
        contextLabel="PLAYBOX AI Assistant"
      />
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);

    try {
      const parsedPrompts = quickPromptsText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .slice(0, 8);

      const saved = await saveAiAssistantSettings(
        {
          ...config,
          quickSuggestions:
            parsedPrompts.length > 0
              ? parsedPrompts
              : DEFAULT_AI_ASSISTANT_SETTINGS.quickSuggestions,
        },
        firebaseUser?.uid
      );
      setConfig(saved);
      setQuickPromptsText(saved.quickSuggestions.join('\n'));
      setNotice({
        type: 'ok',
        text: 'PLAYBOX AI settings saved to Cloud Firestore and synced to all visitors.',
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Failed to save PLAYBOX AI settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span>Loading PLAYBOX AI controls and aggregated usage telemetry...</span>
      </div>
    );
  }

  const isGeminiConfigured = Boolean(usage?.configured);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Status & Aggregated Usage Summary */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#07152f] via-[#091b3a] to-[#081529] border border-cyan-500/35 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight">
                PLAYBOX AI — Smart Entertainment Assistant
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Configure bilingual EN/RW assistant behavior, quick prompts, voice tools, and review
                privacy-safe daily aggregate usage counters without storing user transcripts in admin analytics.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Telemetry</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Server Gemini Runtime
            </span>
            <span
              className={`text-sm font-black mt-1 inline-flex items-center gap-1.5 ${
                isGeminiConfigured ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {isGeminiConfigured ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Connected ({usage?.model || 'gemini-helium'})</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4" />
                  <span>GEMINI_API_KEY Missing</span>
                </>
              )}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              30-Day AI Requests
            </span>
            <span className="text-lg font-black text-white tabular-nums mt-0.5 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-cyan-400" />
              {(usage?.summary.totalRequests ?? 0).toLocaleString()}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Live Tool Calls
            </span>
            <span className="text-lg font-black text-cyan-300 tabular-nums mt-0.5 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-sky-400" />
              {(usage?.summary.totalToolCalls ?? 0).toLocaleString()}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Language Split (EN / RW)
            </span>
            <span className="text-sm font-black text-slate-100 tabular-nums mt-1 flex items-center gap-2">
              <Languages className="w-4 h-4 text-emerald-400" />
              {(usage?.summary.enRequests ?? 0).toLocaleString()} /{' '}
              {(usage?.summary.rwRequests ?? 0).toLocaleString()}
            </span>
          </div>
        </div>

        {usageError && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2">
            {usageError}
          </p>
        )}
      </div>

      {/* Assistant Settings Form */}
      <form
        onSubmit={handleSave}
        className="p-6 sm:p-8 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span>Global PLAYBOX AI Behavior &amp; Safeguards</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Stored in Cloud Firestore (
              <code className="text-cyan-300 font-mono">
                {AI_SETTINGS_COLLECTION}/{AI_SETTINGS_DOC_ID}
              </code>
              ) with strict admin-only write enforcement.
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Verified Admin Write Only
          </span>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig((c) => ({ ...c, enabled: e.target.checked }))}
              className="w-4 h-4 accent-cyan-400 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-white block">Enable PLAYBOX AI</span>
              <span className="text-[11px] text-slate-400">Allow visitors to chat</span>
            </div>
          </label>

          <label className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.voiceEnabled}
              onChange={(e) => setConfig((c) => ({ ...c, voiceEnabled: e.target.checked }))}
              className="w-4 h-4 accent-cyan-400 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-white block">Voice Input &amp; Readout</span>
              <span className="text-[11px] text-slate-400">Browser Speech API buttons</span>
            </div>
          </label>

          <label className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={config.persistenceEnabled}
              onChange={(e) =>
                setConfig((c) => ({ ...c, persistenceEnabled: e.target.checked }))
              }
              className="w-4 h-4 accent-cyan-400 cursor-pointer"
            />
            <div>
              <span className="text-xs font-bold text-white block">Save Chat History</span>
              <span className="text-[11px] text-slate-400">Private Firestore user threads</span>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
              Default Assistant Language
            </label>
            <select
              value={config.defaultLanguage}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  defaultLanguage: e.target.value as AssistantLanguage,
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400"
            >
              <option value="auto">Auto (Detect English / Kinyarwanda)</option>
              <option value="en">English First</option>
              <option value="rw">Kinyarwanda First</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
              Max Context Turns Per Thread (4–40)
            </label>
            <input
              type="number"
              min={4}
              max={40}
              value={config.maxTurnsPerThread}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  maxTurnsPerThread: Math.max(4, Math.min(40, Number(e.target.value) || 24)),
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
              Welcome Message (English)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={config.welcomeMessageEn}
              onChange={(e) => setConfig((c) => ({ ...c, welcomeMessageEn: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
              Welcome Message (Kinyarwanda)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={config.welcomeMessageRw}
              onChange={(e) => setConfig((c) => ({ ...c, welcomeMessageRw: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
            Quick Action Suggestions (1 per line, max 8)
          </label>
          <textarea
            rows={5}
            value={quickPromptsText}
            onChange={(e) => setQuickPromptsText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              API keys remain server-only in <code className="text-cyan-300">process.env.GEMINI_API_KEY</code>.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-xs shadow-lg shadow-cyan-950/40 inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save PLAYBOX AI Settings'}</span>
          </button>
        </div>
      </form>

      {/* Daily Aggregate Usage Table */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span>Anonymous Daily AI Telemetry (Last 30 Days)</span>
          </h3>
          <span className="text-xs text-slate-400 tabular-nums">
            Est. Tokens: {(usage?.summary.estimatedTokens ?? 0).toLocaleString()}
          </span>
        </div>

        {!usage || usage.daily.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No AI chat activity recorded yet. Requests will appear here once visitors start chatting.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-bold">Day</th>
                  <th className="py-2 pr-4 font-bold text-right">Requests</th>
                  <th className="py-2 pr-4 font-bold text-right">Tool Calls</th>
                  <th className="py-2 pr-4 font-bold text-right">EN</th>
                  <th className="py-2 pr-4 font-bold text-right">RW</th>
                  <th className="py-2 pr-4 font-bold text-right">Errors</th>
                  <th className="py-2 font-bold text-right">Est. Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums text-slate-200">
                {usage.daily.map((row) => (
                  <tr key={row.day_key}>
                    <td className="py-2 pr-4 font-mono text-cyan-300">{row.day_key}</td>
                    <td className="py-2 pr-4 text-right font-semibold">{row.total_requests}</td>
                    <td className="py-2 pr-4 text-right">{row.tool_calls}</td>
                    <td className="py-2 pr-4 text-right">{row.en_requests}</td>
                    <td className="py-2 pr-4 text-right">{row.rw_requests}</td>
                    <td className="py-2 pr-4 text-right text-rose-300">{row.error_count}</td>
                    <td className="py-2 text-right">{row.estimated_tokens.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
