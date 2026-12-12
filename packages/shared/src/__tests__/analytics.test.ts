import { describe, expect, it } from 'vitest';
import {
  aggregateCategoryBreakdown,
  aggregateMonthlyCashflow,
  type LedgerTransactionLike,
} from '../index';

const makeTx = (overrides: Partial<LedgerTransactionLike>): LedgerTransactionLike => ({
  id: 'tx_1',
  type: 'expense',
  amountMinor: 100_000,
  toAmountMinor: null,
  walletId: 'w_cash',
  toWalletId: null,
  categoryId: 'cat_food',
  occurredDate: '2026-06-15',
  occurredAt: 1_750_000_000_000,
  status: 'confirmed',
  deletedAt: null,
  note: null,
  ...overrides,
});

describe('aggregateMonthlyCashflow', () => {
  it('aggregates confirmed income/expense per month chronologically and ignores transfers/drafts/deleted', () => {
    const txs: LedgerTransactionLike[] = [
      makeTx({ id: '1', type: 'income', amountMinor: 10_000_000, occurredDate: '2026-04-05' }),
      makeTx({ id: '2', type: 'expense', amountMinor: 3_000_000, occurredDate: '2026-04-20' }),
      makeTx({ id: '3', type: 'expense', amountMinor: 2_000_000, occurredDate: '2026-06-02' }),
      makeTx({ id: '4', type: 'income', amountMinor: 5_000_000, occurredDate: '2026-06-10' }),
      makeTx({ id: '5', type: 'transfer', amountMinor: 1_000_000, occurredDate: '2026-06-11' }),
      makeTx({ id: '6', type: 'adjustment', amountMinor: 500_000, occurredDate: '2026-06-12' }),
      makeTx({ id: '7', type: 'expense', amountMinor: 999_999, occurredDate: '2026-06-13', status: 'draft' }),
      makeTx({ id: '8', type: 'expense', amountMinor: 888_888, occurredDate: '2026-06-14', deletedAt: 123 }),
    ];

    const result = aggregateMonthlyCashflow(txs, 3, '2026-06-15');
    expect(result).toEqual([
      { yearMonth: '2026-04', label: '04/26', incomeMinor: 10_000_000, expenseMinor: 3_000_000, netMinor: 7_000_000 },
      { yearMonth: '2026-05', label: '05/26', incomeMinor: 0, expenseMinor: 0, netMinor: 0 },
      { yearMonth: '2026-06', label: '06/26', incomeMinor: 5_000_000, expenseMinor: 2_000_000, netMinor: 3_000_000 },
    ]);
  });
});

describe('aggregateCategoryBreakdown', () => {
  it('groups confirmed expenses by category descending with percentages and fallback labels', () => {
    const categories = [
      { id: 'cat_food', name: 'Food', color: '#F97316' },
      { id: 'cat_rent', name: 'Rent', color: '#2563EB' },
    ];
    const txs: LedgerTransactionLike[] = [
      makeTx({ id: '1', categoryId: 'cat_food', amountMinor: 2_000_000 }),
      makeTx({ id: '2', categoryId: 'cat_food', amountMinor: 1_000_000 }),
      makeTx({ id: '3', categoryId: 'cat_rent', amountMinor: 6_000_000 }),
      makeTx({ id: '4', categoryId: null, amountMinor: 1_000_000 }),
      makeTx({ id: '5', type: 'income', categoryId: 'cat_food', amountMinor: 5_000_000 }),
    ];

    expect(aggregateCategoryBreakdown(txs, categories)).toEqual([
      { categoryId: 'cat_rent', name: 'Rent', color: '#2563EB', totalMinor: 6_000_000, pct: 60 },
      { categoryId: 'cat_food', name: 'Food', color: '#F97316', totalMinor: 3_000_000, pct: 30 },
      { categoryId: 'uncategorized', name: 'Other', color: '#94A3B8', totalMinor: 1_000_000, pct: 10 },
    ]);
  });
});
