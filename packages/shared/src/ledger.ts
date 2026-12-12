import type { CivilDate } from './dates';
import type { TransactionStatus, TransactionType } from './schemas';

export interface LedgerTransactionLike {
  id: string;
  type: TransactionType;
  amountMinor: number;
  toAmountMinor?: number | null;
  walletId: string;
  toWalletId?: string | null;
  categoryId?: string | null;
  occurredDate: CivilDate;
  occurredAt: number;
  status: TransactionStatus;
  deletedAt?: number | null;
  note?: string | null;
}

/**
 * Derives a wallet's current balance in integer minor units from `initialBalanceMinor`
 * plus all confirmed, non-deleted ledger transactions affecting that wallet.
 */
export function computeWalletBalanceMinor(
  walletId: string,
  initialBalanceMinor: number,
  txs: readonly LedgerTransactionLike[],
): number {
  let balance = Math.trunc(initialBalanceMinor);

  for (const tx of txs) {
    if (tx.status !== 'confirmed' || (tx.deletedAt !== null && tx.deletedAt !== undefined)) {
      continue;
    }

    switch (tx.type) {
      case 'income':
        if (tx.walletId === walletId) {
          balance += tx.amountMinor;
        }
        break;
      case 'expense':
        if (tx.walletId === walletId) {
          balance -= tx.amountMinor;
        }
        break;
      case 'adjustment':
        if (tx.walletId === walletId) {
          balance += tx.amountMinor;
        }
        break;
      case 'transfer':
        if (tx.walletId === walletId) {
          balance -= tx.amountMinor;
        }
        if (tx.toWalletId === walletId) {
          balance += tx.toAmountMinor ?? tx.amountMinor;
        }
        break;
    }
  }

  return balance === 0 ? 0 : balance;
}

export interface SafeToSpendInput {
  remainingBudgetMinor: number;
  upcomingBillsMinor?: number;
  daysLeftInCycle: number;
}

/**
 * Computes the daily safe-to-spend allowance in integer minor units.
 * Always returns a non-negative integer.
 */
export function computeSafeToSpendTodayMinor(input: SafeToSpendInput): number {
  const upcoming = input.upcomingBillsMinor ?? 0;
  const days = Math.max(1, input.daysLeftInCycle);
  return Math.max(0, Math.floor((input.remainingBudgetMinor - upcoming) / days));
}

export interface DailyTransactionGroup<
  T extends LedgerTransactionLike = LedgerTransactionLike,
> {
  date: CivilDate;
  items: T[];
  dailyIncomeMinor: number;
  dailyExpenseMinor: number;
  dailyNetMinor: number;
}

/**
 * Groups transactions by `occurredDate` descending (items sorted by `occurredAt` descending),
 * computing confirmed non-deleted daily income, expense, and net totals (ignoring transfers
 * and balance adjustments in income/expense sums).
 */
export function groupTransactionsByCivilDate<T extends LedgerTransactionLike>(
  txs: readonly T[],
): DailyTransactionGroup<T>[] {
  const map = new Map<CivilDate, T[]>();

  for (const tx of txs) {
    const existing = map.get(tx.occurredDate);
    if (existing) {
      existing.push(tx);
    } else {
      map.set(tx.occurredDate, [tx]);
    }
  }

  const dates = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));

  return dates.map((date) => {
    const items = (map.get(date) ?? []).slice().sort((a, b) => b.occurredAt - a.occurredAt);
    let dailyIncomeMinor = 0;
    let dailyExpenseMinor = 0;

    for (const tx of items) {
      if (tx.status !== 'confirmed' || (tx.deletedAt !== null && tx.deletedAt !== undefined)) {
        continue;
      }
      if (tx.type === 'income') {
        dailyIncomeMinor += tx.amountMinor;
      } else if (tx.type === 'expense') {
        dailyExpenseMinor += tx.amountMinor;
      }
    }

    const dailyNetMinor = dailyIncomeMinor - dailyExpenseMinor;

    return {
      date,
      items,
      dailyIncomeMinor,
      dailyExpenseMinor,
      dailyNetMinor: dailyNetMinor === 0 ? 0 : dailyNetMinor,
    };
  });
}
