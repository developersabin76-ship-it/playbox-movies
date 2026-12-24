import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
  Eye,
  Globe,
  EyeOff,
  Clock,
  DownloadCloud,
  Radio,
  Crown,
  ShieldOff,
  UserCheck,
  Ban,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ManagedCollectionName,
  fetchCollectionPage,
  fetchCollectionCount,
  saveManagedDocument,
  updateManagedDocumentFields,
  deleteManagedDocument,
  uploadContentImage,
  deleteStorageFile,
  getStorageFolderForCollection,
  grantAdminByUid,
  revokeAdminByUid,
} from '../services/firebaseCatalogService';
import {
  LiveApiCatalogItem,
  TmdbFeedCategory,
  isApiBackedCollection,
  getApiSourceLabel,
  fetchLiveApiItemsForCollection,
} from '../services/apiCatalogBridge';
import { findMovieByTmdbId } from '../services/firestoreMovieService';
import { fetchAdminRoleMap, updateUserMembershipAdmin } from '../services/analyticsService';

const PRIMARY_ADMIN_EMAIL = 'developersabin76@gmail.com';

const COLLECTIONS: Array<{ id: ManagedCollectionName; label: string }> = [
  { id: 'movies', label: 'Movies' },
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
  { id: 'Announcements', label: 'Announcements' },
  { id: 'Notifications', label: 'Notifications' },
  { id: 'AppSettings', label: 'App Settings' },
  { id: 'Users', label: 'Users' },
  { id: 'UserFeedback', label: 'Feedback' },
  { id: 'ContentReports', label: 'Reports' },
  { id: 'AdminUsers', label: 'Admins' },
];

const KPI_COLLECTIONS: Array<{ k: ManagedCollectionName; label: string }> = [
  { k: 'Users', label: 'Users' },
  { k: 'movies', label: 'Movies' },
  { k: 'Series', label: 'Series' },
  { k: 'TVChannels', label: 'TV' },
  { k: 'RadioStations', label: 'Radios' },
  { k: 'Announcements', label: 'Announcements' },
  { k: 'UserFeedback', label: 'Feedback' },
  { k: 'ContentReports', label: 'Reports' },
];

