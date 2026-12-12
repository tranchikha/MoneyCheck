import { DEFAULT_CATEGORIES } from '@moneycheck/shared';
import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';

export const LOCAL_USER_ID = 'local_guest';
export const DEFAULT_SETTINGS_ID = 'settings_local';

/**
 * Idempotently seeds deterministic default categories, default user_settings,
 * and default free-tier entitlement row.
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
}
