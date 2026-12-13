import { toCivilDate, type CivilDate, type CurrencyCode, type TransactionType } from '@moneycheck/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { DEFAULT_BANK_WALLET_ID, db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';
import { notifyLocalMutation } from './syncHook';

export interface DraftTransactionItem {
  id: string; type: TransactionType; amountMinor: number; currency: CurrencyCode;
  walletId: string; walletName: string; categoryId: string | null;
  occurredDate: CivilDate; occurredAt: number; note: string | null;
}

export interface CreateDraftInput {
  type: 'expense' | 'income'; amountMinor: number; currency?: CurrencyCode;
  walletId?: string; categoryId?: string | null; occurredDate?: CivilDate; note?: string | null;
}

const makeDraftId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `tx_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function listDraftTransactions(): Promise<DraftTransactionItem[]> {
  await initDatabase();
  const [rows, walletRows] = await Promise.all([
    db.select().from(schema.transactions)
      .where(and(eq(schema.transactions.status, 'draft'), isNull(schema.transactions.deletedAt)))
      .orderBy(desc(schema.transactions.occurredAt)),
    db.select({ id: schema.wallets.id, name: schema.wallets.name }).from(schema.wallets),
  ]);
  const walletMap = new Map(walletRows.map((w) => [w.id, w.name]));
  return rows.map((r) => ({
    id: r.id, type: r.type as TransactionType, amountMinor: r.amountMinor,
    currency: r.currency as CurrencyCode, walletId: r.walletId,
    walletName: walletMap.get(r.walletId) ?? 'Bank Account',
    categoryId: r.categoryId, occurredDate: r.occurredDate, occurredAt: r.occurredAt, note: r.note,
  }));
}

export async function createDraftTransaction(input: CreateDraftInput): Promise<string> {
  await initDatabase();
  const id = makeDraftId();
  const now = Date.now();
  const amount = Math.max(1, Math.trunc(input.amountMinor));
  await db.insert(schema.transactions).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null,
    deletedAt: null, syncStatus: 'pending', type: input.type, amountMinor: amount,
    currency: input.currency ?? 'VND', reportingAmountMinor: amount, toAmountMinor: null,
    exchangeRate: null, categoryId: input.categoryId ?? null,
    walletId: input.walletId ?? DEFAULT_BANK_WALLET_ID, toWalletId: null, eventId: null,
    goalId: null, debtId: null, recurringRuleId: null,
    occurredDate: input.occurredDate ?? toCivilDate(new Date(now)), occurredAt: now,
    note: input.note?.trim() || null, receiptR2Key: null, receiptLocalUri: null, status: 'draft',
  });
  return id;
}

export async function approveDraftTransaction(id: string): Promise<void> {
  await initDatabase();
  await db.update(schema.transactions)
    .set({ status: 'confirmed', updatedAt: Date.now(), syncStatus: 'pending' })
    .where(and(eq(schema.transactions.id, id), isNull(schema.transactions.deletedAt)));
  notifyLocalMutation();
}

export async function dismissDraftTransaction(id: string): Promise<void> {
  await initDatabase();
  const now = Date.now();
  await db.update(schema.transactions)
    .set({ deletedAt: now, updatedAt: now, syncStatus: 'pending' })
    .where(eq(schema.transactions.id, id));
}