const isSafePreviewUrl = (url?: string): boolean =>
  Boolean(url && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/')));

export const FirebaseAdminPanel: React.FC = () => {
  const { firebaseUser, isAdmin, openAuthModal } = useAuth();
  const [selectedCol, setSelectedCol] = useState<ManagedCollectionName>('movies');
  const [items, setItems] = useState<any[]>([]);
  const [lastDoc, setLastDoc] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'tmdb' | 'manual'>('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal state for Add / Edit
  const [editorOpen, setEditorOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [editId, setEditId] = useState('');
  const [originalDoc, setOriginalDoc] = useState<Record<string, any> | null>(null);
  const [formState, setFormState] = useState<Record<string, any>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ field: string; pct: number } | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const backdropInputRef = useRef<HTMLInputElement | null>(null);

  // Preview & Delete confirmation modals
  const [previewItem, setPreviewItem] = useState<Record<string, any> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string; paths: string[] } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Unified Live API + Firestore state (defaults to 'ALL' on API-backed collections)
  const [cmsSourceMode, setCmsSourceMode] = useState<'ALL' | 'SAVED' | 'LIVE'>('ALL');
  const [tmdbCategory, setTmdbCategory] = useState<TmdbFeedCategory>('popular');
  const [apiSearchSubmitted, setApiSearchSubmitted] = useState('');
  const [liveItems, setLiveItems] = useState<LiveApiCatalogItem[]>([]);
  const [livePage, setLivePage] = useState(1);
  const [liveTotalPages, setLiveTotalPages] = useState(1);
  const [liveTotalResults, setLiveTotalResults] = useState(0);
  const [isLoadingLive, setIsLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [isBulkImporting, setIsBulkImporting] = useState(false);
  const [importingFromApiLabel, setImportingFromApiLabel] = useState<string | null>(null);

  // Admin grant form & inline user access state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'editor' | 'moderator'>('admin');
  const [adminRolesMap, setAdminRolesMap] = useState<Record<string, 'admin' | 'editor' | 'moderator'>>({});
  const [grantBusyUid, setGrantBusyUid] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    const keys = KPI_COLLECTIONS.map((s) => s.k);
    const [counts, roleMap] = await Promise.all([
      Promise.all(keys.map((k) => fetchCollectionCount(k))),
      fetchAdminRoleMap(),
    ]);
    const next: Record<string, number> = {};
    keys.forEach((k, i) => {
      next[k] = counts[i];
    });
    setStats(next);
    setAdminRolesMap(roleMap);
    setLastSyncedAt(new Date().toLocaleTimeString());
  }, [isAdmin]);

  const refreshSingleStat = useCallback(
    async (col: ManagedCollectionName) => {
      if (!isAdmin) return;
      const count = await fetchCollectionCount(col);
      setStats((prev) => ({ ...prev, [col]: count }));
      setLastSyncedAt(new Date().toLocaleTimeString());
    },
    [isAdmin]
  );

  const loadPage = useCallback(
    async (reset = true) => {
      if (!isAdmin) return;
      setIsLoading(true);
      setNotice(null);
      try {
        const pageLimit = selectedCol === 'Users' ? 100 : 30;
        const res = await fetchCollectionPage(selectedCol, pageLimit, reset ? undefined : lastDoc);
        const fetchedItems =
          selectedCol === 'Users'
            ? [...res.items].sort((a, b) =>
                String(b.registrationDate || b.createdAt || '').localeCompare(
                  String(a.registrationDate || a.createdAt || '')
                )
              )
            : res.items;
        setItems((prev) => (reset ? fetchedItems : [...prev, ...fetchedItems]));
        setLastDoc(res.lastDoc);
        setHasMore(res.hasMore);
        setLastSyncedAt(new Date().toLocaleTimeString());
        if (selectedCol === 'Users' || selectedCol === 'AdminUsers') {
          const roleMap = await fetchAdminRoleMap();
          setAdminRolesMap(roleMap);
        }
      } catch (err: any) {
        setNotice({ type: 'err', text: err?.message || `Unable to load ${selectedCol}` });
      } finally {
        setIsLoading(false);
      }
    },
    [isAdmin, selectedCol, lastDoc]
  );

  const loadLiveApi = useCallback(
    async (
      col: ManagedCollectionName,
      targetPage: number,
      append: boolean,
      category: TmdbFeedCategory,
      queryText: string
    ) => {
      if (!isApiBackedCollection(col)) {
        setLiveItems([]);
        setLivePage(1);
        setLiveTotalPages(1);
        setLiveTotalResults(0);
        setLiveError(null);
        return;
      }
      setIsLoadingLive(true);
      setLiveError(null);
      const res = await fetchLiveApiItemsForCollection(col, {
        page: targetPage,
        tmdbCategory: category,
        searchQuery: queryText,
      });
      if (res.error) {
        setLiveError(res.error);
      }
      setLiveItems((prev) => {
        if (!append) return res.items;
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.items.filter((x) => !seen.has(x.id))];
      });
      setLivePage(res.page);
      setLiveTotalPages(res.totalPages);
      setLiveTotalResults(res.totalResults);
      setIsLoadingLive(false);
    },
    []
  );

  useEffect(() => {
    if (isAdmin) {
      loadStats();
    }
  }, [isAdmin, loadStats]);

  useEffect(() => {
    if (isAdmin) {
      loadPage(true);
      if (isApiBackedCollection(selectedCol)) {
        loadLiveApi(selectedCol, 1, false, tmdbCategory, apiSearchSubmitted);
      } else {
        setLiveItems([]);
        setLiveError(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, selectedCol, tmdbCategory, apiSearchSubmitted]);

  const setField = (key: string, value: any) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = () => {
    setIsCreating(true);
    setImportingFromApiLabel(null);
    setOriginalDoc(null);
    const idPrefix = selectedCol === 'movies' ? 'mov' : selectedCol.toLowerCase().slice(0, 6);
    const newId = `${idPrefix}_${Date.now()}`;
    setEditId(newId);

    if (selectedCol === 'movies') {
      setFormState({
        title: '',
        videoUrl: '',
        trailerUrl: '',
        posterUrl: '',
        backdropUrl: '',
        posterStoragePath: '',
        backdropStoragePath: '',
        umusobanuzi: 'Agasobanuye',
        quality: '1080p FHD',
        type: 'movie',
        type_category: 'Action',
        genresText: 'Action',
        language: 'Kinyarwanda',
        year: new Date().getFullYear(),
        rating: 8.5,
        duration: '01:45:00',
        access: 'FREE',
        status: 'PUBLISHED',
        source: 'manual',
        tmdbId: '',
        description: '',
        isEnabled: true,
        isLive: false,
        isVerified: true,
        isFeatured: false,
        isTrending: false,
        isNew: true,
      });
    } else if (selectedCol === 'Series') {
      setFormState({
        title: '',
        posterUrl: '',
        backdropUrl: '',
        posterStoragePath: '',
        backdropStoragePath: '',
        genresText: 'Drama',
        language: 'Kinyarwanda',
        year: new Date().getFullYear(),
        rating: 8.5,
        access: 'FREE',
        status: 'PUBLISHED',
        description: '',
        isFeatured: false,
        isTrending: false,
        isNew: true,
      });
    } else if (selectedCol === 'Seasons') {
      setFormState({
        seriesId: '',
        seasonNumber: 1,
        title: 'Season 1',
        posterUrl: '',
        status: 'PUBLISHED',
      });
    } else if (selectedCol === 'Episodes') {
      setFormState({
        seriesId: '',
        seasonId: '',
        seasonNumber: 1,
        episodeNumber: 1,
        title: '',
        videoUrl: '',
        thumbnailUrl: '',
        thumbnailStoragePath: '',
        duration: '45m',
        access: 'FREE',
        status: 'PUBLISHED',
        description: '',
      });
    } else if (selectedCol === 'TVChannels') {
      setFormState({
        name: '',
        streamUrl: '',
        logo: '',
        logoStoragePath: '',
        country: 'Rwanda',
        countryCode: 'RW',
        category: 'Rwandan TV',
        streamType: 'hls',
        description: '',
        status: 'PUBLISHED',
        isLive: true,
        isFeatured: false,
        isVerified: true,
        isEnabled: true,
      });
    } else if (selectedCol === 'RadioStations') {
      setFormState({
        name: '',
        streamUrl: '',
        logo: '',
        logoStoragePath: '',
        country: 'Rwanda',
        frequency: '',
        category: 'News & Talk',
        description: '',
        status: 'PUBLISHED',
        isFeatured: false,
      });
    } else if (selectedCol === 'Categories') {
      setFormState({
        name: '',
        slug: '',
        scope: 'movies',
        icon: '',
        isActive: true,
      });
    } else if (selectedCol === 'Announcements') {
      setFormState({
        title: '',
        message: '',
        type: 'info',
        priority: 'normal',
        actionUrl: '',
        imageUrl: '',
        storagePath: '',
        expiresAt: '',
        status: 'PUBLISHED',
        isFeatured: false,
      });
    } else if (selectedCol === 'Notifications') {
      setFormState({
        title: '',
        message: '',
        type: 'announcement',
        uid: '',
        isRead: false,
      });
    } else if (selectedCol === 'AppSettings') {
      setFormState({
        siteName: 'PLAYBOX',
        siteTagline: 'Watch · Listen · Enjoy',
        announcement: '',
        featuredBannerId: '',
      });
    } else {
      setFormState({
        title: '',
        name: '',
        competition: '',
        league: '',
        country: '',
        homeTeam: '',
        awayTeam: '',
        score: '',
        matchDate: '',
        url: '',
        thumbnail: '',
        logo: '',
        storagePath: '',
        summary: '',
        status: selectedCol === 'UserFeedback' || selectedCol === 'ContentReports' ? 'OPEN' : 'PUBLISHED',
        isFeatured: false,
      });
    }
    setEditorOpen(true);
  };

  const openEdit = (item: any) => {
    setIsCreating(false);
    setImportingFromApiLabel(null);
    setOriginalDoc(item);
    setEditId(item.id || item.uid || '');

    if (selectedCol === 'movies') {
      const derivedStatus = item.status || (item.isEnabled === false ? 'UNPUBLISHED' : 'PUBLISHED');
      setFormState({
        title: item.title || '',
        videoUrl: item.videoUrl || '',
        trailerUrl: item.trailerUrl || '',
        posterUrl: item.posterUrl || item.logoUrl || '',
        backdropUrl: item.backdropUrl || '',
        posterStoragePath: item.posterStoragePath || '',
        backdropStoragePath: item.backdropStoragePath || '',
        umusobanuzi: item.umusobanuzi || '',
        quality: item.quality || '1080p FHD',
        type: item.type || 'movie',
        type_category: item.type_category || 'Action',
        genresText: Array.isArray(item.genres) ? item.genres.join(', ') : '',
        language: item.language || 'Kinyarwanda',
        year: item.year || new Date().getFullYear(),
        rating: item.rating ?? 8.5,
        duration: item.duration || '',
        access: item.access || 'FREE',
        status: derivedStatus,
        source: item.source || (String(item.id || '').startsWith('mov_tmdb_') || item.tmdbId ? 'tmdb' : 'manual'),
        tmdbId: item.tmdbId ? String(item.tmdbId) : '',
        description: item.description || '',
        isEnabled: item.isEnabled ?? derivedStatus === 'PUBLISHED',
        isLive: Boolean(item.isLive),
        isVerified: Boolean(item.isVerified),
        isFeatured: Boolean(item.isFeatured || item.isHeroFeatured),
        isTrending: Boolean(item.isTrending || item.isPopular),
        isNew: Boolean(item.isNew),
      });
    } else if (selectedCol === 'Series') {
      setFormState({
        ...item,
        genresText: Array.isArray(item.genres) ? item.genres.join(', ') : '',
      });
    } else {
      setFormState({ ...item });
    }
    setEditorOpen(true);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    urlField: string,
    pathField: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice(null);
    setUploadProgress({ field: urlField, pct: 0 });
    try {
      const prevPath = formState[pathField];
      const folder = getStorageFolderForCollection(selectedCol);
      const uploaded = await uploadContentImage(folder, file, (pct) => {
        setUploadProgress({ field: urlField, pct });
      });
      setFormState((prev) => ({
        ...prev,
        [urlField]: uploaded.url,
        [pathField]: uploaded.storagePath,
      }));
      if (prevPath && prevPath !== uploaded.storagePath) {
        void deleteStorageFile(prevPath);
      }
      setNotice({ type: 'ok', text: `Image uploaded to Firebase Storage (${uploaded.storagePath}).` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Storage upload failed.' });
    } finally {
      setUploadProgress(null);
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);
    try {
      let payload: Record<string, any> = {};

      if (selectedCol === 'movies') {
        if (!String(formState.title || '').trim()) throw new Error('Movie title is required.');
        const genres = String(formState.genresText || '')
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
          .slice(0, 15);
        const parsedTmdbId = formState.tmdbId ? Number(formState.tmdbId) : undefined;
        const status = formState.status || 'PUBLISHED';

        payload = {
          id: editId,
          title: String(formState.title).trim(),
          videoUrl: String(formState.videoUrl).trim(),
          trailerUrl: String(formState.trailerUrl || '').trim(),
          posterUrl: String(formState.posterUrl || '').trim(),
          backdropUrl: String(formState.backdropUrl || '').trim(),
          posterStoragePath: String(formState.posterStoragePath || '').trim() || undefined,
          backdropStoragePath: String(formState.backdropStoragePath || '').trim() || undefined,
          umusobanuzi: String(formState.umusobanuzi || '').trim(),
          quality: String(formState.quality || '1080p FHD').trim(),
          type: String(formState.type || 'movie').trim(),
          type_category: String(formState.type_category || 'Action').trim(),
          genres: genres.length > 0 ? genres : [String(formState.type_category || 'Action').trim()],
          language: String(formState.language || 'Kinyarwanda').trim(),
          year: Number(formState.year) || new Date().getFullYear(),
          rating: Math.max(0, Math.min(10, Number(formState.rating) || 0)),
          duration: String(formState.duration || '').trim(),
          access: formState.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
          status,
          source: formState.source === 'tmdb' ? 'tmdb' : 'manual',
          tmdbId: parsedTmdbId && Number.isFinite(parsedTmdbId) ? parsedTmdbId : undefined,
          description: String(formState.description || '').trim(),
          isEnabled: status === 'PUBLISHED',
          isLive: Boolean(formState.isLive),
          isVerified: Boolean(formState.isVerified),
          isFeatured: Boolean(formState.isFeatured),
          isHeroFeatured: Boolean(formState.isFeatured),
          isTrending: Boolean(formState.isTrending),
          isPopular: Boolean(formState.isTrending),
          isNew: Boolean(formState.isNew),
        };
      } else if (selectedCol === 'Series') {
        const genres = String(formState.genresText || '')
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
          .slice(0, 15);
        payload = {
          id: editId,
          title: String(formState.title || '').trim(),
          description: String(formState.description || '').trim(),
          posterUrl: String(formState.posterUrl || '').trim(),
          backdropUrl: String(formState.backdropUrl || '').trim(),
          posterStoragePath: String(formState.posterStoragePath || '').trim() || undefined,
          backdropStoragePath: String(formState.backdropStoragePath || '').trim() || undefined,
          genres,
          language: String(formState.language || 'Kinyarwanda').trim(),
          year: Number(formState.year) || new Date().getFullYear(),
          rating: Math.max(0, Math.min(10, Number(formState.rating) || 0)),
          access: formState.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
          status: formState.status || 'PUBLISHED',
          isFeatured: Boolean(formState.isFeatured),
          isTrending: Boolean(formState.isTrending),
          isNew: Boolean(formState.isNew),
        };
      } else if (selectedCol === 'Seasons') {
        payload = {
          id: editId,
          seriesId: String(formState.seriesId || '').trim(),
          seasonNumber: Number(formState.seasonNumber) || 1,
          title: String(formState.title || '').trim(),
          posterUrl: String(formState.posterUrl || '').trim(),
          status: formState.status || 'PUBLISHED',
        };
      } else if (selectedCol === 'Episodes') {
        payload = {
          id: editId,
          seriesId: String(formState.seriesId || '').trim(),
          seasonId: String(formState.seasonId || '').trim(),
          seasonNumber: Number(formState.seasonNumber) || 1,
          episodeNumber: Number(formState.episodeNumber) || 1,
          title: String(formState.title || '').trim(),
          description: String(formState.description || '').trim(),
          videoUrl: String(formState.videoUrl || '').trim(),
          thumbnailUrl: String(formState.thumbnailUrl || '').trim(),
          thumbnailStoragePath: String(formState.thumbnailStoragePath || '').trim() || undefined,
          duration: String(formState.duration || '').trim(),
          access: formState.access === 'PREMIUM' ? 'PREMIUM' : 'FREE',
          status: formState.status || 'PUBLISHED',
        };
      } else if (selectedCol === 'TVChannels') {
        payload = {
          id: editId,
          name: String(formState.name || '').trim(),
          logo: String(formState.logo || '').trim(),
          logoStoragePath: String(formState.logoStoragePath || '').trim() || undefined,
          streamUrl: String(formState.streamUrl || '').trim(),
          country: String(formState.country || 'Rwanda').trim(),
          countryCode: String(formState.countryCode || 'RW').trim(),
          category: String(formState.category || 'Rwandan TV').trim(),
          streamType: String(formState.streamType || 'hls').trim(),
          description: String(formState.description || '').trim(),
          status: formState.status || 'PUBLISHED',
          isLive: Boolean(formState.isLive),
          isFeatured: Boolean(formState.isFeatured),
          isVerified: Boolean(formState.isVerified),
          isEnabled: formState.status !== 'UNPUBLISHED',
        };
      } else if (selectedCol === 'RadioStations') {
        payload = {
          id: editId,
          name: String(formState.name || '').trim(),
          streamUrl: String(formState.streamUrl || '').trim(),
          logo: String(formState.logo || '').trim(),
          logoStoragePath: String(formState.logoStoragePath || '').trim() || undefined,
          country: String(formState.country || 'Rwanda').trim(),
          frequency: String(formState.frequency || '').trim(),
          category: String(formState.category || 'News & Talk').trim(),
          description: String(formState.description || '').trim(),
          status: formState.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
          isFeatured: Boolean(formState.isFeatured),
        };
      } else if (selectedCol === 'Categories') {
        const cleanName = String(formState.name || '').trim();
        payload = {
          id: editId,
          name: cleanName,
          slug: String(formState.slug || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim(),
          scope: String(formState.scope || 'all').trim(),
          icon: String(formState.icon || '').trim(),
          isActive: Boolean(formState.isActive),
        };
      } else if (selectedCol === 'Announcements') {
        payload = {
          id: editId,
          title: String(formState.title || '').trim(),
          message: String(formState.message || '').trim(),
          type: String(formState.type || 'info').trim(),
          priority: String(formState.priority || 'normal').trim(),
          actionUrl: String(formState.actionUrl || '').trim(),
          imageUrl: String(formState.imageUrl || '').trim(),
          storagePath: String(formState.storagePath || '').trim() || undefined,
          expiresAt: String(formState.expiresAt || '').trim() || undefined,
          status: formState.status || 'PUBLISHED',
          isFeatured: Boolean(formState.isFeatured),
        };
      } else if (selectedCol === 'Notifications') {
        payload = {
          id: editId,
          title: String(formState.title || '').trim(),
          message: String(formState.message || '').trim(),
          type: String(formState.type || 'announcement').trim(),
          uid: String(formState.uid || '').trim(),
          isRead: Boolean(formState.isRead),
        };
      } else if (selectedCol === 'AppSettings') {
        payload = {
          id: editId,
          siteName: String(formState.siteName || 'PLAYBOX').trim(),
          siteTagline: String(formState.siteTagline || '').trim(),
          announcement: String(formState.announcement || '').trim(),
          featuredBannerId: String(formState.featuredBannerId || '').trim(),
        };
      } else if (selectedCol === 'ContentReports' || selectedCol === 'UserFeedback') {
        payload = {
          ...originalDoc,
          id: editId,
          status: formState.status || 'REVIEWED',
        };
      } else {
        payload = {
          id: editId,
          title: String(formState.title || '').trim() || undefined,
          name: String(formState.name || formState.title || '').trim() || undefined,
          competition: String(formState.competition || '').trim() || undefined,
          league: String(formState.league || '').trim() || undefined,
          country: String(formState.country || '').trim() || undefined,
          homeTeam: String(formState.homeTeam || '').trim() || undefined,
          awayTeam: String(formState.awayTeam || '').trim() || undefined,
          score: String(formState.score || '').trim() || undefined,
          matchDate: String(formState.matchDate || '').trim() || undefined,
          url: String(formState.url || '').trim(),
          thumbnail: String(formState.thumbnail || '').trim(),
          logo: String(formState.logo || '').trim(),
          storagePath: String(formState.storagePath || '').trim() || undefined,
          summary: String(formState.summary || '').trim(),
          status: formState.status || 'PUBLISHED',
          isFeatured: Boolean(formState.isFeatured),
        };
      }

      await saveManagedDocument(selectedCol, editId, payload, isCreating);
      setEditorOpen(false);
      setImportingFromApiLabel(null);
      setNotice({
        type: 'ok',
        text: isCreating
          ? `Imported/saved "${editId}" into Firestore collection "${selectedCol}".`
          : `Updated "${editId}" in Firestore collection "${selectedCol}".`,
      });
      loadPage(true);
      refreshSingleStat(selectedCol);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Save failed. Check Firestore rules and required fields.' });
    } finally {
      setIsSaving(false);
    }
  };

  // Helper to check if a Live API item already exists in Firestore loaded items
  const savedIdSet = useMemo(() => new Set(items.map((x) => String(x.id || x.uid || ''))), [items]);
  const savedTmdbIdSet = useMemo(() => {
    const set = new Set<number>();
    for (const x of items) {
      if (x.tmdbId && Number.isFinite(Number(x.tmdbId))) set.add(Number(x.tmdbId));
      const idStr = String(x.id || '');
      if (idStr.startsWith('mov_tmdb_')) {
        const parsed = Number(idStr.replace('mov_tmdb_', ''));
        if (Number.isFinite(parsed)) set.add(parsed);
      } else if (idStr.startsWith('ser_tmdb_')) {
        const parsed = Number(idStr.replace('ser_tmdb_', ''));
        if (Number.isFinite(parsed)) set.add(parsed);
      }
    }
    return set;
  }, [items]);

  const isLiveItemSavedInFirestore = useCallback(
    (live: LiveApiCatalogItem): boolean => {
      if (savedIdSet.has(live.id)) return true;
      if ((selectedCol === 'movies' || selectedCol === 'Series') && Number.isFinite(Number(live.externalId))) {
        return savedTmdbIdSet.has(Number(live.externalId));
      }
      return false;
    },
    [savedIdSet, savedTmdbIdSet, selectedCol]
  );

  const openImportAndEdit = (live: LiveApiCatalogItem) => {
    setIsCreating(true);
    setImportingFromApiLabel(live.statusLabel);
    setOriginalDoc(null);
    setEditId(live.id);
    const p = live.firestorePayload || {};
    if (selectedCol === 'movies') {
      setFormState({
        ...p,
        genresText: Array.isArray(p.genres) ? p.genres.join(', ') : 'Movie',
        tmdbId: p.tmdbId ? String(p.tmdbId) : '',
        status: 'DRAFT',
        isEnabled: false,
      });
    } else if (selectedCol === 'Series') {
      setFormState({
        ...p,
        genresText: Array.isArray(p.genres) ? p.genres.join(', ') : 'Series',
      });
    } else {
      setFormState({ ...p });
    }
    setEditorOpen(true);
  };

  const handleImportLiveItem = async (live: LiveApiCatalogItem) => {
    setImportingId(live.id);
    setNotice(null);
    try {
      // Prevent duplicate imports by deterministic ID and TMDB ID
      if (selectedCol === 'movies' && Number.isFinite(Number(live.externalId))) {
        const existing = await findMovieByTmdbId(Number(live.externalId));
        if (existing) {
          setNotice({
            type: 'ok',
            text: `"${live.title}" is already imported in Firestore (ID: ${existing.id}). Duplicate import prevented.`,
          });
          await loadPage(true);
          return;
        }
      } else if (savedIdSet.has(live.id)) {
        setNotice({
          type: 'ok',
          text: `"${live.title}" is already saved in Firestore (ID: ${live.id}). Duplicate prevented.`,
        });
        return;
      }

      const payload: Record<string, any> = { ...live.firestorePayload, id: live.id };
      await saveManagedDocument(selectedCol, live.id, payload, true);
      setItems((prev) => {
        if (prev.some((x) => x.id === live.id)) return prev;
        return [payload, ...prev];
      });
      setNotice({
        type: 'ok',
        text: `Imported "${live.title}" into Firestore "${selectedCol}" (${live.id}).`,
      });
      refreshSingleStat(selectedCol);
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || `Failed to import "${live.title}" into ${selectedCol}.`,
      });
    } finally {
      setImportingId(null);
    }
  };

  const handleBulkImportCurrentPage = async () => {
    const candidates = liveItems.filter((l) => !isLiveItemSavedInFirestore(l));
    if (candidates.length === 0) {
      setNotice({ type: 'ok', text: 'All loaded API items on this page are already saved in Firestore.' });
      return;
    }
    setIsBulkImporting(true);
    setNotice(null);
    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const addedDocs: any[] = [];

    for (const live of candidates) {
      try {
        if (selectedCol === 'movies' && Number.isFinite(Number(live.externalId))) {
          const dup = await findMovieByTmdbId(Number(live.externalId));
          if (dup) {
            skipped += 1;
            continue;
          }
        }
        const payload: Record<string, any> = { ...live.firestorePayload, id: live.id };
        await saveManagedDocument(selectedCol, live.id, payload, true);
        addedDocs.push(payload);
        imported += 1;
      } catch {
        failed += 1;
      }
    }

    if (addedDocs.length > 0) {
      setItems((prev) => [...addedDocs, ...prev]);
      refreshSingleStat(selectedCol);
    }
    setIsBulkImporting(false);
    setNotice({
      type: failed > 0 ? 'err' : 'ok',
      text: `Bulk import finished: ${imported} imported, ${skipped} duplicates skipped${failed > 0 ? `, ${failed} failed` : ''}.`,
    });
  };

  const handleTogglePublish = async (it: any) => {
    const id = it.id || it.uid;
    const isCurrentlyPublished =
      it.status === 'PUBLISHED' || (selectedCol === 'movies' && it.isEnabled !== false && !it.status);
    const nextStatus = isCurrentlyPublished ? 'UNPUBLISHED' : 'PUBLISHED';
    try {
      const fields: Record<string, any> = { status: nextStatus };
      if (selectedCol === 'movies') fields.isEnabled = nextStatus === 'PUBLISHED';
      await updateManagedDocumentFields(selectedCol, id, fields);
      setItems((prev) => prev.map((row) => ((row.id || row.uid) === id ? { ...row, ...fields } : row)));
      setNotice({ type: 'ok', text: `"${id}" marked as ${nextStatus}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update status.' });
    }
  };

  const handleToggleUserPlan = async (it: any) => {
    const uid = it.uid || it.id;
    const nextPlan = it.membershipType === 'PLUS' ? 'FREE' : 'PLUS';
    setGrantBusyUid(uid);
    setNotice(null);
    try {
      await updateUserMembershipAdmin(uid, { membershipType: nextPlan, membershipStatus: 'ACTIVE' });
      setItems((prev) =>
        prev.map((row) =>
          (row.uid || row.id) === uid ? { ...row, membershipType: nextPlan, membershipStatus: 'ACTIVE' } : row
        )
      );
      setNotice({ type: 'ok', text: `${it.displayName || it.email || uid} updated to PLAYBOX ${nextPlan}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update user membership.' });
    } finally {
      setGrantBusyUid(null);
    }
  };

  const handleToggleUserAdmin = async (it: any) => {
    const uid = it.uid || it.id;
    const isPrimary = String(it.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL;
    if (isPrimary) {
      setNotice({ type: 'err', text: 'Primary administrator cannot be revoked.' });
      return;
    }
    const isCurrentlyAdmin = Boolean(adminRolesMap[uid]);
    setGrantBusyUid(uid);
    setNotice(null);
    try {
      if (isCurrentlyAdmin) {
        await revokeAdminByUid(uid);
        setAdminRolesMap((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
        setNotice({ type: 'ok', text: `Revoked Admin access from ${it.displayName || it.email || uid}.` });
      } else {
        await grantAdminByUid(uid, String(it.email || ''), 'admin', firebaseUser?.uid);
        setAdminRolesMap((prev) => ({ ...prev, [uid]: 'admin' }));
        setNotice({ type: 'ok', text: `Granted Admin access to ${it.displayName || it.email || uid}.` });
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update admin access.' });
    } finally {
      setGrantBusyUid(null);
    }
  };

  const handleToggleUserStatus = async (it: any) => {
    const uid = it.uid || it.id;
    const isPrimary = String(it.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL;
    if (isPrimary) {
      setNotice({ type: 'err', text: 'Primary administrator cannot be suspended.' });
      return;
    }
    const nextStatus = it.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setGrantBusyUid(uid);
    setNotice(null);
    try {
      await updateUserMembershipAdmin(uid, { accountStatus: nextStatus });
      setItems((prev) =>
        prev.map((row) => ((row.uid || row.id) === uid ? { ...row, accountStatus: nextStatus } : row))
      );
      setNotice({ type: 'ok', text: `${it.displayName || it.email || uid} marked ${nextStatus}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update account status.' });
    } finally {
      setGrantBusyUid(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (selectedCol === 'AdminUsers') {
        await revokeAdminByUid(deleteTarget.id);
      } else {
        await deleteManagedDocument(selectedCol, deleteTarget.id, deleteTarget.paths);
      }
      setItems((prev) => prev.filter((x) => (x.id || x.uid) !== deleteTarget.id));
      setNotice({ type: 'ok', text: `Deleted "${deleteTarget.label}" from ${selectedCol}.` });
      refreshSingleStat(selectedCol);
      setDeleteTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Delete failed.' });
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredSavedItems = useMemo(() => {
    return items.filter((it) => {
      if (statusFilter !== 'ALL') {
        const effectiveStatus =
          it.status ||
          it.accountStatus ||
          (selectedCol === 'movies' ? (it.isEnabled !== false ? 'PUBLISHED' : 'UNPUBLISHED') : '');
        if (effectiveStatus !== statusFilter) return false;
      }
      if (selectedCol === 'movies' && sourceFilter !== 'ALL') {
        const origin =
          it.source || (String(it.id || '').startsWith('mov_tmdb_') || it.tmdbId ? 'tmdb' : 'manual');
        if (origin !== sourceFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return JSON.stringify(it).toLowerCase().includes(q);
      }
      return true;
    });
  }, [items, statusFilter, sourceFilter, searchQuery, selectedCol]);

  const unimportedLiveItems = useMemo(() => {
    return liveItems.filter((live) => {
      if (isLiveItemSavedInFirestore(live)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return `${live.title} ${live.subtitle} ${live.description} ${live.id}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [liveItems, isLiveItemSavedInFirestore, searchQuery]);

  const isApiCol = isApiBackedCollection(selectedCol);

  const displayRows = useMemo(() => {
    const savedRows = filteredSavedItems.map((it) => ({ kind: 'SAVED' as const, data: it }));
    if (!isApiCol || cmsSourceMode === 'SAVED') return savedRows;
    const liveRows = unimportedLiveItems.map((live) => ({ kind: 'LIVE' as const, data: live }));
    if (cmsSourceMode === 'LIVE') return liveRows;
    return [...savedRows, ...liveRows];
  }, [filteredSavedItems, unimportedLiveItems, isApiCol, cmsSourceMode]);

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

  const canCreate = !['Users', 'AdminUsers', 'UserFeedback', 'ContentReports'].includes(selectedCol);
  const canToggleStatus = ['movies', 'Series', 'Seasons', 'Episodes', 'TVChannels', 'RadioStations', 'Announcements'].includes(selectedCol);

  return (
    <div className="space-y-5">
      {/* Sync Header + KPI Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-cyan-400" />
          <span>Canonical Firestore CMS</span>
          {lastSyncedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
              <Clock className="w-3 h-3" /> Synced {lastSyncedAt}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            loadStats();
            loadPage(true);
          }}
          className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} /> Refresh All Counts
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {KPI_COLLECTIONS.map((s) => (
          <button
            key={s.k}
            type="button"
            onClick={() => setSelectedCol(s.k)}
            className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
              selectedCol === s.k
                ? 'bg-blue-600/20 border-sky-400'
                : 'ag-glass-blue border-blue-500/25 hover:border-blue-400/50'
            }`}
          >
            <p className="text-[10px] font-bold uppercase text-slate-400 truncate">{s.label}</p>
            <p className="text-xl font-black text-white tabular-nums mt-0.5">{stats[s.k] ?? '—'}</p>
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/45 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collection Selector */}
      <div className="flex flex-wrap gap-1.5">
        {COLLECTIONS.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              setSelectedCol(c.id);
              setSearchQuery('');
              setApiSearchSubmitted('');
              setStatusFilter('ALL');
              setSourceFilter('ALL');
              setCmsSourceMode('ALL');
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
          <select
            value={newAdminRole}
            onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'editor' | 'moderator')}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none"
          >
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="moderator">Moderator</option>
          </select>
          <button
            onClick={async () => {
              if (!newAdminUid.trim()) {
                setNotice({ type: 'err', text: 'Firebase Auth UID is required.' });
                return;
              }
              try {
                await grantAdminByUid(newAdminUid, newAdminEmail, newAdminRole, firebaseUser.uid);
                setNewAdminUid('');
                setNewAdminEmail('');
                setNotice({ type: 'ok', text: `Granted ${newAdminRole} role to UID.` });
                loadPage(true);
              } catch (err: any) {
                setNotice({ type: 'err', text: err?.message || 'Unable to grant role.' });
              }
            }}
            className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
          >
            Grant Access
          </button>
        </div>
      )}

      {/* Unified API + Firestore Source Bar for API-backed collections */}
      {isApiCol && (
        <div className="p-3.5 rounded-2xl bg-[#071124]/85 border border-sky-500/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCmsSourceMode('ALL')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                  cmsSourceMode === 'ALL'
                    ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                    : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                All (Saved + {getApiSourceLabel(selectedCol)})
              </button>
              <button
                type="button"
                onClick={() => setCmsSourceMode('SAVED')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                  cmsSourceMode === 'SAVED'
                    ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                    : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                Saved in Firestore ({items.length})
              </button>
              <button
                type="button"
                onClick={() => setCmsSourceMode('LIVE')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-all inline-flex items-center gap-1 ${
                  cmsSourceMode === 'LIVE'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    : 'bg-slate-950/70 text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                <Radio className="w-3 h-3" /> Not Imported ({unimportedLiveItems.length})
              </button>
            </div>

            {cmsSourceMode !== 'SAVED' && (
              <div className="flex flex-wrap items-center gap-2">
                {liveTotalResults > 0 && (
                  <span className="text-[11px] font-mono text-slate-400">
                    API: {liveTotalResults.toLocaleString()} total · Page {livePage}/{liveTotalPages}
                  </span>
                )}
                <button
                  type="button"
                  disabled={isBulkImporting || unimportedLiveItems.length === 0}
                  onClick={handleBulkImportCurrentPage}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isBulkImporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <DownloadCloud className="w-3.5 h-3.5" />
                  )}
                  Import Page ({unimportedLiveItems.length})
                </button>
              </div>
            )}
          </div>

          {selectedCol === 'movies' && cmsSourceMode !== 'SAVED' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['popular', 'trending', 'top_rated', 'upcoming', 'now_playing'] as TmdbFeedCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setApiSearchSubmitted('');
                      setTmdbCategory(cat);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                      !apiSearchSubmitted && tmdbCategory === cat
                        ? 'bg-blue-600/35 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-950/60 text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {cat.replace('_', ' ')}
                  </button>
                )
              )}
              {apiSearchSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setApiSearchSubmitted('');
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/35 cursor-pointer"
                >
                  Clear API Search: "{apiSearchSubmitted}" ×
                </button>
              )}
            </div>
          )}

          {liveError && (
            <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-[11px] text-rose-200 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                {getApiSourceLabel(selectedCol)} error: {liveError}
              </span>
              <button
                type="button"
                onClick={() => loadLiveApi(selectedCol, 1, false, tmdbCategory, apiSearchSubmitted)}
                className="px-2.5 py-1 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search, Filter & Add Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isApiCol) {
                setApiSearchSubmitted(searchQuery.trim());
              }
            }}
            className="relative flex-1 min-w-[200px] max-w-md flex gap-1.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isApiCol
                    ? `Filter or press Enter to search ${getApiSourceLabel(selectedCol)}...`
                    : `Search ${selectedCol}...`
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-white outline-none focus:border-sky-400"
              />
            </div>
            {isApiCol && (
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[11px] font-bold text-sky-200 cursor-pointer shrink-0"
              >
                Search API
              </button>
            )}
          </form>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-slate-200 outline-none"
          >
            <option value="ALL">All Statuses</option>
            {selectedCol === 'UserFeedback' || selectedCol === 'ContentReports' ? (
              <>
                <option value="OPEN">OPEN</option>
                <option value="REVIEWED">REVIEWED</option>
                <option value="RESOLVED">RESOLVED</option>
              </>
            ) : selectedCol === 'Users' ? (
              <>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </>
            ) : (
              <>
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="UNPUBLISHED">UNPUBLISHED</option>
              </>
            )}
          </select>

          {selectedCol === 'movies' && (
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | 'tmdb' | 'manual')}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-xs text-slate-200 outline-none"
            >
              <option value="ALL">Saved Origin: All</option>
              <option value="tmdb">TMDB Imported</option>
              <option value="manual">Manual / Custom</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              loadPage(true);
              if (isApiCol) loadLiveApi(selectedCol, 1, false, tmdbCategory, apiSearchSubmitted);
            }}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 cursor-pointer"
            title="Refresh Firestore & Live API"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading || isLoadingLive ? 'animate-spin' : ''}`} />
          </button>
          {canCreate && (
            <button
              onClick={openCreate}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add {selectedCol === 'movies' ? 'Movie' : selectedCol}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-3xl ag-glass-blue border border-white/10 overflow-hidden">
        {(isLoading || isLoadingLive) && displayRows.length === 0 ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-300">
            <Loader2 className="w-5 h-5 text-sky-400 animate-spin" />
            <span>Loading {selectedCol}{isApiCol ? ` & ${getApiSourceLabel(selectedCol)}` : ''}...</span>
          </div>
        ) : displayRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <Database className="w-7 h-7 text-slate-500" />
            <span>No items found in {selectedCol} matching the current filters.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Storage / Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {displayRows.map((entry) => {
                  if (entry.kind === 'LIVE') {
                    const live = entry.data;
                    const isImportingThis = importingId === live.id;
                    return (
                      <tr key={`live_${live.id}`} className="hover:bg-sky-500/5 bg-slate-950/25">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {isSafePreviewUrl(live.imageUrl) ? (
                              <img
                                src={live.imageUrl}
                                alt=""
                                className="w-9 h-12 rounded-lg object-cover border border-sky-400/25 shrink-0 bg-slate-950"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-900 border border-sky-400/25 flex items-center justify-center text-[10px] text-sky-400 shrink-0">
                                <Radio className="w-3.5 h-3.5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-slate-100 truncate max-w-[230px]">{live.title}</p>
                              <p className="text-[10px] text-slate-400 truncate max-w-[230px]">
                                {live.subtitle}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 truncate max-w-[140px]">
                          {live.id}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-0.5">
                            <span className="w-fit px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-sky-500/15 text-sky-300 border border-sky-400/35">
                              {live.statusLabel}
                            </span>
                            <span className="text-[10px] text-amber-300/90">Not in Firestore</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-200 border border-amber-400/30">
                            NOT IMPORTED
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            onClick={() => setPreviewItem(live.raw)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                            title="Preview live API data"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openImportAndEdit(live)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                            title="Edit & import to Firestore"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={isImportingThis || isBulkImporting}
                            onClick={() => handleImportLiveItem(live)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/45 border border-emerald-400/40 text-emerald-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Import into Firestore"
                          >
                            {isImportingThis ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <DownloadCloud className="w-3 h-3" />
                            )}
                            Import
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  const it = entry.data;
                  const rowId = it.id || it.uid;
                  const imgSrc = it.posterUrl || it.logo || it.thumbnail || it.imageUrl || it.photoURL || '';
                  const rowTitle = it.title || it.name || it.displayName || it.subject || it.email || rowId;
                  const isUserCol = selectedCol === 'Users';
                  const isUserPrimary = isUserCol && String(it.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL;
                  const isUserAdmin = isUserCol && (isUserPrimary || Boolean(adminRolesMap[rowId]));
                  const isUserPlus = isUserCol && it.membershipType === 'PLUS';
                  const isUserSuspended = isUserCol && it.accountStatus === 'SUSPENDED';
                  const rowOrigin = isUserCol
                    ? it.authProvider === 'google'
                      ? 'google'
                      : 'email'
                    : it.source || (String(rowId).startsWith('mov_tmdb_') || String(rowId).startsWith('ser_tmdb_') || it.tmdbId ? 'tmdb' : 'manual');
                  const rowStatus =
                    it.status ||
                    it.accountStatus ||
                    it.role ||
                    (selectedCol === 'movies' ? (it.isEnabled !== false ? 'PUBLISHED' : 'UNPUBLISHED') : 'ACTIVE');
                  const isPub = rowStatus === 'PUBLISHED' || rowStatus === 'ACTIVE' || rowStatus === 'ONLINE';
                  const pathsToClean = [
                    it.posterStoragePath,
                    it.backdropStoragePath,
                    it.thumbnailStoragePath,
                    it.logoStoragePath,
                    it.storagePath,
                  ].filter(Boolean);

                  return (
                    <tr key={`saved_${rowId}`} className="hover:bg-white/5">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {isSafePreviewUrl(imgSrc) ? (
                            <img
                              src={imgSrc}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-9 h-12 rounded-lg object-cover border border-white/10 shrink-0 bg-slate-950"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center text-[10px] text-slate-500 shrink-0">
                              <Database className="w-3.5 h-3.5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-white truncate max-w-[230px]">{rowTitle}</p>
                              {isUserAdmin && (
                                <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-400/50 text-violet-200 text-[9px] font-black uppercase">
                                  Admin
                                </span>
                              )}
                              {isUserPlus && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/50 text-purple-200 text-[9px] font-black uppercase">
                                  PLUS
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate max-w-[230px]">
                              {selectedCol === 'movies'
                                ? `${it.year || ''} ${it.quality ? `· ${it.quality}` : ''} ${it.type_category ? `· ${it.type_category}` : ''}`
                                : it.category || it.email || it.competition || it.country || ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400 truncate max-w-[140px]">
                        {rowId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="w-fit px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                            Saved in Firestore
                          </span>
                          <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                            {selectedCol === 'movies'
                              ? `${rowOrigin.toUpperCase()}${it.umusobanuzi ? ` · ${it.umusobanuzi}` : ''}`
                              : rowOrigin.toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPub
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                              : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                          }`}
                        >
                          {rowStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {isUserCol && (
                          <>
                            <button
                              type="button"
                              disabled={grantBusyUid === rowId}
                              onClick={() => handleToggleUserPlan(it)}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                isUserPlus
                                  ? 'bg-white/5 hover:bg-white/15 border-white/15 text-slate-200'
                                  : 'bg-purple-500/20 hover:bg-purple-500/35 border-purple-400/50 text-purple-200'
                              }`}
                              title={isUserPlus ? 'Set FREE plan' : 'Grant PLAYBOX PLUS'}
                            >
                              <Crown className="w-3 h-3" />
                              {isUserPlus ? 'Set FREE' : 'Grant PLUS'}
                            </button>
                            {!isUserPrimary && (
                              <button
                                type="button"
                                disabled={grantBusyUid === rowId}
                                onClick={() => handleToggleUserAdmin(it)}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                  isUserAdmin
                                    ? 'bg-violet-500/25 hover:bg-rose-500/25 border-violet-400/50 text-violet-100'
                                    : 'bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-400/45 text-cyan-200'
                                }`}
                                title={isUserAdmin ? 'Revoke Admin' : 'Grant Admin'}
                              >
                                {isUserAdmin ? <ShieldOff className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                                {isUserAdmin ? 'Revoke Admin' : 'Grant Admin'}
                              </button>
                            )}
                            {!isUserPrimary && (
                              <button
                                type="button"
                                disabled={grantBusyUid === rowId}
                                onClick={() => handleToggleUserStatus(it)}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                  isUserSuspended
                                    ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-200'
                                    : 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/45 text-amber-200'
                                }`}
                                title={isUserSuspended ? 'Activate User' : 'Suspend User'}
                              >
                                {isUserSuspended ? <UserCheck className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                                {isUserSuspended ? 'Activate' : 'Suspend'}
                              </button>
                            )}
                          </>
                        )}
                        <button
                          onClick={() => setPreviewItem(it)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                          title="Preview document"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canToggleStatus && (
                          <button
                            onClick={() => handleTogglePublish(it)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                            title={isPub ? 'Unpublish / Disable' : 'Publish / Enable'}
                          >
                            {isPub ? <EyeOff className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {selectedCol !== 'Users' && selectedCol !== 'AdminUsers' && (
                          <button
                            onClick={() => openEdit(it)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isUserPrimary && (
                          <button
                            onClick={() =>
                              setDeleteTarget({ id: rowId, label: String(rowTitle), paths: pathsToClean })
                            }
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {(hasMore || (isApiCol && cmsSourceMode !== 'SAVED' && livePage < liveTotalPages)) && (
          <div className="p-3 border-t border-white/5 flex flex-wrap items-center justify-center gap-2.5">
            {hasMore && cmsSourceMode !== 'LIVE' && (
              <button
                onClick={() => loadPage(false)}
                disabled={isLoading}
                className="px-4 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-bold text-emerald-200 cursor-pointer"
              >
                {isLoading ? 'Loading Firestore...' : 'Load More Saved (Firestore)'}
              </button>
            )}
            {isApiCol && cmsSourceMode !== 'SAVED' && livePage < liveTotalPages && (
              <button
                onClick={() =>
                  loadLiveApi(selectedCol, livePage + 1, true, tmdbCategory, apiSearchSubmitted)
                }
                disabled={isLoadingLive}
                className="px-4 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-xs font-bold text-sky-200 cursor-pointer"
              >
                {isLoadingLive
                  ? `Loading Page ${livePage + 1}...`
                  : `Load More from ${getApiSourceLabel(selectedCol)} (Page ${livePage + 1}/${liveTotalPages})`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-[135] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl bg-slate-950 border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Document Preview — {selectedCol}</h3>
              <button onClick={() => setPreviewItem(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="p-3 rounded-2xl bg-slate-900 border border-white/10 text-[11px] font-mono text-cyan-200 overflow-x-auto whitespace-pre-wrap break-words">
              {JSON.stringify(previewItem, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-950 border border-rose-500/45 p-6 space-y-4">
            <h3 className="text-base font-black text-white">Confirm Deletion</h3>
            <p className="text-xs text-slate-300">
              Permanently remove <strong className="text-white">{deleteTarget.label}</strong> ({deleteTarget.id}) from{' '}
              <span className="font-mono text-cyan-300">{selectedCol}</span>?
              {deleteTarget.paths.length > 0 && ' Associated Firebase Storage images will also be cleaned up.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-black text-white cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tailored Add / Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveDoc}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl ag-glass-blue border border-blue-500/45 p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <span>
                    {importingFromApiLabel
                      ? `Import & Edit (${importingFromApiLabel})`
                      : isCreating
                      ? `Create in ${selectedCol}`
                      : `Edit ${selectedCol}`}
                  </span>
                </h3>
                <p className="text-[11px] font-mono text-slate-400">
                  ID: {editId}
                  {importingFromApiLabel && (
                    <span className="ml-2 text-amber-300 font-sans font-semibold">
                      Not in Firestore yet — will import on save.
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedCol === 'movies' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={formState.title || ''}
                    onChange={(e) => setField('title', e.target.value)}
                    placeholder="Movie Title *"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    value={formState.umusobanuzi || ''}
                    onChange={(e) => setField('umusobanuzi', e.target.value)}
                    placeholder="Umusobanuzi (Translator)"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <input
                  value={formState.videoUrl || ''}
                  onChange={(e) => setField('videoUrl', e.target.value)}
                  placeholder="Primary Video Stream URL (optional for TMDB metadata imports)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-cyan-200 font-mono outline-none"
                />
                <input
                  value={formState.trailerUrl || ''}
                  onChange={(e) => setField('trailerUrl', e.target.value)}
                  placeholder="Trailer URL (optional)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-slate-200 font-mono outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <input
                        value={formState.posterUrl || ''}
                        onChange={(e) => setField('posterUrl', e.target.value)}
                        placeholder="Poster URL"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                      />
                      <input
                        ref={posterInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => handleUploadImage(e, 'posterUrl', 'posterStoragePath')}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => posterInputRef.current?.click()}
                        className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadProgress?.field === 'posterUrl' ? `${uploadProgress.pct}%` : 'Poster'}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <input
                        value={formState.backdropUrl || ''}
                        onChange={(e) => setField('backdropUrl', e.target.value)}
                        placeholder="Backdrop URL"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                      />
                      <input
                        ref={backdropInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => handleUploadImage(e, 'backdropUrl', 'backdropStoragePath')}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => backdropInputRef.current?.click()}
                        className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadProgress?.field === 'backdropUrl' ? `${uploadProgress.pct}%` : 'Backdrop'}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    value={formState.type_category || ''}
                    onChange={(e) => setField('type_category', e.target.value)}
                    placeholder="Category"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    value={formState.quality || ''}
                    onChange={(e) => setField('quality', e.target.value)}
                    placeholder="Quality (1080p)"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    type="number"
                    value={formState.year ?? ''}
                    onChange={(e) => setField('year', e.target.value)}
                    placeholder="Year"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={formState.rating ?? ''}
                    onChange={(e) => setField('rating', e.target.value)}
                    placeholder="Rating"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    value={formState.duration || ''}
                    onChange={(e) => setField('duration', e.target.value)}
                    placeholder="Duration"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <select
                    value={formState.access || 'FREE'}
                    onChange={(e) => setField('access', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="FREE">FREE</option>
                    <option value="PREMIUM">PREMIUM</option>
                  </select>
                  <select
                    value={formState.status || 'PUBLISHED'}
                    onChange={(e) => setField('status', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="UNPUBLISHED">UNPUBLISHED</option>
                  </select>
                  <select
                    value={formState.source || 'manual'}
                    onChange={(e) => setField('source', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="manual">MANUAL</option>
                    <option value="tmdb">TMDB</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={formState.genresText || ''}
                    onChange={(e) => setField('genresText', e.target.value)}
                    placeholder="Genres (comma separated)"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    type="number"
                    value={formState.tmdbId || ''}
                    onChange={(e) => setField('tmdbId', e.target.value)}
                    placeholder="TMDB ID (optional)"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <textarea
                  rows={3}
                  value={formState.description || ''}
                  onChange={(e) => setField('description', e.target.value)}
                  placeholder="Movie description / synopsis"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none resize-none"
                />
                <div className="flex flex-wrap gap-4 text-slate-200">
                  {[
                    ['isEnabled', 'Enabled'],
                    ['isVerified', 'Verified'],
                    ['isLive', 'Live'],
                    ['isFeatured', 'Featured'],
                    ['isTrending', 'Trending'],
                    ['isNew', 'New'],
                  ].map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState[k])}
                        onChange={(e) => setField(k, e.target.checked)}
                      />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {selectedCol === 'Announcements' && (
              <div className="space-y-3 text-xs">
                <input
                  required
                  value={formState.title || ''}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="Announcement Title *"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                />
                <textarea
                  required
                  rows={3}
                  value={formState.message || ''}
                  onChange={(e) => setField('message', e.target.value)}
                  placeholder="Announcement Message *"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none resize-none"
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <select
                    value={formState.status || 'PUBLISHED'}
                    onChange={(e) => setField('status', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="UNPUBLISHED">UNPUBLISHED</option>
                  </select>
                  <select
                    value={formState.priority || 'normal'}
                    onChange={(e) => setField('priority', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <input
                    value={formState.actionUrl || ''}
                    onChange={(e) => setField('actionUrl', e.target.value)}
                    placeholder="Action URL (optional)"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
              </div>
            )}

            {selectedCol === 'Seasons' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    value={formState.seriesId || ''}
                    onChange={(e) => setField('seriesId', e.target.value)}
                    placeholder="Series ID *"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    required
                    type="number"
                    value={formState.seasonNumber ?? 1}
                    onChange={(e) => setField('seasonNumber', e.target.value)}
                    placeholder="Season Number *"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <input
                  required
                  value={formState.title || ''}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="Season Title *"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                />
                <input
                  value={formState.posterUrl || ''}
                  onChange={(e) => setField('posterUrl', e.target.value)}
                  placeholder="Poster URL"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                />
              </div>
            )}

            {selectedCol === 'Episodes' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    required
                    value={formState.seriesId || ''}
                    onChange={(e) => setField('seriesId', e.target.value)}
                    placeholder="Series ID *"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    required
                    value={formState.seasonId || ''}
                    onChange={(e) => setField('seasonId', e.target.value)}
                    placeholder="Season ID *"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    type="number"
                    value={formState.seasonNumber ?? 1}
                    onChange={(e) => setField('seasonNumber', e.target.value)}
                    placeholder="Season #"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    required
                    type="number"
                    value={formState.episodeNumber ?? 1}
                    onChange={(e) => setField('episodeNumber', e.target.value)}
                    placeholder="Episode # *"
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                </div>
                <input
                  required
                  value={formState.title || ''}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="Episode Title *"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                />
                <input
                  value={formState.videoUrl || ''}
                  onChange={(e) => setField('videoUrl', e.target.value)}
                  placeholder="Video URL"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-cyan-200 font-mono outline-none"
                />
                <div className="flex gap-2">
                  <input
                    value={formState.thumbnailUrl || ''}
                    onChange={(e) => setField('thumbnailUrl', e.target.value)}
                    placeholder="Thumbnail URL"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => handleUploadImage(e, 'thumbnailUrl', 'thumbnailStoragePath')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => posterInputRef.current?.click()}
                    className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadProgress?.field === 'thumbnailUrl' ? `${uploadProgress.pct}%` : 'Upload'}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={formState.description || ''}
                  onChange={(e) => setField('description', e.target.value)}
                  placeholder="Episode description"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none resize-none"
                />
              </div>
            )}

            {selectedCol === 'ContentReports' || selectedCol === 'UserFeedback' ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-white/10 text-slate-300">
                  <p className="font-bold text-white">{formState.subject || formState.contentId}</p>
                  <p className="mt-1">{formState.message || formState.reason}</p>
                </div>
                <select
                  value={formState.status || 'OPEN'}
                  onChange={(e) => setField('status', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="REVIEWED">REVIEWED</option>
                  <option value="RESOLVED">RESOLVED</option>
                </select>
              </div>
            ) : !['movies', 'Announcements', 'Seasons', 'Episodes'].includes(selectedCol) ? (
              <div className="space-y-3 text-xs">
                <input
                  required
                  value={formState.name || formState.title || formState.siteName || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (selectedCol === 'TVChannels' || selectedCol === 'RadioStations' || selectedCol === 'Categories') {
                      setField('name', v);
                    } else if (selectedCol === 'AppSettings') {
                      setField('siteName', v);
                    } else {
                      setField('title', v);
                      setField('name', v);
                    }
                  }}
                  placeholder="Title / Name *"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                />
                {selectedCol !== 'Series' && selectedCol !== 'Categories' && selectedCol !== 'AppSettings' && (
                  <input
                    value={formState.streamUrl || formState.url || ''}
                    onChange={(e) =>
                      setField(
                        selectedCol === 'TVChannels' || selectedCol === 'RadioStations' ? 'streamUrl' : 'url',
                        e.target.value
                      )
                    }
                    placeholder="Stream / Video / Article URL"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-cyan-200 font-mono outline-none"
                  />
                )}
                <div className="flex gap-2">
                  <input
                    value={formState.posterUrl || formState.logo || formState.thumbnail || ''}
                    onChange={(e) => {
                      const k =
                        selectedCol === 'Series'
                          ? 'posterUrl'
                          : selectedCol === 'TVChannels' || selectedCol === 'RadioStations'
                          ? 'logo'
                          : 'thumbnail';
                      setField(k, e.target.value);
                    }}
                    placeholder="Poster / Logo / Thumbnail URL"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <input
                    ref={posterInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => {
                      const urlK =
                        selectedCol === 'Series'
                          ? 'posterUrl'
                          : selectedCol === 'TVChannels' || selectedCol === 'RadioStations'
                          ? 'logo'
                          : 'thumbnail';
                      const pathK =
                        selectedCol === 'Series'
                          ? 'posterStoragePath'
                          : selectedCol === 'TVChannels' || selectedCol === 'RadioStations'
                          ? 'logoStoragePath'
                          : 'storagePath';
                      handleUploadImage(e, urlK, pathK);
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => posterInputRef.current?.click()}
                    className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadProgress ? `${uploadProgress.pct}%` : 'Upload'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={formState.category || formState.competition || formState.scope || ''}
                    onChange={(e) => {
                      const k =
                        selectedCol === 'Categories'
                          ? 'scope'
                          : selectedCol.startsWith('Football')
                          ? 'competition'
                          : 'category';
                      setField(k, e.target.value);
                    }}
                    placeholder={selectedCol === 'Categories' ? 'Scope (movies/series/tv/all)' : 'Category / League'}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  />
                  <select
                    value={formState.status || 'PUBLISHED'}
                    onChange={(e) => setField('status', e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                  >
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="UNPUBLISHED">UNPUBLISHED</option>
                  </select>
                </div>
                {selectedCol === 'RadioStations' && (
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      value={formState.frequency || ''}
                      onChange={(e) => setField('frequency', e.target.value)}
                      placeholder="Frequency (e.g. 100.7 FM)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                    />
                    <input
                      value={formState.country || ''}
                      onChange={(e) => setField('country', e.target.value)}
                      placeholder="Country"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                    />
                  </div>
                )}
                {selectedCol === 'FootballMatches' && (
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={formState.homeTeam || ''}
                      onChange={(e) => setField('homeTeam', e.target.value)}
                      placeholder="Home Team"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                    />
                    <input
                      value={formState.score || ''}
                      onChange={(e) => setField('score', e.target.value)}
                      placeholder="Score"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                    />
                    <input
                      value={formState.awayTeam || ''}
                      onChange={(e) => setField('awayTeam', e.target.value)}
                      placeholder="Away Team"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white outline-none"
                    />
                  </div>
                )}
                <textarea
                  rows={3}
                  value={formState.description || formState.message || formState.summary || formState.announcement || ''}
                  onChange={(e) => {
                    const k =
                      selectedCol === 'Notifications'
                        ? 'message'
                        : selectedCol === 'AppSettings'
                        ? 'announcement'
                        : selectedCol.startsWith('Football')
                        ? 'summary'
                        : 'description';
                    setField(k, e.target.value);
                  }}
                  placeholder="Description / Summary / Announcement"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-white outline-none resize-none"
                />
                <div className="flex flex-wrap gap-4 text-slate-200">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.isFeatured)}
                      onChange={(e) => setField('isFeatured', e.target.checked)}
                    />
                    Featured
                  </label>
                  {selectedCol === 'TVChannels' && (
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formState.isLive)}
                        onChange={(e) => setField('isLive', e.target.checked)}
                      />
                      Live
                    </label>
                  )}
                  {selectedCol === 'Series' && (
                    <>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formState.isTrending)}
                          onChange={(e) => setField('isTrending', e.target.checked)}
                        />
                        Trending
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formState.isNew)}
                          onChange={(e) => setField('isNew', e.target.checked)}
                        />
                        New
                      </label>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSaving || Boolean(uploadProgress)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving to Firestore...' : `Save to ${selectedCol}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
