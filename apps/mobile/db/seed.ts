import { DEFAULT_CATEGORIES, type CurrencyCode } from '@moneycheck/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';

export const LOCAL_USER_ID = 'local_guest';
export const DEFAULT_SETTINGS_ID = 'settings_local';

/**
 * Seeds 3 default quick templates when `quick_templates` is empty and a Cash wallet exists.
 */
export async function seedDefaultQuickTemplates(
  db: ExpoSQLiteDatabase<typeof schema>,
  options?: { locale?: 'vi' | 'en'; currency?: CurrencyCode },
): Promise<void> {
  const existingTemplates = await db
    .select({ id: schema.quickTemplates.id })
    .from(schema.quickTemplates)
    .limit(1);

  if (existingTemplates.length > 0) {
    return;
  }

  const cashWallets = await db
    .select({
      id: schema.wallets.id,
      currency: schema.wallets.currency,
    })
    .from(schema.wallets)
    .where(
      and(
        eq(schema.wallets.type, 'cash'),
        eq(schema.wallets.isArchived, false),
        isNull(schema.wallets.deletedAt),
      ),
    )
    .limit(1);

  const cashWallet = cashWallets[0];
  if (!cashWallet) {
    return;
  }

  let locale = options?.locale;
  if (!locale) {
    const settingsRows = await db
      .select({ locale: schema.userSettings.locale })
      .from(schema.userSettings)
      .where(
        and(
          eq(schema.userSettings.id, DEFAULT_SETTINGS_ID),
          isNull(schema.userSettings.deletedAt),
        ),
      )
      .limit(1);
    locale = (settingsRows[0]?.locale === 'en' ? 'en' : 'vi');
  }

  const currency = (options?.currency ?? cashWallet.currency ?? 'VND') as CurrencyCode;
  const now = Date.now();
  const isVnd = currency === 'VND';

  const templates = [
    {
      id: 'tpl_coffee',
      label: locale === 'en' ? (isVnd ? 'Coffee 35k' : 'Coffee') : (isVnd ? 'Cà phê 35k' : 'Cà phê'),
      type: 'expense' as const,
      amountMinor: isVnd ? 35_000 : 500,
      currency,
      categoryId: 'cat_exp_food',
      walletId: cashWallet.id,
      note: locale === 'en' ? 'Coffee' : 'Cà phê',
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'tpl_lunch',
      label: locale === 'en' ? (isVnd ? 'Lunch 50k' : 'Lunch') : (isVnd ? 'Ăn trưa 50k' : 'Ăn trưa'),
      type: 'expense' as const,
      amountMinor: isVnd ? 50_000 : 1200,
      currency,
      categoryId: 'cat_exp_food',
      walletId: cashWallet.id,
      note: locale === 'en' ? 'Lunch' : 'Ăn trưa',
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: 'tpl_transport',
      label:
        locale === 'en'
          ? isVnd
            ? 'Transport 30k'
            : 'Transport'
          : isVnd
            ? 'Di chuyển 30k'
            : 'Di chuyển',
      type: 'expense' as const,
      amountMinor: isVnd ? 30_000 : 800,
      currency,
      categoryId: 'cat_exp_transport',
      walletId: cashWallet.id,
      note: locale === 'en' ? 'Transport' : 'Di chuyển',
      sortOrder: 3,
      createdAt: now,
    },
  ];

  await db
    .insert(schema.quickTemplates)
    .values(templates)
    .onConflictDoNothing({ target: schema.quickTemplates.id });
}

/**
 * Idempotently seeds deterministic default categories, default user_settings,
 * default free-tier entitlement row, and default quick templates (when Cash wallet exists).
 */
export async function seedDefaults(db: ExpoSQLiteDatabase<typeof schema>): Promise<void> {
  const now = Date.now();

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
      reportingCurrency: 'VND',
      locale: 'vi',
      paydayDayOfMonth: 1,
      hideBalances: false,
      onboardingCompleted: false,
    })
    .onConflictDoNothing({ target: schema.userSettings.id });

  await db
    .insert(schema.categories)
    .values(
      DEFAULT_CATEGORIES.map((cat) => ({
        id: cat.id,
        userId: LOCAL_USER_ID,
        createdAt: now,
        updatedAt: now,
        serverUpdatedAt: null,
        deletedAt: null,
        syncStatus: 'pending',
        parentId: cat.parentId,
        name: cat.nameVi,
        type: cat.type,
        icon: cat.icon,
        color: cat.color,
        isDefault: cat.isDefault,
      })),
    )
    .onConflictDoNothing({ target: schema.categories.id });

  await db
    .insert(schema.entitlements)
    .values({
      userId: LOCAL_USER_ID,
      tier: 'free',
      planType: null,
      store: null,
      expiresAt: null,
      originalTransactionId: null,
      status: 'expired',
      lastVerifiedAt: null,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: schema.entitlements.userId });

  await seedDefaultQuickTemplates(db);
}
