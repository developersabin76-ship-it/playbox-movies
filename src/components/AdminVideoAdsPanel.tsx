import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Megaphone,
  Plus,
  Edit2,
  Trash2,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
  Power,
  Clock,
  Sparkles,
  Eye,
  MousePointerClick,
  BarChart3,
  Film,
  Save,
  RotateCw,
  LayoutTemplate,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VideoAdOverlay } from './VideoAdOverlay';
import {
  HeaderAdAccentTheme,
  HeaderAdButtonStyle,
  HeaderAdCtaEffect,
  HeaderAdTransitionStyle,
  HEADER_AD_THEMES,
  AD_TRANSITION_OPTIONS,
  AD_CTA_EFFECT_OPTIONS,
} from '../services/headerAdsService';
import {
  VideoAd,
  VideoAdCategory,
  VideoAdDisplayStyle,
  VideoAdTemplateId,
  VIDEO_AD_CATEGORY_OPTIONS,
  VIDEO_AD_DISPLAY_STYLES,
  VIDEO_AD_TEMPLATES,
  fetchAllVideoAdsAdmin,
  saveVideoAd,
  toggleVideoAdActive,
  bulkSetVideoAdsActive,
  deleteVideoAd,
  uploadVideoAdImage,
} from '../services/videoAdsService';

function createEmptyVideoAd(templateId: VideoAdTemplateId = 'playbox_plus'): VideoAd {
  const tpl = VIDEO_AD_TEMPLATES.find((t) => t.id === templateId) || VIDEO_AD_TEMPLATES[0];
  return {
    id: `vad_${Date.now()}`,
    title: tpl.defaultTitle,
    text: tpl.defaultText,
    imageUrl: '',
    imageStoragePath: '',
    destinationUrl: '',
    ctaLabel: tpl.defaultCtaLabel,
    ctaStyle: tpl.defaultCtaStyle,
    ctaEffect: tpl.defaultCtaEffect,
    templateId: tpl.id,
    accentTheme: tpl.defaultTheme,
    transitionStyle: tpl.defaultTransition,
    displayStyle: tpl.defaultDisplay,
    triggerSeconds: 5,
    durationSeconds: 10,
    intervalSeconds: 12,
    cooldownMinutes: 5,
    priority: 60,
    categories: ['trailer', 'football', 'tv'],
    isActive: true,
    impressions: 0,
    clicks: 0,
  };
}

