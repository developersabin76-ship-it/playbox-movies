import {
  db,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { MembershipConfig, PlusBillingPeriod } from '../types';

export const MEMBERSHIP_DOC_ID = 'global';
export const DEFAULT_COMING_SOON_MESSAGE =
  'PLAYBOX PLUS is coming soon. Enjoy PLAYBOX freely while we prepare more exciting features.';

export const DEFAULT_MEMBERSHIP_CONFIG: MembershipConfig = {
  id: MEMBERSHIP_DOC_ID,
  subscriptionSystemEnabled: false,
  subscriptionLaunchMode: true,
  scheduledLaunchDate: '',
  exchangeRateRwfPerUsd: 1400,
  freePlanName: 'PLAYBOX FREE',
  freePlanTagline: 'Essential entertainment discovery across trailers, Live TV, FM Radio, and football.',
  freePlanPriceUsd: 0,
  freePlanPriceRwf: 0,
  freePlanBenefits: [
    'Movie & series trailer discovery catalog',
    'Live TV channels across Rwanda & global networks',
    'Live FM Radio stations streaming player',
    'Live football fixtures, scores, standings & highlights',
    'Personal watchlist & favorites cloud sync',
  ],
  freePlanRestrictions: [
    'Trailer discovery platform (does not host full movies)',
    'Standard account limits once PLAYBOX PLUS launches',
  ],
  plusPlanName: 'PLAYBOX PLUS',
  plusPlanTagline: 'Enhanced supporter experience with unlimited collections and priority match alerts.',
  plusPlanPriceUsd: 1,
  plusPlanPriceRwf: 1400,
  plusPlanBillingPeriod: 'monthly',
  plusPlanAvailable: false,
  plusPlanPromoBadge: 'LAUNCH MODE',
  plusPlanBenefits: [
    'Everything in PLAYBOX FREE',
    'Unlimited saved teams, leagues & custom watchlists',
    'Priority live stream routing & faster match updates',
    'Early access to newly curated trailer showcases',
    'PLAYBOX PLUS supporter profile badge',
  ],
  plusPlanRestrictions: [
    'Trailer discovery platform (does not provide full movies)',
    'Billing activates only when administrator enables subscriptions',
  ],
  comingSoonMessage: DEFAULT_COMING_SOON_MESSAGE,
  updatedAt: new Date(0).toISOString(),
};

function sanitizeStringList(list: unknown, fallback: string[]): string[] {
  if (!Array.isArray(list)) return fallback;
  const cleaned = list
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, 180))
    .filter(Boolean)
    .slice(0, 20);
  return cleaned;
}

