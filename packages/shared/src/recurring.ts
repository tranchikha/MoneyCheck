import {
  addMonthsClamped,
  formatCivilDateParts,
  parseCivilDate,
  type CivilDate,
} from './dates';
import type { RecurringFrequency } from './schemas';

function shiftDays(date: CivilDate, deltaDays: number): CivilDate {
  const { year, month, day } = parseCivilDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatCivilDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Advances a recurring rule's civil run date by `interval` units of `frequency`.
 * Monthly and yearly schedules use `addMonthsClamped` so day 31 clamps cleanly to Feb 28/29.
 */
export function computeNextRunDate(
  currentRunDate: CivilDate,
  frequency: RecurringFrequency,
  interval = 1,
  dayOfMonth?: number | null,
): CivilDate {
  const step = Math.max(1, Math.trunc(interval));
  const anchor = dayOfMonth ?? undefined;

  switch (frequency) {
    case 'daily':
      return shiftDays(currentRunDate, step);
    case 'weekly':
      return shiftDays(currentRunDate, step * 7);
    case 'monthly':
      return addMonthsClamped(currentRunDate, step, anchor);
    case 'yearly':
      return addMonthsClamped(currentRunDate, step * 12, anchor);
  }
}

/**
 * Returns true if a recurring rule is due on or before `today` and has not passed `endDate`.
 */
export function isRecurringDue(
  nextRunDate: CivilDate,
  today: CivilDate,
  endDate?: CivilDate | null,
): boolean {
  if (endDate && nextRunDate > endDate) {
    return false;
  }
  return nextRunDate <= today;
}
