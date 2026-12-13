import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  DEFAULT_CATEGORIES,
  DEFAULT_OFFLINE_GRACE_MS,
  FREE_ENTITLEMENT_STATE,
  FREE_MAX_BUDGETS,
  FREE_MAX_GOALS,
  PRO_FEATURES,
  BudgetSchema,
  CivilDateSchema,
  DebtSchema,
  EntitlementSchema,
  EventSchema,
  RecurringRuleSchema,
  SavingsGoalSchema,
  TransactionSchema,
  UserSettingsSchema,
  WalletSchema,
  addMonthsClamped,
  canCreateBudget,
  canCreateGoal,
  clampDayOfMonth,
  daysBetweenCivilDates,
  formatMoney,
  fromMinorUnits,
  isFeatureEntitled,
  parseCivilDate,
  toCivilDate,
  toMinorUnits,
  type EntitlementState,
} from '../index';

describe('money utilities', () => {
  it('defines expected currency decimals', () => {
    expect(CURRENCIES.VND.decimals).toBe(0);
    expect(CURRENCIES.JPY.decimals).toBe(0);
    expect(CURRENCIES.USD.decimals).toBe(2);
    expect(CURRENCIES.EUR.decimals).toBe(2);
  });

  it('converts major units to minor units safely without float drift', () => {
    expect(toMinorUnits(50000, 'VND')).toBe(50000);
    expect(toMinorUnits(12.99, 'USD')).toBe(1299);
    expect(toMinorUnits(0.1 + 0.2, 'USD')).toBe(30);
    expect(toMinorUnits(19.995, 'EUR')).toBe(2000);
    expect(toMinorUnits(-0, 'USD')).toBe(0);
    expect(Object.is(toMinorUnits(-0, 'USD'), 0)).toBe(true);
    expect(toMinorUnits(-1500, 'JPY')).toBe(-1500);
  });

  it('converts minor units back to major units', () => {
    expect(fromMinorUnits(50000, 'VND')).toBe(50000);
    expect(fromMinorUnits(1299, 'USD')).toBe(12.99);
    expect(fromMinorUnits(-1299, 'EUR')).toBe(-12.99);
    expect(fromMinorUnits(0, 'USD')).toBe(0);
  });

  it('formats VND and USD cleanly in vi and en locales including negatives', () => {
    expect(formatMoney(50000, 'VND', 'vi')).toBe('50.000 ₫');
    expect(formatMoney(50000, 'VND', 'en')).toBe('50,000 ₫');
    expect(formatMoney(-1250000, 'VND', 'vi')).toBe('-1.250.000 ₫');
    expect(formatMoney(0, 'VND', 'vi')).toBe('0 ₫');

    expect(formatMoney(1299, 'USD', 'en')).toBe('$12.99');
    expect(formatMoney(-1299, 'USD', 'en')).toBe('-$12.99');
    expect(formatMoney(100050, 'USD', 'en')).toBe('$1,000.50');
    expect(formatMoney(100050, 'USD', 'vi')).toBe('$1.000,50');
    expect(formatMoney(5, 'USD', 'en')).toBe('$0.05');

    expect(formatMoney(1500, 'JPY', 'en')).toBe('¥1,500');
    expect(formatMoney(-2550, 'EUR', 'en')).toBe('-€25.50');
  });
});