export function normalizeMembershipConfig(raw?: Partial<MembershipConfig> | null): MembershipConfig {
  if (!raw) return DEFAULT_MEMBERSHIP_CONFIG;
  const billing: PlusBillingPeriod =
    raw.plusPlanBillingPeriod === 'quarterly' || raw.plusPlanBillingPeriod === 'yearly'
      ? raw.plusPlanBillingPeriod
      : 'monthly';

  return {
    id: MEMBERSHIP_DOC_ID,
    subscriptionSystemEnabled:
      typeof raw.subscriptionSystemEnabled === 'boolean'
        ? raw.subscriptionSystemEnabled
        : DEFAULT_MEMBERSHIP_CONFIG.subscriptionSystemEnabled,
    subscriptionLaunchMode:
      typeof raw.subscriptionLaunchMode === 'boolean'
        ? raw.subscriptionLaunchMode
        : DEFAULT_MEMBERSHIP_CONFIG.subscriptionLaunchMode,
    scheduledLaunchDate: String(raw.scheduledLaunchDate || '').slice(0, 64),
    exchangeRateRwfPerUsd:
      typeof raw.exchangeRateRwfPerUsd === 'number' && raw.exchangeRateRwfPerUsd >= 100
        ? raw.exchangeRateRwfPerUsd
        : DEFAULT_MEMBERSHIP_CONFIG.exchangeRateRwfPerUsd,
    freePlanName: String(raw.freePlanName || DEFAULT_MEMBERSHIP_CONFIG.freePlanName).slice(0, 80),
    freePlanTagline: String(raw.freePlanTagline || DEFAULT_MEMBERSHIP_CONFIG.freePlanTagline).slice(0, 300),
    freePlanPriceUsd:
      typeof raw.freePlanPriceUsd === 'number' && raw.freePlanPriceUsd >= 0 ? raw.freePlanPriceUsd : 0,
    freePlanPriceRwf:
      typeof raw.freePlanPriceRwf === 'number' && raw.freePlanPriceRwf >= 0 ? raw.freePlanPriceRwf : 0,
    freePlanBenefits: sanitizeStringList(raw.freePlanBenefits, DEFAULT_MEMBERSHIP_CONFIG.freePlanBenefits),
    freePlanRestrictions: sanitizeStringList(raw.freePlanRestrictions, DEFAULT_MEMBERSHIP_CONFIG.freePlanRestrictions),
    plusPlanName: String(raw.plusPlanName || DEFAULT_MEMBERSHIP_CONFIG.plusPlanName).slice(0, 80),
    plusPlanTagline: String(raw.plusPlanTagline || DEFAULT_MEMBERSHIP_CONFIG.plusPlanTagline).slice(0, 300),
    plusPlanPriceUsd:
      typeof raw.plusPlanPriceUsd === 'number' && raw.plusPlanPriceUsd >= 0 ? raw.plusPlanPriceUsd : 1,
    plusPlanPriceRwf:
      typeof raw.plusPlanPriceRwf === 'number' && raw.plusPlanPriceRwf >= 0 ? raw.plusPlanPriceRwf : 1400,
    plusPlanBillingPeriod: billing,
    plusPlanAvailable:
      typeof raw.plusPlanAvailable === 'boolean'
        ? raw.plusPlanAvailable
        : DEFAULT_MEMBERSHIP_CONFIG.plusPlanAvailable,
    plusPlanPromoBadge: String(raw.plusPlanPromoBadge || DEFAULT_MEMBERSHIP_CONFIG.plusPlanPromoBadge).slice(0, 60),
    plusPlanBenefits: sanitizeStringList(raw.plusPlanBenefits, DEFAULT_MEMBERSHIP_CONFIG.plusPlanBenefits),
    plusPlanRestrictions: sanitizeStringList(raw.plusPlanRestrictions, DEFAULT_MEMBERSHIP_CONFIG.plusPlanRestrictions),
    comingSoonMessage: String(raw.comingSoonMessage || DEFAULT_COMING_SOON_MESSAGE).slice(0, 500),
    updatedAt: String(raw.updatedAt || new Date().toISOString()).slice(0, 64),
    updatedBy: raw.updatedBy ? String(raw.updatedBy).slice(0, 128) : undefined,
  };
}

export async function fetchMembershipConfig(): Promise<MembershipConfig> {
  try {
    const snap = await getDoc(doc(db, 'MembershipSettings', MEMBERSHIP_DOC_ID));
    if (!snap.exists()) return DEFAULT_MEMBERSHIP_CONFIG;
    return normalizeMembershipConfig(snap.data() as Partial<MembershipConfig>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `MembershipSettings/${MEMBERSHIP_DOC_ID}`);
    return DEFAULT_MEMBERSHIP_CONFIG;
  }
}

export function subscribeMembershipConfig(onUpdate: (cfg: MembershipConfig) => void): () => void {
  return onSnapshot(
    doc(db, 'MembershipSettings', MEMBERSHIP_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_MEMBERSHIP_CONFIG);
      } else {
        onUpdate(normalizeMembershipConfig(snap.data() as Partial<MembershipConfig>));
      }
    },
    () => {
      onUpdate(DEFAULT_MEMBERSHIP_CONFIG);
    }
  );
}

export async function saveMembershipConfig(config: MembershipConfig, adminUid?: string): Promise<MembershipConfig> {
  const normalized = normalizeMembershipConfig({
    ...config,
    id: MEMBERSHIP_DOC_ID,
    updatedAt: new Date().toISOString(),
    updatedBy: adminUid || config.updatedBy || '',
  });
  const payload: Record<string, any> = { ...normalized };
  Object.keys(payload).forEach((k) => {
    if (payload[k] === undefined) delete payload[k];
  });
  try {
    await setDoc(doc(db, 'MembershipSettings', MEMBERSHIP_DOC_ID), payload, { merge: true });
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `MembershipSettings/${MEMBERSHIP_DOC_ID}`);
    throw err;
  }
}

export function getEffectiveLaunchModeStatus(config: MembershipConfig): {
  isLaunchMode: boolean;
  subscriptionsActive: boolean;
  plusPurchasingReady: boolean;
} {
  const subscriptionsActive = Boolean(config.subscriptionSystemEnabled);
  const isLaunchMode = !subscriptionsActive || Boolean(config.subscriptionLaunchMode);
  const plusPurchasingReady = subscriptionsActive && Boolean(config.plusPlanAvailable) && !config.subscriptionLaunchMode;
  return { isLaunchMode, subscriptionsActive, plusPurchasingReady };
}

export function formatBillingPeriodLabel(period: PlusBillingPeriod): string {
  if (period === 'quarterly') return 'quarter';
  if (period === 'yearly') return 'year';
  return 'month';
}
