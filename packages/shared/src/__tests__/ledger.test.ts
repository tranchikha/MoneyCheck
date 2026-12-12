import { describe, expect, it } from 'vitest';
import {
  computeSafeToSpendTodayMinor,
  computeWalletBalanceMinor,
  groupTransactionsByCivilDate,
  type LedgerTransactionLike,
} from '../index';

const baseTx = (overrides: Partial<LedgerTransactionLike>): LedgerTransactionLike => ({
  id: 'tx_1',
  type: 'expense',
  amountMinor: 50000,
  toAmountMinor: null,
  walletId: 'w_cash',
  toWalletId: null,
  categoryId: 'cat_exp_food',
  occurredDate: '2026-06-15',
  occurredAt: 1_750_000_000_000,
  status: 'confirmed',
  deletedAt: null,
  note: null,
  ...overrides,
});

describe('computeWalletBalanceMinor', () => {
  it('derives balance across income, expense, transfer, cross-currency transfer, and signed adjustment', () => {
    const txs: LedgerTransactionLike[] = [
      baseTx({ id: 't1', type: 'income', walletId: 'w_cash', amountMinor: 2_000_000 }),
      baseTx({ id: 't2', type: 'expense', walletId: 'w_cash', amountMinor: 350_000 }),
      // Same-currency transfer out of cash into bank
      baseTx({
        id: 't3',
        type: 'transfer',
        walletId: 'w_cash',
        toWalletId: 'w_bank',
        amountMinor: 500_000,
      }),
      // Cross-currency transfer: 100 USD (10000 cents) -> 2,500,000 VND into w_bank
      baseTx({
        id: 't4',
        type: 'transfer',
        walletId: 'w_usd',
        toWalletId: 'w_bank',
        amountMinor: 10_000,
        toAmountMinor: 2_500_000,
      }),
      // Signed positive and negative balance adjustments
      baseTx({ id: 't5', type: 'adjustment', walletId: 'w_cash', amountMinor: -50_000 }),
      baseTx({ id: 't6', type: 'adjustment', walletId: 'w_bank', amountMinor: 100_000 }),
      // Draft and deleted transactions must be ignored
      baseTx({ id: 't7', type: 'expense', walletId: 'w_cash', amountMinor: 999_999, status: 'draft' }),
      baseTx({
        id: 't8',
        type: 'income',
        walletId: 'w_cash',
        amountMinor: 888_888,
        deletedAt: 1_750_000_123_000,
      }),
    ];

    // w_cash: 1_000_000 + 2_000_000 - 350_000 - 500_000 - 50_000 = 2_100_000
    expect(computeWalletBalanceMinor('w_cash', 1_000_000, txs)).toBe(2_100_000);

    // w_bank: 500_000 + 500_000 + 2_500_000 + 100_000 = 3_600_000
    expect(computeWalletBalanceMinor('w_bank', 500_000, txs)).toBe(3_600_000);

    // w_usd: 50_000 - 10_000 = 40_000
    expect(computeWalletBalanceMinor('w_usd', 50_000, txs)).toBe(40_000);
  });
});

describe('computeSafeToSpendTodayMinor', () => {
  it('divides remaining budget minus upcoming bills by remaining days', () => {
    expect(
      computeSafeToSpendTodayMinor({
        remainingBudgetMinor: 3_000_000,
        upcomingBillsMinor: 500_000,
        daysLeftInCycle: 10,
      }),
    ).toBe(250_000);

    // Floors integer division
    expect(
      computeSafeToSpendTodayMinor({
        remainingBudgetMinor: 100,
        daysLeftInCycle: 3,
      }),
    ).toBe(33);
  });

  it('clamps negative results to 0 and guards daysLeftInCycle < 1', () => {
    expect(
      computeSafeToSpendTodayMinor({
        remainingBudgetMinor: 200_000,
        upcomingBillsMinor: 500_000,
        daysLeftInCycle: 5,
      }),
    ).toBe(0);

    expect(
      computeSafeToSpendTodayMinor({
        remainingBudgetMinor: 400_000,
        daysLeftInCycle: 0,
      }),
    ).toBe(400_000);
  });
});

describe('groupTransactionsByCivilDate', () => {
  it('groups by occurredDate desc, sorts items by occurredAt desc, and ignores transfers/adjustments in totals', () => {
    const txs: LedgerTransactionLike[] = [
      baseTx({ id: 'a1', occurredDate: '2026-06-14', occurredAt: 100, type: 'expense', amountMinor: 40_000 }),
      baseTx({ id: 'b1', occurredDate: '2026-06-15', occurredAt: 200, type: 'expense', amountMinor: 35_000 }),
      baseTx({ id: 'b2', occurredDate: '2026-06-15', occurredAt: 500, type: 'income', amountMinor: 500_000 }),
      baseTx({
        id: 'b3',
        occurredDate: '2026-06-15',
        occurredAt: 300,
        type: 'transfer',
        walletId: 'w_cash',
        toWalletId: 'w_bank',
        amountMinor: 200_000,
      }),
      baseTx({
        id: 'b4',
        occurredDate: '2026-06-15',
        occurredAt: 250,
        type: 'adjustment',
        amountMinor: -10_000,
      }),
    ];

    const groups = groupTransactionsByCivilDate(txs);
    expect(groups).toHaveLength(2);

    expect(groups[0]?.date).toBe('2026-06-15');
    expect(groups[0]?.items.map((x) => x.id)).toEqual(['b2', 'b3', 'b4', 'b1']);
    expect(groups[0]?.dailyIncomeMinor).toBe(500_000);
    expect(groups[0]?.dailyExpenseMinor).toBe(35_000);
    expect(groups[0]?.dailyNetMinor).toBe(465_000);

    expect(groups[1]?.date).toBe('2026-06-14');
    expect(groups[1]?.items.map((x) => x.id)).toEqual(['a1']);
    expect(groups[1]?.dailyIncomeMinor).toBe(0);
    expect(groups[1]?.dailyExpenseMinor).toBe(40_000);
    expect(groups[1]?.dailyNetMinor).toBe(-40_000);
  });
});
