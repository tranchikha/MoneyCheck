import { computeDebtBalance, toCivilDate, type CivilDate, type DebtStatus, type DebtType } from '@moneycheck/shared';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';

export interface DebtItem {
  id: string; type: DebtType; personName: string; principalAmountMinor: number;
  paidMinor: number; remainingMinor: number; pctPaid: number;
  dueDate: CivilDate | null; walletId: string | null; note: string | null; status: DebtStatus;
}

const makeId = (prefix: string): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `${prefix}_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function listDebts(): Promise<DebtItem[]> {
  await initDatabase();
  const [debtRows, txRows] = await Promise.all([
    db.select().from(schema.debts).where(isNull(schema.debts.deletedAt)).orderBy(asc(schema.debts.createdAt)),
    db.select({ debtId: schema.transactions.debtId, amount: schema.transactions.reportingAmountMinor })
      .from(schema.transactions)
      .where(and(isNotNull(schema.transactions.debtId), eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);
  const repaidMap = new Map<string, number>();
  for (const tx of txRows) {
    if (tx.debtId) repaidMap.set(tx.debtId, (repaidMap.get(tx.debtId) ?? 0) + tx.amount);
  }
  return debtRows.map((d) => {
    const bal = computeDebtBalance(d.principalAmountMinor, repaidMap.get(d.id) ?? 0);
    return { id: d.id, type: d.type as DebtType, personName: d.personName, principalAmountMinor: d.principalAmountMinor, paidMinor: bal.paidMinor, remainingMinor: bal.remainingMinor, pctPaid: bal.pctPaid, dueDate: d.dueDate, walletId: d.walletId, note: d.note, status: bal.isSettled ? 'settled' : (d.status as DebtStatus) };
  });
}

export async function createDebt(input: {
  type: DebtType; personName: string; principalAmountMinor: number; walletId: string; dueDate?: CivilDate | null; note?: string;
}): Promise<string> {
  await initDatabase();
  const id = makeId('debt');
  const now = Date.now();
  await db.insert(schema.debts).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    type: input.type, personName: input.personName.trim(), principalAmountMinor: Math.max(1, Math.trunc(input.principalAmountMinor)),
    dueDate: input.dueDate ?? null, walletId: input.walletId, note: input.note?.trim() || null, status: 'open',
  });
  return id;
}

export async function recordDebtRepayment(input: {
  debtId: string; walletId: string; amountMinor: number; note?: string;
}): Promise<string> {
  await initDatabase();
  const [[debt], [wallet], prevTxs] = await Promise.all([
    db.select().from(schema.debts).where(eq(schema.debts.id, input.debtId)).limit(1),
    db.select({ currency: schema.wallets.currency }).from(schema.wallets).where(eq(schema.wallets.id, input.walletId)).limit(1),
    db.select({ amount: schema.transactions.reportingAmountMinor }).from(schema.transactions)
      .where(and(eq(schema.transactions.debtId, input.debtId), eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);
  const id = makeId('tx');
  const now = Date.now();
  const amount = Math.max(1, Math.trunc(input.amountMinor));
  await db.insert(schema.transactions).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    type: debt?.type === 'lend' ? 'income' : 'expense', amountMinor: amount, currency: wallet?.currency ?? 'VND',
    reportingAmountMinor: amount, toAmountMinor: null, exchangeRate: null, categoryId: null, walletId: input.walletId,
    toWalletId: null, eventId: null, goalId: null, debtId: input.debtId, recurringRuleId: null,
    occurredDate: toCivilDate(), occurredAt: now, note: input.note?.trim() || null, receiptR2Key: null, receiptLocalUri: null, status: 'confirmed',
  });
  const totalRepaid = prevTxs.reduce((sum, t) => sum + t.amount, 0) + amount;
  if (debt && computeDebtBalance(debt.principalAmountMinor, totalRepaid).isSettled) {
    await db.update(schema.debts).set({ status: 'settled', updatedAt: now, syncStatus: 'pending' }).where(eq(schema.debts.id, input.debtId));
  }
  return id;
}
