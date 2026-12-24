import React, { useState, useEffect, useRef } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  VideoAd,
  VideoAdCategory,
  VIDEO_AD_CATEGORY_OPTIONS,
  fetchAllVideoAdsAdmin,
  saveVideoAd,
  toggleVideoAdActive,
  deleteVideoAd,
  uploadVideoAdImage,
} from '../services/videoAdsService';

const EMPTY_AD: VideoAd = {
  id: '',
  title: '',
  text: '',
  imageUrl: '',
  imageStoragePath: '',
  destinationUrl: '',
  ctaLabel: 'Learn More',
  triggerSeconds: 10,
  durationSeconds: 8,
  cooldownMinutes: 15,
  categories: ['trailer', 'football', 'tv'],
  isActive: true,
};

export const AdminVideoAdsPanel: React.FC = () => {
  const { isAdmin, firebaseUser, openAuthModal } = useAuth();
  const [ads, setAds] = useState<VideoAd[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<VideoAd>(EMPTY_AD);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VideoAd | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadAds = async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    try {
      const list = await fetchAllVideoAdsAdmin();
      setAds(list);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load video ads.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const openCreate = () => {
    setIsCreating(true);
    setForm({ ...EMPTY_AD, id: `ad_${Date.now()}` });
    setEditorOpen(true);
  };

  const openEdit = (ad: VideoAd) => {
    setIsCreating(false);
    setForm({ ...ad, categories: Array.isArray(ad.categories) ? [...ad.categories] : ['trailer'] });
    setEditorOpen(true);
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
    setUploadPct(0);
    setNotice(null);
    try {
      const res = await uploadVideoAdImage(file, (pct) => setUploadPct(pct));
      setForm((prev) => ({ ...prev, imageUrl: res.url, imageStoragePath: res.storagePath }));
      setNotice({ type: 'ok', text: 'Advertisement image uploaded.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Image upload failed.' });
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
      setNotice({ type: 'ok', text: `Advertisement "${saved.title}" saved.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save advertisement.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (ad: VideoAd) => {
    try {
      const next = !ad.isActive;
      await toggleVideoAdActive(ad.id, next);
      setAds((prev) => prev.map((x) => (x.id === ad.id ? { ...x, isActive: next } : x)));
      setNotice({ type: 'ok', text: `"${ad.title}" ${next ? 'activated' : 'deactivated'}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update status.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteVideoAd(deleteTarget.id, deleteTarget.imageStoragePath);
      setAds((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setNotice({ type: 'ok', text: `Deleted "${deleteTarget.title}".` });
      setDeleteTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Delete failed.' });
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-cyan-400" />
            Video Advertising Manager
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Schedule compact footer overlay promotions across movie trailers, football highlights, live TV, and more.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110"
        >
          <Plus className="w-4 h-4" /> New Advertisement
        </button>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {isLoading ? (
          <div className="col-span-full p-10 flex justify-center">
            <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
          </div>
        ) : ads.length === 0 ? (
          <div className="col-span-full p-10 rounded-3xl bg-slate-900/50 border border-white/10 text-center space-y-2">
            <Megaphone className="w-7 h-7 text-slate-500 mx-auto" />
            <p className="text-sm font-bold text-white">No video advertisements yet</p>
            <p className="text-xs text-slate-400">
              Create your first scheduled overlay ad to display softly during playback.
            </p>
          </div>
        ) : (
          ads.map((ad) => (
            <div
              key={ad.id}
              className={`rounded-2xl p-4 border transition-all space-y-3 ${
                ad.isActive
                  ? 'bg-[#081226]/90 border-cyan-400/35'
                  : 'bg-slate-950/70 border-white/10 opacity-75'
              }`}
            >
              <div className="flex items-start gap-3">
                {ad.imageUrl ? (
                  <img
                    src={ad.imageUrl}
                    alt=""
                    className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0 bg-slate-900"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5 text-cyan-300" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-white truncate">{ad.title}</h3>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ad.isActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                          : 'bg-slate-800 text-slate-400 border border-white/10'
                      }`}
                    >
                      {ad.isActive ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 line-clamp-2">{ad.text}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                  <Clock className="w-3 h-3 text-cyan-400" /> Starts at {ad.triggerSeconds}s
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                  Shows {ad.durationSeconds}s
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                  Cooldown {ad.cooldownMinutes}m
                </span>
                {ad.destinationUrl && (
                  <a
                    href={ad.destinationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:underline truncate max-w-[180px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {ad.ctaLabel || 'Link'}
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                <div className="flex flex-wrap gap-1">
                  {ad.categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-200 border border-blue-400/25 text-[10px] font-bold uppercase"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggle(ad)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                    title={ad.isActive ? 'Deactivate' : 'Activate'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(ad)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ad)}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create / Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-[135] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#071022] border border-cyan-400/40 p-6 space-y-4 my-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-black text-white">
                {isCreating ? 'Create Video Advertisement' : 'Edit Video Advertisement'}
              </h3>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Campaign Title (Admin Label) *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. PLAYBOX Plus Launch Promo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Overlay Message Text *</label>
                <textarea
                  required
                  maxLength={280}
                  rows={2}
                  value={form.text}
                  onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
                  placeholder="Compact message shown in the video footer banner..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Destination Link (optional)</label>
                  <input
                    value={form.destinationUrl || ''}
                    onChange={(e) => setForm((p) => ({ ...p, destinationUrl: e.target.value }))}
                    placeholder="https://example.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-cyan-200 font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Button Label</label>
                  <input
                    maxLength={32}
                    value={form.ctaLabel || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                    placeholder="Learn More"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Optional Banner Thumbnail</label>
                <div className="flex gap-2">
                  <input
                    value={form.imageUrl || ''}
                    onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="https://... or upload an image"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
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
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadPct !== null ? `${uploadPct}%` : 'Upload'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Appear at (sec)</label>
                  <input
                    type="number"
                    min={0}
                    max={7200}
                    value={form.triggerSeconds}
                    onChange={(e) => setForm((p) => ({ ...p, triggerSeconds: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Duration (sec)</label>
                  <input
                    type="number"
                    min={3}
                    max={60}
                    value={form.durationSeconds}
                    onChange={(e) => setForm((p) => ({ ...p, durationSeconds: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Cooldown (min)</label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={form.cooldownMinutes}
                    onChange={(e) => setForm((p) => ({ ...p, cooldownMinutes: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Target Video Categories *</label>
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
                            : 'bg-slate-950 text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-slate-200 font-bold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="accent-cyan-400"
                />
                Active (display to viewers on schedule)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black cursor-pointer disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : 'Save Advertisement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-950 border border-rose-500/40 p-6 space-y-4">
            <h3 className="text-base font-black text-white">Delete Advertisement?</h3>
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