describe('civil date utilities', () => {
  it('validates civil dates with CivilDateSchema including leap years', () => {
    expect(CivilDateSchema.safeParse('2024-02-29').success).toBe(true);
    expect(CivilDateSchema.safeParse('2026-02-29').success).toBe(false);
    expect(CivilDateSchema.safeParse('2026-04-31').success).toBe(false);
    expect(CivilDateSchema.safeParse('2026-13-01').success).toBe(false);
    expect(CivilDateSchema.safeParse('2026-2-5').success).toBe(false);
    expect(CivilDateSchema.safeParse('2026-02-28').success).toBe(true);
  });

  it('extracts local civil date from Date instance', () => {
    const localDate = new Date(2026, 0, 5, 23, 59, 59);
    expect(toCivilDate(localDate)).toBe('2026-01-05');
  });

  it('parses civil dates into numeric parts', () => {
    expect(parseCivilDate('2026-12-31')).toEqual({ year: 2026, month: 12, day: 31 });
    expect(() => parseCivilDate('2026-02-30')).toThrow();
  });

  it('clamps end-of-month days accurately across leap and non-leap years', () => {
    expect(clampDayOfMonth(2026, 2, 31)).toBe('2026-02-28');
    expect(clampDayOfMonth(2024, 2, 31)).toBe('2024-02-29');
    expect(clampDayOfMonth(2000, 2, 30)).toBe('2000-02-29');
    expect(clampDayOfMonth(1900, 2, 30)).toBe('1900-02-28');
    expect(clampDayOfMonth(2026, 4, 31)).toBe('2026-04-30');
    expect(clampDayOfMonth(2026, 3, 0)).toBe('2026-03-01');
  });

  it('adds months with clamping and optional anchor day preservation', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsClamped('2026-02-28', 1, 31)).toBe('2026-03-31');
    expect(addMonthsClamped('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonthsClamped('2026-12-15', 2)).toBe('2027-02-15');
  });

  it('computes exact days between civil dates', () => {
    expect(daysBetweenCivilDates('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetweenCivilDates('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetweenCivilDates('2026-03-10', '2026-03-05')).toBe(-5);
    expect(daysBetweenCivilDates('2026-03-10', '2026-03-10')).toBe(0);
  });
});

describe('deterministic default categories', () => {
  it('contains all 15 expected deterministic IDs without duplicates', () => {
    const ids = DEFAULT_CATEGORIES.map((c) => c.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(15);
    expect(ids).toEqual([
      'cat_exp_food',
      'cat_exp_transport',
      'cat_exp_bills',
      'cat_exp_shopping',
      'cat_exp_health',
      'cat_exp_entertainment',
      'cat_exp_education',
      'cat_exp_family',
      'cat_inc_salary',
      'cat_inc_bonus',
      'cat_inc_freelance',
      'cat_inc_investment',
      'cat_sys_transfer',
      'cat_sys_adjustment',
      'cat_sys_debt',
    ]);
    for (const cat of DEFAULT_CATEGORIES) {
      expect(cat.isDefault).toBe(true);
      expect(cat.nameVi.length).toBeGreaterThan(0);
      expect(cat.nameEn.length).toBeGreaterThan(0);
    }
  });
});

describe('entitlements & offline grace window', () => {
  const now = 1_750_000_000_000;

  it('denies Pro features for free tier', () => {
    expect(isFeatureEntitled('cloud_sync', FREE_ENTITLEMENT_STATE, now)).toBe(false);
    expect(Object.keys(PRO_FEATURES)).toHaveLength(7);
  });

  it('allows active non-expired Pro subscription', () => {
    const activePro: EntitlementState = {
      tier: 'pro',
      planType: 'yearly',
      status: 'active',
      expiresAt: now + 60_000,
      lastVerifiedAt: now - 1_000,
    };
    expect(isFeatureEntitled('cloud_sync', activePro, now)).toBe(true);
    expect(isFeatureEntitled('ai_ocr', activePro, now)).toBe(true);
  });

  it('allows lifetime Pro when expiresAt is null', () => {
    const lifetimePro: EntitlementState = {
      tier: 'pro',
      planType: 'lifetime',
      status: 'active',
      expiresAt: null,
      lastVerifiedAt: now - DEFAULT_OFFLINE_GRACE_MS * 10,
    };
    expect(isFeatureEntitled('bulk_export', lifetimePro, now)).toBe(true);
  });

  it('honors 14-day offline grace window when expiresAt has passed but lastVerifiedAt is recent', () => {
    const withinGrace: EntitlementState = {
      tier: 'pro',
      planType: 'monthly',
      status: 'grace_period',
      expiresAt: now - 2 * 24 * 60 * 60 * 1000,
      lastVerifiedAt: now - (DEFAULT_OFFLINE_GRACE_MS - 1_000),
    };
    expect(isFeatureEntitled('r2_receipts', withinGrace, now)).toBe(true);

    const beyondGrace: EntitlementState = {
      ...withinGrace,
      lastVerifiedAt: now - (DEFAULT_OFFLINE_GRACE_MS + 1_000),
    };
    expect(isFeatureEntitled('r2_receipts', beyondGrace, now)).toBe(false);
  });

  it('grants Pro during active 3-day free trial and expires immediately after trial ends', () => {
    const trialing: EntitlementState = {
      tier: 'pro',
      planType: 'monthly',
      status: 'trialing',
      expiresAt: now + 3 * 24 * 60 * 60 * 1000,
      lastVerifiedAt: now,
    };
    expect(isFeatureEntitled('cloud_sync', trialing, now)).toBe(true);
    expect(isFeatureEntitled('cloud_sync', trialing, trialing.expiresAt! + 1)).toBe(false);
  });

  it('denies explicitly expired Pro status', () => {
    const expiredPro: EntitlementState = {
      tier: 'pro',
      planType: 'monthly',
      status: 'expired',
      expiresAt: now + 60_000,
      lastVerifiedAt: now,
    };
    expect(isFeatureEntitled('cloud_sync', expiredPro, now)).toBe(false);
  });

  it('enforces Free-tier budget and goal caps while unlocking unlimited for Pro', () => {
    expect(FREE_MAX_BUDGETS).toBe(3);
    expect(FREE_MAX_GOALS).toBe(2);

    expect(canCreateBudget(0, FREE_ENTITLEMENT_STATE, now)).toBe(true);
    expect(canCreateBudget(2, FREE_ENTITLEMENT_STATE, now)).toBe(true);
    expect(canCreateBudget(3, FREE_ENTITLEMENT_STATE, now)).toBe(false);
    expect(canCreateGoal(1, FREE_ENTITLEMENT_STATE, now)).toBe(true);
    expect(canCreateGoal(2, FREE_ENTITLEMENT_STATE, now)).toBe(false);

    const activePro: EntitlementState = {
      tier: 'pro',
      planType: 'monthly',
      status: 'active',
      expiresAt: now + 60_000,
      lastVerifiedAt: now,
    };
    expect(canCreateBudget(10, activePro, now)).toBe(true);
    expect(canCreateGoal(10, activePro, now)).toBe(true);
  });
});

describe('Zod domain schemas', () => {
  const baseSync = {
    id: 'row_1',
    userId: 'local_user',
    createdAt: 1_750_000_000_000,
    updatedAt: 1_750_000_000_000,
    serverUpdatedAt: null,
    deletedAt: null,
    syncStatus: 'pending' as const,
  };

  it('validates all core entities with integer minor units and civil dates', () => {
    expect(
      UserSettingsSchema.parse({
        ...baseSync,
        reportingCurrency: 'VND',
        locale: 'vi',
        paydayDayOfMonth: 25,
        hideBalances: false,
        onboardingCompleted: true,
      }).paydayDayOfMonth,
    ).toBe(25);

    expect(
      WalletSchema.parse({
        ...baseSync,
        name: 'Cash',
        type: 'cash',
        currency: 'VND',
        initialBalanceMinor: 500000,
        icon: 'wallet',
        color: '#16A34A',
        includeInTotal: true,
        isArchived: false,
      }).initialBalanceMinor,
    ).toBe(500000);

    expect(
      EventSchema.parse({
        ...baseSync,
        name: 'Tet 2027',
        startDate: '2027-02-01',
        endDate: '2027-02-15',
        budgetMinor: 10000000,
        isArchived: false,
      }).name,
    ).toBe('Tet 2027');

    expect(
      TransactionSchema.parse({
        ...baseSync,
        type: 'expense',
        amountMinor: 50000,
        currency: 'VND',
        reportingAmountMinor: 50000,
        toAmountMinor: null,
        exchangeRate: null,
        categoryId: 'cat_exp_food',
        walletId: 'wallet_cash',
        toWalletId: null,
        eventId: null,
        goalId: null,
        debtId: null,
        recurringRuleId: null,
        occurredDate: '2026-06-15',
        occurredAt: 1_750_000_000_000,
        note: 'Pho bo',
        receiptR2Key: null,
        receiptLocalUri: null,
        status: 'confirmed',
      }).amountMinor,
    ).toBe(50000);

    expect(
      BudgetSchema.parse({
        ...baseSync,
        name: 'Monthly Food',
        categoryId: 'cat_exp_food',
        walletId: null,
        amountLimitMinor: 3000000,
        period: 'monthly',
        startDate: '2026-06-01',
        endDate: '2026-06-30',
        rolloverEnabled: false,
        alertThresholdPct: 80,
      }).alertThresholdPct,
    ).toBe(80);

    expect(
      SavingsGoalSchema.parse({
        ...baseSync,
        name: 'Emergency Fund',
        targetAmountMinor: 50000000,
        initialSavedMinor: 5000000,
        targetDate: '2027-01-01',
        linkedWalletId: 'wallet_bank',
        icon: 'piggy-bank',
        color: '#0EA5E9',
        status: 'active',
      }).targetAmountMinor,
    ).toBe(50000000);

    expect(
      RecurringRuleSchema.parse({
        ...baseSync,
        templateTransactionJson: '{"type":"expense","amountMinor":5000000}',
        frequency: 'monthly',
        interval: 1,
        dayOfMonth: 31,
        nextRunDate: '2026-07-31',
        endDate: null,
        autoCreate: true,
      }).dayOfMonth,
    ).toBe(31);

    expect(
      DebtSchema.parse({
        ...baseSync,
        type: 'lend',
        personName: 'Minh',
        principalAmountMinor: 2000000,
        dueDate: '2026-08-01',
        walletId: 'wallet_bank',
        note: 'Lunch split',
        status: 'open',
      }).principalAmountMinor,
    ).toBe(2000000);

    expect(
      EntitlementSchema.parse({
        userId: 'local_user',
        tier: 'free',
        planType: null,
        store: null,
        expiresAt: null,
        originalTransactionId: null,
        status: 'expired',
        lastVerifiedAt: null,
        updatedAt: 1_750_000_000_000,
      }).tier,
    ).toBe('free');
  });

  it('rejects floating-point monetary values and invalid civil dates', () => {
    const floatTx = TransactionSchema.safeParse({
      ...baseSync,
      type: 'expense',
      amountMinor: 12.99,
      currency: 'USD',
      reportingAmountMinor: 1299,
      toAmountMinor: null,
      exchangeRate: null,
      categoryId: 'cat_exp_food',
      walletId: 'wallet_cash',
      toWalletId: null,
      eventId: null,
      goalId: null,
      debtId: null,
      recurringRuleId: null,
      occurredDate: '2026-06-15',
      occurredAt: 1_750_000_000_000,
      note: null,
      receiptR2Key: null,
      status: 'confirmed',
    });
    expect(floatTx.success).toBe(false);

    const badDateTx = TransactionSchema.safeParse({
      ...baseSync,
      type: 'expense',
      amountMinor: 1299,
      currency: 'USD',
      reportingAmountMinor: 1299,
      toAmountMinor: null,
      exchangeRate: null,
      categoryId: 'cat_exp_food',
      walletId: 'wallet_cash',
      toWalletId: null,
      eventId: null,
      goalId: null,
      debtId: null,
      recurringRuleId: null,
      occurredDate: '2026-02-30',
      occurredAt: 1_750_000_000_000,
      note: null,
      receiptR2Key: null,
      status: 'confirmed',
    });
    expect(badDateTx.success).toBe(false);
  });
});
