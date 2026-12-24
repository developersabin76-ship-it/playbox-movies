import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Plus,
  Edit2,
  Trash2,
  Power,
  Upload,
  Film,
  Image as ImageIcon,
  Eye,
  Monitor,
  Maximize2,
  MousePointerClick,
  BarChart3,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Info,
  Save,
  X,
  Calendar,
} from 'lucide-react';
import { MovieItem, SeriesItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { AdminOwnerRecoveryCard } from './AdminOwnerRecoveryCard';
import { HeaderAdBanner } from './HeaderAdBanner';
import {
  HeaderAd,
  HeaderAdButton,
  HeaderAdActionType,
  HeaderAdButtonStyle,
  HeaderAdTemplateId,
  HeaderAdAccentTheme,
  HeaderAdTransitionStyle,
  HeaderAdCtaEffect,
  AD_TRANSITION_OPTIONS,
  AD_CTA_EFFECT_OPTIONS,
  HEADER_AD_TEMPLATES,
  HEADER_AD_THEMES,
  fetchAllHeaderAdsAdmin,
  saveHeaderAd,
  toggleHeaderAdActive,
  bulkSetHeaderAdsActive,
  deleteHeaderAd,
  uploadHeaderAdVideo,
  uploadHeaderAdImage,
  isHeaderAdEligibleNow,
  isSafeAdDestination,
} from '../services/headerAdsService';

interface AdminHeaderAdsPanelProps {
  movies?: MovieItem[];
  series?: SeriesItem[];
  portalToken?: string | null;
}

interface AiCapabilities {
  aiCopyAvailable: boolean;
  aiVideoGenAvailable: boolean;
  videoGenMessage: string;
}

function createEmptyForm(templateId: HeaderAdTemplateId = 'playbox_premium'): HeaderAd {
  const tpl = HEADER_AD_TEMPLATES.find((t) => t.id === templateId) || HEADER_AD_TEMPLATES[0];
  return {
    id: `had_${Date.now()}`,
    campaignName: `${tpl.name} Campaign`,
    advertiser: 'PLAYBOX',
    title: tpl.defaultTitle,
    promoMessage: tpl.defaultMessage,
    description: tpl.tagline,
    templateId: tpl.id,
    accentTheme: tpl.defaultTheme,
    transitionStyle: tpl.defaultTransition,
    ctaEffect: 'pulse_glow',
    videoUrl: '',
    videoStoragePath: '',
    posterUrl: '',
    posterStoragePath: '',
    logoUrl: '',
    logoStoragePath: '',
    durationSeconds: 12,
    priority: 60,
    rotationSeconds: 10,
    startDate: '',
    endDate: '',
    isActive: true,
    buttons: [{ ...tpl.defaultButton, id: `btn_${Date.now()}` }],
    impressions: 0,
    clicks: 0,
  };
}

export const AdminHeaderAdsPanel: React.FC<AdminHeaderAdsPanelProps> = ({
  movies = [],
  series = [],
  portalToken,
}) => {
  const { firebaseUser, isAdmin } = useAuth();
  const [ads, setAds] = useState<HeaderAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(true);
  const [form, setForm] = useState<HeaderAd>(() => createEmptyForm());
  const [previewMode, setPreviewMode] = useState<'desktop' | 'fullhd'>('desktop');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [posterUploadPct, setPosterUploadPct] = useState<number | null>(null);
  const [logoUploadPct, setLogoUploadPct] = useState<number | null>(null);

  // Honest AI capabilities & copy assistant
  const [aiCaps, setAiCaps] = useState<AiCapabilities | null>(null);
  const [aiBrief, setAiBrief] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const loadAds = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllHeaderAdsAdmin();
      setAds(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load header ad campaigns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadAds();
    } else {
      setLoading(false);
    }
    fetch('/api/ads/capabilities')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success) {
          setAiCaps({
            aiCopyAvailable: Boolean(data.aiCopyAvailable),
            aiVideoGenAvailable: Boolean(data.aiVideoGenAvailable),
            videoGenMessage: String(data.videoGenMessage || ''),
          });
        }
      })
      .catch(() => setAiCaps(null));
  }, [isAdmin]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const kpis = useMemo(() => {
    const activeNow = ads.filter((a) => isHeaderAdEligibleNow(a)).length;
    const impressions = ads.reduce((sum, a) => sum + (a.impressions || 0), 0);
    const clicks = ads.reduce((sum, a) => sum + (a.clicks || 0), 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
    return { total: ads.length, activeNow, impressions, clicks, ctr };
  }, [ads]);

  const openCreate = (templateId?: HeaderAdTemplateId) => {
    setIsCreating(true);
    setForm(createEmptyForm(templateId));
    setError(null);
    setIsEditorOpen(true);
  };

  const openEdit = (ad: HeaderAd) => {
    setIsCreating(false);
    setForm({
      ...ad,
      buttons: (ad.buttons || []).map((b) => ({ ...b })),
    });
    setError(null);
    setIsEditorOpen(true);
  };

  const applyTemplate = (tplId: HeaderAdTemplateId) => {
    const tpl = HEADER_AD_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setForm((prev) => ({
      ...prev,
      templateId: tpl.id,
      accentTheme: tpl.defaultTheme,
      transitionStyle: tpl.defaultTransition,
      title: tpl.defaultTitle,
      promoMessage: tpl.defaultMessage,
      description: tpl.tagline,
      buttons: prev.buttons.length > 0 ? prev.buttons : [{ ...tpl.defaultButton, id: `btn_${Date.now()}` }],
    }));
  };

  const handleAiAssist = async () => {
    if (!aiBrief.trim()) {
      setError('Describe the campaign first so the AI assistant can draft copy and styling.');
      return;
    }
    setAiLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/ads/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiBrief.trim(),
          advertiser: form.advertiser || 'PLAYBOX',
          goal: form.templateId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success || !data?.suggestion) {
        throw new Error(data?.error || 'Could not generate suggestions right now.');
      }
      const s = data.suggestion;
      setForm((prev) => ({
        ...prev,
        campaignName: s.campaignName || prev.campaignName,
        title: s.title || prev.title,
        promoMessage: s.promoMessage || prev.promoMessage,
        description: s.description || prev.description,
        templateId: s.templateId || prev.templateId,
        accentTheme: s.accentTheme || prev.accentTheme,
        transitionStyle: s.transitionStyle || prev.transitionStyle,
        ctaEffect: s.ctaEffect || prev.ctaEffect,
        buttons: Array.isArray(s.buttons) && s.buttons.length > 0 ? s.buttons : prev.buttons,
      }));
      flashNotice('AI creative copy, template & buttons applied to your live preview.');
    } catch (err: any) {
      setError(err?.message || 'AI creative assistant failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setVideoUploadPct(1);
    try {
      const { url, storagePath } = await uploadHeaderAdVideo(file, (pct) => setVideoUploadPct(pct));
      setForm((prev) => ({ ...prev, videoUrl: url, videoStoragePath: storagePath }));
      flashNotice('Full HD advertisement video uploaded.');
    } catch (err: any) {
      setError(err?.message || 'Video upload failed.');
    } finally {
      setVideoUploadPct(null);
    }
  };

  const handleImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'poster' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const setPct = kind === 'poster' ? setPosterUploadPct : setLogoUploadPct;
    setPct(1);
    try {
      const { url, storagePath } = await uploadHeaderAdImage(file, (pct) => setPct(pct));
      setForm((prev) =>
        kind === 'poster'
          ? { ...prev, posterUrl: url, posterStoragePath: storagePath }
          : { ...prev, logoUrl: url, logoStoragePath: storagePath }
      );
      flashNotice(`${kind === 'poster' ? 'Poster image' : 'Brand logo'} uploaded.`);
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setPct(null);
    }
  };

  const addButton = () => {
    if (form.buttons.length >= 3) return;
    setForm((prev) => ({
      ...prev,
      buttons: [
        ...prev.buttons,
        {
          id: `btn_${Date.now()}`,
          label: 'Learn More',
          actionType: 'route',
          style: prev.buttons.length === 0 ? 'gold' : 'cyan',
          destination: 'movies',
        },
      ],
    }));
  };

  const updateButton = (idx: number, patch: Partial<HeaderAdButton>) => {
    setForm((prev) => ({
      ...prev,
      buttons: prev.buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const removeButton = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      buttons: prev.buttons.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.campaignName.trim() || !form.title.trim()) {
      setError('Campaign name and headline title are required.');
      return;
    }
    if (form.videoUrl && !isSafeAdDestination(form.videoUrl)) {
      setError('Video URL must be a valid https:// or http:// link.');
      return;
    }
    if (form.posterUrl && !isSafeAdDestination(form.posterUrl)) {
      setError('Poster URL must be a valid https:// or http:// link.');
      return;
    }
    if (form.logoUrl && !isSafeAdDestination(form.logoUrl)) {
      setError('Logo URL must be a valid https:// or http:// link.');
      return;
    }
    for (const btn of form.buttons) {
      if (btn.actionType === 'url' && btn.destination && !isSafeAdDestination(btn.destination)) {
        setError(`Button "${btn.label}" needs a valid https:// destination URL.`);
        return;
      }
    }

    setSaving(true);
    try {
      await saveHeaderAd(form, isCreating);
      await loadAds();
      setIsEditorOpen(false);
      flashNotice(isCreating ? 'Campaign created and saved to Firestore.' : 'Campaign updated.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save campaign. Verify admin permissions and deployed rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ad: HeaderAd) => {
    setError(null);
    try {
      await toggleHeaderAdActive(ad.id, !ad.isActive);
      setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, isActive: !a.isActive } : a)));
      flashNotice(!ad.isActive ? `"${ad.campaignName}" is now live.` : `"${ad.campaignName}" paused.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update campaign status.');
    }
  };

  const handleDelete = async (ad: HeaderAd) => {
    setError(null);
    try {
      await deleteHeaderAd(ad);
      setAds((prev) => prev.filter((a) => a.id !== ad.id));
      setSelectedIds((prev) => prev.filter((id) => id !== ad.id));
      setConfirmDeleteId(null);
      flashNotice(`Deleted "${ad.campaignName}".`);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete campaign.');
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allSelected = ads.length > 0 && selectedIds.length === ads.length;

  const handleBulkSetActive = async (isActive: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError(null);
    try {
      await bulkSetHeaderAdsActive(selectedIds, isActive);
      const idSet = new Set(selectedIds);
      setAds((prev) => prev.map((a) => (idSet.has(a.id) ? { ...a, isActive } : a)));
      flashNotice(`${selectedIds.length} campaign(s) ${isActive ? 'activated for display' : 'paused'}.`);
      setSelectedIds([]);
    } catch (err: any) {
      setError(err?.message || 'Bulk status update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  if (!firebaseUser || !isAdmin) {
    return <AdminOwnerRecoveryCard portalToken={portalToken} contextLabel="Ad Studio" />;
  }

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#05102b] via-[#091c47] to-[#04242b] border border-cyan-400/35 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-cyan-300" />
            </span>
            <h2 className="text-xl font-black text-white">Header Advertisement Studio</h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 border border-emerald-400/45 text-emerald-200">
              Full HD 1920×1080
            </span>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            Design cinematic animated header video banners with glowing neon templates, MP4/WebM uploads,
            poster fallbacks, scheduling, rotation controls, and real clickable HTML overlay buttons.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreate('playbox_premium')}
          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 text-xs font-black flex items-center gap-2 shadow-lg shadow-cyan-950/50 cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Ad Campaign</span>
        </button>
      </div>

      {/* Honest AI Status Banner */}
      {aiCaps && (
        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2.5 text-slate-300">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">AI Copy & Theme Assistant:</strong>{' '}
              {aiCaps.aiCopyAvailable ? 'Connected' : 'Not configured on server'}.{' '}
              <strong className="text-white">AI MP4 Video Rendering:</strong> Not connected —{' '}
              {aiCaps.videoGenMessage}
            </span>
          </div>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-950/60 border border-rose-500/45 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/45 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total Campaigns', value: kpis.total, icon: Film, tone: 'text-sky-300' },
          { label: 'Active Now', value: kpis.activeNow, icon: Power, tone: 'text-emerald-300' },
          { label: 'Impressions', value: kpis.impressions.toLocaleString(), icon: Eye, tone: 'text-cyan-300' },
          { label: 'Button Clicks', value: kpis.clicks.toLocaleString(), icon: MousePointerClick, tone: 'text-amber-300' },
          { label: 'Avg. CTR', value: `${kpis.ctr}%`, icon: BarChart3, tone: 'text-violet-300' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="p-4 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">{stat.label}</span>
                <Icon className={`w-4 h-4 ${stat.tone}`} />
              </div>
              <p className="text-xl font-black text-white">{stat.value}</p>
            </div>
          );
        })}
      </div>

      {/* Quick Start Templates */}
      {!isEditorOpen && (
        <div className="space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Start from a Cinematic Template
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {HEADER_AD_TEMPLATES.map((tpl) => {
              const tTheme = HEADER_AD_THEMES[tpl.defaultTheme];
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => openCreate(tpl.id)}
                  className={`p-4 rounded-2xl bg-gradient-to-br ${tTheme.gradient} border ${tTheme.border} hover:scale-[1.01] transition-all text-left cursor-pointer space-y-1.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded text-[9px] font-black border ${tTheme.badgeCls}`}>
                      {tpl.badge}
                    </span>
                    <span className="text-[10px] font-bold text-white/70">+ Use Template</span>
                  </div>
                  <p className="text-sm font-black text-white">{tpl.name}</p>
                  <p className="text-[11px] text-slate-300 leading-snug">{tpl.tagline}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Campaign Designer / Editor */}
      {isEditorOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-slate-950/95 border border-cyan-500/35 p-5 sm:p-6 space-y-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-black text-white">
                {isCreating ? 'Create Header Ad Campaign' : `Edit: ${form.campaignName}`}
              </h3>
              <p className="text-xs text-slate-400">
                Preview adapts cleanly between the compact site header and 16:9 Full HD video framing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditorOpen(false)}
              className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* LIVE PREVIEW */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-[#030712] border border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" /> Live Animated Preview
              </span>
              <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    previewMode === 'desktop'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Header Banner
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('fullhd')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    previewMode === 'fullhd'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5" /> 16:9 Full HD
                </button>
              </div>
            </div>

            <div className={previewMode === 'desktop' ? 'max-w-[760px] mx-auto py-3' : 'max-w-3xl mx-auto py-2'}>
              <HeaderAdBanner previewAd={form} variant={previewMode} />
            </div>
          </div>

          {/* AI Creative Copy Assistant */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/60 via-slate-900 to-cyan-950/50 border border-indigo-400/35 space-y-2.5">
            <label className="text-xs font-black text-indigo-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-300" /> AI Creative & Copy Assistant
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiBrief}
                onChange={(e) => setAiBrief(e.target.value)}
                placeholder="e.g. Promote PLAYBOX PLUS at 1,400 RWF/month with live football highlights and ad-free trailers"
                className="flex-1 h-10 px-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 text-xs text-white placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={handleAiAssist}
                disabled={aiLoading || (aiCaps !== null && !aiCaps.aiCopyAvailable)}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Draft with AI</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Generates headline copy, promotional message, template preset, neon color theme, transition, and clickable button suggestions. Upload MP4/WebM media below for custom video footage.
            </p>
          </div>

          {/* Template, Theme & Transition */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Animation Template
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HEADER_AD_TEMPLATES.map((tpl) => (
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

            <div className="space-y-3">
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
                        form.accentTheme === themeKey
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
                      onClick={() => setForm((p) => ({ ...p, transitionStyle: tr.id as HeaderAdTransitionStyle }))}
                      className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        form.transitionStyle === tr.id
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
                      className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        (form.ctaEffect || 'pulse_glow') === ef.id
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
          </div>

          {/* Core Copy Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Campaign Name *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={form.campaignName}
                onChange={(e) => setForm((p) => ({ ...p, campaignName: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Advertiser / Sponsor</span>
              <input
                type="text"
                maxLength={100}
                value={form.advertiser || ''}
                onChange={(e) => setForm((p) => ({ ...p, advertiser: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Banner Headline *</span>
              <input
                type="text"
                required
                maxLength={100}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Compact Promo Message</span>
              <input
                type="text"
                maxLength={180}
                value={form.promoMessage || ''}
                onChange={(e) => setForm((p) => ({ ...p, promoMessage: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block md:col-span-2">
              <span className="text-[11px] font-bold text-slate-300">Full Description (shown in 16:9 framing)</span>
              <textarea
                rows={2}
                maxLength={300}
                value={form.description || ''}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 text-xs text-white outline-none resize-none"
              />
            </label>
          </div>

          {/* Media Uploads (Video MP4/WebM + Poster + Logo) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Full HD Video */}
            <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-cyan-400" /> Video (MP4 / WebM)
                </span>
                <span className="text-[10px] text-slate-400">Max 40 MB</span>
              </div>
              <input
                type="url"
                placeholder="https://... video.mp4"
                value={form.videoUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, videoUrl: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white outline-none"
              />
              <label className="h-9 px-3 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{videoUploadPct !== null ? `Uploading ${videoUploadPct}%` : 'Upload 1080p Video'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={handleVideoFile}
                  className="hidden"
                />
              </label>
            </div>

            {/* Fallback Poster Image */}
            <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" /> Poster / Fallback
                </span>
                <span className="text-[10px] text-slate-400">Max 5 MB</span>
              </div>
              <input
                type="url"
                placeholder="https://... poster.jpg"
                value={form.posterUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, posterUrl: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white outline-none"
              />
              <label className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{posterUploadPct !== null ? `Uploading ${posterUploadPct}%` : 'Upload Poster'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleImageFile(e, 'poster')}
                  className="hidden"
                />
              </label>
            </div>

            {/* Brand Logo */}
            <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" /> Brand Logo
                </span>
                <span className="text-[10px] text-slate-400">Max 5 MB</span>
              </div>
              <input
                type="url"
                placeholder="https://... logo.png"
                value={form.logoUrl || ''}
                onChange={(e) => setForm((p) => ({ ...p, logoUrl: e.target.value }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white outline-none"
              />
              <label className="h-9 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{logoUploadPct !== null ? `Uploading ${logoUploadPct}%` : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleImageFile(e, 'logo')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Interactive HTML CTA Button Builder */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                  <MousePointerClick className="w-4 h-4 text-amber-300" /> Interactive Overlay Buttons (HTML)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Real clickable buttons rendered above the video with click tracking (max 3).
                </p>
              </div>
              {form.buttons.length < 3 && (
                <button
                  type="button"
                  onClick={addButton}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Button
                </button>
              )}
            </div>

            {form.buttons.map((btn, idx) => (
              <div
                key={btn.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800 items-center"
              >
                <input
                  type="text"
                  maxLength={28}
                  value={btn.label}
                  onChange={(e) => updateButton(idx, { label: e.target.value })}
                  placeholder="Button Label"
                  className="md:col-span-3 h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                />
                <select
                  value={btn.style}
                  onChange={(e) => updateButton(idx, { style: e.target.value as HeaderAdButtonStyle })}
                  className="md:col-span-2 h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="gold">Gold Glow</option>
                  <option value="cyan">Electric Cyan</option>
                  <option value="emerald">Neon Green</option>
                  <option value="ghost">Glass Outline</option>
                </select>
                <select
                  value={btn.actionType}
                  onChange={(e) =>
                    updateButton(idx, {
                      actionType: e.target.value as HeaderAdActionType,
                      destination:
                        e.target.value === 'premium' ? 'membership' : '',
                    })
                  }
                  className="md:col-span-2 h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                >
                  <option value="premium">Membership</option>
                  <option value="movie">Open Movie</option>
                  <option value="series">Open Series</option>
                  <option value="route">App Section</option>
                  <option value="url">External URL</option>
                  <option value="info">Learn More</option>
                </select>

                <div className="md:col-span-4">
                  {btn.actionType === 'movie' ? (
                    <select
                      value={btn.destination || ''}
                      onChange={(e) => updateButton(idx, { destination: e.target.value })}
                      className="w-full h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                    >
                      <option value="">All Movies Page</option>
                      {movies.slice(0, 60).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  ) : btn.actionType === 'series' ? (
                    <select
                      value={btn.destination || ''}
                      onChange={(e) => updateButton(idx, { destination: e.target.value })}
                      className="w-full h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                    >
                      <option value="">All Series Page</option>
                      {series.slice(0, 60).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  ) : btn.actionType === 'route' || btn.actionType === 'info' ? (
                    <select
                      value={btn.destination || 'movies'}
                      onChange={(e) => updateButton(idx, { destination: e.target.value })}
                      className="w-full h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                    >
                      <option value="membership">Membership / Plus</option>
                      <option value="movies">Movies</option>
                      <option value="series">Series</option>
                      <option value="channels">Live TV</option>
                      <option value="radio">FM Radio</option>
                      <option value="matches">Live Football</option>
                      <option value="news">Football News</option>
                    </select>
                  ) : btn.actionType === 'premium' ? (
                    <input
                      type="text"
                      readOnly
                      value="PLAYBOX Membership Page"
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs text-slate-400"
                    />
                  ) : (
                    <input
                      type="url"
                      placeholder="https://example.com/offer"
                      value={btn.destination || ''}
                      onChange={(e) => updateButton(idx, { destination: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => removeButton(idx)}
                  className="md:col-span-1 h-9 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 flex items-center justify-center cursor-pointer"
                  aria-label="Remove button"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Schedule, Priority & Rotation */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Start Date
              </span>
              <input
                type="date"
                value={form.startDate || ''}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> End Date
              </span>
              <input
                type="date"
                value={form.endDate || ''}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full h-9 px-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Priority (1-100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: Number(e.target.value) || 50 }))}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Show For (sec)</span>
              <input
                type="number"
                min={4}
                max={120}
                value={form.rotationSeconds}
                onChange={(e) =>
                  setForm((p) => ({ ...p, rotationSeconds: Number(e.target.value) || 10 }))
                }
                className="w-full h-9 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-300">Duration (sec)</span>
              <input
                type="number"
                min={3}
                max={120}
                value={form.durationSeconds}
                onChange={(e) =>
                  setForm((p) => ({ ...p, durationSeconds: Number(e.target.value) || 12 }))
                }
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

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setIsEditorOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center gap-2 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isCreating ? 'Publish Campaign' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Campaign List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Saved Campaigns ({ads.length})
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

        {loading ? (
          <div className="p-8 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> Loading campaigns...
          </div>
        ) : ads.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-900/60 border border-dashed border-slate-700 text-center space-y-2">
            <p className="text-sm font-bold text-white">No custom header ads saved yet</p>
            <p className="text-xs text-slate-400">
              The default animated PLAYBOX PLUS promotion is displayed until you publish your first campaign.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {ads.map((ad) => {
              const live = isHeaderAdEligibleNow(ad);
              const checked = selectedIds.includes(ad.id);
              const ctr =
                ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(1) : '0.0';
              return (
                <div
                  key={ad.id}
                  className={`p-4 rounded-2xl bg-slate-900/90 border transition-all space-y-3 ${
                    checked ? 'border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.18)]' : 'border-slate-800 hover:border-cyan-500/35'
                  }`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center gap-4">
                    <label className="flex items-center shrink-0 cursor-pointer self-start xl:self-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(ad.id)}
                        aria-label={`Select ${ad.campaignName}`}
                        className="w-4 h-4 accent-cyan-400 cursor-pointer"
                      />
                    </label>
                    <div className="xl:w-[430px] shrink-0">
                      <HeaderAdBanner previewAd={ad} variant="desktop" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-white truncate">{ad.campaignName}</h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            live
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : ad.isActive
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {live ? 'Live' : ad.isActive ? 'Scheduled' : 'Paused'}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Priority {ad.priority} • Rotate {ad.rotationSeconds}s
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {ad.advertiser || 'PLAYBOX'} •{' '}
                        {ad.videoUrl ? 'Full HD Video' : ad.posterUrl ? 'Poster Motion' : 'Template Motion'}
                        {ad.startDate || ad.endDate
                          ? ` • ${ad.startDate || 'Now'} → ${ad.endDate || 'Open'}`
                          : ''}
                      </p>
                      <div className="flex items-center gap-4 text-[11px] font-semibold pt-1">
                        <span className="text-cyan-300">
                          {ad.impressions.toLocaleString()} impressions
                        </span>
                        <span className="text-amber-300">{ad.clicks.toLocaleString()} clicks</span>
                        <span className="text-violet-300">{ctr}% CTR</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(ad)}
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
                      {confirmDeleteId === ad.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(ad)}
                          className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-black text-white cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ad.id)}
                          className="p-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/35 text-rose-300 cursor-pointer"
                          aria-label="Delete campaign"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
