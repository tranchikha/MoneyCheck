import {
  aggregateCategoryBreakdown, aggregateMonthlyCashflow, toCivilDate,
  type CategoryBreakdownItem, type CurrencyCode, type LedgerTransactionLike,
  type MonthlyCashflowPoint, type TransactionStatus, type TransactionType,
} from '@moneycheck/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import { listWallets } from './repositories';
import * as schema from './schema';
import { DEFAULT_SETTINGS_ID } from './seed';

export interface AnalyticsSnapshot {
  reportingCurrency: CurrencyCode;
  monthlyCashflow: MonthlyCashflowPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  walletDistribution: Array<{ id: string; name: string; color: string; balanceMinor: number; pct: number }>;
  monthIncomeMinor: number;
  monthExpenseMinor: number;
}

export async function getAnalyticsSnapshot(yearMonth?: string): Promise<AnalyticsSnapshot> {
  await initDatabase();
  const targetYM = yearMonth ?? toCivilDate().slice(0, 7);
  const refDate = `${targetYM}-01`;

  const [settingsRows, wallets, catRows, txRows] = await Promise.all([
    db.select({ reportingCurrency: schema.userSettings.reportingCurrency }).from(schema.userSettings)
      .where(and(eq(schema.userSettings.id, DEFAULT_SETTINGS_ID), isNull(schema.userSettings.deletedAt))).limit(1),
    listWallets(false),
    db.select({ id: schema.categories.id, name: schema.categories.name, color: schema.categories.color })
      .from(schema.categories).where(isNull(schema.categories.deletedAt)),
    db.select({
      id: schema.transactions.id, type: schema.transactions.type, amountMinor: schema.transactions.reportingAmountMinor,
      toAmountMinor: schema.transactions.toAmountMinor, walletId: schema.transactions.walletId,
      toWalletId: schema.transactions.toWalletId, categoryId: schema.transactions.categoryId,
      occurredDate: schema.transactions.occurredDate, occurredAt: schema.transactions.occurredAt,
      status: schema.transactions.status, deletedAt: schema.transactions.deletedAt, note: schema.transactions.note,
    }).from(schema.transactions)
      .where(and(eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);

  const reportingCurrency = (settingsRows[0]?.reportingCurrency ?? 'VND') as CurrencyCode;
  const ledgerTxs: LedgerTransactionLike[] = txRows.map((r) => ({
    ...r, type: r.type as TransactionType, status: r.status as TransactionStatus,
  }));

  const monthlyCashflow = aggregateMonthlyCashflow(ledgerTxs, 6, refDate);
  const monthTxs = ledgerTxs.filter((tx) => tx.occurredDate.startsWith(targetYM));
  const categoryBreakdown = aggregateCategoryBreakdown(monthTxs, catRows);
  const currentMonth = monthlyCashflow[monthlyCashflow.length - 1];

  const includedWallets = wallets.filter((w) => w.includeInTotal);
  const totalPositive = includedWallets.reduce((s, w) => s + Math.max(0, w.balanceMinor), 0);
  const walletDistribution = includedWallets.map((w) => ({
    id: w.id, name: w.name, color: w.color, balanceMinor: w.balanceMinor,
    pct: totalPositive > 0 ? Math.round((Math.max(0, w.balanceMinor) / totalPositive) * 100) : 0,
  }));

  return {
    reportingCurrency,
    monthlyCashflow,
    categoryBreakdown,
    walletDistribution,
    monthIncomeMinor: currentMonth?.incomeMinor ?? 0,
    monthExpenseMinor: currentMonth?.expenseMinor ?? 0,
  };
}
