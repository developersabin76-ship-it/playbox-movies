import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Megaphone,
  Building2,
  BarChart3,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  ExternalLink,
  Calendar,
  Sparkles,
  Upload,
  Pause,
  Play,
  ArrowLeft,
  Eye,
  Lock,
  Filter,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HeaderAdBanner } from './HeaderAdBanner';
import { VideoAdOverlay } from './VideoAdOverlay';
import {
  AD_CTA_EFFECT_OPTIONS,
  AD_TRANSITION_OPTIONS,
  HeaderAdAccentTheme,
  HeaderAdButtonStyle,
  HeaderAdCtaEffect,
  HeaderAdTransitionStyle,
} from '../services/headerAdsService';
import { VideoAdDisplayStyle } from '../services/videoAdsService';
import {
  AD_PACKAGE_TIERS,
  AdvertiserCampaign,
  AdvertiserPayment,
  AdvertiserProfile,
  AdvertiserReportRecord,
  AdPaymentMethod,
  CampaignAnalyticsResponse,
  CampaignPlacement,
  campaignToHeaderAd,
  campaignToVideoAd,
  createOrUpdateCampaign,
  fetchAdAnalytics,
  fetchAdvertiserByUid,
  generateAndSaveCampaignReport,
  getEffectiveCampaignStatus,
  isValidHttpDestination,
  listMyCampaigns,
  listMyPayments,
  listMyReports,
  registerOrUpdateAdvertiser,
  submitCampaignPayment,
  uploadAdvertiserMediaAsset,
  adminSetCampaignStatus,
} from '../services/advertiserService';

interface AdvertiserPortalPageProps {
  onBackHome: () => void;
}

type PortalTab = 'analytics' | 'campaigns' | 'payments' | 'profile';
type DateRangeMode = 'today' | '7d' | '30d' | 'custom' | 'all';

function formatStatusColor(status: string): string {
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
    case 'FILTERED_DUPLICATE':
      return 'bg-sky-500/15 text-sky-300 border-sky-400/35';
    case 'REJECTED':
    case 'SUSPENDED':
    case 'EXPIRED':
    case 'FILTERED_BOT':
    case 'RATE_LIMITED':
      return 'bg-rose-500/15 text-rose-300 border-rose-400/35';
    default:
      return 'bg-slate-800 text-slate-300 border-white/10';
  }
}

