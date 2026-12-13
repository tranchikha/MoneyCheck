import { z } from 'zod';
import { CivilDateSchema } from './dates';

export const CurrencyCodeSchema = z.enum(['VND', 'USD', 'EUR', 'JPY']);
export const LocaleSchema = z.enum(['vi', 'en']);
export const SyncStatusSchema = z.enum(['pending', 'synced']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const SyncMetadataSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  serverUpdatedAt: z.number().int().nullable(),
  deletedAt: z.number().int().nullable(),
  syncStatus: SyncStatusSchema,
});
export type SyncMetadata = z.infer<typeof SyncMetadataSchema>;

export const UserSettingsSchema = SyncMetadataSchema.extend({
  reportingCurrency: CurrencyCodeSchema.default('VND'),
  locale: LocaleSchema.default('vi'),
  paydayDayOfMonth: z.number().int().min(1).max(31).default(1),
  hideBalances: z.boolean().default(false),
  onboardingCompleted: z.boolean().default(false),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const WalletTypeSchema = z.enum(['cash', 'bank', 'ewallet', 'credit_card', 'savings']);
export type WalletType = z.infer<typeof WalletTypeSchema>;

/**
 * Wallet entity. Running balance is NEVER stored or synced here; it is always derived from
 * `initialBalanceMinor` plus confirmed non-deleted rows in `transactions`.
 */
export const WalletSchema = SyncMetadataSchema.extend({
  name: z.string().min(1).max(100),
  type: WalletTypeSchema,
  currency: CurrencyCodeSchema,
  initialBalanceMinor: z.number().int(),
  icon: z.string().min(1),
  color: z.string().min(1),
  includeInTotal: z.boolean().default(true),
  isArchived: z.boolean().default(false),
});
export type Wallet = z.infer<typeof WalletSchema>;

export const CategoryTypeSchema = z.enum(['expense', 'income', 'system']);

export const CategorySchema = SyncMetadataSchema.extend({
  parentId: z.string().min(1).nullable(),
  name: z.string().min(1).max(100),
  type: CategoryTypeSchema,
  icon: z.string().min(1),
  color: z.string().min(1),
  isDefault: z.boolean().default(false),
});
export type Category = z.infer<typeof CategorySchema>;

export const EventSchema = SyncMetadataSchema.extend({
  name: z.string().min(1).max(120),
  startDate: CivilDateSchema,
  endDate: CivilDateSchema.nullable(),
  budgetMinor: z.number().int().nonnegative().nullable(),
  isArchived: z.boolean().default(false),
});
export type Event = z.infer<typeof EventSchema>;

export const TransactionTypeSchema = z.enum(['expense', 'income', 'transfer', 'adjustment']);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionStatusSchema = z.enum(['confirmed', 'draft']);
export type TransactionStatus = z.infer<typeof TransactionStatusSchema>;

export const TransactionSchema = SyncMetadataSchema.extend({
  type: TransactionTypeSchema,
  amountMinor: z.number().int(),
  currency: CurrencyCodeSchema,
  reportingAmountMinor: z.number().int(),
  toAmountMinor: z.number().int().nullable(),
  exchangeRate: z.number().positive().nullable(),
  categoryId: z.string().min(1).nullable(),
  walletId: z.string().min(1),
  toWalletId: z.string().min(1).nullable(),
  eventId: z.string().min(1).nullable(),
  goalId: z.string().min(1).nullable(),
  debtId: z.string().min(1).nullable(),
  recurringRuleId: z.string().min(1).nullable(),
  occurredDate: CivilDateSchema,
  occurredAt: z.number().int(),
  note: z.string().max(500).nullable(),
  receiptR2Key: z.string().nullable(),
  /** Local-only device path; never synced to Cloudflare D1. */
  receiptLocalUri: z.string().nullable().optional(),
  status: TransactionStatusSchema.default('confirmed'),
});
export type Transaction = z.infer<typeof TransactionSchema>;

export const BudgetPeriodSchema = z.enum(['weekly', 'monthly', 'yearly', 'custom']);
export type BudgetPeriod = z.infer<typeof BudgetPeriodSchema>;

export const BudgetSchema = SyncMetadataSchema.extend({
  name: z.string().min(1).max(120),
  categoryId: z.string().min(1).nullable(),
  walletId: z.string().min(1).nullable(),
  amountLimitMinor: z.number().int().nonnegative(),
  period: BudgetPeriodSchema,
  startDate: CivilDateSchema,
  endDate: CivilDateSchema,
  rolloverEnabled: z.boolean().default(false),
  alertThresholdPct: z.number().int().min(1).max(100).default(80),
});
export type Budget = z.infer<typeof BudgetSchema>;

export const SavingsGoalStatusSchema = z.enum(['active', 'completed', 'archived']);
export type SavingsGoalStatus = z.infer<typeof SavingsGoalStatusSchema>;

/**
 * Savings goal entity. Current saved progress is derived from `initialSavedMinor`
 * plus linked confirmed `transactions.goalId`.
 */
export const SavingsGoalSchema = SyncMetadataSchema.extend({
  name: z.string().min(1).max(120),
  targetAmountMinor: z.number().int().positive(),
  initialSavedMinor: z.number().int().nonnegative().default(0),
  targetDate: CivilDateSchema.nullable(),
  linkedWalletId: z.string().min(1).nullable(),
  icon: z.string().min(1),
  color: z.string().min(1),
  status: SavingsGoalStatusSchema.default('active'),
});
export type SavingsGoal = z.infer<typeof SavingsGoalSchema>;

export const RecurringFrequencySchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']);
export type RecurringFrequency = z.infer<typeof RecurringFrequencySchema>;

export const RecurringRuleSchema = SyncMetadataSchema.extend({
  templateTransactionJson: z.string().min(2),
  frequency: RecurringFrequencySchema,
  interval: z.number().int().positive().default(1),
  dayOfMonth: z.number().int().min(1).max(31).nullable(),
  nextRunDate: CivilDateSchema,
  endDate: CivilDateSchema.nullable(),
  autoCreate: z.boolean().default(false),
});
export type RecurringRule = z.infer<typeof RecurringRuleSchema>;

export const DebtTypeSchema = z.enum(['borrow', 'lend']);
export type DebtType = z.infer<typeof DebtTypeSchema>;

export const DebtStatusSchema = z.enum(['open', 'settled']);
export type DebtStatus = z.infer<typeof DebtStatusSchema>;

/**
 * Debt / Loan entity. Remaining balance is derived from `principalAmountMinor`
 * minus linked repayment `transactions.debtId`.
 */
export const DebtSchema = SyncMetadataSchema.extend({
  type: DebtTypeSchema,
  personName: z.string().min(1).max(120),
  principalAmountMinor: z.number().int().positive(),
  dueDate: CivilDateSchema.nullable(),
  walletId: z.string().min(1).nullable(),
  note: z.string().max(500).nullable(),
  status: DebtStatusSchema.default('open'),
});
export type Debt = z.infer<typeof DebtSchema>;

export const EntitlementTierSchema = z.enum(['free', 'pro']);
export const EntitlementPlanTypeSchema = z.enum(['monthly', 'yearly', 'lifetime']);
export const EntitlementStoreSchema = z.enum(['apple', 'google']);
export const EntitlementStatusSchema = z.enum(['active', 'trialing', 'expired', 'grace_period']);

export const EntitlementSchema = z.object({
  userId: z.string().min(1),
  tier: EntitlementTierSchema,
  planType: EntitlementPlanTypeSchema.nullable(),
  store: EntitlementStoreSchema.nullable(),
  expiresAt: z.number().int().nullable(),
  originalTransactionId: z.string().nullable(),
  status: EntitlementStatusSchema,
  lastVerifiedAt: z.number().int().nullable(),
  updatedAt: z.number().int(),
});
export type Entitlement = z.infer<typeof EntitlementSchema>;
