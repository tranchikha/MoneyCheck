import {
  computeWalletBalanceMinor,
  toCivilDate,
  type CivilDate,
  type CurrencyCode,
  type LedgerTransactionLike,
  type TransactionStatus,
  type TransactionType,
  type WalletType,
} from '@moneycheck/shared';
import { and, asc, desc, eq, gte, isNull, lte, or, type SQL } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';
import { notifyLocalMutation } from './syncHook';

export interface WalletWithBalance {
  id: string;
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  initialBalanceMinor: number;
  balanceMinor: number;
  icon: string;
  color: string;
  includeInTotal: boolean;
  isArchived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TransactionItem extends LedgerTransactionLike {
  id: string;
  type: TransactionType;
  amountMinor: number;
  currency: CurrencyCode;
  reportingAmountMinor: number;
  toAmountMinor: number | null;
  exchangeRate: number | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  walletId: string;
  walletName: string;
  toWalletId: string | null;
  toWalletName: string | null;
  occurredDate: CivilDate;
  occurredAt: number;
  note: string | null;
  status: TransactionStatus;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface TransactionFilter {
  search?: string;
  type?: TransactionType;
  walletId?: string;
  categoryId?: string;
  fromDate?: CivilDate;
  toDate?: CivilDate;
  limit?: number;
}

export interface QuickTemplateItem {
  id: string;
  label: string;
  type: 'expense' | 'income';
  amountMinor: number;
  currency: CurrencyCode;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  walletId: string;
  walletName: string | null;
  note: string | null;
  sortOrder: number;
  createdAt: number;
}

export interface DashboardSummary {
  totalBalanceMinor: number;
  monthIncomeMinor: number;
  monthExpenseMinor: number;
  safeToSpendTodayMinor: number;
  reportingCurrency: CurrencyCode;
  walletCount: number;
  transactionCount: number;
  recentTransactions: TransactionItem[];
}

function generateId(prefix: string): string {
  const globalCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const randomUuid =
    typeof globalCrypto?.randomUUID === 'function'
      ? globalCrypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomUuid}`;
}

async function fetchConfirmedLedgerRows(): Promise<LedgerTransactionLike[]> {
  const rows = await db
    .select({
      id: schema.transactions.id,
      type: schema.transactions.type,
      amountMinor: schema.transactions.amountMinor,
      toAmountMinor: schema.transactions.toAmountMinor,
      walletId: schema.transactions.walletId,
      toWalletId: schema.transactions.toWalletId,
      categoryId: schema.transactions.categoryId,
      occurredDate: schema.transactions.occurredDate,
      occurredAt: schema.transactions.occurredAt,
      status: schema.transactions.status,
      deletedAt: schema.transactions.deletedAt,
      note: schema.transactions.note,
    })
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.status, 'confirmed'),
        isNull(schema.transactions.deletedAt),
      ),
    );

  return rows.map((row) => ({
    ...row,
    type: row.type as TransactionType,
    status: row.status as TransactionStatus,
  }));
}

async function buildLookupMaps(): Promise<{
  categoryMap: Map<string, { name: string; icon: string; color: string }>;
  walletMap: Map<string, { name: string }>;
}> {
  const [catRows, walletRows] = await Promise.all([
    db
      .select({
        id: schema.categories.id,
        name: schema.categories.name,
        icon: schema.categories.icon,
        color: schema.categories.color,
      })
      .from(schema.categories),
    db
      .select({
        id: schema.wallets.id,
        name: schema.wallets.name,
      })
      .from(schema.wallets),
  ]);

  const categoryMap = new Map<string, { name: string; icon: string; color: string }>();
  for (const cat of catRows) {
    categoryMap.set(cat.id, { name: cat.name, icon: cat.icon, color: cat.color });
  }

  const walletMap = new Map<string, { name: string }>();
  for (const w of walletRows) {
    walletMap.set(w.id, { name: w.name });
  }

  return { categoryMap, walletMap };
}

export async function listWallets(includeArchived = false): Promise<WalletWithBalance[]> {
  await initDatabase();

  const conditions: SQL[] = [isNull(schema.wallets.deletedAt)];
  if (!includeArchived) {
    conditions.push(eq(schema.wallets.isArchived, false));
  }

  const [walletRows, confirmedTxs] = await Promise.all([
    db
      .select()
      .from(schema.wallets)
      .where(and(...conditions))
      .orderBy(asc(schema.wallets.createdAt)),
    fetchConfirmedLedgerRows(),
  ]);

  return walletRows.map((w) => ({
    id: w.id,
    name: w.name,
    type: w.type as WalletType,
    currency: w.currency as CurrencyCode,
    initialBalanceMinor: w.initialBalanceMinor,
    balanceMinor: computeWalletBalanceMinor(w.id, w.initialBalanceMinor, confirmedTxs),
    icon: w.icon,
    color: w.color,
    includeInTotal: w.includeInTotal,
    isArchived: w.isArchived,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  }));
}

export async function createWallet(input: {
  name: string;
  type: WalletType;
  currency: CurrencyCode;
  initialBalanceMinor: number;
  icon: string;
  color: string;
  includeInTotal?: boolean;
}): Promise<string> {
  await initDatabase();
  const id = generateId('wallet');
  const now = Date.now();

  await db.insert(schema.wallets).values({
    id,
    userId: LOCAL_USER_ID,
    createdAt: now,
    updatedAt: now,
    serverUpdatedAt: null,
    deletedAt: null,
    syncStatus: 'pending',
    name: input.name.trim(),
    type: input.type,
    currency: input.currency,
    initialBalanceMinor: Math.trunc(input.initialBalanceMinor),
    icon: input.icon,
    color: input.color,
    includeInTotal: input.includeInTotal ?? true,
    isArchived: false,
  });

  return id;
}

export async function archiveWallet(walletId: string): Promise<void> {
  await initDatabase();
  await db
    .update(schema.wallets)
    .set({
      isArchived: true,
      updatedAt: Date.now(),
      syncStatus: 'pending',
    })
    .where(eq(schema.wallets.id, walletId));
}

export async function listCategories(
  type?: 'expense' | 'income',
): Promise<Array<{ id: string; name: string; type: string; icon: string; color: string }>> {
  await initDatabase();

  const conditions: SQL[] = [isNull(schema.categories.deletedAt)];
  if (type) {
    conditions.push(eq(schema.categories.type, type));
  }

  return db
    .select({
      id: schema.categories.id,
      name: schema.categories.name,
      type: schema.categories.type,
      icon: schema.categories.icon,
      color: schema.categories.color,
    })
    .from(schema.categories)
    .where(and(...conditions))
    .orderBy(desc(schema.categories.isDefault), asc(schema.categories.name));
}

export async function createTransaction(input: {
  type: 'expense' | 'income' | 'transfer' | 'adjustment';
  amountMinor: number;
  currency: CurrencyCode;
  toAmountMinor?: number | null;
  exchangeRate?: number | null;
  categoryId?: string | null;
  walletId: string;
  toWalletId?: string | null;
  occurredDate?: CivilDate;
  note?: string | null;
}): Promise<string> {
  await initDatabase();
  const id = generateId('tx');
  const now = Date.now();
  const amountMinor = Math.trunc(input.amountMinor);
  const toAmountMinor =
    input.toAmountMinor !== undefined && input.toAmountMinor !== null
      ? Math.trunc(input.toAmountMinor)
      : null;

  let resolvedCategoryId = input.categoryId ?? null;
  if (!resolvedCategoryId && input.type === 'transfer') {
    resolvedCategoryId = 'cat_sys_transfer';
  } else if (!resolvedCategoryId && input.type === 'adjustment') {
    resolvedCategoryId = 'cat_sys_adjustment';
  }

  await db.insert(schema.transactions).values({
    id,
    userId: LOCAL_USER_ID,
    createdAt: now,
    updatedAt: now,
    serverUpdatedAt: null,
    deletedAt: null,
    syncStatus: 'pending',
    type: input.type,
    amountMinor,
    currency: input.currency,
    reportingAmountMinor: amountMinor,
    toAmountMinor,
    exchangeRate: input.exchangeRate ?? null,
    categoryId: resolvedCategoryId,
    walletId: input.walletId,
    toWalletId: input.toWalletId ?? null,
    eventId: null,
    goalId: null,
    debtId: null,
    recurringRuleId: null,
    occurredDate: input.occurredDate ?? toCivilDate(new Date(now)),
    occurredAt: now,
    note: input.note ?? null,
    receiptR2Key: null,
    receiptLocalUri: null,
    status: 'confirmed',
  });

  notifyLocalMutation();
  return id;
}

export async function updateTransaction(
  id: string,
  input: Partial<{
    type: 'expense' | 'income' | 'transfer' | 'adjustment';
    amountMinor: number;
    toAmountMinor: number | null;
    exchangeRate: number | null;
    categoryId: string | null;
    walletId: string;
    toWalletId: string | null;
    occurredDate: CivilDate;
    note: string | null;
  }>,
): Promise<void> {
  await initDatabase();

  const patch: Partial<typeof schema.transactions.$inferInsert> = {
    updatedAt: Date.now(),
    syncStatus: 'pending',
  };

  if (input.type !== undefined) patch.type = input.type;
  if (input.amountMinor !== undefined) {
    const truncated = Math.trunc(input.amountMinor);
    patch.amountMinor = truncated;
    patch.reportingAmountMinor = truncated;
  }
  if (input.toAmountMinor !== undefined) {
    patch.toAmountMinor =
      input.toAmountMinor !== null ? Math.trunc(input.toAmountMinor) : null;
  }
  if (input.exchangeRate !== undefined) patch.exchangeRate = input.exchangeRate;
  if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
  if (input.walletId !== undefined) patch.walletId = input.walletId;
  if (input.toWalletId !== undefined) patch.toWalletId = input.toWalletId;
  if (input.occurredDate !== undefined) patch.occurredDate = input.occurredDate;
  if (input.note !== undefined) patch.note = input.note;

  await db.update(schema.transactions).set(patch).where(eq(schema.transactions.id, id));
  notifyLocalMutation();
}

export async function getTransactionById(id: string): Promise<TransactionItem | null> {
  await initDatabase();

  const [rows, { categoryMap, walletMap }] = await Promise.all([
    db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.id, id), isNull(schema.transactions.deletedAt)))
      .limit(1),
    buildLookupMaps(),
  ]);

  const row = rows[0];
  if (!row) {
    return null;
  }

  const cat = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
  const wallet = walletMap.get(row.walletId);
  const toWallet = row.toWalletId ? walletMap.get(row.toWalletId) : undefined;

  return {
    id: row.id,
    type: row.type as TransactionType,
    amountMinor: row.amountMinor,
    currency: row.currency as CurrencyCode,
    reportingAmountMinor: row.reportingAmountMinor,
    toAmountMinor: row.toAmountMinor,
    exchangeRate: row.exchangeRate,
    categoryId: row.categoryId,
    categoryName: cat?.name ?? null,
    categoryIcon: cat?.icon ?? null,
    categoryColor: cat?.color ?? null,
    walletId: row.walletId,
    walletName: wallet?.name ?? '',
    toWalletId: row.toWalletId,
    toWalletName: toWallet?.name ?? null,
    occurredDate: row.occurredDate,
    occurredAt: row.occurredAt,
    note: row.note,
    status: row.status as TransactionStatus,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function softDeleteTransaction(id: string): Promise<void> {
  await initDatabase();
  const now = Date.now();
  await db
    .update(schema.transactions)
    .set({
      deletedAt: now,
      updatedAt: now,
      syncStatus: 'pending',
    })
    .where(eq(schema.transactions.id, id));
  notifyLocalMutation();
}

export async function restoreTransaction(id: string): Promise<void> {
  await initDatabase();
  await db
    .update(schema.transactions)
    .set({
      deletedAt: null,
      updatedAt: Date.now(),
      syncStatus: 'pending',
    })
    .where(eq(schema.transactions.id, id));
  notifyLocalMutation();
}

export async function listTransactions(filter?: TransactionFilter): Promise<TransactionItem[]> {
  await initDatabase();

  const conditions: SQL[] = [isNull(schema.transactions.deletedAt)];

  if (filter?.type) {
    conditions.push(eq(schema.transactions.type, filter.type));
  }
  if (filter?.walletId) {
    const walletCond = or(
      eq(schema.transactions.walletId, filter.walletId),
      eq(schema.transactions.toWalletId, filter.walletId),
    );
    if (walletCond) {
      conditions.push(walletCond);
    }
  }
  if (filter?.categoryId) {
    conditions.push(eq(schema.transactions.categoryId, filter.categoryId));
  }
  if (filter?.fromDate) {
    conditions.push(gte(schema.transactions.occurredDate, filter.fromDate));
  }
  if (filter?.toDate) {
    conditions.push(lte(schema.transactions.occurredDate, filter.toDate));
  }

  const searchQuery = filter?.search?.trim().toLowerCase() ?? '';
  const baseQuery = db
    .select()
    .from(schema.transactions)
    .where(and(...conditions))
    .orderBy(desc(schema.transactions.occurredDate), desc(schema.transactions.occurredAt));

  const [rows, { categoryMap, walletMap }] = await Promise.all([
    !searchQuery && filter?.limit ? baseQuery.limit(filter.limit) : baseQuery,
    buildLookupMaps(),
  ]);

  let items: TransactionItem[] = rows.map((row) => {
    const cat = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
    const wallet = walletMap.get(row.walletId);
    const toWallet = row.toWalletId ? walletMap.get(row.toWalletId) : undefined;

    return {
      id: row.id,
      type: row.type as TransactionType,
      amountMinor: row.amountMinor,
      currency: row.currency as CurrencyCode,
      reportingAmountMinor: row.reportingAmountMinor,
      toAmountMinor: row.toAmountMinor,
      exchangeRate: row.exchangeRate,
      categoryId: row.categoryId,
      categoryName: cat?.name ?? null,
      categoryIcon: cat?.icon ?? null,
      categoryColor: cat?.color ?? null,
      walletId: row.walletId,
      walletName: wallet?.name ?? '',
      toWalletId: row.toWalletId,
      toWalletName: toWallet?.name ?? null,
      occurredDate: row.occurredDate,
      occurredAt: row.occurredAt,
      note: row.note,
      status: row.status as TransactionStatus,
      deletedAt: row.deletedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });

  if (searchQuery) {
    items = items.filter((item) => {
      const haystack = [
        item.note ?? '',
        item.categoryName ?? '',
        item.walletName,
        item.toWalletName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(searchQuery);
    });
    if (filter?.limit) {
      items = items.slice(0, filter.limit);
    }
  }

  return items;
}

export async function createBalanceAdjustment(
  walletId: string,
  targetBalanceMinor: number,
  note?: string,
): Promise<string | null> {
  await initDatabase();

  const [walletRows, confirmedTxs] = await Promise.all([
    db
      .select()
      .from(schema.wallets)
      .where(and(eq(schema.wallets.id, walletId), isNull(schema.wallets.deletedAt)))
      .limit(1),
    fetchConfirmedLedgerRows(),
  ]);

  const wallet = walletRows[0];
  if (!wallet) {
    return null;
  }

  const currentBalanceMinor = computeWalletBalanceMinor(
    wallet.id,
    wallet.initialBalanceMinor,
    confirmedTxs,
  );
  const delta = Math.trunc(targetBalanceMinor) - currentBalanceMinor;
  if (delta === 0) {
    return null;
  }

  return createTransaction({
    type: 'adjustment',
    amountMinor: delta,
    currency: wallet.currency as CurrencyCode,
    categoryId: 'cat_sys_adjustment',
    walletId: wallet.id,
    note: note ?? null,
  });
}

export async function listQuickTemplates(): Promise<QuickTemplateItem[]> {
  await initDatabase();

  const [rows, { categoryMap, walletMap }] = await Promise.all([
    db
      .select()
      .from(schema.quickTemplates)
      .orderBy(asc(schema.quickTemplates.sortOrder), asc(schema.quickTemplates.createdAt)),
    buildLookupMaps(),
  ]);

  return rows.map((row) => {
    const cat = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
    const wallet = walletMap.get(row.walletId);

    return {
      id: row.id,
      label: row.label,
      type: row.type as 'expense' | 'income',
      amountMinor: row.amountMinor,
      currency: row.currency as CurrencyCode,
      categoryId: row.categoryId,
      categoryName: cat?.name ?? null,
      categoryIcon: cat?.icon ?? null,
      categoryColor: cat?.color ?? null,
      walletId: row.walletId,
      walletName: wallet?.name ?? null,
      note: row.note,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
    };
  });
}

export async function applyQuickTemplate(templateId: string): Promise<string> {
  await initDatabase();

  const rows = await db
    .select()
    .from(schema.quickTemplates)
    .where(eq(schema.quickTemplates.id, templateId))
    .limit(1);

  const template = rows[0];
  if (!template) {
    throw new Error(`Quick template not found: ${templateId}`);
  }

  return createTransaction({
    type: template.type as 'expense' | 'income',
    amountMinor: template.amountMinor,
    currency: template.currency as CurrencyCode,
    categoryId: template.categoryId,
    walletId: template.walletId,
    occurredDate: toCivilDate(),
    note: template.note ?? template.label,
  });
}
