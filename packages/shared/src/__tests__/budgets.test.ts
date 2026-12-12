import { describe, expect, it } from 'vitest';
import { computeBudgetCycleWindow, computeBudgetPace, computePaydayAllocation } from '../index';

describe('computeBudgetCycleWindow', () => {
  it('computes calendar monthly, weekly, and yearly windows', () => {
    expect(computeBudgetCycleWindow('2026-06-15', 'monthly', 1)).toEqual({
      startDate: '2026-06-01', endDate: '2026-06-30', totalDays: 30, elapsedDays: 15, daysLeft: 15,
    });
    expect(computeBudgetCycleWindow('2026-06-17', 'weekly')).toEqual({
      startDate: '2026-06-15', endDate: '2026-06-21', totalDays: 7, elapsedDays: 3, daysLeft: 4,
    });
    expect(computeBudgetCycleWindow('2026-01-10', 'yearly')).toEqual({
      startDate: '2026-01-01', endDate: '2026-12-31', totalDays: 365, elapsedDays: 10, daysLeft: 355,
    });
  });

  it('handles custom payday windows including clamped month-end', () => {
    const before = computeBudgetCycleWindow('2026-03-10', 'monthly', 25);
    expect([before.startDate, before.endDate]).toEqual(['2026-02-25', '2026-03-24']);

    const onPayday = computeBudgetCycleWindow('2026-02-28', 'monthly', 31);
    expect([onPayday.startDate, onPayday.endDate]).toEqual(['2026-02-28', '2026-03-30']);
  });
});

describe('computeBudgetPace', () => {
  it('classifies on_track/ahead, warning/on_pace, and exceeded/overspending', () => {
    expect(computeBudgetPace({ spentMinor: 1_000_000, limitMinor: 5_000_000, elapsedDays: 15, totalDays: 30 }))
      .toEqual({ pctSpent: 20, pctElapsed: 50, remainingMinor: 4_000_000, status: 'on_track', paceStatus: 'ahead', dailyAllowanceMinor: 266_666 });

    expect(computeBudgetPace({ spentMinor: 4_200_000, limitMinor: 5_000_000, elapsedDays: 25, totalDays: 30 }))
      .toEqual({ pctSpent: 84, pctElapsed: 83, remainingMinor: 800_000, status: 'warning', paceStatus: 'on_pace', dailyAllowanceMinor: 160_000 });

    expect(computeBudgetPace({ spentMinor: 5_500_000, limitMinor: 5_000_000, elapsedDays: 10, totalDays: 30 }))
      .toEqual({ pctSpent: 110, pctElapsed: 33, remainingMinor: -500_000, status: 'exceeded', paceStatus: 'overspending', dailyAllowanceMinor: 0 });
  });
});

describe('computePaydayAllocation', () => {
  it('computes totals, unallocated balance, and savings rate in minor units', () => {
    expect(computePaydayAllocation({
      monthlyIncomeMinor: 20_000_000,
      allocations: [{ categoryId: 'food', plannedMinor: 6_000_000 }, { categoryId: 'rent', plannedMinor: 7_000_000 }],
      savingsMinor: 4_000_000,
    })).toEqual({ totalAllocatedMinor: 17_000_000, unallocatedMinor: 3_000_000, savingsRatePct: 20 });

    expect(computePaydayAllocation({
      monthlyIncomeMinor: 0, allocations: [{ categoryId: 'food', plannedMinor: 500_000 }], savingsMinor: 0,
    })).toEqual({ totalAllocatedMinor: 500_000, unallocatedMinor: -500_000, savingsRatePct: 0 });
  });
});
