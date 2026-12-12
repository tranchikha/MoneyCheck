import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { DB_NAME, runMigrations } from './migrations';
import * as schema from './schema';
import { seedDefaults } from './seed';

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
