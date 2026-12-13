import type { CivilDate } from '@moneycheck/shared';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db, initDatabase } from './client';
import * as schema from './schema';
import { LOCAL_USER_ID } from './seed';

export interface EventWithTotal {
  id: string;
  name: string;
  startDate: CivilDate;
  endDate: CivilDate | null;
  budgetMinor: number | null;
  spentMinor: number;
  isArchived: boolean;
}

const makeId = (prefix: string): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `${prefix}_${typeof c?.randomUUID === 'function' ? c.randomUUID() : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`}`;
};

export async function createCustomCategory(input: {
  name: string; type: 'expense' | 'income'; icon?: string; color?: string;
}): Promise<string> {
  await initDatabase();
  const id = makeId('cat');
  const now = Date.now();
  await db.insert(schema.categories).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    parentId: null, name: input.name.trim(), type: input.type,
    icon: input.icon ?? (input.type === 'income' ? 'cash-outline' : 'pricetag-outline'),
    color: input.color ?? (input.type === 'income' ? '#10B981' : '#0D9488'), isDefault: false,
  });
  return id;
}

export async function listEventsWithTotals(): Promise<EventWithTotal[]> {
  await initDatabase();
  const [eventRows, txRows] = await Promise.all([
    db.select().from(schema.events)
      .where(and(eq(schema.events.isArchived, false), isNull(schema.events.deletedAt)))
      .orderBy(asc(schema.events.startDate)),
    db.select({ eventId: schema.transactions.eventId, type: schema.transactions.type, amount: schema.transactions.reportingAmountMinor })
      .from(schema.transactions)
      .where(and(isNotNull(schema.transactions.eventId), eq(schema.transactions.status, 'confirmed'), isNull(schema.transactions.deletedAt))),
  ]);
  const spent = new Map<string, number>();
  for (const tx of txRows) {
    if (tx.eventId && tx.type === 'expense') spent.set(tx.eventId, (spent.get(tx.eventId) ?? 0) + tx.amount);
  }
  return eventRows.map((e) => ({
    id: e.id, name: e.name, startDate: e.startDate, endDate: e.endDate,
    budgetMinor: e.budgetMinor, spentMinor: spent.get(e.id) ?? 0, isArchived: e.isArchived,
  }));
}

export async function createEvent(input: {
  name: string; startDate: CivilDate; endDate?: CivilDate | null; budgetMinor?: number | null;
}): Promise<string> {
  await initDatabase();
  const id = makeId('evt');
  const now = Date.now();
  await db.insert(schema.events).values({
    id, userId: LOCAL_USER_ID, createdAt: now, updatedAt: now, serverUpdatedAt: null, deletedAt: null, syncStatus: 'pending',
    name: input.name.trim(), startDate: input.startDate, endDate: input.endDate ?? null,
    budgetMinor: input.budgetMinor != null ? Math.max(0, Math.trunc(input.budgetMinor)) : null, isArchived: false,
  });
  return id;
}

export async function archiveEvent(id: string): Promise<void> {
  await initDatabase();
  await db.update(schema.events).set({ isArchived: true, updatedAt: Date.now(), syncStatus: 'pending' }).where(eq(schema.events.id, id));
}
