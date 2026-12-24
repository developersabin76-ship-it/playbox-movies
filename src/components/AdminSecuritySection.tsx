import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  UserCheck,
  Database,
  Download,
  AlertTriangle,
  Activity,
  RefreshCw,
  Server,
  FileCheck,
  CheckCircle2,
  XCircle,
  HardDrive,
  Cloud,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  firebaseProjectId,
  firestoreDatabaseId,
  firebaseStorageBucket,
  testFirestoreConnection,
} from '../services/firebase';
import { COLLECTION_NAMES, fetchCollectionInventory } from '../services/firebaseCatalogService';

const MONITORED_COLLECTIONS = [
  COLLECTION_NAMES.MOVIES,
  COLLECTION_NAMES.SERIES,
  COLLECTION_NAMES.SEASONS,
  COLLECTION_NAMES.EPISODES,
  COLLECTION_NAMES.TV_CHANNELS,
  COLLECTION_NAMES.RADIO_STATIONS,
  COLLECTION_NAMES.CATEGORIES,
  COLLECTION_NAMES.FOOTBALL_MATCHES,
  COLLECTION_NAMES.FOOTBALL_LEAGUES,
  COLLECTION_NAMES.FOOTBALL_TEAMS,
  COLLECTION_NAMES.FOOTBALL_VIDEOS,
  COLLECTION_NAMES.FOOTBALL_NEWS,
  COLLECTION_NAMES.ANNOUNCEMENTS,
  COLLECTION_NAMES.NOTIFICATIONS,
  COLLECTION_NAMES.APP_SETTINGS,
  COLLECTION_NAMES.MEMBERSHIP_SETTINGS,
  COLLECTION_NAMES.USER_SESSIONS,
  COLLECTION_NAMES.USERS,
  COLLECTION_NAMES.USER_FEEDBACK,
  COLLECTION_NAMES.CONTENT_REPORTS,
  COLLECTION_NAMES.ADMIN_USERS,
];

interface SystemStatusPayload {
  sqlite?: {
    connected: boolean;
    journalMode: string;
    path: string;
    tables: Record<string, number>;
  };
  tmdb?: {
    customKeyConfigured: boolean;
  };
  checkedAt?: string;
}

