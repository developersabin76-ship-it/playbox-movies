import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Activity,
  BarChart3,
  Clock,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  ArrowUpDown,
  Crown,
  CheckCircle2,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AgasoUserProfile } from '../services/firebaseUserService';
import { UserSessionRecord } from '../types';
import {
  fetchAdminUsersBatch,
  fetchRecentUserSessions,
  fetchServerSectionAnalytics,
  formatDurationSeconds,
  ServerAnalyticsSummary,
  updateUserMembershipAdmin,
} from '../services/analyticsService';

type SortField = 'createdAt' | 'lastSeen' | 'totalActiveSeconds' | 'displayName';

const SECTION_LABELS: Record<string, string> = {
  home: 'Home',
  movies: 'Movies',
  series: 'Series',
  football: 'Football',
  livetv: 'Live TV',
  radio: 'FM Radio',
  search: 'Search',
  watchlist: 'Watchlists',
  membership: 'Membership',
  account: 'Account',
};

export const AdminAnalyticsPanel: React.FC = () => {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<AgasoUserProfile[]>([]);
  const [usersCursor, setUsersCursor] = useState<any | null>(null);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [serverStats, setServerStats] = useState<ServerAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Table Pagination
  const [queryText, setQueryText] = useState('');
  const [membershipFilter, setMembershipFilter] = useState<'ALL' | 'FREE' | 'PLUS'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [providerFilter, setProviderFilter] = useState<'ALL' | 'google' | 'password'>('ALL');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 12;

  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersBatch, recentSess, srv] = await Promise.all([
        fetchAdminUsersBatch(150),
        fetchRecentUserSessions(250),
        fetchServerSectionAnalytics(),
      ]);
      setUsers(usersBatch.items);
      setUsersCursor(usersBatch.lastDoc);
      setHasMoreUsers(usersBatch.hasMore);
      setSessions(recentSess);
      setServerStats(srv);
    } catch (err: any) {
      setError(err?.message || 'Failed to load analytics data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAnalytics();
    } else {
      setLoading(false);
    }
  }, [isAdmin]);

  const handleLoadMoreUsers = async () => {
    if (!hasMoreUsers || !usersCursor) return;
    const next = await fetchAdminUsersBatch(150, usersCursor);
    setUsers((prev) => {
      const seen = new Set(prev.map((u) => u.uid));
      return [...prev, ...next.items.filter((u) => !seen.has(u.uid))];
    });
    setUsersCursor(next.lastDoc);
    setHasMoreUsers(next.hasMore);
  };

  const handleToggleMembership = async (u: AgasoUserProfile) => {
    const nextPlan = u.membershipType === 'PLUS' ? 'FREE' : 'PLUS';
    setBusyUid(u.uid);
    try {
      await updateUserMembershipAdmin(u.uid, { membershipType: nextPlan, membershipStatus: 'ACTIVE' });
      setUsers((prev) =>
        prev.map((item) => (item.uid === u.uid ? { ...item, membershipType: nextPlan } : item))
      );
    } catch (err: any) {
      setError(err?.message || 'Could not update user plan.');
    } finally {
      setBusyUid(null);
    }
  };

  // Overview KPIs derived from loaded users & sessions
  const kpis = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const todayKey = new Date().toISOString().slice(0, 10);

    let regToday = 0;
    let regWeek = 0;
    let regMonth = 0;
    let dau = 0;
    let wau = 0;
    let mau = 0;
    let googleUsers = 0;
    let passwordUsers = 0;
    let onboarded = 0;

    for (const u of users) {
      const regStr = u.registrationDate || u.createdAt || '';
      const regMs = Date.parse(regStr);
      if (regStr.slice(0, 10) === todayKey) regToday += 1;
      if (!Number.isNaN(regMs)) {
        if (now - regMs <= 7 * dayMs) regWeek += 1;
        if (now - regMs <= 30 * dayMs) regMonth += 1;
      }

      const seenMs = Date.parse(u.lastSeen || u.updatedAt || regStr);
      if (!Number.isNaN(seenMs)) {
        if (now - seenMs <= dayMs) dau += 1;
        if (now - seenMs <= 7 * dayMs) wau += 1;
        if (now - seenMs <= 30 * dayMs) mau += 1;
      }

      if (u.authProvider === 'google') googleUsers += 1;
      else passwordUsers += 1;

      if (u.onboardingCompleted) onboarded += 1;
    }

    const totalUsers = users.length;
    const onboardingPct = totalUsers > 0 ? Math.round((onboarded / totalUsers) * 100) : 0;

    // 14-day registration trend
    const trendDays: Array<{ dayKey: string; count: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(now - i * dayMs);
      const dk = dt.toISOString().slice(0, 10);
      const count = users.filter((u) => (u.registrationDate || u.createdAt || '').slice(0, 10) === dk).length;
      trendDays.push({ dayKey: dk, count });
    }

    // Device categories & average session duration from recent sessions
    const deviceCounts = { mobile: 0, tablet: 0, desktop: 0 };
    let totalSessionSeconds = 0;
    for (const s of sessions) {
      if (s.deviceCategory === 'mobile') deviceCounts.mobile += 1;
      else if (s.deviceCategory === 'tablet') deviceCounts.tablet += 1;
      else deviceCounts.desktop += 1;
      totalSessionSeconds += Number(s.activeDurationSeconds) || 0;
    }
    const avgSessionSeconds = sessions.length > 0 ? Math.round(totalSessionSeconds / sessions.length) : 0;

    return {
      totalUsers,
      regToday,
      regWeek,
      regMonth,
      dau,
      wau,
      mau,
      googleUsers,
      passwordUsers,
      onboarded,
      onboardingPct,
      trendDays,
      deviceCounts,
      avgSessionSeconds,
    };
  }, [users, sessions]);

  const userLookup = useMemo(() => {
    const map = new Map<string, AgasoUserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    return map;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = users.filter((u) => {
      if (membershipFilter !== 'ALL' && (u.membershipType || 'FREE') !== membershipFilter) return false;
      if (statusFilter !== 'ALL' && (u.accountStatus || 'ACTIVE') !== statusFilter) return false;
      if (providerFilter !== 'ALL' && (u.authProvider || 'password') !== providerFilter) return false;
      if (q) {
        const hay = `${u.displayName} ${u.email} ${u.username}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'totalActiveSeconds') {
        cmp = (a.totalActiveSeconds || 0) - (b.totalActiveSeconds || 0);
      } else if (sortField === 'displayName') {
        cmp = (a.displayName || '').localeCompare(b.displayName || '');
      } else if (sortField === 'lastSeen') {
        cmp = (a.lastSeen || a.updatedAt || '').localeCompare(b.lastSeen || b.updatedAt || '');
      } else {
        cmp = (a.registrationDate || a.createdAt || '').localeCompare(b.registrationDate || b.createdAt || '');
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [users, queryText, membershipFilter, statusFilter, providerFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (!isAdmin) {
    return (
      <div className="p-6 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-3">
        <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
        <span>
          Administrator verification via Firebase Auth (`developersabin76@gmail.com`) is required to inspect user analytics and sessions.
        </span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span>Loading User Analytics, Sessions &amp; Section Telemetry...</span>
      </div>
    );
  }

  const sections = serverStats?.sections || [];
  const maxSectionHits = Math.max(1, ...sections.map((s) => s.totalHits));
  const maxRegTrend = Math.max(1, ...kpis.trendDays.map((d) => d.count));

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            <span>PLAYBOX User &amp; Platform Analytics</span>
          </h2>
          <p className="text-xs text-slate-400">
            Real-time registrations, active sessions, section engagement &amp; membership mix
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Analytics
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/45 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: 'Total Users', value: kpis.totalUsers, sub: hasMoreUsers ? 'Load more below' : 'Registered', color: 'text-white' },
          { label: 'New Today', value: kpis.regToday, sub: `${kpis.regWeek} this week`, color: 'text-cyan-300' },
          { label: 'New (30 Days)', value: kpis.regMonth, sub: `${kpis.onboardingPct}% onboarded`, color: 'text-blue-300' },
          { label: 'DAU (24h)', value: kpis.dau, sub: `WAU: ${kpis.wau}`, color: 'text-emerald-300' },
          { label: 'Avg Session', value: formatDurationSeconds(kpis.avgSessionSeconds), sub: `${sessions.length} recent sessions`, color: 'text-purple-300' },
          {
            label: 'Section Visits (30d)',
            value: serverStats?.totalHits || 0,
            sub: `${serverStats?.totalAuthHits || 0} auth · ${serverStats?.totalGuestHits || 0} guest`,
            color: 'text-sky-300',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="p-4 rounded-2xl bg-[#050915] border border-white/10 space-y-1"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {card.label}
            </span>
            <span className={`text-2xl font-black font-mono tabular-nums block ${card.color}`}>
              {card.value.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-400 block truncate">{card.sub}</span>
          </div>
        ))}
      </div>

      {/* Charts Grid: Section Popularity + Registration Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Section Engagement Chart */}
        <section className="lg:col-span-7 p-5 rounded-3xl bg-[#050915] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Section Engagement (Last 30 Days)</span>
            </h3>
            <span className="text-[11px] text-slate-400">Signed-in vs Guest</span>
          </div>

          {sections.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No section visits recorded yet. Browse tabs to populate live counts.
            </p>
          ) : (
            <div className="space-y-3">
              {sections.map((sec) => {
                const authPct = Math.round((sec.authHits / maxSectionHits) * 100);
                const guestPct = Math.round((sec.guestHits / maxSectionHits) * 100);
                return (
                  <div key={sec.section} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        {SECTION_LABELS[sec.section] || sec.section}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400 text-[11px]">
                        <strong className="text-white">{sec.totalHits}</strong> ({sec.authHits} auth / {sec.guestHits} guest)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden flex">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-blue-500"
                        style={{ width: `${authPct}%` }}
                      />
                      <div
                        className="h-full bg-purple-500/75"
                        style={{ width: `${guestPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Registration & Auth Mix Analytics */}
        <section className="lg:col-span-5 p-5 rounded-3xl bg-[#050915] border border-white/10 space-y-5">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-purple-400" />
            <span>Registration &amp; Conversion Insights</span>
          </h3>

          {/* Auth Provider Split */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">Google vs Email Registration</span>
              <span className="font-mono tabular-nums text-cyan-300 text-[11px]">
                {kpis.googleUsers} Google · {kpis.passwordUsers} Email
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-900 overflow-hidden flex">
              <div
                className="h-full bg-cyan-400"
                style={{
                  width: `${
                    kpis.totalUsers > 0 ? Math.round((kpis.googleUsers / kpis.totalUsers) * 100) : 0
                  }%`,
                }}
              />
              <div
                className="h-full bg-indigo-500"
                style={{
                  width: `${
                    kpis.totalUsers > 0 ? Math.round((kpis.passwordUsers / kpis.totalUsers) * 100) : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Onboarding Completion */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">Onboarding Completion Rate</span>
              <span className="font-mono tabular-nums text-emerald-300 font-bold">
                {kpis.onboardingPct}% ({kpis.onboarded}/{kpis.totalUsers})
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-emerald-400"
                style={{ width: `${kpis.onboardingPct}%` }}
              />
            </div>
          </div>

          {/* 14-day Registrations Bar Strip */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-300 block">
              Daily Registrations (Last 14 Days)
            </span>
            <div className="h-24 flex items-end gap-1 pt-2 border-b border-white/10 pb-1">
              {kpis.trendDays.map((d) => {
                const h = Math.max(6, Math.round((d.count / maxRegTrend) * 100));
                return (
                  <div
                    key={d.dayKey}
                    title={`${d.dayKey}: ${d.count} registrations`}
                    className="flex-1 flex flex-col items-center justify-end gap-1 group"
                  >
                    <div
                      className={`w-full rounded-t transition-all ${
                        d.count > 0 ? 'bg-gradient-to-t from-blue-600 to-cyan-400' : 'bg-white/10'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{kpis.trendDays[0]?.dayKey.slice(5)}</span>
              <span>Today</span>
            </div>
          </div>

          {/* Device Categories Breakdown */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <span className="text-xs font-semibold text-slate-300 block">
              Device Categories (Recent Sessions)
            </span>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Mobile', count: kpis.deviceCounts.mobile, Icon: Smartphone, color: 'text-cyan-300' },
                { label: 'Tablet', count: kpis.deviceCounts.tablet, Icon: Tablet, color: 'text-purple-300' },
                { label: 'Desktop', count: kpis.deviceCounts.desktop, Icon: Monitor, color: 'text-emerald-300' },
              ].map(({ label, count, Icon, color }) => {
                const pct = sessions.length > 0 ? Math.round((count / sessions.length) * 100) : 0;
                return (
                  <div key={label} className="p-2.5 rounded-xl bg-slate-950 border border-white/10">
                    <Icon className={`w-3.5 h-3.5 mx-auto mb-1 ${color}`} />
                    <p className="text-sm font-black text-white font-mono tabular-nums">{count}</p>
                    <p className="text-[10px] text-slate-400">{label} · {pct}%</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Daily Traffic Trend from SQLite */}
      {serverStats && serverStats.daily && serverStats.daily.length > 0 && (
        <section className="p-5 rounded-3xl bg-[#050915] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white">Daily Platform Traffic Trend</h3>
            <span className="text-[11px] font-mono text-slate-400">{serverStats.daily.length} active days</span>
          </div>
          <div className="h-24 flex items-end gap-1 pt-2 border-b border-white/10 pb-1">
            {(() => {
              const maxDay = Math.max(1, ...serverStats.daily.map((d) => d.totalHits));
              return serverStats.daily.slice(-21).map((d) => {
                const h = Math.max(6, Math.round((d.totalHits / maxDay) * 100));
                return (
                  <div
                    key={d.dayKey}
                    title={`${d.dayKey}: ${d.totalHits} visits (${d.authHits} auth / ${d.guestHits} guest)`}
                    className="flex-1 flex flex-col items-center justify-end"
                  >
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-cyan-500/80 to-blue-400/90"
                      style={{ height: `${h}%` }}
                    />
                  </div>
                );
              });
            })()}
          </div>
        </section>
      )}

      {/* User Directory */}
      <section className="p-5 rounded-3xl bg-[#050915] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-white">
            Registered Users Directory ({filteredUsers.length})
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name or email..."
                className="pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400"
              />
            </div>

            <select
              value={membershipFilter}
              onChange={(e) => {
                setMembershipFilter(e.target.value as any);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-slate-200 outline-none"
            >
              <option value="ALL">All Plans</option>
              <option value="FREE">PLAYBOX FREE</option>
              <option value="PLUS">PLAYBOX PLUS</option>
            </select>

            <select
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value as any);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-slate-200 outline-none"
            >
              <option value="ALL">All Sign-In Methods</option>
              <option value="google">Google</option>
              <option value="password">Email/Password</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-slate-200 outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('displayName');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    User <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('createdAt');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Registered <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('lastSeen');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Last Seen <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortField('totalActiveSeconds');
                      setSortAsc((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    Active Time <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">Admin Plan Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {pagedUsers.map((u) => {
                const isPlus = u.membershipType === 'PLUS';
                return (
                  <tr key={u.uid} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                            {(u.displayName || 'U').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate max-w-[180px]">{u.displayName}</p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[200px]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-300 capitalize">{u.authProvider || 'email'}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          isPlus
                            ? 'bg-purple-500/20 text-purple-200 border border-purple-400/50'
                            : 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/40'
                        }`}
                      >
                        <Crown className="w-2.5 h-2.5" />
                        {isPlus ? 'PLUS' : 'FREE'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-400 tabular-nums">
                      {(u.registrationDate || u.createdAt || '').slice(0, 10)}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300 tabular-nums">
                      {(u.lastSeen || u.updatedAt || '').slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-emerald-300 tabular-nums">
                      {formatDurationSeconds(u.totalActiveSeconds || 0)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={() => handleToggleMembership(u)}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        {busyUid === u.uid
                          ? 'Saving...'
                          : isPlus
                          ? 'Set FREE'
                          : 'Grant PLUS'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-2">
            {hasMoreUsers && (
              <button
                type="button"
                onClick={handleLoadMoreUsers}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-bold cursor-pointer"
              >
                Load More Users from Firestore
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Session Tracking Logs */}
      <section className="p-5 rounded-3xl bg-[#050915] border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-400" />
            <span>Recent User Sessions ({sessions.length})</span>
          </h3>
          <span className="text-[11px] text-slate-400">Bounded latest 250 active sessions</span>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            No authenticated session logs recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-2 px-3">User</th>
                  <th className="py-2 px-3">Device</th>
                  <th className="py-2 px-3">Session Start</th>
                  <th className="py-2 px-3">Active Duration</th>
                  <th className="py-2 px-3">Sections Visited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sessions.slice(0, 60).map((s) => {
                  const owner = userLookup.get(s.uid);
                  const DeviceIcon =
                    s.deviceCategory === 'mobile'
                      ? Smartphone
                      : s.deviceCategory === 'tablet'
                      ? Tablet
                      : Monitor;
                  return (
                    <tr key={s.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-white">
                          {owner?.displayName || owner?.email || s.uid.slice(0, 12)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-1.5 text-slate-300 capitalize">
                          <DeviceIcon className="w-3.5 h-3.5 text-cyan-400" />
                          {s.deviceCategory}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400 tabular-nums">
                        {s.sessionStart.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-300 tabular-nums">
                        {formatDurationSeconds(s.activeDurationSeconds)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1">
                          {(s.sectionsVisited || []).map((sec) => (
                            <span
                              key={sec}
                              className="px-2 py-0.5 rounded bg-blue-500/15 border border-blue-400/30 text-[10px] text-cyan-200 font-semibold"
                            >
                              {SECTION_LABELS[sec] || sec}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
