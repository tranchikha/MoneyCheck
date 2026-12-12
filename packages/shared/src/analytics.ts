import { parseCivilDate, toCivilDate, type CivilDate } from './dates';
import type { LedgerTransactionLike } from './ledger';

export interface MonthlyCashflowPoint {
  yearMonth: string; label: string; incomeMinor: number; expenseMinor: number; netMinor: number;
}
export interface CategoryBreakdownItem {
  categoryId: string; name: string; color: string; totalMinor: number; pct: number;
}

const isActiveConfirmed = (tx: LedgerTransactionLike): boolean =>
  tx.status === 'confirmed' && (tx.deletedAt === null || tx.deletedAt === undefined);

export function aggregateMonthlyCashflow(
  txs: LedgerTransactionLike[], monthsCount = 6, referenceDate: CivilDate = toCivilDate(),
): MonthlyCashflowPoint[] {
  const count = Math.max(1, Math.trunc(monthsCount));
  const { year, month } = parseCivilDate(referenceDate);
  const baseTotal = year * 12 + (month - 1);
  const buckets = new Map<string, MonthlyCashflowPoint>();
  const order: string[] = [];

  for (let i = count - 1; i >= 0; i -= 1) {
    const idx = baseTotal - i;
    const y = Math.floor(idx / 12);
    const m = ((idx % 12) + 12) % 12 + 1;
    const ym = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    order.push(ym);
    buckets.set(ym, { yearMonth: ym, label: `${String(m).padStart(2, '0')}/${String(y).slice(-2)}`, incomeMinor: 0, expenseMinor: 0, netMinor: 0 });
  }

  for (const tx of txs) {
    if (!isActiveConfirmed(tx)) continue;
    const bucket = buckets.get(tx.occurredDate.slice(0, 7));
    if (!bucket) continue;
    if (tx.type === 'income') bucket.incomeMinor += tx.amountMinor;
    else if (tx.type === 'expense') bucket.expenseMinor += tx.amountMinor;
  }

  return order.map((ym) => {
    const b = buckets.get(ym)!;
    const net = b.incomeMinor - b.expenseMinor;
    return { ...b, netMinor: net === 0 ? 0 : net };
  });
}

export function aggregateCategoryBreakdown(
  txs: LedgerTransactionLike[], categories: Array<{ id: string; name: string; color: string }>,
): CategoryBreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of txs) {
    if (!isActiveConfirmed(tx) || tx.type !== 'expense' || tx.amountMinor <= 0) continue;
    const key = tx.categoryId ?? 'uncategorized';
    totals.set(key, (totals.get(key) ?? 0) + tx.amountMinor);
    grandTotal += tx.amountMinor;
  }

  return Array.from(totals.entries())
    .map(([categoryId, totalMinor]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId, name: cat?.name ?? 'Other', color: cat?.color ?? '#94A3B8', totalMinor,
        pct: grandTotal > 0 ? Math.round((totalMinor / grandTotal) * 100) : 0,
      };
    })
    .sort((a, b) => b.totalMinor - a.totalMinor || a.categoryId.localeCompare(b.categoryId));
}
