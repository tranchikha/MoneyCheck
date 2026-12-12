import { computeNextRunDate, isRecurringDue, parseCivilDate, toCivilDate, type CivilDate, type CurrencyCode, type RecurringFrequency } from '@moneycheck/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';

interface RuleTemplate {
  title: string; type: 'expense' | 'income'; amountMinor: number;
  currency: CurrencyCode; walletId: string; categoryId: string | null;
}

export interface RecurringItem extends RuleTemplate {
  id: string; frequency: RecurringFrequency; interval: number;
  dayOfMonth: number | null; nextRunDate: CivilDate; autoCreate: boolean; isDue: boolean;
}

const makeId = (prefix: string): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `${prefix}_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function listRecurringRules(): Promise<RecurringItem[]> {
  await initDatabase();
  const today = toCivilDate();
  const rows = await db.select().from(schema.recurringRules).where(isNull(schema.recurringRules.deletedAt)).orderBy(asc(schema.recurringRules.nextRunDate));
  return rows.map((r) => ({
    id: r.id, ...(JSON.parse(r.templateTransactionJson) as RuleTemplate),
    frequency: r.frequency as RecurringFrequency, interval: r.interval, dayOfMonth: r.dayOfMonth,
    nextRunDate: r.nextRunDate, autoCreate: r.autoCreate, isDue: isRecurringDue(r.nextRunDate, today, r.endDate),
  }));
}

export async function createRecurringRule(input: {
  title: string; type: 'expense' | 'income'; amountMinor: number; currency: CurrencyCode;
  walletId: string; categoryId: string | null; frequency: RecurringFrequency; nextRunDate: CivilDate; autoCreate?: boolean;
}): Promise<string> {
  await initDatabase();
  const id = makeId('rec');
  const now = Date.now();
  const tpl: RuleTemplate = { title: input.title.trim(), type: input.type, amountMinor: Math.max(1, Math.trunc(input.amountMinor)), currency: input.currency, walletId: input.walletId, categoryId: input.categoryId };
  const dayOfMonth = input.frequency === 'monthly' || input.frequency === 'yearly' ? parseCivilDate(input.nextRunDate).day : null;
  await db.insert(schema.recurringRules).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    templateTransactionJson: JSON.stringify(tpl), frequency: input.frequency, interval: 1, dayOfMonth, nextRunDate: input.nextRunDate, endDate: null, autoCreate: input.autoCreate ?? false,
  });
  return id;
}

export async function runDueRecurringRules(): Promise<number> {
  await initDatabase();
  const today = toCivilDate();
  const rows = await db.select().from(schema.recurringRules).where(and(eq(schema.recurringRules.autoCreate, true), isNull(schema.recurringRules.deletedAt)));
  let created = 0;
  for (const r of rows) {
    const tpl = JSON.parse(r.templateTransactionJson) as RuleTemplate;
    let runDate = r.nextRunDate;
    while (isRecurringDue(runDate, today, r.endDate) && created < 100) {
      const now = Date.now();
      await db.insert(schema.transactions).values({
        id: makeId('tx'), userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
        type: tpl.type, amountMinor: tpl.amountMinor, currency: tpl.currency, reportingAmountMinor: tpl.amountMinor,
        toAmountMinor: null, exchangeRate: null, categoryId: tpl.categoryId, walletId: tpl.walletId, toWalletId: null,
        eventId: null, goalId: null, debtId: null, recurringRuleId: r.id,
        occurredDate: runDate, occurredAt: now, note: tpl.title, receiptR2Key: null, receiptLocalUri: null, status: 'confirmed',
      });
      runDate = computeNextRunDate(runDate, r.frequency as RecurringFrequency, r.interval, r.dayOfMonth);
      created += 1;
    }
    if (runDate !== r.nextRunDate) {
      await db.update(schema.recurringRules).set({ nextRunDate: runDate, updatedAt: Date.now(), syncStatus: 'pending' }).where(eq(schema.recurringRules.id, r.id));
    }
  }
  return created;
}
