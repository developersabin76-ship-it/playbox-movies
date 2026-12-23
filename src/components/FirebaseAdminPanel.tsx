import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Shield,
  Database,
  Plus,
  Trash2,
  Edit2,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Upload,
  X,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ManagedCollectionName,
  fetchCollectionPage,
  fetchCollectionCount,
  saveManagedDocument,
  deleteManagedDocument,
  uploadContentImage,
  grantAdminByUid,
  revokeAdminByUid,
} from '../services/firebaseCatalogService';

const COLLECTIONS: Array<{ id: ManagedCollectionName; label: string }> = [
  { id: 'Movies', label: 'Movies' },
  { id: 'Series', label: 'Series' },
  { id: 'Seasons', label: 'Seasons' },
  { id: 'Episodes', label: 'Episodes' },
  { id: 'TVChannels', label: 'TV Channels' },
  { id: 'RadioStations', label: 'Radio Stations' },
  { id: 'Categories', label: 'Categories' },
  { id: 'FootballMatches', label: 'Football Matches' },
  { id: 'FootballLeagues', label: 'Football Leagues' },
  { id: 'FootballTeams', label: 'Football Teams' },
  { id: 'FootballVideos', label: 'Football Videos' },
  { id: 'FootballNews', label: 'Football News' },
  { id: 'Notifications', label: 'Announcements' },
  { id: 'AppSettings', label: 'App Settings' },
  { id: 'Users', label: 'Users' },
  { id: 'UserFeedback', label: 'Feedback' },
  { id: 'ContentReports', label: 'Reports' },
  { id: 'AdminUsers', label: 'Admins' },
];