export const AdvertiserPortalPage: React.FC<AdvertiserPortalPageProps> = ({ onBackHome }) => {
  const { firebaseUser, openAuthModal } = useAuth();

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [advertiser, setAdvertiser] = useState<AdvertiserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('analytics');
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Registration / Business profile form
  const [bizForm, setBizForm] = useState({
    businessName: '',
    contactName: '',
    email: '',
    phone: '',
    website: 'https://',
    industry: 'Retail & Consumer Goods',
    country: 'Rwanda',
    logoUrl: '',
    description: '',
  });
  const [savingBiz, setSavingBiz] = useState(false);

  // Campaigns, payments, reports
  const [campaigns, setCampaigns] = useState<AdvertiserCampaign[]>([]);
  const [payments, setPayments] = useState<AdvertiserPayment[]>([]);
  const [reports, setReports] = useState<AdvertiserReportRecord[]>([]);

  // Analytics state
  const [rangeMode, setRangeMode] = useState<DateRangeMode>('30d');
  const [customFrom, setCustomFrom] = useState(() =>
    new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10)
  );
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedCampaignFilter, setSelectedCampaignFilter] = useState<string>('');
  const [includeTestStats, setIncludeTestStats] = useState<boolean>(false);
  const [analytics, setAnalytics] = useState<CampaignAnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'pdf' | null>(null);

  // Campaign Builder Modal / Drawer state
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const defaultStart = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultEnd = useMemo(() => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10), []);

  const [campForm, setCampForm] = useState({
    pricingTier: AD_PACKAGE_TIERS[0].id,
    placement: 'header_banner' as CampaignPlacement,
    campaignName: '',
    title: '',
    promoMessage: '',
    description: '',
    destinationUrl: 'https://',
    ctaLabel: 'Visit Offer',
    ctaStyle: 'cyan' as HeaderAdButtonStyle,
    ctaEffect: 'pop' as HeaderAdCtaEffect,
    templateId: 'sponsored_business',
    accentTheme: 'cyan_blue' as HeaderAdAccentTheme,
    transitionStyle: 'slide' as HeaderAdTransitionStyle,
    displayStyle: 'split_cta' as VideoAdDisplayStyle,
    mediaType: 'banner' as 'banner' | 'video',
    logoUrl: '',
    posterUrl: '',
    videoUrl: '',
    durationSeconds: 10,
    startDate: defaultStart,
    endDate: defaultEnd,
    budgetUsd: 25,
    budgetRwf: 35000,
  });

  // Payment submission modal
  const [payingCampaign, setPayingCampaign] = useState<AdvertiserCampaign | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<AdPaymentMethod>('momo');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const loadAdvertiserData = useCallback(async () => {
    if (!firebaseUser) {
      setAdvertiser(null);
      setCampaigns([]);
      setPayments([]);
      setReports([]);
      return;
    }
    setLoadingProfile(true);
    try {
      const prof = await fetchAdvertiserByUid(firebaseUser.uid);
      setAdvertiser(prof);
      if (prof) {
        setBizForm({
          businessName: prof.businessName || '',
          contactName: prof.contactName || '',
          email: prof.email || firebaseUser.email || '',
          phone: prof.phone || '',
          website: prof.website || 'https://',
          industry: prof.industry || 'Retail & Consumer Goods',
          country: prof.country || 'Rwanda',
          logoUrl: prof.logoUrl || '',
          description: prof.description || '',
        });
        const [myCamps, myPays, myReps] = await Promise.all([
          listMyCampaigns(firebaseUser.uid),
          listMyPayments(firebaseUser.uid),
          listMyReports(firebaseUser.uid),
        ]);
        setCampaigns(myCamps);
        setPayments(myPays);
        setReports(myReps);
      } else {
        setBizForm((prev) => ({
          ...prev,
          contactName: firebaseUser.displayName || prev.contactName,
          email: firebaseUser.email || prev.email,
        }));
      }
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Unable to load advertiser data.' });
    } finally {
      setLoadingProfile(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadAdvertiserData();
  }, [loadAdvertiserData]);

  const loadAnalytics = useCallback(async () => {
    if (!firebaseUser || !advertiser) return;
    setLoadingAnalytics(true);
    try {
      const data = await fetchAdAnalytics({
        range: rangeMode,
        from: rangeMode === 'custom' ? customFrom : undefined,
        to: rangeMode === 'custom' ? customTo : undefined,
        campaignId: selectedCampaignFilter || undefined,
        includeTest: includeTestStats,
      });
      setAnalytics(data);
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Failed to load campaign statistics.' });
    } finally {
      setLoadingAnalytics(false);
    }
  }, [firebaseUser, advertiser, rangeMode, customFrom, customTo, selectedCampaignFilter, includeTestStats]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleSaveBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!bizForm.businessName.trim() || !bizForm.contactName.trim() || !bizForm.email.trim()) {
      setFeedbackBanner({ type: 'err', text: 'Business name, contact name, and email are required.' });
      return;
    }
    setSavingBiz(true);
    setFeedbackBanner(null);
    try {
      const cleanWebsite =
        bizForm.website.trim() === 'https://' || bizForm.website.trim() === ''
          ? ''
          : bizForm.website.trim();
      const saved = await registerOrUpdateAdvertiser(firebaseUser.uid, {
        businessName: bizForm.businessName,
        contactName: bizForm.contactName,
        email: bizForm.email,
        phone: bizForm.phone,
        website: cleanWebsite,
        industry: bizForm.industry,
        country: bizForm.country,
        logoUrl: bizForm.logoUrl,
        description: bizForm.description,
      });
      setAdvertiser(saved);
      setFeedbackBanner({
        type: 'ok',
        text: `Advertiser profile saved (${saved.advertiserId}). You can now launch campaigns.`,
      });
      await loadAdvertiserData();
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Failed to save advertiser profile.' });
    } finally {
      setSavingBiz(false);
    }
  };

  const handleAssetUpload = async (file: File, target: 'bizLogo' | 'campLogo' | 'campPoster' | 'campVideo') => {
    if (!firebaseUser) return;
    try {
      setUploadPct(5);
      const kind = target === 'campVideo' ? 'video' : target === 'campPoster' ? 'poster' : 'logo';
      const url = await uploadAdvertiserMediaAsset(firebaseUser.uid, file, kind, (pct) => setUploadPct(pct));
      if (target === 'bizLogo') setBizForm((p) => ({ ...p, logoUrl: url }));
      if (target === 'campLogo') setCampForm((p) => ({ ...p, logoUrl: url }));
      if (target === 'campPoster') setCampForm((p) => ({ ...p, posterUrl: url }));
      if (target === 'campVideo') setCampForm((p) => ({ ...p, videoUrl: url, mediaType: 'video' }));
      setFeedbackBanner({ type: 'ok', text: 'Creative asset uploaded securely.' });
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Asset upload failed.' });
    } finally {
      setUploadPct(null);
    }
  };

  const applyPricingTier = (tierId: string) => {
    const tier = AD_PACKAGE_TIERS.find((t) => t.id === tierId);
    if (!tier) return;
    const start = campForm.startDate || defaultStart;
    const end = new Date(new Date(start).getTime() + tier.days * 86400_000).toISOString().slice(0, 10);
    setCampForm((prev) => ({
      ...prev,
      pricingTier: tier.id,
      placement: tier.placement,
      endDate: end,
      budgetUsd: tier.priceUsd,
      budgetRwf: tier.priceRwf,
    }));
  };

  const handleSaveCampaign = async (submitForReview: boolean) => {
    if (!firebaseUser || !advertiser) return;
    if (!campForm.campaignName.trim() || !campForm.title.trim()) {
      setFeedbackBanner({ type: 'err', text: 'Campaign name and headline title are required.' });
      return;
    }
    if (!isValidHttpDestination(campForm.destinationUrl)) {
      setFeedbackBanner({ type: 'err', text: 'Destination URL must start with https:// or http://' });
      return;
    }
    if (campForm.endDate < campForm.startDate) {
      setFeedbackBanner({ type: 'err', text: 'Expiration date must be on or after the start date.' });
      return;
    }

    setSavingCampaign(true);
    setFeedbackBanner(null);
    try {
      const saved = await createOrUpdateCampaign({
        id: editingCampaignId || undefined,
        advertiserUid: firebaseUser.uid,
        advertiserId: advertiser.advertiserId,
        advertiserName: advertiser.businessName,
        campaignName: campForm.campaignName.trim(),
        title: campForm.title.trim(),
        promoMessage: campForm.promoMessage.trim(),
        description: campForm.description.trim(),
        destinationUrl: campForm.destinationUrl.trim(),
        ctaLabel: campForm.ctaLabel.trim() || 'Visit Offer',
        ctaStyle: campForm.ctaStyle,
        ctaEffect: campForm.ctaEffect,
        templateId: campForm.templateId,
        accentTheme: campForm.accentTheme,
        transitionStyle: campForm.transitionStyle,
        displayStyle: campForm.displayStyle,
        placement: campForm.placement,
        mediaType: campForm.mediaType,
        logoUrl: campForm.logoUrl.trim() || advertiser.logoUrl || '',
        posterUrl: campForm.posterUrl.trim(),
        imageUrl: campForm.posterUrl.trim() || advertiser.logoUrl || '',
        videoUrl: campForm.mediaType === 'video' ? campForm.videoUrl.trim() : '',
        durationSeconds: campForm.durationSeconds,
        priority: 15,
        startDate: campForm.startDate,
        endDate: campForm.endDate,
        pricingTier: campForm.pricingTier,
        budgetUsd: campForm.budgetUsd,
        budgetRwf: campForm.budgetRwf,
        status: submitForReview ? 'PENDING_REVIEW' : 'DRAFT',
        paymentStatus: 'UNPAID',
        isTestCampaign: false,
      });

      setIsBuilderOpen(false);
      setEditingCampaignId(null);
      await loadAdvertiserData();

      if (submitForReview) {
        setPayingCampaign(saved);
        setPaymentRef(`MOMO-${Date.now().toString().slice(-6)}`);
        setFeedbackBanner({
          type: 'ok',
          text: `Campaign ${saved.campaignId} created! Complete payment submission so PLAYBOX Admin can verify & activate it.`,
        });
      } else {
        setFeedbackBanner({ type: 'ok', text: `Draft campaign ${saved.campaignId} saved.` });
      }
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Unable to save campaign.' });
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !advertiser || !payingCampaign) return;
    if (!paymentRef.trim()) {
      setFeedbackBanner({ type: 'err', text: 'Please provide your payment transaction reference.' });
      return;
    }
    setSubmittingPayment(true);
    try {
      const pay = await submitCampaignPayment({
        advertiserUid: firebaseUser.uid,
        advertiserId: advertiser.advertiserId,
        campaignId: payingCampaign.id,
        campaignName: payingCampaign.campaignName,
        amountUsd: payingCampaign.budgetUsd || 25,
        amountRwf: payingCampaign.budgetRwf || 35000,
        currency: 'RWF',
        paymentMethod,
        transactionRef: paymentRef.trim(),
        notes: paymentNotes.trim() || undefined,
        isTestPayment: false,
      });
      setPayingCampaign(null);
      setPaymentRef('');
      setPaymentNotes('');
      await loadAdvertiserData();
      setFeedbackBanner({
        type: 'ok',
        text: `Payment ${pay.paymentId} submitted! Once PLAYBOX Admin verifies payment & approves the creative, your ad goes live automatically.`,
      });
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || 'Failed to record payment.' });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleDownloadReport = async (format: 'csv' | 'pdf') => {
    if (!advertiser || !analytics) return;
    setExportingFormat(format);
    try {
      const selectedCamp = campaigns.find((c) => c.id === selectedCampaignFilter) || null;
      await generateAndSaveCampaignReport({
        format,
        advertiser,
        analytics,
        campaigns,
        selectedCampaign: selectedCamp,
      });
      await loadAdvertiserData();
      setFeedbackBanner({
        type: 'ok',
        text: `${format.toUpperCase()} campaign report downloaded & archived to your account.`,
      });
    } catch (err: any) {
      setFeedbackBanner({ type: 'err', text: err?.message || `Failed to export ${format.toUpperCase()} report.` });
    } finally {
      setExportingFormat(null);
    }
  };

  const previewDraftCampaign: AdvertiserCampaign = useMemo(
    () => ({
      id: editingCampaignId || 'preview_draft',
      campaignId: 'PB-PREVIEW',
      advertiserUid: firebaseUser?.uid || 'preview',
      advertiserId: advertiser?.advertiserId || 'ADV-PREVIEW',
      advertiserName: advertiser?.businessName || 'Your Brand',
      campaignName: campForm.campaignName || 'Live Campaign Preview',
      title: campForm.title || 'Promote Your Business on PLAYBOX',
      promoMessage: campForm.promoMessage || 'Reach viewers across Movies, Live TV & Football',
      description: campForm.description,
      destinationUrl: campForm.destinationUrl || 'https://example.com',
      ctaLabel: campForm.ctaLabel || 'Visit Offer',
      ctaStyle: campForm.ctaStyle,
      ctaEffect: campForm.ctaEffect,
      templateId: campForm.templateId,
      accentTheme: campForm.accentTheme,
      transitionStyle: campForm.transitionStyle,
      displayStyle: campForm.displayStyle,
      placement: campForm.placement,
      mediaType: campForm.mediaType,
      logoUrl: campForm.logoUrl || advertiser?.logoUrl || '',
      posterUrl: campForm.posterUrl,
      imageUrl: campForm.posterUrl || advertiser?.logoUrl || '',
      videoUrl: campForm.videoUrl,
      durationSeconds: campForm.durationSeconds,
      startDate: campForm.startDate,
      endDate: campForm.endDate,
      status: 'APPROVED',
      paymentStatus: 'VERIFIED',
    }),
    [campForm, editingCampaignId, firebaseUser?.uid, advertiser]
  );

  // =========================================================
  // RENDER 1: PUBLIC LANDING VIEW (NOT SIGNED IN)
  // =========================================================
  if (!firebaseUser) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to PLAYBOX</span>
          </button>
        </div>

        <section className="rounded-3xl bg-gradient-to-br from-[#071530] via-[#040b1d] to-[#061826] border border-cyan-500/35 p-6 sm:p-10 shadow-2xl space-y-6">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold">
              <Megaphone className="w-3.5 h-3.5" />
              PLAYBOX Self-Service Advertising
            </span>
            <h1 className="text-2xl sm:text-4xl font-black text-white leading-tight">
              Reach Engaged Movie, Live TV, FM Radio &amp; Football Viewers in Real Time
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Launch animated Full HD header banners and non-intrusive video footer promotions directly inside PLAYBOX. Every impression and click is validated on our servers with bot filtering, duplicate protection, and downloadable PDF/CSV reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-sm shadow-lg shadow-cyan-950/40 cursor-pointer"
            >
              Create Advertiser Account
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-sm cursor-pointer"
            >
              Sign In with Google or Email
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {AD_PACKAGE_TIERS.map((tier) => (
            <div
              key={tier.id}
              className="rounded-2xl bg-[#070f23] border border-white/10 p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <p className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                  {tier.placement === 'both'
                    ? 'Dual Placement'
                    : tier.placement === 'header_banner'
                    ? 'Header Banner'
                    : 'Video Player Footer'}
                </p>
                <h2 className="text-lg font-black text-white">{tier.name}</h2>
                <p className="text-xs text-slate-400 leading-relaxed">{tier.tagline}</p>
              </div>
              <div className="pt-4 border-t border-white/10 flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-black text-white">${tier.priceUsd}</span>
                  <span className="text-xs text-slate-400 ml-2">({tier.priceRwf.toLocaleString()} RWF)</span>
                </div>
                <span className="text-xs font-semibold text-emerald-300">{tier.days} days</span>
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-2xl bg-[#070f23] border border-white/10 p-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Verified Server Tracking</h3>
            <p className="text-xs text-slate-400">
              No client-modifiable counters. Every view and click passes server bot filtering, cooldown deduplication, and burst rate limits.
            </p>
          </div>
          <div className="space-y-1.5">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-white">Transparent Reporting</h3>
            <p className="text-xs text-slate-400">
              Clear separation between total valid clicks and estimated unique daily clicks, exportable anytime as PDF or CSV.
            </p>
          </div>
          <div className="space-y-1.5">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Automatic Ad Activation</h3>
            <p className="text-xs text-slate-400">
              Once Admin approves your creative and verifies payment, your campaign automatically enters live rotation and expires on schedule.
            </p>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================
  // RENDER 2: LOADING PROFILE
  // =========================================================
  if (loadingProfile) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <div className="w-9 h-9 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin mx-auto" />
        <p className="text-sm text-slate-300">Loading your PLAYBOX Advertiser Portal...</p>
      </div>
    );
  }

  // =========================================================
  // RENDER 3: ADVERTISER REGISTRATION (FIRST-TIME BUSINESS SETUP)
  // =========================================================
  if (!advertiser) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <button
          type="button"
          onClick={onBackHome}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to PLAYBOX</span>
        </button>

        <div className="rounded-3xl bg-[#070f23] border border-cyan-500/35 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 uppercase tracking-wider">
              <Building2 className="w-4 h-4" />
              Complete Advertiser Registration
            </span>
            <h1 className="text-2xl font-black text-white">Create Your PLAYBOX Business Profile</h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Your account ({firebaseUser.email}) will receive a unique Advertiser ID for tracking campaigns, payment receipts, and transparent performance reports.
            </p>
          </div>

          {feedbackBanner && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium ${
                feedbackBanner.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              {feedbackBanner.text}
            </div>
          )}

          <form onSubmit={handleSaveBusinessProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Business / Brand Name *</label>
                <input
                  type="text"
                  required
                  value={bizForm.businessName}
                  onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
                  placeholder="e.g. Kigali Electronics Ltd"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Contact Person *</label>
                <input
                  type="text"
                  required
                  value={bizForm.contactName}
                  onChange={(e) => setBizForm({ ...bizForm, contactName: e.target.value })}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Business Email *</label>
                <input
                  type="email"
                  required
                  value={bizForm.email}
                  onChange={(e) => setBizForm({ ...bizForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Phone / WhatsApp</label>
                <input
                  type="text"
                  value={bizForm.phone}
                  onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
                  placeholder="+250 7XX XXX XXX"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Website / Landing URL</label>
                <input
                  type="url"
                  value={bizForm.website}
                  onChange={(e) => setBizForm({ ...bizForm, website: e.target.value })}
                  placeholder="https://yourbusiness.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1.5">Industry &amp; Country</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bizForm.industry}
                    onChange={(e) => setBizForm({ ...bizForm, industry: e.target.value })}
                    placeholder="Industry"
                    className="w-1/2 px-3 py-2.5 rounded-xl bg-[#040918] border border-white/15 text-sm text-white outline-none"
                  />
                  <input
                    type="text"
                    value={bizForm.country}
                    onChange={(e) => setBizForm({ ...bizForm, country: e.target.value })}
                    placeholder="Country"
                    className="w-1/2 px-3 py-2.5 rounded-xl bg-[#040918] border border-white/15 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1.5">Business Description</label>
              <textarea
                rows={3}
                value={bizForm.description}
                onChange={(e) => setBizForm({ ...bizForm, description: e.target.value })}
                placeholder="Briefly describe your products, services, or target promotions..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#040918] border border-white/15 focus:border-cyan-400 text-sm text-white outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingBiz}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-60"
            >
              {savingBiz ? 'Creating Advertiser Account...' : 'Register & Open Advertiser Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================
  // RENDER 4: AUTHENTICATED ADVERTISER DASHBOARD
  // =========================================================
  const maxDailyImp = Math.max(1, ...(analytics?.dailySeries || []).map((d) => d.impressions));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Identity & Actions Bar */}
      <div className="rounded-3xl bg-gradient-to-r from-[#08152f] via-[#060f24] to-[#08182a] border border-cyan-500/35 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
            {advertiser.logoUrl ? (
              <img src={advertiser.logoUrl} alt={advertiser.businessName} className="w-full h-full object-contain p-1" />
            ) : (
              <Megaphone className="w-6 h-6 text-cyan-300" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-white truncate">{advertiser.businessName}</h1>
              <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-cyan-300">
                {advertiser.advertiserId}
              </span>
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${formatStatusColor(advertiser.accountStatus)}`}>
                {advertiser.accountStatus}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {advertiser.contactName} · {advertiser.email} · Transparent Server-Validated Analytics
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingCampaignId(null);
              setActiveTab('campaigns');
              setIsBuilderOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 hover:from-cyan-300 hover:to-blue-500 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Ad Campaign</span>
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to PLAYBOX</span>
          </button>
        </div>
      </div>

      {advertiser.accountStatus === 'SUSPENDED' && (
        <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Your advertiser account is currently suspended. Contact PLAYBOX support to restore delivery.</span>
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-white/70 hover:text-white font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/10 pb-2">
        {[
          { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
          { id: 'campaigns', label: `Campaigns (${campaigns.length})`, icon: Megaphone },
          { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
          { id: 'profile', label: 'Business Profile', icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as PortalTab)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-cyan-500 text-slate-950 font-black'
                  : 'bg-[#081126] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* =========================================================
          TAB 1: ANALYTICS & TRANSPARENT REPORTS
         ========================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Filters & Export Bar */}
          <div className="rounded-2xl bg-[#070f23] border border-white/10 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-400 inline-flex items-center gap-1 mr-1">
                <Filter className="w-3.5 h-3.5 text-cyan-400" /> Range:
              </span>
              {[
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom Range' },
                { id: 'all', label: 'All Time' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRangeMode(r.id as DateRangeMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    rangeMode === r.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                      : 'bg-[#040918] text-slate-300 border border-white/10 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}

              {rangeMode === 'custom' && (
                <div className="flex items-center gap-2 ml-1">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[#040918] border border-white/15 text-xs text-white"
                  />
                  <span className="text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[#040918] border border-white/15 text-xs text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedCampaignFilter}
                onChange={(e) => setSelectedCampaignFilter(e.target.value)}
                aria-label="Filter by campaign"
                className="px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
              >
                <option value="">All My Campaigns</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.campaignName} ({c.campaignId})
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer px-2.5 py-1.5 rounded-lg bg-[#040918] border border-white/10">
                <input
                  type="checkbox"
                  checked={includeTestStats}
                  onChange={(e) => setIncludeTestStats(e.target.checked)}
                />
                <span>Sandbox Test Data</span>
              </label>

              <button
                type="button"
                disabled={Boolean(exportingFormat) || !analytics}
                onClick={() => handleDownloadReport('csv')}
                className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exportingFormat === 'csv' ? 'Exporting...' : 'Download CSV'}</span>
              </button>

              <button
                type="button"
                disabled={Boolean(exportingFormat) || !analytics}
                onClick={() => handleDownloadReport('pdf')}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{exportingFormat === 'pdf' ? 'Building PDF...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>

          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#070f23] border border-white/10">
              <p className="text-xs text-slate-400 font-semibold">Valid Impressions</p>
              <p className="text-2xl sm:text-3xl font-black text-white mt-1">
                {loadingAnalytics ? '—' : (analytics?.summary.impressions || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Bot &amp; duplicate views excluded</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#070f23] border border-white/10">
              <p className="text-xs text-slate-400 font-semibold">Total Valid Clicks</p>
              <p className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1">
                {loadingAnalytics ? '—' : (analytics?.summary.clicks || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-cyan-400/80 mt-1">CTR: {analytics?.summary.ctr ?? 0}%</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#070f23] border border-white/10">
              <p className="text-xs text-slate-400 font-semibold">Estimated Unique Clicks</p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-300 mt-1">
                {loadingAnalytics ? '—' : (analytics?.summary.uniqueClicksEstimated || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-emerald-400/80 mt-1">
                Unique CTR: {analytics?.summary.uniqueCtr ?? 0}% (1 per visitor/day)
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-[#070f23] border border-white/10">
              <p className="text-xs text-slate-400 font-semibold">Filtered Invalid Events</p>
              <p className="text-2xl sm:text-3xl font-black text-amber-300 mt-1">
                {loadingAnalytics ? '—' : (analytics?.summary.filteredEvents || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Bots, rapid duplicates &amp; rate limits</p>
            </div>
          </div>

          {/* Daily Chart + Placement Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-white">Daily Impressions &amp; Clicks</h2>
                <span className="text-xs text-slate-400">
                  {analytics?.range.fromDay || '—'} to {analytics?.range.toDay || '—'}
                </span>
              </div>

              {!analytics || analytics.dailySeries.length === 0 ? (
                <div className="h-44 rounded-xl bg-[#040918] border border-white/5 flex flex-col items-center justify-center text-center p-4">
                  <BarChart3 className="w-7 h-7 text-slate-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-300">No verified events recorded yet in this date range.</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Statistics update automatically as visitors view or click your active campaigns.
                  </p>
                </div>
              ) : (
                <div className="h-48 flex items-end gap-2 pt-4 overflow-x-auto pb-1">
                  {analytics.dailySeries.map((day) => {
                    const impHeight = Math.max(8, Math.round((day.impressions / maxDailyImp) * 100));
                    return (
                      <div key={day.dayKey} className="flex-1 min-w-[44px] flex flex-col items-center gap-1.5 group">
                        <div className="w-full flex items-end justify-center gap-1 h-36">
                          <div
                            title={`${day.dayKey}: ${day.impressions} impressions`}
                            className="w-3.5 sm:w-4 rounded-t bg-gradient-to-t from-blue-600 to-cyan-400 transition-all"
                            style={{ height: `${impHeight}%` }}
                          />
                          <div
                            title={`${day.dayKey}: ${day.clicks} clicks`}
                            className="w-2.5 sm:w-3 rounded-t bg-emerald-400 transition-all"
                            style={{
                              height: `${day.clicks > 0 ? Math.max(10, Math.round((day.clicks / maxDailyImp) * 100)) : 2}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{day.dayKey.slice(5)}</span>
                        <span className="text-[10px] text-slate-300 font-semibold">
                          {day.impressions}/{day.clicks}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-4">
              <h2 className="text-sm font-black text-white">Performance by Placement</h2>
              {!analytics || analytics.byPlacement.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No placement data yet.</p>
              ) : (
                <div className="space-y-3">
                  {analytics.byPlacement.map((p) => (
                    <div key={p.placement} className="p-3.5 rounded-xl bg-[#040918] border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white uppercase">
                          {p.placement === 'header_banner'
                            ? 'Header Banner'
                            : p.placement === 'video_footer'
                            ? 'Video Footer'
                            : p.placement}
                        </span>
                        <span className="text-xs font-bold text-cyan-300">{p.ctr}% CTR</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{p.impressions.toLocaleString()} impressions</span>
                        <span>{p.clicks.toLocaleString()} clicks ({p.uniqueClicksEstimated} uniq)</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Transparent Validation Event Audit Log */}
          <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-white">Transparent Validation Event Log</h2>
                <p className="text-xs text-slate-400">
                  Real server-verified events (visitor PII omitted; bot and duplicate protection statuses shown openly).
                </p>
              </div>
              <span className="text-[11px] text-slate-400">Showing latest {analytics?.recentEvents.length || 0} events</span>
            </div>

            {!analytics || analytics.recentEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No events logged in this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 pr-3">Campaign ID</th>
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Placement</th>
                      <th className="py-2 pr-3">Validation</th>
                      <th className="py-2 pr-3">Unique Click?</th>
                      <th className="py-2">Timestamp (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {analytics.recentEvents.slice(0, 25).map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 pr-3 font-mono">{ev.campaignId}</td>
                        <td className="py-2 pr-3 capitalize">{ev.eventType}</td>
                        <td className="py-2 pr-3">{ev.placement}</td>
                        <td className="py-2 pr-3">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${formatStatusColor(ev.validationStatus)}`}>
                            {ev.validationStatus}
                          </span>
                        </td>
                        <td className="py-2 pr-3">{ev.eventType === 'click' ? (ev.isUniqueEstimated ? 'Yes' : 'Repeat') : '—'}</td>
                        <td className="py-2 text-slate-400 font-mono">{ev.createdAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Archive of Generated PDF/CSV Reports */}
          {reports.length > 0 && (
            <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-3">
              <h2 className="text-sm font-black text-white">Downloaded Report History</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {reports.slice(0, 6).map((rep) => (
                  <div key={rep.id} className="p-3.5 rounded-xl bg-[#040918] border border-white/10 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-cyan-300">{rep.reportId}</span>
                      <span className="uppercase font-black text-slate-200">{rep.format}</span>
                    </div>
                    <p className="font-semibold text-white truncate">{rep.campaignName || 'All Campaigns'}</p>
                    <p className="text-[11px] text-slate-400">{rep.dateRangeLabel}</p>
                    <p className="text-[11px] text-slate-300">
                      {rep.impressions} imp · {rep.clicks} clicks · {rep.ctr ?? 0}% CTR
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 2: CAMPAIGNS MANAGEMENT & CREATOR
         ========================================================= */}
      {activeTab === 'campaigns' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white">Your Advertising Campaigns</h2>
              <p className="text-xs text-slate-400">
                Campaigns activate automatically inside PLAYBOX once payment is verified and Admin approves creative.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCampaignId(null);
                setIsBuilderOpen((v) => !v);
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBuilderOpen ? 'Close Builder' : 'Create New Campaign'}</span>
            </button>
          </div>

          {isBuilderOpen && (
            <div className="rounded-3xl bg-[#070f23] border border-cyan-500/40 p-5 sm:p-7 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-base font-black text-white">Campaign Designer &amp; Schedule</h3>
                <span className="text-xs text-cyan-300 font-bold">
                  Package Budget: ${campForm.budgetUsd} ({campForm.budgetRwf.toLocaleString()} RWF)
                </span>
              </div>

              {/* Package Picker */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {AD_PACKAGE_TIERS.map((tier) => {
                  const selected = campForm.pricingTier === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => applyPricingTier(tier.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400 text-white'
                          : 'bg-[#040918] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black">{tier.name}</span>
                        <span className="text-xs font-black text-cyan-300">${tier.priceUsd}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{tier.tagline}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Campaign Name *</label>
                  <input
                    type="text"
                    value={campForm.campaignName}
                    onChange={(e) => setCampForm({ ...campForm, campaignName: e.target.value })}
                    placeholder="e.g. Holiday Cinema Sale"
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Headline Text *</label>
                  <input
                    type="text"
                    value={campForm.title}
                    onChange={(e) => setCampForm({ ...campForm, title: e.target.value })}
                    placeholder="Short bold ad headline"
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Promotional Subtitle</label>
                  <input
                    type="text"
                    value={campForm.promoMessage}
                    onChange={(e) => setCampForm({ ...campForm, promoMessage: e.target.value })}
                    placeholder="Offer details displayed on banner"
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Destination URL *</label>
                  <input
                    type="url"
                    value={campForm.destinationUrl}
                    onChange={(e) => setCampForm({ ...campForm, destinationUrl: e.target.value })}
                    placeholder="https://yourwebsite.com/offer"
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Placement</label>
                  <select
                    value={campForm.placement}
                    onChange={(e) => setCampForm({ ...campForm, placement: e.target.value as CampaignPlacement })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                  >
                    <option value="header_banner">Header Banner</option>
                    <option value="video_footer">Video Player Footer</option>
                    <option value="both">Both Placements (Header + Video)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Button Label &amp; Motion Effect</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={campForm.ctaLabel}
                      onChange={(e) => setCampForm({ ...campForm, ctaLabel: e.target.value })}
                      className="w-1/2 px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                    />
                    <select
                      value={campForm.ctaEffect}
                      onChange={(e) => setCampForm({ ...campForm, ctaEffect: e.target.value as HeaderAdCtaEffect })}
                      className="w-1/2 px-2.5 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
                    >
                      {AD_CTA_EFFECT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Accent Theme</label>
                  <select
                    value={campForm.accentTheme}
                    onChange={(e) => setCampForm({ ...campForm, accentTheme: e.target.value as HeaderAdAccentTheme })}
                    className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
                  >
                    <option value="cyan_blue">Cyan Neon Blue</option>
                    <option value="emerald_cyan">Emerald Electric</option>
                    <option value="purple_blue">Violet Aurora</option>
                    <option value="gold_emerald">Gold Cinema</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Transition &amp; Duration</label>
                  <div className="flex gap-2">
                    <select
                      value={campForm.transitionStyle}
                      onChange={(e) => setCampForm({ ...campForm, transitionStyle: e.target.value as HeaderAdTransitionStyle })}
                      className="w-2/3 px-2.5 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
                    >
                      {AD_TRANSITION_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={4}
                      max={60}
                      value={campForm.durationSeconds}
                      onChange={(e) => setCampForm({ ...campForm, durationSeconds: Number(e.target.value) || 10 })}
                      className="w-1/3 px-2.5 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-200 block mb-1">Schedule (Start → Expire)</label>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={campForm.startDate}
                      onChange={(e) => setCampForm({ ...campForm, startDate: e.target.value })}
                      className="w-1/2 px-2 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
                    />
                    <input
                      type="date"
                      value={campForm.endDate}
                      onChange={(e) => setCampForm({ ...campForm, endDate: e.target.value })}
                      className="w-1/2 px-2 py-2 rounded-xl bg-[#040918] border border-white/15 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Creative Media Uploads */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl bg-[#040918] border border-white/10">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-200 block">Brand Logo URL / Upload</label>
                  <input
                    type="text"
                    value={campForm.logoUrl}
                    onChange={(e) => setCampForm({ ...campForm, logoUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#081126] border border-white/10 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 cursor-pointer hover:text-cyan-200">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Logo Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleAssetUpload(f, 'campLogo');
                      }}
                    />
                  </label>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-200 block">Banner Poster Image URL / Upload</label>
                  <input
                    type="text"
                    value={campForm.posterUrl}
                    onChange={(e) => setCampForm({ ...campForm, posterUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#081126] border border-white/10 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 cursor-pointer hover:text-cyan-200">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Poster Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleAssetUpload(f, 'campPoster');
                      }}
                    />
                  </label>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-200 block">Promo Video MP4/WebM (Optional)</label>
                  <input
                    type="text"
                    value={campForm.videoUrl}
                    onChange={(e) =>
                      setCampForm({
                        ...campForm,
                        videoUrl: e.target.value,
                        mediaType: e.target.value.trim() ? 'video' : 'banner',
                      })
                    }
                    placeholder="https://.../promo.mp4"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#081126] border border-white/10 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 cursor-pointer hover:text-cyan-200">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload MP4 / WebM ({uploadPct !== null ? `${uploadPct}%` : 'max 40MB'})</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleAssetUpload(f, 'campVideo');
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Live Placement Preview */}
              <div className="space-y-3 p-4 rounded-2xl bg-[#040918] border border-white/10">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Eye className="w-4 h-4 text-cyan-400" />
                  <span>Live PLAYBOX Placement Preview (Does Not Count Impressions)</span>
                </div>
                {(campForm.placement === 'header_banner' || campForm.placement === 'both') && (
                  <div className="space-y-1">
                    <p className="text-[11px] text-slate-400">Header Banner Preview:</p>
                    <HeaderAdBanner previewAd={campaignToHeaderAd(previewDraftCampaign)} variant="desktop" />
                  </div>
                )}
                {(campForm.placement === 'video_footer' || campForm.placement === 'both') && (
                  <div className="space-y-1">
                    <p className="text-[11px] text-slate-400">Docked Video Footer Preview:</p>
                    <VideoAdOverlay
                      category="movie"
                      isPlaying={false}
                      previewAd={campaignToVideoAd(previewDraftCampaign)}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={savingCampaign}
                  onClick={() => handleSaveCampaign(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={savingCampaign}
                  onClick={() => handleSaveCampaign(true)}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingCampaign ? 'Submitting...' : 'Submit Campaign & Proceed to Payment'}
                </button>
              </div>
            </div>
          )}

          {/* Campaign List */}
          {campaigns.length === 0 ? (
            <div className="rounded-2xl bg-[#070f23] border border-white/10 p-10 text-center space-y-3">
              <Megaphone className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-white">No campaigns created yet</p>
              <p className="text-xs text-slate-400">Click &quot;Create New Campaign&quot; above to launch your first PLAYBOX promotion.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {campaigns.map((c) => {
                const effStatus = getEffectiveCampaignStatus(c);
                return (
                  <div key={c.id} className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-cyan-300">{c.campaignId}</span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${formatStatusColor(effStatus)}`}>
                            {effStatus}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${formatStatusColor(c.paymentStatus)}`}>
                            PAY: {c.paymentStatus}
                          </span>
                        </div>
                        <h3 className="text-base font-black text-white mt-1 truncate">{c.campaignName}</h3>
                        <p className="text-xs text-slate-300 truncate">{c.title}</p>
                      </div>
                      <span className="text-xs font-bold text-slate-300 whitespace-nowrap">
                        ${c.budgetUsd || 0}
                      </span>
                    </div>

                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                        {c.startDate} → {c.endDate}
                      </span>
                      <span>Placement: {c.placement}</span>
                    </div>

                    {c.rejectionReason && effStatus === 'REJECTED' && (
                      <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-lg p-2">
                        Admin feedback: {c.rejectionReason}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <a
                        href={c.destinationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 truncate max-w-[220px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{c.destinationUrl}</span>
                      </a>

                      <div className="flex items-center gap-2">
                        {c.paymentStatus === 'UNPAID' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayingCampaign(c);
                              setPaymentRef(`MOMO-${Date.now().toString().slice(-6)}`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                          >
                            Pay Now
                          </button>
                        )}
                        {c.status === 'APPROVED' && effStatus !== 'EXPIRED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminSetCampaignStatus(c.id, 'PAUSED');
                              await loadAdvertiserData();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pause className="w-3 h-3" /> Pause
                          </button>
                        )}
                        {c.status === 'PAUSED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminSetCampaignStatus(c.id, 'PENDING_REVIEW');
                              await loadAdvertiserData();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> Request Resume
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
      )}

      {/* =========================================================
          TAB 3: PAYMENT HISTORY
         ========================================================= */}
      {activeTab === 'payments' && (
        <div className="rounded-2xl bg-[#070f23] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black text-white">Payment History &amp; Receipts</h2>
              <p className="text-xs text-slate-400">All campaign invoices and admin payment verification records.</p>
            </div>
          </div>

          {payments.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No payment transactions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 pr-3">Payment ID</th>
                    <th className="py-2.5 pr-3">Campaign</th>
                    <th className="py-2.5 pr-3">Amount</th>
                    <th className="py-2.5 pr-3">Method &amp; Ref</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-200">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-3 font-mono text-cyan-300">{p.paymentId}</td>
                      <td className="py-3 pr-3 font-semibold">{p.campaignName || p.campaignId}</td>
                      <td className="py-3 pr-3">
                        ${p.amountUsd} ({p.amountRwf.toLocaleString()} RWF)
                      </td>
                      <td className="py-3 pr-3 uppercase font-mono">
                        {p.paymentMethod} · {p.transactionRef}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${formatStatusColor(p.status)}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 text-slate-400">{(p.createdAt || '').slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          TAB 4: BUSINESS PROFILE SETTINGS
         ========================================================= */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveBusinessProfile} className="rounded-2xl bg-[#070f23] border border-white/10 p-6 space-y-4 max-w-3xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-base font-black text-white">Business Profile Details</h2>
              <p className="text-xs text-slate-400">Advertiser ID: {advertiser.advertiserId}</p>
            </div>
            <span className={`px-2.5 py-1 rounded-md border text-xs font-bold ${formatStatusColor(advertiser.accountStatus)}`}>
              {advertiser.accountStatus}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Business Name</label>
              <input
                type="text"
                required
                value={bizForm.businessName}
                onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Contact Name</label>
              <input
                type="text"
                required
                value={bizForm.contactName}
                onChange={(e) => setBizForm({ ...bizForm, contactName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Phone / WhatsApp</label>
              <input
                type="text"
                value={bizForm.phone}
                onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Website</label>
              <input
                type="text"
                value={bizForm.website}
                onChange={(e) => setBizForm({ ...bizForm, website: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-200 block mb-1">Business Logo</label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={bizForm.logoUrl}
                onChange={(e) => setBizForm({ ...bizForm, logoUrl: e.target.value })}
                placeholder="https://..."
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
              <label className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-cyan-300 cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAssetUpload(f, 'bizLogo');
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-200 block mb-1">Description</label>
            <textarea
              rows={3}
              value={bizForm.description}
              onChange={(e) => setBizForm({ ...bizForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingBiz}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs cursor-pointer"
          >
            {savingBiz ? 'Saving...' : 'Update Business Profile'}
          </button>
        </form>
      )}

      {/* =========================================================
          MODAL: CAMPAIGN PAYMENT REFERENCE SUBMISSION
         ========================================================= */}
      {payingCampaign && (
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPayment}
            className="w-full max-w-md rounded-3xl bg-[#081228] border border-cyan-500/40 p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-lg font-black text-white">Submit Campaign Payment</h3>
              <p className="text-xs text-slate-300">
                Campaign: <strong>{payingCampaign.campaignName}</strong> ({payingCampaign.campaignId})
              </p>
              <p className="text-sm font-black text-cyan-300">
                Amount Due: ${payingCampaign.budgetUsd || 25} / {(payingCampaign.budgetRwf || 35000).toLocaleString()} RWF
              </p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as AdPaymentMethod)}
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              >
                <option value="momo">MTN Mobile Money / Airtel Money</option>
                <option value="card">Visa / MasterCard</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Transaction Reference / Receipt Code *</label>
              <input
                type="text"
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g. MOMO-123456"
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1">Optional Note for Admin</label>
              <input
                type="text"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Payer phone number or invoice note"
                className="w-full px-3 py-2 rounded-xl bg-[#040918] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingCampaign(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPayment}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-xs cursor-pointer"
              >
                {submittingPayment ? 'Submitting...' : 'Submit Payment Verification'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
