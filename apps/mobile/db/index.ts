import {
  DEFAULT_CATEGORIES,
  computeSafeToSpendTodayMinor,
  daysInMonth,
  formatCivilDateParts,
  parseCivilDate,
  toCivilDate,
  type CurrencyCode,
} from '@moneycheck/shared';
import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import {
  DEFAULT_BANK_WALLET_ID,
  DEFAULT_CASH_WALLET_ID,
  db,
  initDatabase,
  sqlite,
} from './client';
import { listTransactions, type DashboardSummary } from './repositories';
import * as schema from './schema';
import { DEFAULT_SETTINGS_ID, LOCAL_USER_ID, seedDefaultQuickTemplates } from './seed';

export { DEFAULT_BANK_WALLET_ID, DEFAULT_CASH_WALLET_ID, db, initDatabase, sqlite };

export async function hasCompletedOnboarding(): Promise<boolean> {
  await initDatabase();
  const rows = await db
    .select({ onboardingCompleted: schema.userSettings.onboardingCompleted })
    .from(schema.userSettings)
    .where(
      and(
        eq(schema.userSettings.id, DEFAULT_SETTINGS_ID),
        isNull(schema.userSettings.deletedAt),
      ),
    )
    .limit(1);

  return Boolean(rows[0]?.onboardingCompleted);
}

export interface CompleteOnboardingInput {
  reportingCurrency: CurrencyCode;
  locale: 'vi' | 'en';
  paydayDayOfMonth: number;
  cashInitialMinor: number;
  bankInitialMinor: number;
}

/**
 * Completes first-launch onboarding: updates user settings, localizes seeded categories,
 * creates initial Cash & Bank wallets with integer minor-unit starting balances, and
 * seeds default quick templates.
 */
export async function completeOnboarding(input: CompleteOnboardingInput): Promise<void> {
  await initDatabase();
  const now = Date.now();
  const payday = Math.min(Math.max(Math.trunc(input.paydayDayOfMonth), 1), 31);
  const cashInitial = Math.trunc(input.cashInitialMinor);
  const bankInitial = Math.trunc(input.bankInitialMinor);

  await db
    .insert(schema.userSettings)
    .values({
      id: DEFAULT_SETTINGS_ID,
      userId: LOCAL_USER_ID,
      createdAt: now,
      updatedAt: now,
      serverUpdatedAt: null,
      deletedAt: null,
      syncStatus: 'pending',
      reportingCurrency: input.reportingCurrency,
      locale: input.locale,
      paydayDayOfMonth: payday,
      hideBalances: false,
      onboardingCompleted: true,
    })
    .onConflictDoUpdate({
      target: schema.userSettings.id,
      set: {
        reportingCurrency: input.reportingCurrency,
        locale: input.locale,
        paydayDayOfMonth: payday,
        onboardingCompleted: true,
        updatedAt: now,
        syncStatus: 'pending',
      },
    });

  const cashName = input.locale === 'en' ? 'Cash' : 'Tiền mặt';
  const bankName = input.locale === 'en' ? 'Bank Account' : 'Tài khoản ngân hàng';

  await db
    .insert(schema.wallets)
    .values({
      id: DEFAULT_CASH_WALLET_ID,
      userId: LOCAL_USER_ID,
      createdAt: now,
      updatedAt: now,
      serverUpdatedAt: null,
      deletedAt: null,
      syncStatus: 'pending',
      name: cashName,
      type: 'cash',
      currency: input.reportingCurrency,
      initialBalanceMinor: cashInitial,
      icon: 'wallet',
      color: '#16A34A',
      includeInTotal: true,
      isArchived: false,
    })
    .onConflictDoUpdate({
      target: schema.wallets.id,
      set: {
        name: cashName,
        currency: input.reportingCurrency,
        initialBalanceMinor: cashInitial,
        isArchived: false,
        deletedAt: null,
        updatedAt: now,
        syncStatus: 'pending',
      },
    });

  await db
    .insert(schema.wallets)
    .values({
      id: DEFAULT_BANK_WALLET_ID,
      userId: LOCAL_USER_ID,
      createdAt: now,
      updatedAt: now,
      serverUpdatedAt: null,
      deletedAt: null,
      syncStatus: 'pending',
      name: bankName,
      type: 'bank',
      currency: input.reportingCurrency,
      initialBalanceMinor: bankInitial,
      icon: 'landmark',
      color: '#2563EB',
      includeInTotal: true,
      isArchived: false,
    })
    .onConflictDoUpdate({
      target: schema.wallets.id,
      set: {
        name: bankName,
        currency: input.reportingCurrency,
        initialBalanceMinor: bankInitial,
        isArchived: false,
        deletedAt: null,
        updatedAt: now,
        syncStatus: 'pending',
      },
    });

  // Update default category labels to match selected onboarding locale.
  for (const cat of DEFAULT_CATEGORIES) {
    const localizedName = input.locale === 'en' ? cat.nameEn : cat.nameVi;
    await db
      .update(schema.categories)
      .set({
        name: localizedName,
        updatedAt: now,
        syncStatus: 'pending',
      })
      .where(eq(schema.categories.id, cat.id));
  }

  await seedDefaultQuickTemplates(db, {
    locale: input.locale,
    currency: input.reportingCurrency,
  });
}

