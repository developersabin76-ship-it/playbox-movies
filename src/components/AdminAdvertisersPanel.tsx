import React, { useEffect, useState, useCallback } from 'react';
import {
  Building2,
  Megaphone,
  CreditCard,
  BarChart3,
  CheckCircle2,
  XCircle,
  Pause,
  ShieldCheck,
  FileText,
  FlaskConical,
  Trash2,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AdAuditLogRecord,
  AdCampaignStatPoint,
  AdvertiserCampaign,
  AdvertiserPayment,
  AdvertiserProfile,
  AdvertiserReportRecord,
  CampaignAnalyticsResponse,
  E2EStepResult,
  adminApproveCampaign,
  adminRejectCampaign,
  adminSetCampaignStatus,
  adminVerifyPayment,
  fetchAdAnalytics,
  fetchAdAuditLogs,
  getEffectiveCampaignStatus,
  listAllAdvertisers,
  listAllCampaigns,
  listAllPayments,
  listAllReports,
  purgeSandboxTestEvents,
  runEndToEndAdvertiserPipelineTest,
  updateAdvertiserAccountStatus,
  writeAdAuditLog,
} from '../services/advertiserService';

interface AdminAdvertisersPanelProps {
  portalToken: string | null;
}

type AdminSubTab = 'campaigns' | 'payments' | 'advertisers' | 'reports_audit' | 'e2e_verify';

function badgeStyle(status: string): string {
  switch (status) {
    case 'APPROVED':
    case 'VERIFIED':
    case 'VALID':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35';
    case 'PENDING':
    case 'PENDING_REVIEW':
    case 'PENDING_VERIFICATION':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/35';
    case 'PAUSED':
      return 'bg-sky-500/15 text-sky-300 border-sky-400/35';
    case 'REJECTED':
    case 'SUSPENDED':
    case 'EXPIRED':
    case 'FILTERED_BOT':
      return 'bg-rose-500/15 text-rose-300 border-rose-400/35';
    default:
      return 'bg-slate-800 text-slate-300 border-white/10';
  }
}