export const AdminSecuritySection: React.FC = () => {
  const { firebaseUser, isAdmin } = useAuth();
  const [metrics, setMetrics] = useState<any>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusPayload | null>(null);
  const [firestoreHealth, setFirestoreHealth] = useState<{ ok: boolean; error?: string } | null>(null);
  const [collectionCounts, setCollectionCounts] = useState<Record<string, number>>({});
  const [collectionErrors, setCollectionErrors] = useState<Record<string, string>>({});
  const [lastInventorySync, setLastInventorySync] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [securityEvents, setSecurityEvents] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fetchSecurityData = useCallback(async () => {
    setIsLoading(true);
    setNotice(null);
    try {
      const token = localStorage.getItem('lionel_auth_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const [sysRes, fbConn, metricsRes, logsRes, eventsRes, usersRes] = await Promise.allSettled([
        fetch('/api/system/status').then((r) => (r.ok ? r.json() : null)),
        testFirestoreConnection(),
        token ? fetch('/api/admin/metrics', { headers }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
        token ? fetch('/api/admin/audit-logs?limit=25', { headers }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
        token ? fetch('/api/admin/security-events?limit=25', { headers }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
        token ? fetch('/api/admin/users', { headers }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null),
      ]);

      if (sysRes.status === 'fulfilled' && sysRes.value) setSystemStatus(sysRes.value);
      if (fbConn.status === 'fulfilled') setFirestoreHealth(fbConn.value);
      if (metricsRes.status === 'fulfilled' && metricsRes.value && !metricsRes.value.error) {
        setMetrics(metricsRes.value);
      }
      if (logsRes.status === 'fulfilled' && logsRes.value?.logs) setAuditLogs(logsRes.value.logs);
      if (eventsRes.status === 'fulfilled' && eventsRes.value?.events) setSecurityEvents(eventsRes.value.events);
      if (usersRes.status === 'fulfilled' && usersRes.value?.users) setUsers(usersRes.value.users);

      if (isAdmin) {
        const inv = await fetchCollectionInventory(MONITORED_COLLECTIONS);
        setCollectionCounts(inv.counts);
        setCollectionErrors(inv.errors);
        setLastInventorySync(inv.checkedAt);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load live diagnostics.' });
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchSecurityData();
  }, [fetchSecurityData]);

  const handleExportBackup = async () => {
    setNotice(null);
    const token = localStorage.getItem('lionel_auth_token') || '';
    if (!token) {
      setNotice({ type: 'err', text: 'Sign in with an Express SQLite admin session to export the SQLite snapshot.' });
      return;
    }
    try {
      const res = await fetch('/api/admin/backup/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setNotice({ type: 'err', text: `Snapshot export failed (HTTP ${res.status}).` });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `playbox_sqlite_backup_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice({ type: 'ok', text: 'SQLite database snapshot downloaded.' });
    } catch {
      setNotice({ type: 'err', text: 'Unable to export SQLite database snapshot.' });
    }
  };

  const handleChangeRole = async (userId: string, newRole: string) => {
    setNotice(null);
    try {
      const token = localStorage.getItem('lionel_auth_token') || '';
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        setNotice({ type: 'ok', text: `User role updated to ${newRole}.` });
        void fetchSecurityData();
      } else {
        setNotice({ type: 'err', text: 'Failed to update user role.' });
      }
    } catch {
      setNotice({ type: 'err', text: 'Error updating user role.' });
    }
  };

  const sqliteTables = systemStatus?.sqlite?.tables || {};
  const errorEntries = Object.entries(collectionErrors);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950/70 to-slate-900 border border-indigo-900/50 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Hybrid Architecture Monitor
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              Firestore + SQLite3 ({systemStatus?.sqlite?.journalMode || 'WAL'})
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white tracking-wide">
            Database Architecture & Security Operations Center
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Live Firebase Firestore & Storage diagnostics, canonical collection inventory, SQLite health, audit logs, and role-based access control.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchSecurityData}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Run Diagnostics</span>
          </button>

          <button
            onClick={handleExportBackup}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export SQLite Snapshot</span>
          </button>
        </div>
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
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Firebase & SQLite Infrastructure Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-3xl bg-slate-900/90 border border-white/10 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Cloud className="w-4 h-4 text-cyan-400" />
              <span>Firebase Project & Cloud Services</span>
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                firestoreHealth?.ok
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {firestoreHealth?.ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
              {firestoreHealth?.ok ? 'Connected' : firestoreHealth ? 'Offline' : 'Checking'}
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-2 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Project ID</dt>
              <dd className="font-mono text-white truncate">{firebaseProjectId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Firestore Database ID</dt>
              <dd className="font-mono text-cyan-300 truncate">{firestoreDatabaseId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Storage Bucket</dt>
              <dd className="font-mono text-slate-200 truncate">{firebaseStorageBucket}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Firebase Auth Status</dt>
              <dd className="text-emerald-300 font-bold">
                {firebaseUser ? `${firebaseUser.email} (${isAdmin ? 'Verified Admin' : 'User'})` : 'Signed out'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Canonical Movies Collection</dt>
              <dd className="font-mono text-emerald-300">{COLLECTION_NAMES.MOVIES}</dd>
            </div>
          </dl>
        </div>

        <div className="p-5 rounded-3xl bg-slate-900/90 border border-white/10 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-purple-400" />
              <span>Express SQLite Backend Status</span>
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                systemStatus?.sqlite?.connected
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              <Server className="w-3 h-3" />
              {systemStatus?.sqlite?.connected ? 'Online (WAL)' : 'Unavailable'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {Object.entries(sqliteTables).length === 0 ? (
              <p className="col-span-3 text-xs text-slate-500 py-4">No SQLite table stats loaded yet.</p>
            ) : (
              Object.entries(sqliteTables).map(([tbl, count]) => (
                <div key={tbl} className="p-2 rounded-xl bg-slate-950 border border-white/10">
                  <p className="text-[10px] font-mono text-slate-400 truncate">{tbl}</p>
                  <p className="text-sm font-black text-white tabular-nums">{count}</p>
                </div>
              ))
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            TMDB custom server key: {systemStatus?.tmdb?.customKeyConfigured ? 'Configured via environment' : 'Not set in TMDB_API_KEY env'}
          </p>
        </div>
      </div>

      {/* Live Firestore Collection Inventory */}
      <div className="p-5 rounded-3xl bg-slate-900/90 border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-black text-white">Firestore Collection Inventory ({MONITORED_COLLECTIONS.length})</h3>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            {lastInventorySync ? `Last sync: ${new Date(lastInventorySync).toLocaleTimeString()}` : isAdmin ? 'Pending sync' : 'Requires verified admin sign-in'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {MONITORED_COLLECTIONS.map((col) => {
            const count = collectionCounts[col];
            const hasErr = Boolean(collectionErrors[col]);
            return (
              <div
                key={col}
                className={`p-3 rounded-2xl border text-xs ${
                  hasErr
                    ? 'bg-rose-950/40 border-rose-500/40'
                    : 'bg-slate-950 border-white/10'
                }`}
              >
                <p className="text-[10px] font-mono text-slate-400 truncate" title={col}>{col}</p>
                <p className="text-lg font-black text-white tabular-nums mt-0.5">
                  {hasErr ? 'ERR' : count === undefined ? '—' : count}
                </p>
              </div>
            );
          })}
        </div>

        {errorEntries.length > 0 && (
          <div className="p-3 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-[11px] text-rose-200 space-y-1">
            <p className="font-bold">Diagnostic Errors Detected:</p>
            {errorEntries.map(([col, msg]) => (
              <p key={col} className="font-mono">
                {col}: {msg}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <Database className="w-3.5 h-3.5 text-blue-400" /> SQLite Movies
          </span>
          <p className="text-xl font-black text-white">{metrics?.moviesCount ?? sqliteTables.movies ?? 0}</p>
          <span className="text-[10px] text-emerald-400 font-mono">
            {metrics?.moviesWithVideo ?? 0} with Active Video Links
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> SQLite Users
          </span>
          <p className="text-xl font-black text-white">{metrics?.usersCount ?? users.length ?? 0}</p>
          <span className="text-[10px] text-slate-400 font-mono">Firestore Users: {collectionCounts[COLLECTION_NAMES.USERS] ?? '—'}</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Security Events
          </span>
          <p className="text-xl font-black text-amber-400">{securityEvents.length}</p>
          <span className="text-[10px] text-slate-400 font-mono">Monitored & Logged</span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-purple-400" /> Audit Logged Actions
          </span>
          <p className="text-xl font-black text-white">{auditLogs.length}</p>
          <span className="text-[10px] text-purple-300 font-mono">Immutable Log Trail</span>
        </div>
      </div>

      {/* Live Audit Trail & Security Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-black text-white">Immutable Admin Audit Trail</h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Last 25 entries</span>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto no-scrollbar">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No recent administrative actions loaded (requires SQLite admin session).
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-blue-600/30 text-blue-300 border border-blue-500/30">
                        {log.action}
                      </span>
                      <span className="text-slate-300 font-bold">{log.username || 'Admin'}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Target: {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 12)}...)` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-black text-white">Security & Auth Events Monitor</h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">Failed logins & rate limits</span>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto no-scrollbar">
            {securityEvents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No suspicious security events detected.
              </div>
            ) : (
              securityEvents.map((evt) => (
                <div
                  key={evt.id}
                  className={`p-3 rounded-xl border flex items-start justify-between gap-2 text-xs ${
                    evt.severity === 'critical'
                      ? 'bg-red-950/40 border-red-800 text-red-200'
                      : 'bg-slate-950 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500/20 text-amber-400">
                        {evt.event_type}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">IP: {evt.ip_address}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{evt.details || 'Security event logged'}</p>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono shrink-0">
                    {new Date(evt.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* RBAC Table */}
      <div className="p-5 rounded-3xl bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-black text-white">SQLite Role-Based Access Control (RBAC)</h3>
          </div>
          <span className="text-xs text-slate-400">Admin • Editor • Moderator • User</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                <th className="pb-2.5">User</th>
                <th className="pb-2.5">Email</th>
                <th className="pb-2.5">Current Role</th>
                <th className="pb-2.5">Status</th>
                <th className="pb-2.5 text-right">Modify Permission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-500">
                    No SQLite users loaded (use Firebase Admin tab to manage Firestore AdminUsers).
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 font-bold text-white flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-blue-600/30 text-blue-300 flex items-center justify-center font-black text-xs">
                        {u.username[0].toUpperCase()}
                      </div>
                      <span>{u.username}</span>
                    </td>
                    <td className="py-3 text-slate-400 font-mono text-[11px]">{u.email}</td>
                    <td className="py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          u.role === 'admin'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            : u.role === 'editor'
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : u.role === 'moderator'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-400">
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => handleChangeRole(u.id, e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:border-blue-500 outline-none"
                      >
                        <option value="user">User</option>
                        <option value="moderator">Moderator</option>
                        <option value="editor">Editor</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
