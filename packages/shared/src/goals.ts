import { daysBetweenCivilDates, type CivilDate } from './dates';

export interface GoalProgressResult {
  savedMinor: number;
  remainingMinor: number;
  pctComplete: number;
  monthlyNeededMinor: number | null;
}

export interface ComputeGoalProgressInput {
  targetAmountMinor: number;
  initialSavedMinor: number;
  contributedMinor: number;
  today: CivilDate;
  targetDate?: CivilDate | null;
}

/**
 * Derives savings goal progress purely from integer minor-unit inputs.
 * Never mutates or stores running balances.
 */
export function computeGoalProgress(input: ComputeGoalProgressInput): GoalProgressResult {
  const target = Math.max(0, Math.trunc(input.targetAmountMinor));
  const initial = Math.max(0, Math.trunc(input.initialSavedMinor));
  const contributed = Math.max(0, Math.trunc(input.contributedMinor));

  const savedMinor = initial + contributed;
  const remainingMinor = Math.max(0, target - savedMinor);
  const pctComplete =
    target > 0 ? Math.min(100, Math.round((savedMinor / target) * 100)) : savedMinor > 0 ? 100 : 0;

  let monthlyNeededMinor: number | null = null;
  if (input.targetDate) {
    if (remainingMinor === 0) {
      monthlyNeededMinor = 0;
    } else {
      const daysLeft = daysBetweenCivilDates(input.today, input.targetDate);
      const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
      monthlyNeededMinor = Math.ceil(remainingMinor / monthsLeft);
    }
  }

  return {
    savedMinor,
    remainingMinor,
    pctComplete,
    monthlyNeededMinor,
  };
}
