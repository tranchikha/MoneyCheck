import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const syncColumns = {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  serverUpdatedAt: integer('server_updated_at'),
  deletedAt: integer('deleted_at'),
  syncStatus: text('sync_status').notNull().default('pending'),
};

export const userSettings = sqliteTable('user_settings', {
  ...syncColumns,
  reportingCurrency: text('reporting_currency').notNull().default('VND'),
  locale: text('locale').notNull().default('vi'),
  paydayDayOfMonth: integer('payday_day_of_month').notNull().default(1),
  hideBalances: integer('hide_balances', { mode: 'boolean' }).notNull().default(false),
  onboardingCompleted: integer('onboarding_completed', { mode: 'boolean' }).notNull().default(false),
});

export const wallets = sqliteTable('wallets', {
  ...syncColumns,
  name: text('name').notNull(),
  type: text('type').notNull(), // 'cash' | 'bank' | 'ewallet' | 'credit_card' | 'savings'
  currency: text('currency').notNull().default('VND'),
  initialBalanceMinor: integer('initial_balance_minor').notNull().default(0),
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  includeInTotal: integer('include_in_total', { mode: 'boolean' }).notNull().default(true),
  isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
});

export const categories = sqliteTable('categories', {
  ...syncColumns,
  parentId: text('parent_id'),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'expense' | 'income' | 'system'
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
});

export const events = sqliteTable('events', {
  ...syncColumns,
  name: text('name').notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date'), // YYYY-MM-DD
  budgetMinor: integer('budget_minor'),
  isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
});

export const transactions = sqliteTable(
  'transactions',
  {
    ...syncColumns,
    type: text('type').notNull(), // 'expense' | 'income' | 'transfer' | 'adjustment'
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('VND'),
    reportingAmountMinor: integer('reporting_amount_minor').notNull(),
    toAmountMinor: integer('to_amount_minor'),
    exchangeRate: real('exchange_rate'),
    categoryId: text('category_id'),
    walletId: text('wallet_id').notNull(),
    toWalletId: text('to_wallet_id'),
    eventId: text('event_id'),
    goalId: text('goal_id'),
    debtId: text('debt_id'),
    recurringRuleId: text('recurring_rule_id'),
    occurredDate: text('occurred_date').notNull(), // YYYY-MM-DD
    occurredAt: integer('occurred_at').notNull(), // epoch ms
    note: text('note'),
    receiptR2Key: text('receipt_r2_key'),
    /** Local-only device URI; never synced to Cloudflare D1. */
    receiptLocalUri: text('receipt_local_uri'),
    status: text('status').notNull().default('confirmed'), // 'confirmed' | 'draft'
  },
  (table) => [
    index('idx_tx_occurred_date').on(table.occurredDate),
    index('idx_tx_occurred_at').on(table.occurredAt),
    index('idx_tx_wallet').on(table.walletId),
    index('idx_tx_category').on(table.categoryId),
    index('idx_tx_goal').on(table.goalId),
    index('idx_tx_debt').on(table.debtId),
    index('idx_tx_sync').on(table.syncStatus),
    index('idx_tx_deleted').on(table.deletedAt),
  ],
);

export const budgets = sqliteTable('budgets', {
  ...syncColumns,
  name: text('name').notNull(),
  categoryId: text('category_id'),
  walletId: text('wallet_id'),
  amountLimitMinor: integer('amount_limit_minor').notNull(),
  period: text('period').notNull(), // 'weekly' | 'monthly' | 'yearly' | 'custom'
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD
  rolloverEnabled: integer('rollover_enabled', { mode: 'boolean' }).notNull().default(false),
  alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
});

export const savingsGoals = sqliteTable('savings_goals', {
  ...syncColumns,
  name: text('name').notNull(),
  targetAmountMinor: integer('target_amount_minor').notNull(),
  initialSavedMinor: integer('initial_saved_minor').notNull().default(0),
  targetDate: text('target_date'), // YYYY-MM-DD
  linkedWalletId: text('linked_wallet_id'),
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'completed' | 'archived'
});

export const recurringRules = sqliteTable('recurring_rules', {
  ...syncColumns,
  templateTransactionJson: text('template_transaction_json').notNull(),
  frequency: text('frequency').notNull(), // 'daily' | 'weekly' | 'monthly' | 'yearly'
  interval: integer('interval').notNull().default(1),
  dayOfMonth: integer('day_of_month'),
  nextRunDate: text('next_run_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date'), // YYYY-MM-DD
  autoCreate: integer('auto_create', { mode: 'boolean' }).notNull().default(false),
});

export const debts = sqliteTable('debts', {
  ...syncColumns,
  type: text('type').notNull(), // 'borrow' | 'lend'
  personName: text('person_name').notNull(),
  principalAmountMinor: integer('principal_amount_minor').notNull(),
  dueDate: text('due_date'), // YYYY-MM-DD
  walletId: text('wallet_id'),
  note: text('note'),
  status: text('status').notNull().default('open'), // 'open' | 'settled'
});

export const fxRatesCache = sqliteTable('fx_rates_cache', {
  id: text('id').primaryKey(), // e.g., 'USD_VND_2026-06-15'
  baseCurrency: text('base_currency').notNull(),
  quoteCurrency: text('quote_currency').notNull(),
  rate: real('rate').notNull(),
  rateDate: text('rate_date').notNull(), // YYYY-MM-DD
  fetchedAt: integer('fetched_at').notNull(),
});

export const entitlements = sqliteTable('entitlements', {
  userId: text('user_id').primaryKey(),
  tier: text('tier').notNull().default('free'), // 'free' | 'pro'
  planType: text('plan_type'), // 'monthly' | 'yearly' | 'lifetime' | null
  store: text('store'), // 'apple' | 'google' | null
  expiresAt: integer('expires_at'),
  originalTransactionId: text('original_transaction_id'),
  status: text('status').notNull().default('expired'), // 'active' | 'expired' | 'grace_period'
  lastVerifiedAt: integer('last_verified_at'),
  updatedAt: integer('updated_at').notNull(),
});

export const quickTemplates = sqliteTable('quick_templates', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  type: text('type').notNull(), // 'expense' | 'income'
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('VND'),
  categoryId: text('category_id'),
  walletId: text('wallet_id').notNull(),
  note: text('note'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});