export const AdminAdvertisersPanel: React.FC<AdminAdvertisersPanelProps> = ({ portalToken }) => {
  const { firebaseUser, isAdmin } = useAuth();
  const [subTab, setSubTab] = useState<AdminSubTab>('campaigns');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [advertisers, setAdvertisers] = useState<AdvertiserProfile[]>([]);
  const [campaigns, setCampaigns] = useState<AdvertiserCampaign[]>([]);
  const [payments, setPayments] = useState<AdvertiserPayment[]>([]);
  const [reports, setReports] = useState<AdvertiserReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdAuditLogRecord[]>([]);
  const [analytics, setAnalytics] = useState<CampaignAnalyticsResponse | null>(null);
  const [includeTestStats, setIncludeTestStats] = useState(false);

  // Rejection reason state
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // E2E Test Runner state
  const [runningE2E, setRunningE2E] = useState(false);
  const [e2eSteps, setE2eSteps] = useState<E2EStepResult[]>([]);
  const [e2ePassed, setE2ePassed] = useState<boolean | null>(null);
  const [e2eTestCampaignId, setE2eTestCampaignId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [advs, cmps, pays, reps, logs, stats] = await Promise.all([
        listAllAdvertisers().catch(() => []),
        listAllCampaigns().catch(() => []),
        listAllPayments().catch(() => []),
        listAllReports().catch(() => []),
        fetchAdAuditLogs(portalToken).catch(() => []),
        fetchAdAnalytics({ range: '30d', includeTest: includeTestStats, portalToken }).catch(() => null),
      ]);
      setAdvertisers(advs);
      setCampaigns(cmps);
      setPayments(pays);
      setReports(reps);
      setAuditLogs(logs);
      setAnalytics(stats);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load advertiser oversight data.' });
    } finally {
      setLoading(false);
    }
  }, [portalToken, includeTestStats]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const liveCampaigns = campaigns.filter((c) => !c.isTestCampaign);
  const activeCount = liveCampaigns.filter((c) => getEffectiveCampaignStatus(c) === 'APPROVED').length;
  const expiredCount = liveCampaigns.filter((c) => getEffectiveCampaignStatus(c) === 'EXPIRED').length;
  const pendingCampaignsCount = liveCampaigns.filter((c) => c.status === 'PENDING_REVIEW').length;
  const pendingPaymentsCount = payments.filter((p) => !p.isTestPayment && p.status === 'PENDING').length;

  const handleApproveCampaign = async (c: AdvertiserCampaign) => {
    try {
      await adminApproveCampaign(c.id, firebaseUser?.uid || 'admin', 'Approved via Admin Oversight');
      await writeAdAuditLog({
        action: 'CAMPAIGN_APPROVED',
        targetType: 'campaign',
        targetId: c.id,
        details: { campaignId: c.campaignId, advertiserId: c.advertiserId },
        portalToken,
      });
      setNotice({ type: 'ok', text: `Campaign ${c.campaignId} approved.` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to approve campaign.' });
    }
  };

  const handleConfirmRejectCampaign = async () => {
    if (!rejectTargetId) return;
    try {
      await adminRejectCampaign(rejectTargetId, rejectReason || 'Creative policy check failed.');
      await writeAdAuditLog({
        action: 'CAMPAIGN_REJECTED',
        targetType: 'campaign',
        targetId: rejectTargetId,
        details: { reason: rejectReason },
        portalToken,
      });
      setRejectTargetId(null);
      setRejectReason('');
      setNotice({ type: 'ok', text: 'Campaign rejected and advertiser notified.' });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to reject campaign.' });
    }
  };

  const handleVerifyPayment = async (p: AdvertiserPayment, decision: 'VERIFIED' | 'REJECTED') => {
    try {
      await adminVerifyPayment(p, decision, firebaseUser?.uid || 'admin');
      await writeAdAuditLog({
        action: decision === 'VERIFIED' ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
        targetType: 'payment',
        targetId: p.id,
        details: { paymentId: p.paymentId, campaignId: p.campaignId, amountUsd: p.amountUsd },
        portalToken,
      });
      setNotice({ type: 'ok', text: `Payment ${p.paymentId} marked as ${decision}.` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update payment.' });
    }
  };

  const handleRunE2E = async () => {
    if (!firebaseUser) {
      setNotice({
        type: 'err',
        text: 'Sign in with your verified Firebase Owner/Admin Google account first to write Firestore test documents.',
      });
      return;
    }
    setRunningE2E(true);
    setE2eSteps([]);
    setE2ePassed(null);
    try {
      const res = await runEndToEndAdvertiserPipelineTest({
        adminUid: firebaseUser.uid,
        adminEmail: firebaseUser.email || 'admin@playbox.local',
        portalToken,
      });
      setE2eSteps(res.steps);
      setE2ePassed(res.passedAll);
      setE2eTestCampaignId(res.testCampaignId);
      setIncludeTestStats(true);
      await loadAll();
    } finally {
      setRunningE2E(false);
    }
  };

  const handlePurgeTestStats = async () => {
    try {
      const res = await purgeSandboxTestEvents(portalToken);
      setNotice({
        type: 'ok',
        text: `Purged ${res.deletedEvents} sandbox test events and ${res.deletedDailyRows} sandbox daily rows. Live production metrics untouched.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to purge sandbox test data.' });
    }
  };

  const campaignStatMap = new Map<string, AdCampaignStatPoint>(
    (analytics?.byCampaign || []).map((row) => [row.campaignId, row])
  );

  return (
    <div className="space-y-6">
      {/* Header & Live Metrics Summary */}
      <div className="rounded-3xl bg-[#071127] border border-cyan-500/35 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-cyan-400" />
              <span>Advertisers, Campaigns, Billing &amp; Transparent Tracking</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Approve self-service campaigns, verify MoMo/Card/Bank payments, audit bot-filtered stats, and run E2E pipeline checks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-[#040918] border border-white/10 px-3 py-2 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={includeTestStats}
                onChange={(e) => setIncludeTestStats(e.target.checked)}
              />
              <span>Show Sandbox Test Metrics</span>
            </label>
            <button
              type="button"
              onClick={loadAll}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {!isAdmin && (
          <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Firestore writes require your verified Firebase Admin session in addition to the Admin Portal password. Sign in with your Owner/Admin Google account in Firebase CMS if Firestore actions return permission errors.
            </span>
          </div>
        )}

        {notice && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
              notice.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Advertisers</p>
            <p className="text-xl font-black text-white mt-0.5">{advertisers.filter((a) => !a.isTestAccount).length}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Live / Expired</p>
            <p className="text-xl font-black text-emerald-300 mt-0.5">
              {activeCount} <span className="text-xs text-slate-400">/ {expiredCount}</span>
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Pending Review</p>
            <p className="text-xl font-black text-amber-300 mt-0.5">
              {pendingCampaignsCount} cmp · {pendingPaymentsCount} pay
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Valid Impressions (30d)</p>
            <p className="text-xl font-black text-white mt-0.5">{(analytics?.summary.impressions || 0).toLocaleString()}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Valid Clicks (CTR)</p>
            <p className="text-xl font-black text-cyan-300 mt-0.5">
              {(analytics?.summary.clicks || 0).toLocaleString()} ({analytics?.summary.ctr ?? 0}%)
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#040918] border border-white/10">
            <p className="text-[11px] text-slate-400">Filtered Bot/Dup</p>
            <p className="text-xl font-black text-rose-300 mt-0.5">{(analytics?.summary.filteredEvents || 0).toLocaleString()}</p>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/10 pb-2">
        {[
          { id: 'campaigns', label: `Campaigns (${campaigns.length})`, icon: Megaphone },
          { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
          { id: 'advertisers', label: `Advertisers (${advertisers.length})`, icon: Building2 },
          { id: 'reports_audit', label: `Reports & Audit (${auditLogs.length})`, icon: FileText },
          { id: 'e2e_verify', label: 'E2E Pipeline Verifier', icon: FlaskConical },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as AdminSubTab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-cyan-500 text-slate-950 font-black'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* =====================================================
          SUB-TAB: CAMPAIGNS QUEUE & PERFORMANCE
         ===================================================== */}
      {subTab === 'campaigns' && (
        <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 pr-3">Campaign</th>
                <th className="py-2.5 pr-3">Advertiser</th>
                <th className="py-2.5 pr-3">Placement &amp; Dates</th>
                <th className="py-2.5 pr-3">Status &amp; Payment</th>
                <th className="py-2.5 pr-3">Imp / Clicks / CTR</th>
                <th className="py-2.5">Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {campaigns.map((c) => {
                const effStatus = getEffectiveCampaignStatus(c);
                const stats = campaignStatMap.get(c.id);
                return (
                  <tr key={c.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-white">{c.campaignName}</p>
                      <p className="font-mono text-[11px] text-cyan-300">
                        {c.campaignId} {c.isTestCampaign ? '· SANDBOX' : ''}
                      </p>
                      <a
                        href={c.destinationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Link
                      </a>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold">{c.advertiserName || '—'}</p>
                      <p className="font-mono text-[11px] text-slate-400">{c.advertiserId}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="uppercase font-semibold">{c.placement}</p>
                      <p className="text-[11px] text-slate-400">{c.startDate} → {c.endDate}</p>
                    </td>
                    <td className="py-3 pr-3 space-y-1">
                      <div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badgeStyle(effStatus)}`}>
                          {effStatus}
                        </span>
                      </div>
                      <div>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badgeStyle(c.paymentStatus)}`}>
                          PAY: {c.paymentStatus}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono">
                      {stats ? `${stats.impressions} / ${stats.clicks} (${stats.ctr}%)` : '0 / 0 (0%)'}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.status !== 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleApproveCampaign(c)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                        )}
                        {c.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminSetCampaignStatus(c.id, 'PAUSED');
                              await loadAll();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pause className="w-3 h-3" /> Pause
                          </button>
                        )}
                        {c.status !== 'REJECTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTargetId(c.id);
                              setRejectReason('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* =====================================================
          SUB-TAB: PAYMENT VERIFICATION QUEUE
         ===================================================== */}
      {subTab === 'payments' && (
        <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 pr-3">Payment ID</th>
                <th className="py-2.5 pr-3">Advertiser / Campaign</th>
                <th className="py-2.5 pr-3">Amount</th>
                <th className="py-2.5 pr-3">Method &amp; Ref</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-3 font-mono text-cyan-300">
                    {p.paymentId} {p.isTestPayment ? '· TEST' : ''}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-white">{p.campaignName || p.campaignId}</p>
                    <p className="font-mono text-[11px] text-slate-400">{p.advertiserId}</p>
                  </td>
                  <td className="py-3 pr-3">${p.amountUsd} / {p.amountRwf.toLocaleString()} RWF</td>
                  <td className="py-3 pr-3 font-mono uppercase">
                    {p.paymentMethod} · {p.transactionRef}
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badgeStyle(p.status)}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-3">
                    {p.status === 'PENDING' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleVerifyPayment(p, 'VERIFIED')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold cursor-pointer"
                        >
                          Verify Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyPayment(p, 'REJECTED')}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Reviewed {(p.verifiedAt || '').slice(0, 10)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* =====================================================
          SUB-TAB: ALL ADVERTISERS
         ===================================================== */}
      {subTab === 'advertisers' && (
        <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 pr-3">Advertiser ID</th>
                <th className="py-2.5 pr-3">Business &amp; Contact</th>
                <th className="py-2.5 pr-3">Email &amp; Phone</th>
                <th className="py-2.5 pr-3">Account Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {advertisers.map((a) => (
                <tr key={a.uid}>
                  <td className="py-3 pr-3 font-mono text-cyan-300">
                    {a.advertiserId} {a.isTestAccount ? '· TEST' : ''}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-bold text-white">{a.businessName}</p>
                    <p className="text-[11px] text-slate-400">{a.contactName} · {a.country || '—'}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <p>{a.email}</p>
                    <p className="text-[11px] text-slate-400">{a.phone || '—'}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badgeStyle(a.accountStatus)}`}>
                      {a.accountStatus}
                    </span>
                  </td>
                  <td className="py-3 flex items-center gap-1.5">
                    {a.accountStatus !== 'VERIFIED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateAdvertiserAccountStatus(a.uid, 'VERIFIED');
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 font-bold cursor-pointer"
                      >
                        Verify Account
                      </button>
                    )}
                    {a.accountStatus !== 'SUSPENDED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateAdvertiserAccountStatus(a.uid, 'SUSPENDED');
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold cursor-pointer"
                      >
                        Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* =====================================================
          SUB-TAB: REPORTS & IMMUTABLE AUDIT TRAIL
         ===================================================== */}
      {subTab === 'reports_audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-3">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" /> Advertiser Reports Archive
            </h3>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-400">No reports exported yet.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {reports.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-[#040918] border border-white/10 text-xs flex items-center justify-between">
                    <div>
                      <p className="font-bold text-white">
                        {r.reportId} ({r.format.toUpperCase()}) · {r.advertiserId}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {r.campaignName || 'All Campaigns'} · {r.dateRangeLabel}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="text-cyan-300">{r.impressions} imp / {r.clicks} clk</p>
                      <p className="text-[10px] text-slate-500">{(r.createdAt || '').slice(0, 10)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-3">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Immutable Admin &amp; Advertiser Audit Log
            </h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No audit entries logged yet.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-[#040918] border border-white/10 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-cyan-300">{log.action}</span>
                      <span className="font-mono text-[10px] text-slate-400">{log.createdAt}</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Actor: {log.actorRole} ({log.actorUid}) · Target: {log.targetType}/{log.targetId}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================
          SUB-TAB: ISOLATED END-TO-END PIPELINE TESTER
         ===================================================== */}
      {subTab === 'e2e_verify' && (
        <div className="rounded-3xl bg-[#070f23] border border-cyan-500/35 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-cyan-400" />
                <span>End-to-End Advertiser Pipeline Verification (Sandbox Mode)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Executes Registration → Purchase → Payment → Admin Payment Verification → Approval → Placement Eligibility → Bot &amp; Duplicate Filtering → Analytics &amp; Report Generation with strict <code className="text-cyan-300">isTestData = true</code> isolation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={runningE2E}
                onClick={handleRunE2E}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-60"
              >
                {runningE2E ? 'Running 8-Step Verification...' : 'Run Full E2E Pipeline Test'}
              </button>
              <button
                type="button"
                onClick={handlePurgeTestStats}
                className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Purge Sandbox Events</span>
              </button>
            </div>
          </div>

          {e2ePassed !== null && (
            <div
              className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between ${
                e2ePassed
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              <span>
                {e2ePassed
                  ? `ALL 8 STEPS PASSED — Test Campaign ${e2eTestCampaignId} verified end-to-end without polluting live stats.`
                  : 'One or more verification steps failed. Review step details below.'}
              </span>
            </div>
          )}

          {e2eSteps.length > 0 && (
            <div className="space-y-2.5">
              {e2eSteps.map((s) => (
                <div
                  key={s.step}
                  className="p-3.5 rounded-xl bg-[#040918] border border-white/10 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">
                      Step {s.step}: {s.name}
                    </p>
                    <p className="text-slate-400 mt-0.5">{s.detail}</p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded border text-[10px] font-black shrink-0 ${
                      s.passed
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    }`}
                  >
                    {s.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rejection Reason Modal */}
      {rejectTargetId && (
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#081228] border border-rose-500/40 p-5 space-y-4">
            <h3 className="text-base font-black text-white">Reject Campaign</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this campaign was rejected (visible to advertiser)..."
              className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTargetId(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectCampaign}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
