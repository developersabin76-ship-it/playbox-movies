import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Database,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initializeOwnerAdminDocument } from '../services/firebaseUserService';
import firebaseConfigJson from '../../firebase-applet-config.json';

interface AdminOwnerRecoveryCardProps {
  portalToken?: string | null;
  contextLabel?: string;
}

export const AdminOwnerRecoveryCard: React.FC<AdminOwnerRecoveryCardProps> = ({
  portalToken,
  contextLabel = 'Admin Control Panel',
}) => {
  const { firebaseUser, isAdmin, adminDetails, openAuthModal, refreshUserState } = useAuth();
  const [busy, setBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleInitializeOwner = async () => {
    if (!firebaseUser) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await initializeOwnerAdminDocument(firebaseUser, portalToken);
      await refreshUserState(firebaseUser);
      if (res.isAdmin && res.uidDocExists) {
        setStatusMsg({
          type: 'ok',
          text: 'Verified! Your Firebase User UID is now registered as PLAYBOX Owner in Firestore.',
        });
      } else if (res.isAdmin) {
        setStatusMsg({
          type: 'ok',
          text: 'Owner session verified. Reloading administrator panels...',
        });
      } else {
        setStatusMsg({
          type: 'err',
          text:
            res.serverError ||
            'Public accounts cannot self-assign admin privileges in Firestore Security Rules. Add your UID document in Firebase Console using the exact values below.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || 'Unable to complete owner verification.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRecheck = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await refreshUserState(firebaseUser);
    } finally {
      setBusy(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="p-8 rounded-3xl ag-glass-blue border border-cyan-500/35 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-cyan-300 mx-auto" />
        <h2 className="text-lg font-black text-white">Verified Google Admin Sign-In Required</h2>
        <p className="text-xs text-slate-300 max-w-md mx-auto">
          Sign in with your Google owner account so PLAYBOX can verify your Firebase User UID against Firestore Security Rules for {contextLabel}.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>Continue with Google</span>
        </button>
      </div>
    );
  }

  const nowIso = new Date().toISOString();

  return (
    <div className="p-6 sm:p-8 rounded-3xl ag-glass-purple border border-rose-500/35 space-y-5 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6 text-rose-300" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white">Administrator Verification &amp; Owner Recovery</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Your Google account is signed in, but Firestore Security Rules verify admin authority by your Firebase Auth UID in <code className="text-cyan-300">/AdminUsers/{'{uid}'}</code>.
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase self-start sm:self-center border ${
            isAdmin
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {isAdmin ? 'Admin Verified' : 'UID Not Authorized'}
        </span>
      </div>

      {/* Live Auth Identity Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-slate-950/85 border border-white/10 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Authenticated Firebase User UID (Primary Admin Key)
          </span>
          <div className="flex items-center justify-between gap-2">
            <code className="text-cyan-300 font-mono text-[11px] break-all">{firebaseUser.uid}</code>
            <button
              type="button"
              onClick={() => copyValue('uid', firebaseUser.uid)}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedField === 'uid' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedField === 'uid' ? 'Copied' : 'Copy UID'}</span>
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-950/85 border border-white/10 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Signed-In Google Email &amp; Verification
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-white font-semibold">{firebaseUser.email || 'No email'}</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                firebaseUser.emailVerified
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {firebaseUser.emailVerified ? 'email_verified = true' : 'email_verified = false'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Firestore record <code className="text-slate-200">AdminUsers/{firebaseUser.uid}</code>:{' '}
            <strong className={adminDetails.uidDocExists ? 'text-emerald-300' : 'text-amber-300'}>
              {adminDetails.uidDocExists ? 'Present' : 'Missing'}
            </strong>
          </p>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/45 text-rose-200'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleInitializeOwner}
          disabled={busy}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
          <span>Verify Owner UID &amp; Initialize Access</span>
        </button>

        <button
          type="button"
          onClick={handleRecheck}
          disabled={busy}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>Re-Check Firestore Privileges</span>
        </button>
      </div>

      {/* Firebase Console Owner Recovery Instructions (zero security bypass) */}
      <div className="p-4 rounded-2xl bg-slate-950/90 border border-cyan-500/25 space-y-2.5 text-xs">
        <div className="flex items-center gap-2 text-cyan-300 font-black">
          <Database className="w-4 h-4" />
          <span>If using a new Google account: One-Time Owner Registration in Firebase Console</span>
        </div>
        <p className="text-slate-300 leading-relaxed">
          For security, ordinary public accounts cannot grant themselves admin permissions. If your current Google account is a new owner email, add one document in{' '}
          <strong>Firebase Console → Firestore Database</strong> (<code className="text-cyan-300">{firebaseConfigJson.firestoreDatabaseId}</code>):
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono bg-black/50 p-3 rounded-xl border border-white/10">
          <div>
            <span className="text-slate-400">Collection ID:</span>{' '}
            <span className="text-emerald-300">AdminUsers</span>
          </div>
          <div>
            <span className="text-slate-400">Document ID:</span>{' '}
            <span className="text-cyan-300 break-all">{firebaseUser.uid}</span>
          </div>
          <div className="sm:col-span-2 text-slate-200 space-y-0.5 pt-1 border-t border-white/10">
            <div><span className="text-slate-400">uid (string):</span> &quot;{firebaseUser.uid}&quot;</div>
            <div><span className="text-slate-400">email (string):</span> &quot;{firebaseUser.email || ''}&quot;</div>
            <div><span className="text-slate-400">role (string):</span> &quot;owner&quot;</div>
            <div><span className="text-slate-400">grantedAt (string):</span> &quot;{nowIso}&quot;</div>
          </div>
        </div>
        <p className="text-[11px] text-slate-400">
          Once saved, click <strong className="text-white">Re-Check Firestore Privileges</strong> above. Your UID will stay permanently authorized across logouts, refreshes, and future sign-ins.
        </p>
      </div>
    </div>
  );
};
