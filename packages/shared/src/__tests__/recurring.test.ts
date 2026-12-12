import { describe, expect, it } from 'vitest';
import { computeNextRunDate, isRecurringDue } from '../index';

describe('computeNextRunDate', () => {
  it('advances daily and weekly rules across month/year boundaries', () => {
    expect(computeNextRunDate('2026-12-30', 'daily', 3)).toBe('2027-01-02');
    expect(computeNextRunDate('2026-06-15', 'weekly', 2)).toBe('2026-06-29');
  });

  it('clamps monthly day 31 cleanly to Feb 28/29 and restores Mar 31 with anchor', () => {
    expect(computeNextRunDate('2026-01-31', 'monthly', 1, 31)).toBe('2026-02-28');
    expect(computeNextRunDate('2026-02-28', 'monthly', 1, 31)).toBe('2026-03-31');
    expect(computeNextRunDate('2024-01-31', 'monthly', 1, 31)).toBe('2024-02-29');
  });

  it('advances yearly rules with leap-day clamping', () => {
    expect(computeNextRunDate('2024-02-29', 'yearly', 1, 29)).toBe('2025-02-28');
    expect(computeNextRunDate('2024-02-29', 'yearly', 4, 29)).toBe('2028-02-29');
  });
});

describe('isRecurringDue', () => {
  it('checks nextRunDate against today and optional endDate', () => {
    expect(isRecurringDue('2026-06-15', '2026-06-15')).toBe(true);
    expect(isRecurringDue('2026-06-14', '2026-06-15')).toBe(true);
    expect(isRecurringDue('2026-06-16', '2026-06-15')).toBe(false);
    expect(isRecurringDue('2026-06-15', '2026-06-20', '2026-06-15')).toBe(true);
    expect(isRecurringDue('2026-06-16', '2026-06-20', '2026-06-15')).toBe(false);
  });
});
