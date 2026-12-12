import {
  addMonthsClamped, clampDayOfMonth, daysBetweenCivilDates,
  daysInMonth, formatCivilDateParts, parseCivilDate, type CivilDate,
} from './dates';

export interface BudgetCycleWindow {
  startDate: CivilDate; endDate: CivilDate; totalDays: number; elapsedDays: number; daysLeft: number;
}
export interface BudgetPaceResult {
  pctSpent: number; pctElapsed: number; remainingMinor: number;
  status: 'on_track' | 'warning' | 'exceeded';
  paceStatus: 'ahead' | 'on_pace' | 'overspending';
  dailyAllowanceMinor: number;
}
export interface PaydayAllocationResult {
  totalAllocatedMinor: number; unallocatedMinor: number; savingsRatePct: number;
}

function shiftDays(date: CivilDate, delta: number): CivilDate {
  const { year, month, day } = parseCivilDate(date);
  const d = new Date(Date.UTC(year, month - 1, day + delta));
  return formatCivilDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function computeBudgetCycleWindow(
  today: CivilDate, period: 'weekly' | 'monthly' | 'yearly', paydayDayOfMonth = 1,
): BudgetCycleWindow {
  const { year, month, day } = parseCivilDate(today);
  let startDate: CivilDate;
  let endDate: CivilDate;
  if (period === 'weekly') {
    const dow = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
    startDate = shiftDays(today, -dow);
    endDate = shiftDays(today, 6 - dow);
  } else if (period === 'yearly') {
    startDate = formatCivilDateParts(year, 1, 1);
    endDate = formatCivilDateParts(year, 12, 31);
  } else {
    const payday = Math.min(Math.max(Math.trunc(paydayDayOfMonth), 1), 31);
    const anchor = payday === 1 ? formatCivilDateParts(year, month, 1) : clampDayOfMonth(year, month, payday);
    startDate = payday === 1 || today >= anchor ? anchor : addMonthsClamped(anchor, -1, payday);
    endDate = payday === 1
      ? formatCivilDateParts(year, month, daysInMonth(year, month))
      : shiftDays(addMonthsClamped(startDate, 1, payday), -1);
  }
  const totalDays = daysBetweenCivilDates(startDate, endDate) + 1;
  const elapsedDays = Math.min(totalDays, Math.max(1, daysBetweenCivilDates(startDate, today) + 1));
  return { startDate, endDate, totalDays, elapsedDays, daysLeft: Math.max(0, totalDays - elapsedDays) };
}

export function computeBudgetPace(input: {
  spentMinor: number; limitMinor: number; elapsedDays: number; totalDays: number; alertThresholdPct?: number;
}): BudgetPaceResult {
  const spent = Math.max(0, Math.trunc(input.spentMinor));
  const limit = Math.max(0, Math.trunc(input.limitMinor));
  const total = Math.max(1, Math.trunc(input.totalDays));
  const elapsed = Math.min(total, Math.max(0, Math.trunc(input.elapsedDays)));
  const pctSpent = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
  const pctElapsed = Math.round((elapsed / total) * 100);
  const remainingMinor = limit - spent;
  const status = spent >= limit && (limit > 0 || spent > 0) ? 'exceeded' : pctSpent >= (input.alertThresholdPct ?? 80) ? 'warning' : 'on_track';
  const paceStatus = pctSpent > pctElapsed + 5 ? 'overspending' : pctSpent < pctElapsed - 5 ? 'ahead' : 'on_pace';
  const dailyAllowanceMinor = Math.max(0, Math.floor(remainingMinor / Math.max(1, total - elapsed)));
  return { pctSpent, pctElapsed, remainingMinor, status, paceStatus, dailyAllowanceMinor };
}

export function computePaydayAllocation(input: {
  monthlyIncomeMinor: number; allocations: Array<{ categoryId: string; plannedMinor: number }>; savingsMinor: number;
}): PaydayAllocationResult {
  const income = Math.max(0, Math.trunc(input.monthlyIncomeMinor));
  const savings = Math.max(0, Math.trunc(input.savingsMinor));
  const totalAllocatedMinor = savings + input.allocations.reduce((s, a) => s + Math.max(0, Math.trunc(a.plannedMinor)), 0);
  return { totalAllocatedMinor, unallocatedMinor: income - totalAllocatedMinor, savingsRatePct: income > 0 ? Math.round((savings / income) * 100) : 0 };
}
