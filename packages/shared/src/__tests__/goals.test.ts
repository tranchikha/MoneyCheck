import { describe, expect, it } from 'vitest';
import { computeGoalProgress } from '../index';

describe('computeGoalProgress', () => {
  it('derives saved, remaining, percentage, and monthly needed in minor units', () => {
    expect(
      computeGoalProgress({
        targetAmountMinor: 12_000_000,
        initialSavedMinor: 2_000_000,
        contributedMinor: 4_000_000,
        today: '2026-06-01',
        targetDate: '2026-09-01',
      }),
    ).toEqual({
      savedMinor: 6_000_000,
      remainingMinor: 6_000_000,
      pctComplete: 50,
      monthlyNeededMinor: 1_500_000,
    });
  });

  it('caps pctComplete at 100 and returns 0 monthlyNeeded when goal is met', () => {
    expect(
      computeGoalProgress({
        targetAmountMinor: 5_000_000,
        initialSavedMinor: 1_000_000,
        contributedMinor: 4_500_000,
        today: '2026-06-01',
        targetDate: '2026-12-01',
      }),
    ).toEqual({
      savedMinor: 5_500_000,
      remainingMinor: 0,
      pctComplete: 100,
      monthlyNeededMinor: 0,
    });
  });

  it('returns null monthlyNeeded when targetDate is absent and full remaining if overdue', () => {
    expect(
      computeGoalProgress({
        targetAmountMinor: 10_000_000,
        initialSavedMinor: 0,
        contributedMinor: 2_500_000,
        today: '2026-06-01',
      }),
    ).toEqual({
      savedMinor: 2_500_000,
      remainingMinor: 7_500_000,
      pctComplete: 25,
      monthlyNeededMinor: null,
    });

    expect(
      computeGoalProgress({
        targetAmountMinor: 10_000_000,
        initialSavedMinor: 0,
        contributedMinor: 3_000_000,
        today: '2026-06-15',
        targetDate: '2026-06-01',
      }).monthlyNeededMinor,
    ).toBe(7_000_000);
  });
});
