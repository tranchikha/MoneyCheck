import type { BudgetProgressItem } from '../db';

export type BudgetAlertSeverity = 'warning' | 'exceeded';

export interface BudgetAlertItem {
  budgetId: string;
  budgetName: string;
  severity: BudgetAlertSeverity;
  pctSpent: number;
  thresholdPct: number;
  spentMinor: number;
  amountLimitMinor: number;
}

/**
 * Flags active budgets at >= alertThresholdPct (warning) or >= 100% (exceeded),
 * sorted by severity (exceeded first) then descending pctSpent.
 */
export function getTriggeredBudgetAlerts(
  budgets: readonly BudgetProgressItem[],
): BudgetAlertItem[] {
  const alerts: BudgetAlertItem[] = [];

  for (const b of budgets) {
    const thresholdPct = b.alertThresholdPct ?? 80;
    const pctSpent = b.pctSpent;

    if (pctSpent >= 100 || pctSpent >= thresholdPct) {
      alerts.push({
        budgetId: b.id,
        budgetName: b.name,
        severity: pctSpent >= 100 ? 'exceeded' : 'warning',
        pctSpent,
        thresholdPct,
        spentMinor: b.spentMinor,
        amountLimitMinor: b.amountLimitMinor,
      });
    }
  }

  return alerts.sort((a, b) =>
    a.severity !== b.severity
      ? a.severity === 'exceeded'
        ? -1
        : 1
      : b.pctSpent - a.pctSpent,
  );
}
