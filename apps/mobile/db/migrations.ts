import * as FileSystem from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

export const DB_NAME = 'moneycheck.db';
export const SCHEMA_VERSION = 2;

/**
 * Copies the local SQLite database file to `backups/moneycheck-v{version}-{timestamp}.db`
 * before applying a schema upgrade, protecting user data against migration failures.
 */
export async function createPreMigrationSnapshot(fromVersion: number): Promise<string | null> {
  const docDir = FileSystem.documentDirectory;
  if (!docDir) {
    return null;
  }

  const sourceUri = `${docDir}SQLite/${DB_NAME}`;
  const sourceInfo = await FileSystem.getInfoAsync(sourceUri);
  if (!sourceInfo.exists) {
    return null;
  }

  const backupDir = `${docDir}backups`;
  const dirInfo = await FileSystem.getInfoAsync(backupDir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(backupDir, { intermediates: true });
  }

  const timestamp = Date.now();
  const destUri = `${backupDir}/moneycheck-v${fromVersion}-${timestamp}.db`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

const V1_BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS user_settings (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  reporting_currency TEXT NOT NULL DEFAULT 'VND',
  locale TEXT NOT NULL DEFAULT 'vi',
  payday_day_of_month INTEGER NOT NULL DEFAULT 1,
  hide_balances INTEGER NOT NULL DEFAULT 0,
  onboarding_completed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'VND',
  initial_balance_minor INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  include_in_total INTEGER NOT NULL DEFAULT 1,
  is_archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  parent_id TEXT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  budget_minor INTEGER,
  is_archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'VND',
  reporting_amount_minor INTEGER NOT NULL,
  to_amount_minor INTEGER,
  exchange_rate REAL,
  category_id TEXT,
  wallet_id TEXT NOT NULL,
  to_wallet_id TEXT,
  event_id TEXT,
  goal_id TEXT,
  debt_id TEXT,
  recurring_rule_id TEXT,
  occurred_date TEXT NOT NULL,
  occurred_at INTEGER NOT NULL,
  note TEXT,
  receipt_r2_key TEXT,
  receipt_local_uri TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed'
);

CREATE INDEX IF NOT EXISTS idx_tx_occurred_date ON transactions (occurred_date);
CREATE INDEX IF NOT EXISTS idx_tx_occurred_at ON transactions (occurred_at);
CREATE INDEX IF NOT EXISTS idx_tx_wallet ON transactions (wallet_id);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions (category_id);
CREATE INDEX IF NOT EXISTS idx_tx_goal ON transactions (goal_id);
CREATE INDEX IF NOT EXISTS idx_tx_debt ON transactions (debt_id);
CREATE INDEX IF NOT EXISTS idx_tx_sync ON transactions (sync_status);
CREATE INDEX IF NOT EXISTS idx_tx_deleted ON transactions (deleted_at);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  name TEXT NOT NULL,
  category_id TEXT,
  wallet_id TEXT,
  amount_limit_minor INTEGER NOT NULL,
  period TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  rollover_enabled INTEGER NOT NULL DEFAULT 0,
  alert_threshold_pct INTEGER NOT NULL DEFAULT 80
);

CREATE TABLE IF NOT EXISTS savings_goals (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  name TEXT NOT NULL,
  target_amount_minor INTEGER NOT NULL,
  initial_saved_minor INTEGER NOT NULL DEFAULT 0,
  target_date TEXT,
  linked_wallet_id TEXT,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  template_transaction_json TEXT NOT NULL,
  frequency TEXT NOT NULL,
  interval INTEGER NOT NULL DEFAULT 1,
  day_of_month INTEGER,
  next_run_date TEXT NOT NULL,
  end_date TEXT,
  auto_create INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS debts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  server_updated_at INTEGER,
  deleted_at INTEGER,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  type TEXT NOT NULL,
  person_name TEXT NOT NULL,
  principal_amount_minor INTEGER NOT NULL,
  due_date TEXT,
  wallet_id TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open'
);

CREATE TABLE IF NOT EXISTS fx_rates_cache (
  id TEXT PRIMARY KEY NOT NULL,
  base_currency TEXT NOT NULL,
  quote_currency TEXT NOT NULL,
  rate REAL NOT NULL,
  rate_date TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free',
  plan_type TEXT,
  store TEXT,
  expires_at INTEGER,
  original_transaction_id TEXT,
  status TEXT NOT NULL DEFAULT 'expired',
  last_verified_at INTEGER,
  updated_at INTEGER NOT NULL
);
`;

const V2_QUICK_TEMPLATES_SQL = `
CREATE TABLE IF NOT EXISTS quick_templates (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'VND',
  category_id TEXT,
  wallet_id TEXT NOT NULL,
  note TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
`;

export async function runMigrations(sqlite: SQLiteDatabase): Promise<void> {
  await sqlite.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const versionRow = await sqlite.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion >= SCHEMA_VERSION) {
    return;
  }

  // Snapshot existing database before running any upgrade migration.
  if (currentVersion > 0) {
    await createPreMigrationSnapshot(currentVersion);
  }

  if (currentVersion < 1) {
    await sqlite.execAsync(V1_BOOTSTRAP_SQL);
  }

  if (currentVersion < 2) {
    await sqlite.execAsync(V2_QUICK_TEMPLATES_SQL);
  }

  await sqlite.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}
