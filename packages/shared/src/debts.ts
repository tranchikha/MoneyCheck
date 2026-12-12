import type { DebtType } from './schemas';

export interface DebtBalanceResult {
  paidMinor: number;
  remainingMinor: number;
  pctPaid: number;
  isSettled: boolean;
}

export interface DebtSummaryResult {
  totalBorrowedMinor: number;
  totalLentMinor: number;
  netPositionMinor: number;
}

/**
 * Derives remaining debt/loan balance from principal minus ledger-linked repayments.
 */
export function computeDebtBalance(
  principalAmountMinor: number,
  repaidMinor: number,
): DebtBalanceResult {
  const principal = Math.max(0, Math.trunc(principalAmountMinor));
  const paidMinor = Math.max(0, Math.trunc(repaidMinor));
  const remainingMinor = Math.max(0, principal - paidMinor);
  const pctPaid =
    principal > 0 ? Math.min(100, Math.round((paidMinor / principal) * 100)) : 100;

  return {
    paidMinor,
    remainingMinor,
    pctPaid,
    isSettled: remainingMinor === 0,
  };
}

/**
 * Aggregates remaining open amounts across borrow and lend records.
 * `netPositionMinor` is positive when others owe you more than you owe them.
 */
export function summarizeDebts(
  debts: Array<{ type: DebtType; remainingMinor: number }>,
): DebtSummaryResult {
  let totalBorrowedMinor = 0;
  let totalLentMinor = 0;

  for (const debt of debts) {
    const remaining = Math.max(0, Math.trunc(debt.remainingMinor));
    if (debt.type === 'borrow') {
      totalBorrowedMinor += remaining;
    } else {
      totalLentMinor += remaining;
    }
  }

  return {
    totalBorrowedMinor,
    totalLentMinor,
    netPositionMinor: totalLentMinor - totalBorrowedMinor,
  };
}