export const FirebaseAdminPanel: React.FC = () => {
  const { firebaseUser, isAdmin, openAuthModal } = useAuth();
  const [selectedCol, setSelectedCol] = useState<ManagedCollectionName>('Movies');
  const [items, setItems] = useState<any[]>([]);
  const [lastDoc, setLastDoc] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal state for Add / Edit
  const [editorOpen, setEditorOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editId, setEditId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState('PUBLISHED');
  const [formFeatured, setFormFeatured] = useState(false);
  const [formTrending, setFormTrending] = useState(false);
  const [formNew, setFormNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Admin grant form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    const keys: ManagedCollectionName[] = [
      'Users',
      'Movies',
      'Series',
      'TVChannels',
      'RadioStations',
      'UserFeedback',
      'ContentReports',
    ];
    const counts = await Promise.all(keys.map((k) => fetchCollectionCount(k)));
    const next: Record<string, number> = {};
    keys.forEach((k, i) => (next[k] = counts[i]));
    setStats(next);
  }, [isAdmin]);

  const refreshSingleStat = useCallback(async (col: ManagedCollectionName) => {
    if (!isAdmin) return;
    const count = await fetchCollectionCount(col);
    setStats((prev) => ({ ...prev, [col]: count }));
  }, [isAdmin]);

  const loadPage = useCallback(
    async (reset = true) => {
      if (!isAdmin) return;
      setIsLoading(true);
      setNotice(null);
      try {
        const res = await fetchCollectionPage(selectedCol, 25, reset ? undefined : lastDoc);
        setItems((prev) => (reset ? res.items : [...prev, ...res.items]));
        setLastDoc(res.lastDoc);
        setHasMore(res.hasMore);
      } catch (err: any) {
        setNotice({ type: 'err', text: err?.message || `Unable to load ${selectedCol}` });
      } finally {
        setIsLoading(false);
      }
    },
    [isAdmin, selectedCol, lastDoc]
  );

  // Load KPI counts once when verified admin access becomes active (not on every tab switch)
  useEffect(() => {
    if (isAdmin) {
      loadStats();
    }
  }, [isAdmin, loadStats]);

  // Reload paginated table rows when switching collections
  useEffect(() => {
    if (isAdmin) {
      loadPage(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, selectedCol]);

  if (!firebaseUser) {
    return (
      <div className="p-8 rounded-3xl ag-glass-blue text-center space-y-4">
        <Shield className="w-10 h-10 text-violet-400 mx-auto" />
        <h2 className="text-lg font-black text-white">Verified Firebase Admin Sign-In Required</h2>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          Sign in with your authorized verified administrator account to manage Firestore collections.
        </p>
        <button
          onClick={() => openAuthModal('login')}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-bold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="p-8 rounded-3xl ag-glass-purple text-center space-y-3 border border-rose-500/35">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
        <h2 className="text-lg font-black text-white">Administrator Access Restricted</h2>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          Your account ({firebaseUser.email}) does not currently have verified administrator privileges in Firestore Security Rules. Public accounts cannot self-assign admin permissions.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setIsCreating(true);
    setEditId(`${selectedCol.toLowerCase()}_${Date.now()}`);
    setFormTitle('');
    setFormUrl('');
    setFormImage('');
    setFormCategory('');
    setFormDescription('');
    setFormStatus(selectedCol === 'UserFeedback' || selectedCol === 'ContentReports' ? 'OPEN' : 'PUBLISHED');
    setFormFeatured(false);
    setFormTrending(false);
    setFormNew(true);
    setEditorOpen(true);
  };

  const openEdit = (item: any) => {
    setIsCreating(false);
    setEditId(item.id || item.uid || '');
    setFormTitle(item.title || item.name || item.subject || item.siteName || '');
    setFormUrl(item.videoUrl || item.streamUrl || item.url || '');
    setFormImage(item.posterUrl || item.logo || item.thumbnail || '');
    setFormCategory(item.type_category || item.category || item.competition || '');
    setFormDescription(item.description || item.message || item.summary || item.reason || item.announcement || '');
    setFormStatus(item.status || 'PUBLISHED');
    setFormFeatured(Boolean(item.isFeatured));
    setFormTrending(Boolean(item.isTrending));
    setFormNew(Boolean(item.isNew));
    setEditorOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSaving(true);
    setNotice(null);
    try {
      const folder =
        selectedCol === 'TVChannels'
          ? 'channels'
          : selectedCol === 'RadioStations'
          ? 'radio'
          : selectedCol === 'Series' || selectedCol === 'Seasons' || selectedCol === 'Episodes'
          ? 'series'
          : selectedCol.startsWith('Football')
          ? 'football'
          : 'movies';
      const uploaded = await uploadContentImage(folder, file);
      setFormImage(uploaded.url);
      setNotice({ type: 'ok', text: 'Image uploaded to Firebase Storage!' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Storage upload failed.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);
    try {
      let payload: Record<string, any> = {};
      if (selectedCol === 'Movies') {
        payload = {
          id: editId,
          title: formTitle,
          videoUrl: formUrl || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          posterUrl: formImage,
          type_category: formCategory || 'Action',
          description: formDescription,
          status: formStatus,
          isFeatured: formFeatured,
          isTrending: formTrending,
          isNew: formNew,
          isEnabled: formStatus === 'PUBLISHED',
        };
      } else if (selectedCol === 'Series') {
        payload = {
          id: editId,
          title: formTitle,
          posterUrl: formImage,
          description: formDescription,
          status: formStatus,
          isFeatured: formFeatured,
          isTrending: formTrending,
          isNew: formNew,
        };
      } else if (selectedCol === 'TVChannels') {
        payload = {
          id: editId,
          name: formTitle,
          streamUrl: formUrl,
          logo: formImage,
          category: formCategory || 'Rwandan TV',
          description: formDescription,
          status: formStatus,
          isFeatured: formFeatured,
          isLive: true,
        };
      } else if (selectedCol === 'RadioStations') {
        payload = {
          id: editId,
          name: formTitle,
          streamUrl: formUrl,
          logo: formImage,
          category: formCategory || 'News & Talk',
          status: formStatus === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
          isFeatured: formFeatured,
        };
      } else if (selectedCol === 'Categories') {
        payload = {
          id: editId,
          name: formTitle,
          slug: formTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          scope: formCategory || 'all',
          isActive: true,
        };
      } else if (selectedCol === 'Notifications') {
        payload = {
          id: editId,
          title: formTitle,
          message: formDescription,
          type: 'announcement',
          isRead: false,
        };
      } else if (selectedCol === 'AppSettings') {
        payload = {
          id: editId,
          siteName: formTitle,
          announcement: formDescription,
        };
      } else {
        payload = {
          id: editId,
          title: formTitle,
          name: formTitle,
          url: formUrl,
          thumbnail: formImage,
          competition: formCategory,
          summary: formDescription,
          status: formStatus,
          isFeatured: formFeatured,
        };
      }

      await saveManagedDocument(selectedCol, editId, payload, isCreating);
      setEditorOpen(false);
      setNotice({ type: 'ok', text: `Saved document to ${selectedCol}.` });
      loadPage(true);
      refreshSingleStat(selectedCol);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Save failed.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteManagedDocument(selectedCol, id);
      setItems((prev) => prev.filter((x) => (x.id || x.uid) !== id));
      setNotice({ type: 'ok', text: `Deleted ${id} from ${selectedCol}.` });
      refreshSingleStat(selectedCol);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Delete failed.' });
    }
  };

  const filteredItems = items.filter((it) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return JSON.stringify(it).toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { k: 'Users', label: 'Users' },
          { k: 'Movies', label: 'Movies' },
          { k: 'Series', label: 'Series' },
          { k: 'TVChannels', label: 'TV' },
          { k: 'RadioStations', label: 'Radios' },
          { k: 'UserFeedback', label: 'Feedback' },
          { k: 'ContentReports', label: 'Reports' },
        ].map((s) => (
          <div key={s.k} className="p-3.5 rounded-2xl ag-glass-blue border border-blue-500/25">
            <p className="text-[10px] font-bold uppercase text-slate-400">{s.label}</p>
            <p className="text-xl font-black text-white tabular-nums mt-0.5">{stats[s.k] ?? 0}</p>
          </div>
        ))}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/45 text-rose-200'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Collection Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {COLLECTIONS.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              setSelectedCol(c.id);
              setSearchQuery('');
            }}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
              selectedCol === c.id
                ? 'bg-blue-600 text-white border-sky-400'
                : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* AdminUsers Grant Form */}
      {selectedCol === 'AdminUsers' && (
        <div className="p-4 rounded-2xl ag-glass-purple flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={newAdminUid}
            onChange={(e) => setNewAdminUid(e.target.value)}
            placeholder="Firebase Auth UID"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
          />
          <input
            type="email"
            value={newAdminEmail}
            onChange={(e) => setNewAdminEmail(e.target.value)}
            placeholder="Admin email"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
          />
          <button
            onClick={async () => {
              if (!newAdminUid.trim()) return;
              await grantAdminByUid(newAdminUid, newAdminEmail);
              setNewAdminUid('');
              setNewAdminEmail('');
              setNotice({ type: 'ok', text: 'Admin UID granted.' });
              loadPage(true);
            }}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
          >
            Grant Admin
          </button>
        </div>
      )}

      {/* Search & Add Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${selectedCol}...`}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none focus:border-sky-400"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadPage(true)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          {selectedCol !== 'Users' && selectedCol !== 'AdminUsers' && selectedCol !== 'UserFeedback' && selectedCol !== 'ContentReports' && (
            <button
              onClick={openCreate}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add {selectedCol}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-3xl ag-glass-blue border border-white/10 overflow-hidden">
        {isLoading && items.length === 0 ? (
          <div className="p-10 flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <Database className="w-7 h-7 text-slate-500" />
            <span>No documents found in {selectedCol} yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Title / Name</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredItems.map((it) => {
                  const rowId = it.id || it.uid;
                  return (
                    <tr key={rowId} className="hover:bg-white/5">
                      <td className="px-4 py-3 font-mono text-slate-400 truncate max-w-[140px]">
                        {rowId}
                      </td>
                      <td className="px-4 py-3 font-bold text-white truncate max-w-[260px]">
                        {it.title || it.name || it.displayName || it.subject || it.email || rowId}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-sky-200">
                          {it.status || it.accountStatus || (it.isFeatured ? 'FEATURED' : 'ACTIVE')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {selectedCol !== 'Users' && selectedCol !== 'AdminUsers' && (
                          <button
                            onClick={() => openEdit(it)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() =>
                            selectedCol === 'AdminUsers'
                              ? revokeAdminByUid(rowId).then(() => loadPage(true))
                              : handleDelete(rowId)
                          }
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {hasMore && (
          <div className="p-3 border-t border-white/5 text-center">
            <button
              onClick={() => loadPage(false)}
              className="px-4 py-1.5 rounded-xl bg-white/10 text-xs font-bold text-sky-300 cursor-pointer"
            >
              Load More
            </button>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDoc}
            className="w-full max-w-lg rounded-3xl ag-glass-blue border border-blue-500/45 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">Manage {selectedCol}</h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Title / Name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
            />
            <input
              type="text"
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              placeholder="Stream / Video / Article URL"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={formImage}
                onChange={(e) => setFormImage(e.target.value)}
                placeholder="Poster / Logo URL (or upload)"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
              />
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleUploadImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Upload
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder="Category / Genre / League"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
              />
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
              >
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="UNPUBLISHED">UNPUBLISHED</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Description / Announcement / Message"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none resize-none"
            />
            <div className="flex flex-wrap gap-4 text-xs text-slate-200">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formFeatured}
                  onChange={(e) => setFormFeatured(e.target.checked)}
                />
                Featured
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formTrending}
                  onChange={(e) => setFormTrending(e.target.checked)}
                />
                Trending
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formNew}
                  onChange={(e) => setFormNew(e.target.checked)}
                />
                New
              </label>
            </div>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 text-xs font-black cursor-pointer"
            >
              {isSaving ? 'Saving...' : 'Save to Firestore'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
