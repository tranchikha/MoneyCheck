import { DEFAULT_CATEGORIES, type CurrencyCode } from '@moneycheck/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { DB_NAME, runMigrations } from './migrations';
import * as schema from './schema';
import { DEFAULT_SETTINGS_ID, LOCAL_USER_ID, seedDefaults } from './seed';

export const sqlite = openDatabaseSync(DB_NAME);
export const db = drizzle(sqlite, { schema });

export const DEFAULT_CASH_WALLET_ID = 'wallet_default_cash';
export const DEFAULT_BANK_WALLET_ID = 'wallet_default_bank';

let initPromise: Promise<void> | null = null;

/**
 * Bootstraps local SQLite schema, indexes, pre-migration backups, and idempotent seed rows.
 */
export async function initDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await runMigrations(sqlite);
      await seedDefaults(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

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
 * and creates initial Cash & Bank wallets with integer minor-unit starting balances.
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
}

export interface DashboardSummary {
  totalBalanceMinor: number;
  reportingCurrency: CurrencyCode;
  walletCount: number;
  transactionCount: number;
}

/**
 * Derives total balance from wallets.initial_balance_minor + confirmed non-deleted transactions.
 * Never relies on a mutable stored balance column.
 */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  await initDatabase();

  const settingsRows = await db
    .select({ reportingCurrency: schema.userSettings.reportingCurrency })
    .from(schema.userSettings)
    .where(
      and(
        eq(schema.userSettings.id, DEFAULT_SETTINGS_ID),
        isNull(schema.userSettings.deletedAt),
      ),
    )
    .limit(1);

  const reportingCurrency = (settingsRows[0]?.reportingCurrency ?? 'VND') as CurrencyCode;

  const activeWallets = await db
    .select({
      id: schema.wallets.id,
      initialBalanceMinor: schema.wallets.initialBalanceMinor,
      includeInTotal: schema.wallets.includeInTotal,
    })
    .from(schema.wallets)
    .where(and(eq(schema.wallets.isArchived, false), isNull(schema.wallets.deletedAt)));

  const includedWalletIds = new Set<string>();
  let totalBalanceMinor = 0;

  for (const wallet of activeWallets) {
    if (wallet.includeInTotal) {
      includedWalletIds.add(wallet.id);
      totalBalanceMinor += wallet.initialBalanceMinor;
    }
  }

  const confirmedTxs = await db
    .select({
      type: schema.transactions.type,
      reportingAmountMinor: schema.transactions.reportingAmountMinor,
      toAmountMinor: schema.transactions.toAmountMinor,
      walletId: schema.transactions.walletId,
      toWalletId: schema.transactions.toWalletId,
    })
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.status, 'confirmed'),
        isNull(schema.transactions.deletedAt),
      ),
    );

  for (const tx of confirmedTxs) {
    const sourceIncluded = includedWalletIds.has(tx.walletId);
    const destIncluded = tx.toWalletId !== null && includedWalletIds.has(tx.toWalletId);

    switch (tx.type) {
      case 'income':
        if (sourceIncluded) {
          totalBalanceMinor += tx.reportingAmountMinor;
        }
        break;
      case 'expense':
        if (sourceIncluded) {
          totalBalanceMinor -= tx.reportingAmountMinor;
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

  return {
    totalBalanceMinor,
    reportingCurrency,
    walletCount: activeWallets.length,
    transactionCount: confirmedTxs.length,
  };
}

export * from './schema';
export { DB_NAME, SCHEMA_VERSION, createPreMigrationSnapshot } from './migrations';
export { DEFAULT_SETTINGS_ID, LOCAL_USER_ID, seedDefaults } from './seed';
