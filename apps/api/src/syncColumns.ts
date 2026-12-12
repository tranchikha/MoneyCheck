import { stripLocalOnlyFields, type SyncMutation, type SyncTableName } from '@moneycheck/shared';

const BASE_COLS = ['id', 'user_id', 'created_at', 'updated_at', 'server_updated_at', 'deleted_at'] as const;

export const TABLE_COLUMNS: Record<SyncTableName, readonly string[]> = {
  user_settings: [...BASE_COLS, 'reporting_currency', 'locale', 'payday_day_of_month', 'hide_balances', 'onboarding_completed'],
  wallets: [...BASE_COLS, 'name', 'type', 'currency', 'initial_balance_minor', 'icon', 'color', 'include_in_total', 'is_archived'],
  categories: [...BASE_COLS, 'parent_id', 'name', 'type', 'icon', 'color', 'is_default'],
  events: [...BASE_COLS, 'name', 'start_date', 'end_date', 'budget_minor', 'is_archived'],
  savings_goals: [...BASE_COLS, 'name', 'target_amount_minor', 'initial_saved_minor', 'target_date', 'linked_wallet_id', 'icon', 'color', 'status'],
  recurring_rules: [...BASE_COLS, 'template_transaction_json', 'frequency', 'interval', 'day_of_month', 'next_run_date', 'end_date', 'auto_create'],
  debts: [...BASE_COLS, 'type', 'person_name', 'principal_amount_minor', 'due_date', 'wallet_id', 'note', 'status'],
  transactions: [
    ...BASE_COLS,
    'type', 'amount_minor', 'currency', 'reporting_amount_minor', 'to_amount_minor', 'exchange_rate',
    'category_id', 'wallet_id', 'to_wallet_id', 'event_id', 'goal_id', 'debt_id', 'recurring_rule_id',
    'occurred_date', 'occurred_at', 'note', 'receipt_r2_key', 'status',
  ],
  budgets: [...BASE_COLS, 'name', 'category_id', 'wallet_id', 'amount_limit_minor', 'period', 'start_date', 'end_date', 'rollover_enabled', 'alert_threshold_pct'],
};

export function buildUpsertStatement(
  db: D1Database,
  mutation: SyncMutation,
  userId: string,
  serverUpdatedAt: number,
): D1PreparedStatement {
  const allowed = TABLE_COLUMNS[mutation.table];
  const cleaned = stripLocalOnlyFields(mutation.row) as Record<string, unknown>;
  const record: Record<string, unknown> = {
    ...cleaned,
    id: mutation.id,
    user_id: userId,
    updated_at: mutation.updatedAt,
    created_at: typeof cleaned.created_at === 'number' ? cleaned.created_at : mutation.updatedAt,
    server_updated_at: serverUpdatedAt,
  };

  const cols = allowed.filter((col) => col in record && record[col] !== undefined);
  const placeholders = cols.map(() => '?').join(', ');
  const updates = cols
    .filter((col) => col !== 'id' && col !== 'user_id')
    .map((col) => `${col} = excluded.${col}`)
    .join(', ');
  const values = cols.map((col) => {
    const v = record[col];
    return typeof v === 'boolean' ? (v ? 1 : 0) : (v ?? null);
  });

  const sql = `INSERT INTO ${mutation.table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates} WHERE ${mutation.table}.user_id = excluded.user_id AND excluded.updated_at >= ${mutation.table}.updated_at`;
  return db.prepare(sql).bind(...values);
}
