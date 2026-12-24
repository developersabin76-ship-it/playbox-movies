import { jsPDF } from 'jspdf';
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from 'firebase/storage';
import {
  db,
  storage,
  auth,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  limit,
  onSnapshot,
} from './firebase';
import { sanitizeDocId, formatStorageError } from './firebaseUserService';
import {
  HeaderAd,
  HeaderAdAccentTheme,
  HeaderAdButtonStyle,
  HeaderAdCtaEffect,
  HeaderAdTemplateId,
  HeaderAdTransitionStyle,
  MAX_AD_VIDEO_BYTES,
  ALLOWED_AD_VIDEO_TYPES,
} from './headerAdsService';
import {
  VideoAd,
  VideoAdDisplayStyle,
  VideoAdTemplateId,
} from './videoAdsService';

export type AdvertiserAccountStatus = 'PENDING' | 'VERIFIED' | 'SUSPENDED';
export type CampaignPlacement = 'header_banner' | 'video_footer' | 'both';
export type CampaignStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PAUSED'
  | 'REJECTED'
  | 'EXPIRED';
export type CampaignPaymentStatus =
  | 'UNPAID'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REFUNDED';
export type AdPaymentMethod = 'momo' | 'card' | 'bank_transfer' | 'sandbox_test';
export type AdPaymentRecordStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'REFUNDED';

