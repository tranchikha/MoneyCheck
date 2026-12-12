CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  refresh_token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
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

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_hash ON sessions (refresh_token_hash);

CREATE INDEX IF NOT EXISTS idx_sync_user_settings ON user_settings (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_wallets ON wallets (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_categories ON categories (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_events ON events (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_savings_goals ON savings_goals (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_recurring_rules ON recurring_rules (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_debts ON debts (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_transactions ON transactions (user_id, server_updated_at, id);
CREATE INDEX IF NOT EXISTS idx_sync_budgets ON budgets (user_id, server_updated_at, id);
