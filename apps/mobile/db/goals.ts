import { computeGoalProgress, toCivilDate, type CivilDate, type SavingsGoalStatus } from '@moneycheck/shared';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';

export interface GoalItem {
  id: string; name: string; targetAmountMinor: number; initialSavedMinor: number;
  savedMinor: number; remainingMinor: number; pctComplete: number;
  monthlyNeededMinor: number | null; targetDate: CivilDate | null;
  linkedWalletId: string | null; icon: string; color: string; status: SavingsGoalStatus;
}

const makeId = (prefix: string): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `${prefix}_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function listGoals(): Promise<GoalItem[]> {
  await initDatabase();
  const today = toCivilDate();
  const [goalRows, txRows] = await Promise.all([
    db.select().from(schema.savingsGoals).where(isNull(schema.savingsGoals.deletedAt)).orderBy(asc(schema.savingsGoals.createdAt)),
    db.select({ goalId: schema.transactions.goalId, amount: schema.transactions.reportingAmountMinor })
      .from(schema.transactions)
      .where(and(isNotNull(schema.transactions.goalId), eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);
  const totals = new Map<string, number>();
  for (const tx of txRows) {
    if (tx.goalId) totals.set(tx.goalId, (totals.get(tx.goalId) ?? 0) + tx.amount);
  }
  return goalRows.map((g) => {
    const progress = computeGoalProgress({
      targetAmountMinor: g.targetAmountMinor, initialSavedMinor: g.initialSavedMinor,
      contributedMinor: totals.get(g.id) ?? 0, today, targetDate: g.targetDate,
    });
    const status: SavingsGoalStatus = progress.remainingMinor === 0 ? 'completed' : (g.status as SavingsGoalStatus);
    return { id: g.id, name: g.name, targetAmountMinor: g.targetAmountMinor, initialSavedMinor: g.initialSavedMinor, ...progress, targetDate: g.targetDate, linkedWalletId: g.linkedWalletId, icon: g.icon, color: g.color, status };
  });
}

export async function createGoal(input: {
  name: string; targetAmountMinor: number; initialSavedMinor?: number;
  targetDate?: CivilDate | null; linkedWalletId?: string | null; color?: string;
}): Promise<string> {
  await initDatabase();
  const id = makeId('goal');
  const now = Date.now();
  await db.insert(schema.savingsGoals).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    name: input.name.trim(), targetAmountMinor: Math.max(1, Math.trunc(input.targetAmountMinor)),
    initialSavedMinor: Math.max(0, Math.trunc(input.initialSavedMinor ?? 0)),
    targetDate: input.targetDate ?? null, linkedWalletId: input.linkedWalletId ?? null, icon: 'target', color: input.color ?? '#0D9488', status: 'active',
  });
  return id;
}

export async function contributeToGoal(input: {
  goalId: string; walletId: string; amountMinor: number; note?: string;
}): Promise<string> {
  await initDatabase();
  const [wallet] = await db.select({ currency: schema.wallets.currency }).from(schema.wallets).where(eq(schema.wallets.id, input.walletId)).limit(1);
  const id = makeId('tx');
  const now = Date.now();
  const amount = Math.max(1, Math.trunc(input.amountMinor));
  await db.insert(schema.transactions).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    type: 'expense', amountMinor: amount, currency: wallet?.currency ?? 'VND', reportingAmountMinor: amount,
    toAmountMinor: null, exchangeRate: null, categoryId: null, walletId: input.walletId, toWalletId: null,
    eventId: null, goalId: input.goalId, debtId: null, recurringRuleId: null,
    occurredDate: toCivilDate(), occurredAt: now, note: input.note?.trim() || null, receiptR2Key: null, receiptLocalUri: null, status: 'confirmed',
  });
  return id;
}
