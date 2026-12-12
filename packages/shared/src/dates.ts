import { z } from 'zod';

/**
 * Civil calendar date string in YYYY-MM-DD format (timezone-independent).
 */
export type CivilDate = string;

const CIVIL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Month must be an integer between 1 and 12, received ${month}`);
  }
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function formatCivilDateParts(year: number, month: number, day: number): CivilDate {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidCivilDate(value: string): boolean {
  const match = CIVIL_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export const CivilDateSchema = z
  .string()
  .regex(CIVIL_DATE_REGEX, 'Expected civil date in YYYY-MM-DD format')
  .refine(isValidCivilDate, 'Invalid calendar date');

/**
 * Extracts the LOCAL calendar date (YYYY-MM-DD) from a Date instance.
 * Intentionally uses local year/month/day rather than UTC to avoid timezone day-shifts.
 */
export function toCivilDate(date: Date = new Date()): CivilDate {
  return formatCivilDateParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * Parses and validates a YYYY-MM-DD civil date string into numeric year, month (1-12), and day (1-31).
 */
export function parseCivilDate(s: CivilDate): { year: number; month: number; day: number } {
  if (!isValidCivilDate(s)) {
    throw new RangeError(`Invalid civil date: "${s}"`);
  }
  const match = CIVIL_DATE_REGEX.exec(s);
  if (!match) {
    throw new RangeError(`Invalid civil date: "${s}"`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Clamps a requested day of month into the valid range for the given year & month.
 * Examples:
 * - clampDayOfMonth(2026, 2, 31) -> '2026-02-28'
 * - clampDayOfMonth(2024, 2, 31) -> '2024-02-29'
 */
export function clampDayOfMonth(year: number, month: number, day: number): CivilDate {
  const maxDay = daysInMonth(year, month);
  const clampedDay = Math.min(Math.max(Math.trunc(day), 1), maxDay);
  return formatCivilDateParts(year, month, clampedDay);
}

/**
 * Adds a number of months (positive, zero, or negative) to a civil date, clamping the day
 * to the end of the target month. Pass `anchorDay` to preserve an original billing/payday day
 * (e.g., 31st -> Feb 28 -> Mar 31).
 */
export function addMonthsClamped(date: CivilDate, months: number, anchorDay?: number): CivilDate {
  const { year, month, day } = parseCivilDate(date);
  const totalMonths = year * 12 + (month - 1) + Math.trunc(months);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const targetDay = anchorDay ?? day;
  return clampDayOfMonth(targetYear, targetMonth, targetDay);
}

/**
 * Computes the signed number of calendar days between two civil dates (`to - from`).
 * Uses UTC midnight arithmetic so Daylight Saving Time transitions never introduce off-by-one errors.
 */
export function daysBetweenCivilDates(from: CivilDate, to: CivilDate): number {
  const f = parseCivilDate(from);
  const t = parseCivilDate(to);
  const fromUtc = Date.UTC(f.year, f.month - 1, f.day);
  const toUtc = Date.UTC(t.year, t.month - 1, t.day);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}