export interface AdvertiserProfile {
  uid: string;
  advertiserId: string;
  businessName: string;
  contactName: string;
  email: string;
  phone?: string;
  website?: string;
  industry?: string;
  country?: string;
  logoUrl?: string;
  description?: string;
  accountStatus: AdvertiserAccountStatus;
  isTestAccount?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdvertiserCampaign {
  id: string;
  campaignId: string;
  advertiserUid: string;
  advertiserId: string;
  advertiserName?: string;
  campaignName: string;
  title: string;
  description?: string;
  promoMessage?: string;
  destinationUrl: string;
  ctaLabel?: string;
  ctaStyle?: HeaderAdButtonStyle;
  ctaEffect?: HeaderAdCtaEffect;
  templateId?: string;
  accentTheme?: HeaderAdAccentTheme;
  transitionStyle?: HeaderAdTransitionStyle;
  displayStyle?: VideoAdDisplayStyle;
  placement: CampaignPlacement;
  mediaType?: 'banner' | 'video';
  imageUrl?: string;
  posterUrl?: string;
  logoUrl?: string;
  videoUrl?: string;
  durationSeconds?: number;
  priority?: number;
  startDate: string;
  endDate: string;
  pricingTier?: string;
  budgetUsd?: number;
  budgetRwf?: number;
  status: CampaignStatus;
  paymentStatus: CampaignPaymentStatus;
  rejectionReason?: string;
  adminNotes?: string;
  isTestCampaign?: boolean;
  approvedAt?: string;
  approvedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdvertiserPayment {
  id: string;
  paymentId: string;
  advertiserUid: string;
  advertiserId: string;
  campaignId: string;
  campaignName?: string;
  amountUsd: number;
  amountRwf: number;
  currency?: 'USD' | 'RWF';
  paymentMethod: AdPaymentMethod;
  transactionRef: string;
  status: AdPaymentRecordStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  notes?: string;
  isTestPayment?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdvertiserReportRecord {
  id: string;
  reportId: string;
  advertiserUid: string;
  advertiserId: string;
  campaignId?: string;
  campaignName?: string;
  format: 'pdf' | 'csv';
  dateRangeLabel: string;
  fromDate?: string;
  toDate?: string;
  impressions: number;
  clicks: number;
  uniqueClicksEstimated?: number;
  ctr?: number;
  isTestData?: boolean;
  createdAt?: string;
}

export interface AdPackageTier {
  id: string;
  name: string;
  days: number;
  placement: CampaignPlacement;
  priceUsd: number;
  priceRwf: number;
  tagline: string;
}

export const AD_PACKAGE_TIERS: AdPackageTier[] = [
  {
    id: 'starter_header_7d',
    name: 'Starter Header Spotlight (7 Days)',
    days: 7,
    placement: 'header_banner',
    priceUsd: 25,
    priceRwf: 35000,
    tagline: 'Compact animated header banner rotation across desktop & mobile',
  },
  {
    id: 'video_footer_14d',
    name: 'In-Player Video Footer Boost (14 Days)',
    days: 14,
    placement: 'video_footer',
    priceUsd: 45,
    priceRwf: 63000,
    tagline: 'Non-intrusive docked footer banner below movies, TV & trailers',
  },
  {
    id: 'cinema_dual_30d',
    name: 'PLAYBOX Dual Cinema Takeover (30 Days)',
    days: 30,
    placement: 'both',
    priceUsd: 95,
    priceRwf: 133000,
    tagline: 'Full HD header banner + docked video footer placement with priority delivery',
  },
];

export interface AdAnalyticsSummary {
  impressions: number;
  clicks: number;
  uniqueClicksEstimated: number;
  filteredEvents: number;
  ctr: number;
  uniqueCtr: number;
  trackedCampaignsCount: number;
}

export interface AdDailyStatPoint {
  dayKey: string;
  impressions: number;
  clicks: number;
  uniqueClicksEstimated: number;
  filteredEvents: number;
  ctr: number;
}

export interface AdPlacementStatPoint {
  placement: string;
  impressions: number;
  clicks: number;
  uniqueClicksEstimated: number;
  filteredEvents: number;
  ctr: number;
}

export interface AdCampaignStatPoint {
  campaignId: string;
  advertiserUid: string;
  impressions: number;
  clicks: number;
  uniqueClicksEstimated: number;
  filteredEvents: number;
  ctr: number;
}

export interface AdValidationEventRow {
  id: string;
  campaignId: string;
  advertiserUid: string;
  eventType: 'impression' | 'click';
  placement: CampaignPlacement;
  validationStatus: 'VALID' | 'FILTERED_BOT' | 'FILTERED_DUPLICATE' | 'RATE_LIMITED' | 'INVALID_CAMPAIGN';
  isUniqueEstimated: boolean;
  isTestData: boolean;
  dayKey: string;
  createdAt: string;
}

export interface CampaignAnalyticsResponse {
  success: boolean;
  range: { fromDay: string; toDay: string; mode: string; includeTest: boolean };
  summary: AdAnalyticsSummary;
  dailySeries: AdDailyStatPoint[];
  byPlacement: AdPlacementStatPoint[];
  byCampaign: AdCampaignStatPoint[];
  recentEvents: AdValidationEventRow[];
}

export interface AdAuditLogRecord {
  id: string;
  actorUid: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  isTestData: boolean;
  createdAt: string;
}

const ADVERTISERS_COL = 'advertisers';
const CAMPAIGNS_COL = 'campaigns';
const PAYMENTS_COL = 'payments';
const REPORTS_COL = 'advertiserReports';

function cleanFields<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function isValidHttpDestination(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateAdvertiserId(uid: string): string {
  const safe = sanitizeDocId(uid).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (safe.slice(0, 4) + safe.slice(-4)).padEnd(6, 'X');
  return `ADV-${suffix}`;
}

export function isCampaignWithinSchedule(
  campaign: Pick<AdvertiserCampaign, 'startDate' | 'endDate' | 'status' | 'paymentStatus' | 'isTestCampaign'>,
  now = new Date(),
  includeTest = false
): boolean {
  if (!includeTest && campaign.isTestCampaign) return false;
  if (campaign.status !== 'APPROVED' || campaign.paymentStatus !== 'VERIFIED') return false;
  const today = now.toISOString().slice(0, 10);
  if (campaign.startDate && campaign.startDate.slice(0, 10) > today) return false;
  if (campaign.endDate && campaign.endDate.slice(0, 10) < today) return false;
  return true;
}

export function getEffectiveCampaignStatus(campaign: AdvertiserCampaign, now = new Date()): CampaignStatus {
  const today = now.toISOString().slice(0, 10);
  if (campaign.status === 'APPROVED' && campaign.endDate && campaign.endDate.slice(0, 10) < today) {
    return 'EXPIRED';
  }
  return campaign.status;
}

export function campaignToHeaderAd(c: AdvertiserCampaign): HeaderAd {
  const safeTemplateSet = new Set<HeaderAdTemplateId>([
    'playbox_premium',
    'neon_cinema',
    'sponsored_business',
    'live_event',
    'product_spotlight',
    'announcement_pulse',
  ]);
  const tpl: HeaderAdTemplateId = safeTemplateSet.has(c.templateId as HeaderAdTemplateId)
    ? (c.templateId as HeaderAdTemplateId)
    : 'sponsored_business';

  return {
    id: `camp_${c.id}`,
    campaignName: c.campaignName,
    advertiser: c.advertiserName || 'SPONSORED',
    title: c.title,
    description: c.description || c.promoMessage || '',
    promoMessage: c.promoMessage || c.description || '',
    templateId: tpl,
    accentTheme: c.accentTheme || 'cyan_blue',
    transitionStyle: c.transitionStyle || 'slide',
    ctaEffect: c.ctaEffect || 'pop',
    videoUrl: c.mediaType === 'video' ? c.videoUrl : undefined,
    posterUrl: c.posterUrl || c.imageUrl,
    logoUrl: c.logoUrl,
    durationSeconds: Math.max(4, Math.min(60, Number(c.durationSeconds || 10))),
    priority: Math.max(1, Math.min(100, Number(c.priority || 10))),
    rotationSeconds: Math.max(4, Math.min(60, Number(c.durationSeconds || 10))),
    startDate: c.startDate,
    endDate: c.endDate,
    isActive: true,
    buttons: [
      {
        id: `cta_${c.id}`,
        label: c.ctaLabel || 'Visit Offer',
        actionType: 'url',
        style: c.ctaStyle || 'cyan',
        destination: c.destinationUrl,
      },
    ],
    impressions: 0,
    clicks: 0,
    // Internal metadata attached for verified server tracking
    ...( { _sourceCampaignId: c.id, _advertiserUid: c.advertiserUid, _isTestCampaign: Boolean(c.isTestCampaign) } as any ),
  };
}

export function campaignToVideoAd(c: AdvertiserCampaign): VideoAd {
  const safeVideoTplSet = new Set<VideoAdTemplateId>([
    'playbox_plus',
    'neon_cinema',
    'live_sports',
    'sponsored_brand',
    'flash_deal',
    'app_promo',
    'music_radio',
    'announcement_bar',
  ]);
  const tpl: VideoAdTemplateId = safeVideoTplSet.has(c.templateId as VideoAdTemplateId)
    ? (c.templateId as VideoAdTemplateId)
    : 'sponsored_brand';

  return {
    id: `camp_${c.id}`,
    title: c.title,
    text: c.promoMessage || c.description || c.title,
    imageUrl: c.imageUrl || c.posterUrl || c.logoUrl || '',
    destinationUrl: c.destinationUrl,
    ctaLabel: c.ctaLabel || 'Learn More',
    ctaStyle: c.ctaStyle || 'cyan',
    ctaEffect: c.ctaEffect || 'pop',
    templateId: tpl,
    accentTheme: c.accentTheme || 'cyan_blue',
    transitionStyle: c.transitionStyle || 'slide_up',
    displayStyle: c.displayStyle || 'split_cta',
    triggerSeconds: 4,
    durationSeconds: Math.max(5, Math.min(30, Number(c.durationSeconds || 12))),
    intervalSeconds: 12,
    cooldownMinutes: 0,
    priority: Math.max(1, Math.min(100, Number(c.priority || 10))),
    categories: ['trailer', 'movie', 'football', 'tv', 'other'],
    isActive: true,
    ...( { _sourceCampaignId: c.id, _advertiserUid: c.advertiserUid, _isTestCampaign: Boolean(c.isTestCampaign) } as any ),
  };
}

// ==========================================================
// FIRESTORE: ADVERTISERS, CAMPAIGNS, PAYMENTS & REPORTS
// ==========================================================
export async function fetchAdvertiserByUid(uid: string): Promise<AdvertiserProfile | null> {
  const safeUid = sanitizeDocId(uid);
  const snap = await getDoc(doc(db, ADVERTISERS_COL, safeUid));
  if (!snap.exists()) return null;
  return snap.data() as AdvertiserProfile;
}

export async function registerOrUpdateAdvertiser(
  uid: string,
  payload: Omit<AdvertiserProfile, 'uid' | 'advertiserId' | 'accountStatus' | 'createdAt' | 'updatedAt'> & {
    accountStatus?: AdvertiserAccountStatus;
  }
): Promise<AdvertiserProfile> {
  const safeUid = sanitizeDocId(uid);
  const existing = await fetchAdvertiserByUid(safeUid);
  const now = new Date().toISOString();

  const record: AdvertiserProfile = cleanFields({
    uid: safeUid,
    advertiserId: existing?.advertiserId || generateAdvertiserId(safeUid),
    businessName: payload.businessName.trim().slice(0, 140),
    contactName: payload.contactName.trim().slice(0, 120),
    email: payload.email.trim().slice(0, 200),
    phone: (payload.phone || '').trim().slice(0, 40),
    website: (payload.website || '').trim().slice(0, 2000),
    industry: (payload.industry || '').trim().slice(0, 80),
    country: (payload.country || 'Rwanda').trim().slice(0, 80),
    logoUrl: (payload.logoUrl || '').trim().slice(0, 2000),
    description: (payload.description || '').trim().slice(0, 1000),
    accountStatus: existing?.accountStatus || 'PENDING',
    isTestAccount: Boolean(payload.isTestAccount ?? existing?.isTestAccount ?? false),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });

  await setDoc(doc(db, ADVERTISERS_COL, safeUid), record, { merge: true });
  return record;
}

export async function listAllAdvertisers(): Promise<AdvertiserProfile[]> {
  const snap = await getDocs(query(collection(db, ADVERTISERS_COL), limit(150)));
  const rows: AdvertiserProfile[] = [];
  snap.forEach((d) => rows.push(d.data() as AdvertiserProfile));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function updateAdvertiserAccountStatus(
  uid: string,
  accountStatus: AdvertiserAccountStatus
): Promise<void> {
  const safeUid = sanitizeDocId(uid);
  await updateDoc(doc(db, ADVERTISERS_COL, safeUid), {
    accountStatus,
    updatedAt: new Date().toISOString(),
  });
}

export async function createOrUpdateCampaign(
  campaign: Omit<AdvertiserCampaign, 'id' | 'campaignId' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<AdvertiserCampaign> {
  const rawId = campaign.id || `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const id = sanitizeDocId(rawId);
  const now = new Date().toISOString();
  const snap = await getDoc(doc(db, CAMPAIGNS_COL, id));
  const existing = snap.exists() ? (snap.data() as AdvertiserCampaign) : null;

  const docData: AdvertiserCampaign = cleanFields({
    ...campaign,
    id,
    campaignId: existing?.campaignId || `PB-${id.replace(/^cmp_/, '').toUpperCase().slice(0, 12)}`,
    advertiserUid: sanitizeDocId(campaign.advertiserUid),
    durationSeconds: Math.max(4, Math.min(60, Number(campaign.durationSeconds || 10))),
    priority: Math.max(1, Math.min(100, Number(campaign.priority || 10))),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });

  await setDoc(doc(db, CAMPAIGNS_COL, id), docData);
  return docData;
}

export async function listMyCampaigns(advertiserUid: string): Promise<AdvertiserCampaign[]> {
  const safeUid = sanitizeDocId(advertiserUid);
  const snap = await getDocs(
    query(collection(db, CAMPAIGNS_COL), where('advertiserUid', '==', safeUid), limit(100))
  );
  const rows: AdvertiserCampaign[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserCampaign), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function listAllCampaigns(): Promise<AdvertiserCampaign[]> {
  const snap = await getDocs(query(collection(db, CAMPAIGNS_COL), limit(200)));
  const rows: AdvertiserCampaign[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserCampaign), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function subscribeLiveApprovedCampaigns(
  placementTarget: 'header_banner' | 'video_footer',
  onUpdate: (campaigns: AdvertiserCampaign[]) => void
): () => void {
  try {
    const q = query(
      collection(db, CAMPAIGNS_COL),
      where('status', '==', 'APPROVED'),
      where('paymentStatus', '==', 'VERIFIED'),
      limit(40)
    );
    return onSnapshot(
      q,
      (snap) => {
        const now = new Date();
        const rows: AdvertiserCampaign[] = [];
        snap.forEach((d) => {
          const item = { ...(d.data() as AdvertiserCampaign), id: d.id };
          const placementMatches =
            item.placement === 'both' || item.placement === placementTarget;
          if (placementMatches && isCampaignWithinSchedule(item, now, false)) {
            rows.push(item);
          }
        });
        rows.sort((a, b) => (a.priority || 10) - (b.priority || 10));
        onUpdate(rows);
      },
      () => onUpdate([])
    );
  } catch {
    onUpdate([]);
    return () => {};
  }
}

export async function adminApproveCampaign(
  campaignId: string,
  adminUid: string,
  notes?: string
): Promise<void> {
  const safeId = sanitizeDocId(campaignId);
  const now = new Date().toISOString();
  await updateDoc(
    doc(db, CAMPAIGNS_COL, safeId),
    cleanFields({
      status: 'APPROVED' as CampaignStatus,
      approvedAt: now,
      approvedBy: sanitizeDocId(adminUid),
      adminNotes: notes ? notes.slice(0, 400) : undefined,
      updatedAt: now,
    })
  );
}

export async function adminRejectCampaign(
  campaignId: string,
  reason: string
): Promise<void> {
  const safeId = sanitizeDocId(campaignId);
  await updateDoc(doc(db, CAMPAIGNS_COL, safeId), {
    status: 'REJECTED' as CampaignStatus,
    rejectionReason: reason.trim().slice(0, 400) || 'Campaign guidelines not met.',
    updatedAt: new Date().toISOString(),
  });
}

export async function adminSetCampaignStatus(
  campaignId: string,
  status: CampaignStatus
): Promise<void> {
  const safeId = sanitizeDocId(campaignId);
  await updateDoc(doc(db, CAMPAIGNS_COL, safeId), {
    status,
    updatedAt: new Date().toISOString(),
  });
}

export async function submitCampaignPayment(
  payload: Omit<AdvertiserPayment, 'id' | 'paymentId' | 'status' | 'createdAt' | 'updatedAt'> & {
    id?: string;
    status?: AdPaymentRecordStatus;
  }
): Promise<AdvertiserPayment> {
  const id = sanitizeDocId(
    payload.id || `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const now = new Date().toISOString();
  const paymentDoc: AdvertiserPayment = cleanFields({
    ...payload,
    id,
    paymentId: `PAY-${id.replace(/^pay_/, '').toUpperCase().slice(0, 12)}`,
    advertiserUid: sanitizeDocId(payload.advertiserUid),
    campaignId: sanitizeDocId(payload.campaignId),
    status: payload.status || 'PENDING',
    createdAt: now,
    updatedAt: now,
  });

  await setDoc(doc(db, PAYMENTS_COL, id), paymentDoc);
  // Move campaign paymentStatus to PENDING_VERIFICATION (allowed by firestore.rules)
  await updateDoc(doc(db, CAMPAIGNS_COL, paymentDoc.campaignId), {
    paymentStatus: 'PENDING_VERIFICATION' as CampaignPaymentStatus,
    updatedAt: now,
  }).catch(() => {});

  return paymentDoc;
}

export async function listMyPayments(advertiserUid: string): Promise<AdvertiserPayment[]> {
  const safeUid = sanitizeDocId(advertiserUid);
  const snap = await getDocs(
    query(collection(db, PAYMENTS_COL), where('advertiserUid', '==', safeUid), limit(100))
  );
  const rows: AdvertiserPayment[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserPayment), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function listAllPayments(): Promise<AdvertiserPayment[]> {
  const snap = await getDocs(query(collection(db, PAYMENTS_COL), limit(200)));
  const rows: AdvertiserPayment[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserPayment), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function adminVerifyPayment(
  payment: AdvertiserPayment,
  decision: 'VERIFIED' | 'REJECTED',
  adminUid: string,
  notes?: string
): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(
    doc(db, PAYMENTS_COL, sanitizeDocId(payment.id)),
    cleanFields({
      status: decision,
      verifiedBy: sanitizeDocId(adminUid),
      verifiedAt: now,
      notes: notes ? notes.slice(0, 400) : payment.notes,
      updatedAt: now,
    })
  );

  await updateDoc(doc(db, CAMPAIGNS_COL, sanitizeDocId(payment.campaignId)), {
    paymentStatus: (decision === 'VERIFIED' ? 'VERIFIED' : 'UNPAID') as CampaignPaymentStatus,
    updatedAt: now,
  }).catch(() => {});
}

export async function listMyReports(advertiserUid: string): Promise<AdvertiserReportRecord[]> {
  const safeUid = sanitizeDocId(advertiserUid);
  const snap = await getDocs(
    query(collection(db, REPORTS_COL), where('advertiserUid', '==', safeUid), limit(100))
  );
  const rows: AdvertiserReportRecord[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserReportRecord), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function listAllReports(): Promise<AdvertiserReportRecord[]> {
  const snap = await getDocs(query(collection(db, REPORTS_COL), limit(150)));
  const rows: AdvertiserReportRecord[] = [];
  snap.forEach((d) => rows.push({ ...(d.data() as AdvertiserReportRecord), id: d.id }));
  return rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function uploadAdvertiserMediaAsset(
  uid: string,
  file: File,
  kind: 'logo' | 'poster' | 'video',
  onProgress?: (pct: number) => void
): Promise<string> {
  if (kind === 'video') {
    if (!ALLOWED_AD_VIDEO_TYPES.includes(file.type)) {
      throw new Error('Only MP4 or WebM videos are supported.');
    }
    if (file.size > MAX_AD_VIDEO_BYTES) {
      throw new Error('Video exceeds the 40 MB upload limit.');
    }
  } else {
    if (!file.type.startsWith('image/')) {
      throw new Error('Please choose a valid PNG, JPG, or WebP image.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Image exceeds the 5 MB upload limit.');
    }
  }

  const safeUid = sanitizeDocId(uid);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `advertiser_media/${safeUid}/${kind}_${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, { contentType: file.type });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(new Error(formatStorageError(err))),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(new Error(formatStorageError(err)));
        }
      }
    );
  });
}

// ==========================================================
// SERVER-SIDE TAMPER-PROOF TRACKING & ANALYTICS
// ==========================================================
export function getBrowserAdSessionNonce(): string {
  try {
    const key = 'playbox_ad_session_nonce';
    let v = window.sessionStorage.getItem(key);
    if (!v) {
      v = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, v);
    }
    return v;
  } catch {
    return 'ephemeral';
  }
}

export async function trackServerAdEvent(params: {
  campaignId: string;
  advertiserUid?: string;
  eventType: 'impression' | 'click';
  placement: CampaignPlacement;
  isTestData?: boolean;
  simulateBot?: boolean;
}): Promise<{
  success: boolean;
  eventId?: string;
  validationStatus?: string;
  isUniqueEstimated?: boolean;
  campaignTotals?: {
    impressions: number;
    clicks: number;
    uniqueClicksEstimated: number;
    filteredEvents: number;
    ctr: number;
  };
}> {
  try {
    const res = await fetch('/api/ad-events/track', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaignId: params.campaignId,
        advertiserUid: params.advertiserUid || '',
        eventType: params.eventType,
        placement: params.placement,
        sessionNonce: getBrowserAdSessionNonce(),
        isTestData: Boolean(params.isTestData),
        simulateBot: Boolean(params.simulateBot),
      }),
    });
    return await res.json();
  } catch {
    return { success: false };
  }
}

export function buildVerifiedRedirectUrl(params: {
  destinationUrl: string;
  campaignId: string;
  advertiserUid?: string;
  placement: CampaignPlacement;
  trackOnRedirect?: boolean;
  isTestData?: boolean;
}): string {
  const qs = new URLSearchParams({
    url: params.destinationUrl,
    campaignId: params.campaignId,
    advertiserUid: params.advertiserUid || '',
    placement: params.placement,
    track: params.trackOnRedirect ? '1' : '0',
    test: params.isTestData ? '1' : '0',
  });
  return `/api/ad-events/redirect?${qs.toString()}`;
}

export async function fetchAdAnalytics(options: {
  range?: 'today' | '7d' | '30d' | 'custom' | 'all';
  from?: string;
  to?: string;
  campaignId?: string;
  advertiserUid?: string;
  includeTest?: boolean;
  portalToken?: string | null;
}): Promise<CampaignAnalyticsResponse> {
  const headers: Record<string, string> = {};
  if (options.portalToken) {
    headers['x-admin-portal-token'] = options.portalToken;
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    const idToken = await currentUser.getIdToken();
    headers['Authorization'] = `Bearer ${idToken}`;
  }

  const qs = new URLSearchParams();
  qs.set('range', options.range || '30d');
  if (options.from) qs.set('from', options.from);
  if (options.to) qs.set('to', options.to);
  if (options.campaignId) qs.set('campaignId', options.campaignId);
  if (options.advertiserUid) qs.set('advertiserUid', options.advertiserUid);
  if (options.includeTest) qs.set('includeTest', '1');

  const res = await fetch(`/api/ad-events/analytics?${qs.toString()}`, { headers });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load analytics');
  }
  return data as CampaignAnalyticsResponse;
}

export async function writeAdAuditLog(params: {
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, any>;
  isTestData?: boolean;
  portalToken?: string | null;
}): Promise<void> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.portalToken) headers['x-admin-portal-token'] = params.portalToken;
    if (auth.currentUser) {
      headers['Authorization'] = `Bearer ${await auth.currentUser.getIdToken()}`;
    }
    await fetch('/api/ad-events/audit', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        details: params.details || {},
        isTestData: Boolean(params.isTestData),
      }),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export async function fetchAdAuditLogs(portalToken?: string | null): Promise<AdAuditLogRecord[]> {
  const headers: Record<string, string> = {};
  if (portalToken) headers['x-admin-portal-token'] = portalToken;
  if (auth.currentUser) {
    headers['Authorization'] = `Bearer ${await auth.currentUser.getIdToken()}`;
  }
  const res = await fetch('/api/ad-events/audit-logs?limit=80', { headers });
  const data = await res.json();
  if (!res.ok || !data?.success) return [];
  return data.logs || [];
}

export async function purgeSandboxTestEvents(portalToken?: string | null): Promise<{
  deletedEvents: number;
  deletedDailyRows: number;
}> {
  const headers: Record<string, string> = {};
  if (portalToken) headers['x-admin-portal-token'] = portalToken;
  if (auth.currentUser) {
    headers['Authorization'] = `Bearer ${await auth.currentUser.getIdToken()}`;
  }
  const res = await fetch('/api/ad-events/test-data', { method: 'DELETE', headers });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to clean up sandbox test events');
  }
  return {
    deletedEvents: Number(data.deletedEvents || 0),
    deletedDailyRows: Number(data.deletedDailyRows || 0),
  };
}

// ==========================================================
// DOWNLOADABLE CSV & PDF CAMPAIGN REPORTS
// ==========================================================
function triggerBrowserFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val: any): string {
  const str = String(val ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function generateAndSaveCampaignReport(params: {
  format: 'csv' | 'pdf';
  advertiser: AdvertiserProfile;
  analytics: CampaignAnalyticsResponse;
  campaigns: AdvertiserCampaign[];
  selectedCampaign?: AdvertiserCampaign | null;
  skipBrowserDownload?: boolean;
}): Promise<AdvertiserReportRecord> {
  const { format, advertiser, analytics, campaigns, selectedCampaign, skipBrowserDownload } = params;
  const now = new Date().toISOString();
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const reportId = `RPT-${Date.now().toString().slice(-6)}`;
  const campName = selectedCampaign ? selectedCampaign.campaignName : 'All Campaigns';
  const dateRangeLabel = `${analytics.range.fromDay} to ${analytics.range.toDay}`;

  if (!skipBrowserDownload) {
    if (format === 'csv') {
      const lines: string[] = [];
      lines.push('PLAYBOX Transparent Advertiser Performance Report');
      lines.push(`Report ID,${escapeCsvCell(reportId)}`);
      lines.push(`Advertiser ID,${escapeCsvCell(advertiser.advertiserId)}`);
      lines.push(`Business Name,${escapeCsvCell(advertiser.businessName)}`);
      lines.push(`Scope,${escapeCsvCell(campName)}`);
      lines.push(`Date Range,${escapeCsvCell(dateRangeLabel)}`);
      lines.push(`Data Mode,${analytics.range.includeTest ? 'SANDBOX TEST DATA' : 'LIVE PRODUCTION DATA'}`);
      lines.push(`Generated At,${escapeCsvCell(now)}`);
      lines.push('');
      lines.push('SUMMARY METRICS');
      lines.push('Total Valid Impressions,Total Valid Clicks,Estimated Unique Clicks,Total Click CTR (%),Unique Click CTR (%),Filtered Bot/Duplicate Events');
      lines.push(
        [
          analytics.summary.impressions,
          analytics.summary.clicks,
          analytics.summary.uniqueClicksEstimated,
          analytics.summary.ctr,
          analytics.summary.uniqueCtr,
          analytics.summary.filteredEvents,
        ].join(',')
      );
      lines.push('');
      lines.push('PLACEMENT BREAKDOWN');
      lines.push('Placement,Impressions,Clicks,Estimated Unique Clicks,CTR (%)');
      analytics.byPlacement.forEach((p) => {
        lines.push([p.placement, p.impressions, p.clicks, p.uniqueClicksEstimated, p.ctr].join(','));
      });
      lines.push('');
      lines.push('DAILY PERFORMANCE');
      lines.push('Date (UTC),Impressions,Clicks,Estimated Unique Clicks,CTR (%),Filtered Events');
      analytics.dailySeries.forEach((d) => {
        lines.push([d.dayKey, d.impressions, d.clicks, d.uniqueClicksEstimated, d.ctr, d.filteredEvents].join(','));
      });

      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      triggerBrowserFileDownload(blob, `playbox_ad_report_${reportId}.csv`);
    } else {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      let y = 48;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.text('PLAYBOX Advertiser Performance Report', 44, y);
      y += 22;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.text(`Report ID: ${reportId}   |   Advertiser ID: ${advertiser.advertiserId}   |   Business: ${advertiser.businessName}`, 44, y);
      y += 15;
      pdf.text(`Campaign Scope: ${campName}   |   Range: ${dateRangeLabel}   |   Mode: ${analytics.range.includeTest ? 'SANDBOX TEST' : 'LIVE PRODUCTION'}`, 44, y);
      y += 15;
      pdf.text(`Generated: ${now}`, 44, y);
      y += 22;

      pdf.setDrawColor(6, 182, 212);
      pdf.line(44, y, 550, y);
      y += 20;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('Verified Delivery Summary', 44, y);
      y += 18;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.text(`• Valid Impressions: ${analytics.summary.impressions.toLocaleString()}`, 52, y);
      y += 15;
      pdf.text(`• Total Valid Clicks: ${analytics.summary.clicks.toLocaleString()}  (CTR: ${analytics.summary.ctr}%)`, 52, y);
      y += 15;
      pdf.text(`• Estimated Unique Clicks: ${analytics.summary.uniqueClicksEstimated.toLocaleString()}  (Unique CTR: ${analytics.summary.uniqueCtr}%)`, 52, y);
      y += 15;
      pdf.text(`• Filtered Bot / Duplicate / Rate-Limited Events: ${analytics.summary.filteredEvents.toLocaleString()}`, 52, y);
      y += 24;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('Performance by Placement', 44, y);
      y += 16;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      if (analytics.byPlacement.length === 0) {
        pdf.text('No placement delivery events recorded in this period.', 52, y);
        y += 16;
      } else {
        analytics.byPlacement.forEach((p) => {
          pdf.text(
            `${p.placement}: ${p.impressions} impressions, ${p.clicks} clicks (${p.uniqueClicksEstimated} est. unique), ${p.ctr}% CTR`,
            52,
            y
          );
          y += 15;
        });
      }
      y += 12;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('Daily Performance Log', 44, y);
      y += 16;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      if (analytics.dailySeries.length === 0) {
        pdf.text('No daily events recorded in this date window.', 52, y);
        y += 16;
      } else {
        analytics.dailySeries.slice(-22).forEach((d) => {
          if (y > 760) {
            pdf.addPage();
            y = 48;
          }
          pdf.text(
            `${d.dayKey}  |  Imp: ${d.impressions}  |  Clicks: ${d.clicks}  |  Est. Unique: ${d.uniqueClicksEstimated}  |  CTR: ${d.ctr}%  |  Filtered: ${d.filteredEvents}`,
            52,
            y
          );
          y += 14;
        });
      }

      y += 16;
      if (y > 740) {
        pdf.addPage();
        y = 48;
      }
      pdf.setFontSize(8.5);
      pdf.setTextColor(90, 90, 90);
      pdf.text(
        'Transparency Note: Click and impression counts are validated server-side with bot filtering and duplicate cooldown protection. Estimated Unique Clicks count at most one click per privacy-preserving daily hashed visitor per campaign. Campaigns count ' +
          campaigns.length +
          ' registered items.',
        44,
        y,
        { maxWidth: 500 }
      );

      pdf.save(`playbox_ad_report_${reportId}.pdf`);
    }
  }

  const record: AdvertiserReportRecord = cleanFields({
    id,
    reportId,
    advertiserUid: advertiser.uid,
    advertiserId: advertiser.advertiserId,
    campaignId: selectedCampaign?.id || 'ALL',
    campaignName: campName.slice(0, 140),
    format,
    dateRangeLabel,
    fromDate: analytics.range.fromDay,
    toDate: analytics.range.toDay,
    impressions: analytics.summary.impressions,
    clicks: analytics.summary.clicks,
    uniqueClicksEstimated: analytics.summary.uniqueClicksEstimated,
    ctr: analytics.summary.ctr,
    isTestData: Boolean(analytics.range.includeTest),
    createdAt: now,
  });

  await setDoc(doc(db, REPORTS_COL, id), record);
  await writeAdAuditLog({
    action: 'REPORT_EXPORTED',
    targetType: 'advertiserReport',
    targetId: id,
    details: { format, reportId, dateRangeLabel },
    isTestData: analytics.range.includeTest,
  });

  return record;
}

// ==========================================================
// END-TO-END ISOLATED SANDBOX VERIFICATION PIPELINE
// ==========================================================
export interface E2EStepResult {
  step: number;
  name: string;
  passed: boolean;
  detail: string;
}

export async function runEndToEndAdvertiserPipelineTest(params: {
  adminUid: string;
  adminEmail: string;
  portalToken: string | null;
}): Promise<{
  passedAll: boolean;
  testCampaignId: string;
  steps: E2EStepResult[];
}> {
  const steps: E2EStepResult[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const endDay = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const safeUid = sanitizeDocId(params.adminUid);
  const testCampaignId = `test_cmp_${Date.now()}`;
  const testPaymentId = `test_pay_${Date.now()}`;

  try {
    // Step 1: Advertiser Registration
    const adv = await registerOrUpdateAdvertiser(safeUid, {
      businessName: 'PLAYBOX Sandbox Advertiser QA',
      contactName: 'QA Automation Runner',
      email: params.adminEmail || 'qa@playbox.local',
      phone: '+250780000000',
      website: 'https://example.com',
      industry: 'Entertainment QA',
      country: 'Rwanda',
      description: 'Isolated sandbox advertiser record for E2E verification.',
      isTestAccount: true,
    });
    steps.push({
      step: 1,
      name: 'Advertiser Registration',
      passed: Boolean(adv.advertiserId),
      detail: `Registered/verified advertiserId ${adv.advertiserId} under /advertisers/${safeUid}`,
    });

    // Step 2: Campaign Purchase & Creation
    const cmp = await createOrUpdateCampaign({
      id: testCampaignId,
      advertiserUid: safeUid,
      advertiserId: adv.advertiserId,
      advertiserName: adv.businessName,
      campaignName: 'Sandbox Verification Campaign',
      title: 'QA Test Sponsor Banner',
      description: 'End-to-end automated pipeline verification ad (tagged isTestCampaign=true).',
      promoMessage: 'Sandbox Test — Isolated From Live Production Stats',
      destinationUrl: 'https://example.com/playbox-qa',
      ctaLabel: 'Visit Test Offer',
      ctaStyle: 'cyan',
      ctaEffect: 'pop',
      templateId: 'sponsored_business',
      accentTheme: 'cyan_blue',
      transitionStyle: 'fade',
      displayStyle: 'split_cta',
      placement: 'both',
      mediaType: 'banner',
      durationSeconds: 8,
      priority: 50,
      startDate: today,
      endDate: endDay,
      pricingTier: 'starter_header_7d',
      budgetUsd: 25,
      budgetRwf: 35000,
      status: 'PENDING_REVIEW',
      paymentStatus: 'UNPAID',
      isTestCampaign: true,
    });
    steps.push({
      step: 2,
      name: 'Campaign Purchase Submission',
      passed: cmp.id === testCampaignId && cmp.isTestCampaign === true,
      detail: `Created isolated campaign ${cmp.campaignId} (${cmp.id})`,
    });

    // Step 3: Payment Submission
    const pay = await submitCampaignPayment({
      id: testPaymentId,
      advertiserUid: safeUid,
      advertiserId: adv.advertiserId,
      campaignId: testCampaignId,
      campaignName: cmp.campaignName,
      amountUsd: 25,
      amountRwf: 35000,
      currency: 'USD',
      paymentMethod: 'sandbox_test',
      transactionRef: `QA-REF-${Date.now()}`,
      notes: 'Automated E2E sandbox payment',
      isTestPayment: true,
    });
    steps.push({
      step: 3,
      name: 'Payment Record Created',
      passed: pay.id === testPaymentId && pay.status === 'PENDING',
      detail: `Recorded payment ${pay.paymentId} with status PENDING`,
    });

    // Step 4: Admin Payment Verification
    await adminVerifyPayment(pay, 'VERIFIED', safeUid, 'Verified by E2E suite');
    const verifiedSnap = await getDoc(doc(db, PAYMENTS_COL, testPaymentId));
    const verifiedStatus = verifiedSnap.data()?.status;
    steps.push({
      step: 4,
      name: 'Admin Payment Verification',
      passed: verifiedStatus === 'VERIFIED',
      detail: `Payment ${pay.paymentId} status updated to ${verifiedStatus}`,
    });

    // Step 5: Admin Campaign Approval & Publication
    await adminApproveCampaign(testCampaignId, safeUid, 'Approved in isolated sandbox E2E run');
    const approvedSnap = await getDoc(doc(db, CAMPAIGNS_COL, testCampaignId));
    const approvedData = approvedSnap.data() as AdvertiserCampaign;
    const eligibleInSandbox = isCampaignWithinSchedule(approvedData, new Date(), true);
    const blockedInLiveFeed = !isCampaignWithinSchedule(approvedData, new Date(), false);
    steps.push({
      step: 5,
      name: 'Admin Approval & Production Isolation',
      passed: approvedData.status === 'APPROVED' && approvedData.paymentStatus === 'VERIFIED' && eligibleInSandbox && blockedInLiveFeed,
      detail: `Status=APPROVED, Eligible in sandbox=true, Excluded from live viewer feed=${blockedInLiveFeed}`,
    });

    // Step 6: Impression Tracking + Bot Filtering Verification
    const impValid = await trackServerAdEvent({
      campaignId: testCampaignId,
      advertiserUid: safeUid,
      eventType: 'impression',
      placement: 'header_banner',
      isTestData: true,
    });
    const botAttempt = await trackServerAdEvent({
      campaignId: testCampaignId,
      advertiserUid: safeUid,
      eventType: 'impression',
      placement: 'header_banner',
      isTestData: true,
      simulateBot: true,
    });
    steps.push({
      step: 6,
      name: 'Server Impression & Bot Filtering',
      passed: impValid.validationStatus === 'VALID' && botAttempt.validationStatus === 'FILTERED_BOT',
      detail: `Human impression=${impValid.validationStatus}, Simulated bot=${botAttempt.validationStatus}`,
    });

    // Step 7: Click Tracking + Duplicate Protection Verification
    const clickValid = await trackServerAdEvent({
      campaignId: testCampaignId,
      advertiserUid: safeUid,
      eventType: 'click',
      placement: 'header_banner',
      isTestData: true,
    });
    const dupClick = await trackServerAdEvent({
      campaignId: testCampaignId,
      advertiserUid: safeUid,
      eventType: 'click',
      placement: 'header_banner',
      isTestData: true,
    });
    steps.push({
      step: 7,
      name: 'Server Click & Duplicate Protection',
      passed:
        clickValid.validationStatus === 'VALID' &&
        Boolean(clickValid.isUniqueEstimated) &&
        dupClick.validationStatus === 'FILTERED_DUPLICATE',
      detail: `Click 1=${clickValid.validationStatus} (unique=${clickValid.isUniqueEstimated}), Rapid Click 2=${dupClick.validationStatus}`,
    });

    // Step 8: Analytics Query & Report Persistence
    const analytics = await fetchAdAnalytics({
      range: 'today',
      campaignId: testCampaignId,
      includeTest: true,
      portalToken: params.portalToken,
    });
    const report = await generateAndSaveCampaignReport({
      format: 'csv',
      advertiser: adv,
      analytics,
      campaigns: [approvedData],
      selectedCampaign: approvedData,
      skipBrowserDownload: true,
    });
    await writeAdAuditLog({
      action: 'E2E_PIPELINE_TEST_RUN',
      targetType: 'campaign',
      targetId: testCampaignId,
      details: { summary: analytics.summary, reportId: report.reportId },
      isTestData: true,
      portalToken: params.portalToken,
    });

    const statsOk = analytics.summary.impressions >= 1 && analytics.summary.clicks >= 1 && analytics.summary.filteredEvents >= 2;
    steps.push({
      step: 8,
      name: 'Dashboard Analytics & Report Record',
      passed: statsOk && Boolean(report.id),
      detail: `Impressions=${analytics.summary.impressions}, Clicks=${analytics.summary.clicks}, Filtered=${analytics.summary.filteredEvents}, Report=${report.reportId}`,
    });

    return {
      passedAll: steps.every((s) => s.passed),
      testCampaignId,
      steps,
    };
  } catch (err: any) {
    steps.push({
      step: steps.length + 1,
      name: 'Pipeline Execution Error',
      passed: false,
      detail: err?.message || 'Unexpected error during verification run.',
    });
    return { passedAll: false, testCampaignId, steps };
  }
}
