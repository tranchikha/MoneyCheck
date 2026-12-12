import { describe, expect, it } from 'vitest';
import { computeDebtBalance, summarizeDebts } from '../index';

describe('computeDebtBalance', () => {
  it('computes partial repayment and unsettled state', () => {
    expect(computeDebtBalance(5_000_000, 1_500_000)).toEqual({
      paidMinor: 1_500_000,
      remainingMinor: 3_500_000,
      pctPaid: 30,
      isSettled: false,
    });
  });

  it('marks debt settled and clamps remainingMinor to 0 when fully or over-repaid', () => {
    expect(computeDebtBalance(2_000_000, 2_000_000)).toEqual({
      paidMinor: 2_000_000,
      remainingMinor: 0,
      pctPaid: 100,
      isSettled: true,
    });

    expect(computeDebtBalance(2_000_000, 2_500_000)).toEqual({
      paidMinor: 2_500_000,
      remainingMinor: 0,
      pctPaid: 100,
      isSettled: true,
    });
  });
});

describe('summarizeDebts', () => {
  it('aggregates borrowed, lent, and net position in integer minor units', () => {
    expect(
      summarizeDebts([
        { type: 'lend', remainingMinor: 4_000_000 },
        { type: 'borrow', remainingMinor: 1_500_000 },
        { type: 'lend', remainingMinor: 1_000_000 },
      ]),
    ).toEqual({
      totalBorrowedMinor: 1_500_000,
      totalLentMinor: 5_000_000,
      netPositionMinor: 3_500_000,
    });

    expect(summarizeDebts([])).toEqual({
      totalBorrowedMinor: 0,
      totalLentMinor: 0,
      netPositionMinor: 0,
    });
  });
});