/**
 * Derives total balance, current-month cashflow, safe-to-spend today, and recent transactions
 * from wallets.initial_balance_minor + confirmed non-deleted transactions.
 * Never relies on a mutable stored balance column.
 */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  await initDatabase();

  const today = toCivilDate();
  const { year, month, day } = parseCivilDate(today);
  const lastDay = daysInMonth(year, month);
  const monthStart = formatCivilDateParts(year, month, 1);
  const monthEnd = formatCivilDateParts(year, month, lastDay);
  const daysLeftInCycle = Math.max(1, lastDay - day + 1);

  const [settingsRows, activeWallets, confirmedTxs, activeBudgets, recentTransactions] =
    await Promise.all([
      db
        .select({ reportingCurrency: schema.userSettings.reportingCurrency })
        .from(schema.userSettings)
        .where(
          and(
            eq(schema.userSettings.id, DEFAULT_SETTINGS_ID),
            isNull(schema.userSettings.deletedAt),
          ),
        )
        .limit(1),
      db
        .select({
          id: schema.wallets.id,
          initialBalanceMinor: schema.wallets.initialBalanceMinor,
          includeInTotal: schema.wallets.includeInTotal,
        })
        .from(schema.wallets)
        .where(and(eq(schema.wallets.isArchived, false), isNull(schema.wallets.deletedAt))),
      db
        .select({
          type: schema.transactions.type,
          reportingAmountMinor: schema.transactions.reportingAmountMinor,
          toAmountMinor: schema.transactions.toAmountMinor,
          walletId: schema.transactions.walletId,
          toWalletId: schema.transactions.toWalletId,
          occurredDate: schema.transactions.occurredDate,
        })
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.status, 'confirmed'),
            isNull(schema.transactions.deletedAt),
          ),
        ),
      db
        .select({
          amountLimitMinor: schema.budgets.amountLimitMinor,
        })
        .from(schema.budgets)
        .where(
          and(
            isNull(schema.budgets.deletedAt),
            lte(schema.budgets.startDate, today),
            gte(schema.budgets.endDate, today),
          ),
        ),
      listTransactions({ limit: 10 }),
    ]);

  const reportingCurrency = (settingsRows[0]?.reportingCurrency ?? 'VND') as CurrencyCode;

  const includedWalletIds = new Set<string>();
  let totalBalanceMinor = 0;

  for (const wallet of activeWallets) {
    if (wallet.includeInTotal) {
      includedWalletIds.add(wallet.id);
      totalBalanceMinor += wallet.initialBalanceMinor;
    }
  }

  let monthIncomeMinor = 0;
  let monthExpenseMinor = 0;

  for (const tx of confirmedTxs) {
    const sourceIncluded = includedWalletIds.has(tx.walletId);
    const destIncluded = tx.toWalletId !== null && includedWalletIds.has(tx.toWalletId);
    const inCurrentMonth = tx.occurredDate >= monthStart && tx.occurredDate <= monthEnd;

    switch (tx.type) {
      case 'income':
        if (sourceIncluded) {
          totalBalanceMinor += tx.reportingAmountMinor;
          if (inCurrentMonth) {
            monthIncomeMinor += tx.reportingAmountMinor;
          }
        }
        break;
      case 'expense':
        if (sourceIncluded) {
          totalBalanceMinor -= tx.reportingAmountMinor;
          if (inCurrentMonth) {
            monthExpenseMinor += tx.reportingAmountMinor;
          }
        }
        break;
      case 'adjustment':
        if (sourceIncluded) {
          totalBalanceMinor += tx.reportingAmountMinor;
        }
        break;
      case 'transfer':
        if (sourceIncluded && !destIncluded) {
          totalBalanceMinor -= tx.reportingAmountMinor;
        } else if (!sourceIncluded && destIncluded) {
          totalBalanceMinor += tx.toAmountMinor ?? tx.reportingAmountMinor;
        }
        break;
    }
  }

  const totalBudgetLimitMinor = activeBudgets.reduce((sum, b) => sum + b.amountLimitMinor, 0);
  const remainingBudgetMinor =
    totalBudgetLimitMinor > 0
      ? totalBudgetLimitMinor - monthExpenseMinor
      : monthIncomeMinor > 0
        ? monthIncomeMinor - monthExpenseMinor
        : totalBalanceMinor;

  const safeToSpendTodayMinor = computeSafeToSpendTodayMinor({
    remainingBudgetMinor,
    daysLeftInCycle,
  });

  return {
    totalBalanceMinor,
    monthIncomeMinor,
    monthExpenseMinor,
    safeToSpendTodayMinor,
    reportingCurrency,
    walletCount: activeWallets.length,
    transactionCount: confirmedTxs.length,
    recentTransactions,
  };
}

export * from './schema';
export * from './repositories';
export * from './budgets';
export * from './analytics';
export * from './goals';
export * from './recurring';
export * from './debts';
export * from './drafts';
export * from './categoriesEvents';
export { DB_NAME, SCHEMA_VERSION, createPreMigrationSnapshot } from './migrations';
export {
  DEFAULT_SETTINGS_ID,
  LOCAL_USER_ID,
  seedDefaultQuickTemplates,
  seedDefaults,
} from './seed';
