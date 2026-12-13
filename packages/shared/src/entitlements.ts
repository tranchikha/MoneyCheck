export type ProFeatureKey =
  | 'cloud_sync'
  | 'r2_receipts'
  | 'ai_ocr'
  | 'unlimited_budgets'
  | 'unlimited_goals'
  | 'bulk_export'
  | 'custom_themes';

export interface ProFeatureMetadata {
  key: ProFeatureKey;
  label: string;
  description: string;
  labelVi: string;
  descriptionVi: string;
}

export const PRO_FEATURES: Record<ProFeatureKey, ProFeatureMetadata> = {
  cloud_sync: {
    key: 'cloud_sync',
    label: 'Multi-Device Cloud Sync',
    description: 'Sync your ledger automatically across Android and iOS devices via Cloudflare.',
    labelVi: 'Đồng bộ đám mây đa thiết bị',
    descriptionVi: 'Tự động đồng bộ sổ thu chi giữa các thiết bị Android và iOS.',
  },
  r2_receipts: {
    key: 'r2_receipts',
    label: 'Cloud Receipt Backup',
    description: 'Back up and sync compressed receipt photos securely in the cloud.',
    labelVi: 'Lưu trữ hóa đơn đám mây',
    descriptionVi: 'Sao lưu và đồng bộ ảnh hóa đơn an toàn trên đám mây.',
  },
  ai_ocr: {
    key: 'ai_ocr',
    label: 'AI Receipt Parsing',
    description: 'Smart cloud OCR extraction for merchant, date, category, and total amount.',
    labelVi: 'Quét hóa đơn AI thông minh',
    descriptionVi: 'Tự động nhận diện cửa hàng, ngày, hạng mục và tổng tiền bằng AI.',
  },
  unlimited_budgets: {
    key: 'unlimited_budgets',
    label: 'Unlimited Budgets',
    description: 'Create unlimited spending plans across categories, wallets, and custom periods.',
    labelVi: 'Ngân sách không giới hạn',
    descriptionVi: 'Tạo không giới hạn kế hoạch chi tiêu theo hạng mục, ví và kỳ tùy chỉnh.',
  },
  unlimited_goals: {
    key: 'unlimited_goals',
    label: 'Unlimited Savings Goals',
    description: 'Track as many savings buckets and target dates as you need.',
    labelVi: 'Mục tiêu tiết kiệm không giới hạn',
    descriptionVi: 'Theo dõi không giới hạn các quỹ tiết kiệm và ngày mục tiêu.',
  },
  bulk_export: {
    key: 'bulk_export',
    label: 'Bulk CSV & JSON Export',
    description: 'Export full multi-year ledgers and category summaries for spreadsheets.',
    labelVi: 'Xuất dữ liệu CSV & JSON hàng loạt',
    descriptionVi: 'Xuất toàn bộ sổ giao dịch nhiều năm phục vụ báo cáo bảng tính.',
  },
  custom_themes: {
    key: 'custom_themes',
    label: 'Custom Themes & Icons',
    description: 'Personalize MoneyCheck with custom color palettes and app icons.',
    labelVi: 'Giao diện & Biểu tượng tùy chỉnh',
    descriptionVi: 'Cá nhân hóa MoneyCheck với bảng màu và biểu tượng ứng dụng riêng.',
  },
};

export type EntitlementTier = 'free' | 'pro';
export type EntitlementPlanType = 'monthly' | 'yearly' | 'lifetime' | null;
export type EntitlementStatus = 'active' | 'trialing' | 'expired' | 'grace_period';

export const PRO_TRIAL_DAYS = 3;
export const PRO_TRIAL_DURATION_MS = PRO_TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const PRO_MONTHLY_PRICE_USD = 2.99;
export const FREE_MAX_BUDGETS = 3;
export const FREE_MAX_GOALS = 2;

export type EntitlementSource = 'store' | 'vip_grant' | 'promo_event' | 'trial' | 'dev_override' | 'free';

export interface EntitlementState {
  tier: EntitlementTier;
  planType: EntitlementPlanType;
  status: EntitlementStatus;
  /** Epoch milliseconds when the subscription expires, or null for lifetime Pro / free tier. */
  expiresAt: number | null;
  /** Epoch milliseconds of the last successful server/store verification. */
  lastVerifiedAt: number | null;
  /** Optional provenance distinguishing paid store IAPs from VIP grants, timed promos, or trials. */
  source?: EntitlementSource;
  /** Optional display label for active event promos or VIP grants. */
  promoLabel?: string | null;
}

export const FREE_ENTITLEMENT_STATE: EntitlementState = {
  tier: 'free',
  planType: null,
  status: 'expired',
  expiresAt: null,
  lastVerifiedAt: null,
};

/** 14 days offline grace window so paying Pro users aren't locked out while offline. */
export const DEFAULT_OFFLINE_GRACE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Evaluates whether a Pro feature is currently entitled for the user.
 * Returns true if:
 * - tier === 'pro' AND status is 'active' or 'grace_period', AND
 * - lifetime (`expiresAt === null`), OR `expiresAt > nowMs`, OR within `DEFAULT_OFFLINE_GRACE_MS` of `lastVerifiedAt`.
 */
export function isFeatureEntitled(
  feature: ProFeatureKey,
  state: EntitlementState,
  nowMs: number = Date.now(),
): boolean {
  if (!(feature in PRO_FEATURES)) {
    return false;
  }

  if (state.tier !== 'pro') {
    return false;
  }

  if (state.status === 'trialing') {
    return state.expiresAt !== null && state.expiresAt > nowMs;
  }

  if (state.status !== 'active' && state.status !== 'grace_period') {
    return false;
  }

  // Lifetime Pro
  if (state.expiresAt === null) {
    return true;
  }

  // Active subscription not yet expired
  if (state.expiresAt > nowMs) {
    return true;
  }

  // Offline grace window based on lastVerifiedAt
  if (
    state.lastVerifiedAt !== null &&
    nowMs >= state.lastVerifiedAt &&
    nowMs - state.lastVerifiedAt <= DEFAULT_OFFLINE_GRACE_MS
  ) {
    return true;
  }

  return false;
}

export function canCreateBudget(
  activeCount: number,
  state: EntitlementState,
  nowMs: number = Date.now(),
): boolean {
  return activeCount < FREE_MAX_BUDGETS || isFeatureEntitled('unlimited_budgets', state, nowMs);
}

export function canCreateGoal(
  activeCount: number,
  state: EntitlementState,
  nowMs: number = Date.now(),
): boolean {
  return activeCount < FREE_MAX_GOALS || isFeatureEntitled('unlimited_goals', state, nowMs);
}