export const AdminVideoAdsPanel: React.FC = () => {
  const { isAdmin, firebaseUser, openAuthModal } = useAuth();
  const [ads, setAds] = useState<VideoAd[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<VideoAd>(() => createEmptyVideoAd());
  const [previewKey, setPreviewKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VideoAd | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Multi-select active ads toolbar
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // AI Video Footer Ad generator
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [aiBrief, setAiBrief] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const flashNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    if (type === 'ok') {
      window.setTimeout(() => setNotice((curr) => (curr?.text === text ? null : curr)), 4000);
    }
  };

  const loadAds = async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    try {
      const list = await fetchAllVideoAdsAdmin();
      setAds(list);
    } catch (err: any) {
      flashNotice('err', err?.message || 'Unable to load video ads.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAds();
    fetch('/api/ads/capabilities')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success) setAiAvailable(Boolean(data.aiCopyAvailable));
      })
      .catch(() => setAiAvailable(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const kpis = useMemo(() => {
    const activeNow = ads.filter((a) => a.isActive).length;
    const impressions = ads.reduce((sum, a) => sum + (a.impressions || 0), 0);
    const clicks = ads.reduce((sum, a) => sum + (a.clicks || 0), 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
    return { total: ads.length, activeNow, impressions, clicks, ctr };
  }, [ads]);

  const openCreate = (templateId: VideoAdTemplateId = 'playbox_plus') => {
    setIsCreating(true);
    setForm(createEmptyVideoAd(templateId));
    setPreviewKey((k) => k + 1);
    setNotice(null);
    setEditorOpen(true);
  };

  const openEdit = (ad: VideoAd) => {
    setIsCreating(false);
    setForm({
      ...createEmptyVideoAd(ad.templateId || 'playbox_plus'),
      ...ad,
      categories: Array.isArray(ad.categories) ? [...ad.categories] : ['trailer'],
    });
    setPreviewKey((k) => k + 1);
    setNotice(null);
    setEditorOpen(true);
  };

  const applyTemplate = (tplId: VideoAdTemplateId) => {
    const tpl = VIDEO_AD_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setForm((prev) => ({
      ...prev,
      templateId: tpl.id,
      accentTheme: tpl.defaultTheme,
      transitionStyle: tpl.defaultTransition,
      displayStyle: tpl.defaultDisplay,
      ctaEffect: tpl.defaultCtaEffect,
      ctaStyle: tpl.defaultCtaStyle,
      title: tpl.defaultTitle,
      text: tpl.defaultText,
      ctaLabel: tpl.defaultCtaLabel,
    }));
    setPreviewKey((k) => k + 1);
  };

  const handleAiGenerate = async () => {
    if (!aiBrief.trim()) {
      flashNotice('err', 'Describe the footer ad campaign first so AI can generate it.');
      return;
    }
    setAiLoading(true);
    setNotice(null);
    try {
      const resp = await fetch('/api/ads/video-ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiBrief.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success || !data?.suggestion) {
        throw new Error(data?.error || 'Could not generate video footer ad right now.');
      }
      const s = data.suggestion;
      setForm((prev) => ({
        ...prev,
        title: s.title || prev.title,
        text: s.text || prev.text,
        ctaLabel: s.ctaLabel || prev.ctaLabel,
        ctaStyle: s.ctaStyle || prev.ctaStyle,
        ctaEffect: s.ctaEffect || prev.ctaEffect,
        templateId: s.templateId || prev.templateId,
        accentTheme: s.accentTheme || prev.accentTheme,
        transitionStyle: s.transitionStyle || prev.transitionStyle,
        displayStyle: s.displayStyle || prev.displayStyle,
        triggerSeconds: Number.isFinite(Number(s.triggerSeconds)) ? Number(s.triggerSeconds) : prev.triggerSeconds,
        durationSeconds: Number.isFinite(Number(s.durationSeconds)) ? Number(s.durationSeconds) : prev.durationSeconds,
        intervalSeconds: Number.isFinite(Number(s.intervalSeconds)) ? Number(s.intervalSeconds) : prev.intervalSeconds,
      }));
      setPreviewKey((k) => k + 1);
      flashNotice('ok', 'AI generated your video footer ad style, button motion, copy & timing.');
    } catch (err: any) {
      flashNotice('err', err?.message || 'AI video ad generator failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const toggleCategory = (cat: VideoAdCategory) => {
    setForm((prev) => {
      const has = prev.categories.includes(cat);
      const next = has ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat];
      return { ...prev, categories: next };
    });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadPct(1);
    setNotice(null);
    try {
      const res = await uploadVideoAdImage(file, (pct) => setUploadPct(pct));
      setForm((prev) => ({ ...prev, imageUrl: res.url, imageStoragePath: res.storagePath }));
      flashNotice('ok', 'Advertisement thumbnail uploaded.');
    } catch (err: any) {
      flashNotice('err', err?.message || 'Image upload failed.');
    } finally {
      setUploadPct(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);
    try {
      const saved = await saveVideoAd(form, isCreating);
      setAds((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      setEditorOpen(false);
      flashNotice('ok', `Video footer ad "${saved.title}" saved.`);
    } catch (err: any) {
      flashNotice('err', err?.message || 'Failed to save advertisement.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (ad: VideoAd) => {
    try {
      const next = !ad.isActive;
      await toggleVideoAdActive(ad.id, next);
      setAds((prev) => prev.map((x) => (x.id === ad.id ? { ...x, isActive: next } : x)));
      flashNotice('ok', `"${ad.title}" ${next ? 'activated for display' : 'paused'}.`);
    } catch (err: any) {
      flashNotice('err', err?.message || 'Failed to update status.');
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allSelected = ads.length > 0 && selectedIds.length === ads.length;

  const handleBulkSetActive = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setNotice(null);
    try {
      await bulkSetVideoAdsActive(selectedIds, isActive);
      const idSet = new Set(selectedIds);
      setAds((prev) => prev.map((a) => (idSet.has(a.id) ? { ...a, isActive } : a)));
      flashNotice('ok', `${selectedIds.length} video ad(s) ${isActive ? 'activated for display' : 'paused'}.`);
      setSelectedIds([]);
    } catch (err: any) {
      flashNotice('err', err?.message || 'Bulk status update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteVideoAd(deleteTarget.id, deleteTarget.imageStoragePath);
      setAds((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      flashNotice('ok', `Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err: any) {
      flashNotice('err', err?.message || 'Delete failed.');
    }
  };

  if (!firebaseUser) {
    return (
      <div className="p-8 rounded-3xl ag-glass-blue text-center space-y-3">
        <Megaphone className="w-8 h-8 text-cyan-400 mx-auto" />
        <h3 className="text-base font-black text-white">Administrator Sign-In Required</h3>
        <button
          onClick={() => openAuthModal('login')}
          className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="p-8 rounded-3xl bg-rose-950/30 border border-rose-500/35 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
        <p className="text-sm font-bold text-white">Admin Access Required</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#05102b] via-[#0b1c47] to-[#04242b] border border-cyan-400/35 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center">
              <Megaphone className="w-5 h-5 text-cyan-300" />
            </span>
            <h2 className="text-xl font-black text-white">Video Footer Ad Studio</h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/45 text-emerald-200">
              Docked Footer Only
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            Every ad docks neatly in a dedicated footer strip <strong>below</strong> the video frame so nothing ever covers what viewers are watching. Choose templates, display styles, transitions, timing & animated buttons.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreate('playbox_plus')}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 text-xs font-black flex items-center gap-2 shadow-lg shadow-cyan-950/50 cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Video Ad</span>
        </button>
      </div>

      {/* Notices */}
      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/45 text-rose-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total Ads', value: kpis.total, icon: Film, tone: 'text-sky-300' },
          { label: 'Active Now', value: kpis.activeNow, icon: Power, tone: 'text-emerald-300' },
          { label: 'Impressions', value: kpis.impressions.toLocaleString(), icon: Eye, tone: 'text-cyan-300' },
          { label: 'Button Clicks', value: kpis.clicks.toLocaleString(), icon: MousePointerClick, tone: 'text-amber-300' },
          { label: 'Avg. CTR', value: `${kpis.ctr}%`, icon: BarChart3, tone: 'text-violet-300' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="p-4 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">{stat.label}</span>
                <Icon className={`w-4 h-4 ${stat.tone}`} />
              </div>
              <p className="text-xl font-black text-white">{stat.value}</p>
            </div>
          );
        })}
      </div>

      {/* Quick Start Template Gallery (8 Templates) */}
      {!editorOpen && (
        <div className="space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <LayoutTemplate className="w-3.5 h-3.5 text-cyan-400" />
            Start from a Footer Ad Template ({VIDEO_AD_TEMPLATES.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {VIDEO_AD_TEMPLATES.map((tpl) => {
              const tTheme = HEADER_AD_THEMES[tpl.defaultTheme];
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openCreate(tpl.id)}
                  className={`p-3.5 rounded-2xl bg-gradient-to-br ${tTheme.gradient} border ${tTheme.border} hover:scale-[1.01] transition-all text-left cursor-pointer space-y-1.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded text-[9px] font-black border ${tTheme.badgeCls}`}>
                      {tpl.badge}
                    </span>
                    <span className="text-[10px] font-bold text-white/75">+ Use</span>
                  </div>
                  <p className="text-sm font-black text-white truncate">{tpl.name}</p>
                  <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">{tpl.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Full Video Ad Designer / Editor */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-slate-950/95 border border-cyan-500/35 p-5 sm:p-6 space-y-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-black text-white">
                {isCreating ? 'Create Video Footer Ad' : `Edit: ${form.title}`}
              </h3>
              <p className="text-xs text-slate-400">
                Preview below simulates the video player with the ad docked strictly in the footer — zero overlap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Docked Footer Preview */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-[#030712] border border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" /> Live Docked Footer Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" /> Replay Transition
              </button>
            </div>

            <div className="max-w-2xl mx-auto rounded-2xl overflow-hidden border border-cyan-500/25 bg-black shadow-2xl">
              {/* Compact mock 16:9 video frame showing ZERO overlap */}
              <div className="relative w-full h-36 sm:h-44 bg-gradient-to-br from-[#061229] via-[#0b1938] to-[#050814] flex items-center justify-center">
                <div className="text-center space-y-1 px-4">
                  <Film className="w-7 h-7 text-cyan-400/50 mx-auto" />
                  <p className="text-[11px] font-bold text-slate-300/80">Video Playback Frame (100% Clear & Uncovered)</p>
                  <p className="text-[10px] text-slate-500">
                    Starts at {form.triggerSeconds}s • Stays {form.durationSeconds}s • Gap {form.intervalSeconds ?? 8}s
                  </p>
                </div>
              </div>
              {/* Actual live footer ad component docked directly underneath */}
              <div key={previewKey}>
                <VideoAdOverlay category="trailer" isPlaying={true} previewAd={form} />
              </div>
            </div>
          </div>

          {/* AI Footer Ad Generator */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/60 via-slate-900 to-cyan-950/50 border border-indigo-400/35 space-y-2.5">
            <label className="text-xs font-black text-indigo-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-300" /> AI Video Footer Ad Generator
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiBrief}
                onChange={(e) => setAiBrief(e.target.value)}
                placeholder="e.g. Promote tonight's Premier League live match with a scrolling ticker & shaking green button"
                className="flex-1 h-10 px-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 text-xs text-white placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={handleAiGenerate}
                disabled={aiLoading || aiAvailable === false}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Generate with AI</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              {aiAvailable === false
                ? 'AI assistant is not configured on this server yet — all 8 templates and manual controls work normally.'
                : 'Generates headline, footer copy, display layout, template theme, transition, button motion effect, and timing automatically.'}
            </p>
          </div>

          {/* 8 Templates + 4 Footer Display Styles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Visual Template ({VIDEO_AD_TEMPLATES.length})
              </label>
              <div className="grid grid-cols-2 gap-2">
                {VIDEO_AD_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      form.templateId === tpl.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <p className="text-xs font-bold truncate">{tpl.name}</p>
                    <p className="text-[10px] opacity-75 truncate">{tpl.badge}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Footer Display Style
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {VIDEO_AD_DISPLAY_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setForm((p) => ({ ...p, displayStyle: st.id as VideoAdDisplayStyle }));
                      setPreviewKey((k) => k + 1);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      (form.displayStyle || 'slim_bar') === st.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <p className="text-xs font-bold">{st.label}</p>
                    <p className="text-[10px] opacity-80 leading-snug">{st.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Neon Theme, Transition & Button Motion Effect */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Neon Theme
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(HEADER_AD_THEMES) as HeaderAdAccentTheme[]).map((themeKey) => (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, accentTheme: themeKey }))}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-2 cursor-pointer ${
                      (form.accentTheme || 'cyan_blue') === themeKey
                        ? 'border-white bg-slate-800 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ background: HEADER_AD_THEMES[themeKey].swatch }}
                    />
                    <span className="truncate">{HEADER_AD_THEMES[themeKey].label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Transition Between Ads
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {AD_TRANSITION_OPTIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      setForm((p) => ({ ...p, transitionStyle: tr.id as HeaderAdTransitionStyle }));
                      setPreviewKey((k) => k + 1);
                    }}
                    className={`py-2 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      (form.transitionStyle || 'slide_up') === tr.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Button Motion Effect
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {AD_CTA_EFFECT_OPTIONS.map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    title={ef.desc}
                    onClick={() => setForm((p) => ({ ...p, ctaEffect: ef.id as HeaderAdCtaEffect }))}
                    className={`py-2 px-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                      (form.ctaEffect || 'pop') === ef.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ef.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Core Copy & CTA Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Ad Headline *</span>
              <input
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Upgrade to PLAYBOX PLUS"
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-slate-300">Button Label</span>
                <input
                  maxLength={32}
                  value={form.ctaLabel || ''}
                  onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  placeholder="Learn More"
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-slate-300">Button Color</span>
                <select
                  value={form.ctaStyle || 'cyan'}
                  onChange={(e) => setForm((p) => ({ ...p, ctaStyle: e.target.value as HeaderAdButtonStyle }))}
                  className="w-full h-10 px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="gold">Gold Glow</option>
                  <option value="cyan">Electric Cyan</option>
                  <option value="emerald">Neon Green</option>
                  <option value="ghost">Glass Outline</option>
                </select>
              </label>
            </div>
            <label className="space-y-1 block md:col-span-2">
              <span className="text-[11px] font-bold text-slate-300">Footer Message Text *</span>
              <textarea
                required
                maxLength={280}
                rows={2}
                value={form.text}
                onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
                placeholder="Compact promotional text shown cleanly underneath the video..."
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none resize-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Destination Link (optional)</span>
              <input
                value={form.destinationUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, destinationUrl: e.target.value }))}
                placeholder="https://example.com"
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-cyan-200 font-mono outline-none"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-300 block">Optional Thumbnail</span>
              <div className="flex gap-2">
                <input
                  value={form.imageUrl || ''}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="https://... or upload image"
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="h-10 px-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadPct !== null ? `${uploadPct}%` : 'Upload'}
                </button>
              </div>
            </div>
          </div>

          {/* Timing & Scheduling Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Start At (sec)</span>
              <input
                type="number"
                min={0}
                max={7200}
                value={form.triggerSeconds}
                onChange={(e) => setForm((p) => ({ ...p, triggerSeconds: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Show For (sec)</span>
              <input
                type="number"
                min={3}
                max={120}
                value={form.durationSeconds}
                onChange={(e) => setForm((p) => ({ ...p, durationSeconds: Number(e.target.value) || 10 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Gap / Wait (sec)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={form.intervalSeconds ?? 8}
                onChange={(e) => setForm((p) => ({ ...p, intervalSeconds: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Cooldown (min)</span>
              <input
                type="number"
                min={0}
                max={1440}
                value={form.cooldownMinutes}
                onChange={(e) => setForm((p) => ({ ...p, cooldownMinutes: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Priority (1-100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={form.priority ?? 60}
                onChange={(e) => setForm((p) => ({ ...p, priority: Number(e.target.value) || 50 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="accent-emerald-500"
              />
              <span className="text-xs font-bold text-white">Active</span>
            </label>
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Show Underneath These Videos *
            </label>
            <div className="flex flex-wrap gap-2">
              {VIDEO_AD_CATEGORY_OPTIONS.map((opt) => {
                const checked = form.categories.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleCategory(opt.id)}
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${
                      checked
                        ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-2 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isCreating ? 'Publish Video Ad' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Saved Video Ads List + Multi-Select Bulk Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Saved Video Ads ({ads.length})
          </h3>
          {ads.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setSelectedIds(allSelected ? [] : ads.map((a) => a.id))}
                  className="accent-cyan-400"
                />
                Select All
              </label>
              <button
                type="button"
                disabled={selectedIds.length === 0 || bulkBusy}
                onClick={() => handleBulkSetActive(true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-black disabled:opacity-40 cursor-pointer"
              >
                Activate Selected ({selectedIds.length})
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0 || bulkBusy}
                onClick={() => handleBulkSetActive(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Pause Selected
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="p-10 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> Loading video ads...
          </div>
        ) : ads.length === 0 ? (
          <div className="p-10 rounded-3xl bg-slate-900/50 border border-dashed border-slate-700 text-center space-y-2">
            <Megaphone className="w-7 h-7 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-white">No video footer ads yet</p>
            <p className="text-xs text-slate-400">
              Pick one of the 8 templates above or use AI to publish your first non-intrusive footer promotion.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {ads.map((ad) => {
              const checked = selectedIds.includes(ad.id);
              const impressions = ad.impressions || 0;
              const clicks = ad.clicks || 0;
              const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={ad.id}
                  className={`rounded-2xl p-4 bg-slate-900/90 border transition-all space-y-3 ${
                    checked
                      ? 'border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                      : ad.isActive
                      ? 'border-cyan-500/25 hover:border-cyan-400/50'
                      : 'border-slate-800 opacity-80'
                  }`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center gap-4">
                    <label className="flex items-center shrink-0 cursor-pointer self-start xl:self-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(ad.id)}
                        aria-label={`Select ${ad.title}`}
                        className="w-4 h-4 accent-cyan-400 cursor-pointer"
                      />
                    </label>

                    <div className="xl:w-[460px] shrink-0 rounded-xl overflow-hidden border border-white/10">
                      <VideoAdOverlay category="trailer" isPlaying={true} previewAd={ad} />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-white truncate">{ad.title}</h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            ad.isActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {ad.isActive ? 'Active' : 'Paused'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {VIDEO_AD_DISPLAY_STYLES.find((s) => s.id === ad.displayStyle)?.label || 'Slim Bar'} • {ad.transitionStyle || 'slide_up'} • btn: {ad.ctaEffect || 'pop'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10">
                          <Clock className="w-3 h-3 text-cyan-400" /> Start {ad.triggerSeconds}s
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                          Show {ad.durationSeconds}s
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                          Gap {ad.intervalSeconds ?? 8}s
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10">
                          Priority {ad.priority ?? 50}
                        </span>
                        {ad.destinationUrl && (
                          <a
                            href={ad.destinationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-cyan-300 hover:underline truncate max-w-[160px]"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            {ad.ctaLabel || 'Link'}
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                        <span className="text-cyan-300">{impressions.toLocaleString()} impressions</span>
                        <span className="text-amber-300">{clicks.toLocaleString()} clicks</span>
                        <span className="text-violet-300">{ctr}% CTR</span>
                        <div className="flex flex-wrap gap-1 ml-1">
                          {ad.categories.map((cat) => (
                            <span
                              key={cat}
                              className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-200 border border-blue-400/25 text-[9px] font-bold uppercase"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggle(ad)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                          ad.isActive
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {ad.isActive ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(ad)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ad)}
                        className="p-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/35 text-rose-300 cursor-pointer"
                        aria-label="Delete video ad"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-950 border border-rose-500/40 p-6 space-y-4">
            <h3 className="text-base font-black text-white">Delete Video Ad?</h3>
            <p className="text-xs text-slate-300">
              Remove <strong>{deleteTarget.title}</strong> permanently?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 text-xs font-black text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
