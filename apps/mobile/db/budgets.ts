import {
  computeBudgetCycleWindow, computeBudgetPace, daysBetweenCivilDates,
  toCivilDate, type BudgetPeriod, type CivilDate,
} from '@moneycheck/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { DEFAULT_SETTINGS_ID, LOCAL_USER_ID } from './seed';

export interface BudgetProgressItem {
  id: string; name: string; categoryId: string | null; categoryName: string | null;
  categoryColor: string | null; period: BudgetPeriod; amountLimitMinor: number;
  spentMinor: number; remainingMinor: number; pctSpent: number; pctElapsed: number;
  status: 'on_track' | 'warning' | 'exceeded'; paceStatus: 'ahead' | 'on_pace' | 'overspending';
  dailyAllowanceMinor: number; alertThresholdPct: number; startDate: CivilDate; endDate: CivilDate;
}

const makeBudgetId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `budget_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function listBudgetsWithProgress(): Promise<BudgetProgressItem[]> {
  await initDatabase();
  const today = toCivilDate();
  const [rows, catRows, settingsRows, expenseRows] = await Promise.all([
    db.select().from(schema.budgets).where(isNull(schema.budgets.deletedAt)).orderBy(asc(schema.budgets.createdAt)),
    db.select({ id: schema.categories.id, name: schema.categories.name, color: schema.categories.color }).from(schema.categories),
    db.select({ payday: schema.userSettings.paydayDayOfMonth }).from(schema.userSettings)
      .where(and(eq(schema.userSettings.id, DEFAULT_SETTINGS_ID), isNull(schema.userSettings.deletedAt))).limit(1),
    db.select({ categoryId: schema.transactions.categoryId, amount: schema.transactions.reportingAmountMinor, occurredDate: schema.transactions.occurredDate })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.type, 'expense'), eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);
  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const payday = settingsRows[0]?.payday ?? 1;
  return rows.map((b) => {
    const period = b.period as BudgetPeriod;
    const win = period === 'custom'
      ? { startDate: b.startDate, endDate: b.endDate, totalDays: Math.max(1, daysBetweenCivilDates(b.startDate, b.endDate) + 1), elapsedDays: Math.max(1, daysBetweenCivilDates(b.startDate, today) + 1) }
      : computeBudgetCycleWindow(today, period, payday);
    const spentMinor = expenseRows.reduce((sum, tx) => (
      tx.occurredDate >= win.startDate && tx.occurredDate <= win.endDate && (!b.categoryId || tx.categoryId === b.categoryId) ? sum + tx.amount : sum
    ), 0);
    const pace = computeBudgetPace({ spentMinor, limitMinor: b.amountLimitMinor, elapsedDays: win.elapsedDays, totalDays: win.totalDays, alertThresholdPct: b.alertThresholdPct });
    const cat = b.categoryId ? catMap.get(b.categoryId) : undefined;
    return { id: b.id, name: b.name, categoryId: b.categoryId, categoryName: cat?.name ?? null, categoryColor: cat?.color ?? null, period, amountLimitMinor: b.amountLimitMinor, spentMinor, ...pace, alertThresholdPct: b.alertThresholdPct, startDate: win.startDate, endDate: win.endDate };
  });
}

export async function createBudget(input: {
  name: string; categoryId: string | null; amountLimitMinor: number;
  period: 'weekly' | 'monthly' | 'yearly'; alertThresholdPct?: number;
}): Promise<string> {
  await initDatabase();
  const [settings] = await db.select({ payday: schema.userSettings.paydayDayOfMonth }).from(schema.userSettings)
    .where(and(eq(schema.userSettings.id, DEFAULT_SETTINGS_ID), isNull(schema.userSettings.deletedAt))).limit(1);
  const win = computeBudgetCycleWindow(toCivilDate(), input.period, settings?.payday ?? 1);
  const id = makeBudgetId();
  const now = Date.now();
  await db.insert(schema.budgets).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    name: input.name.trim(), categoryId: input.categoryId, walletId: null, amountLimitMinor: Math.max(0, Math.trunc(input.amountLimitMinor)),
    period: input.period, startDate: win.startDate, endDate: win.endDate, rolloverEnabled: false, alertThresholdPct: input.alertThresholdPct ?? 80,
  });
  return id;
}

export async function deleteBudget(id: string): Promise<void> {
  await initDatabase();
  const now = Date.now();
  await db.update(schema.budgets).set({ deletedAt: now, updatedAt: now, syncStatus: 'pending' }).where(eq(schema.budgets.id, id));
}
