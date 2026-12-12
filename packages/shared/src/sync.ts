import { z } from 'zod';

export const SYNC_PUSH_ORDER = [
  'user_settings', 'wallets', 'categories', 'events',
  'savings_goals', 'recurring_rules', 'debts', 'transactions', 'budgets',
] as const;

export type SyncTableName = (typeof SYNC_PUSH_ORDER)[number];
export const SyncTableNameSchema = z.enum(SYNC_PUSH_ORDER);
export const MAX_SYNC_BATCH_SIZE = 100;
export const SYNC_LOCAL_ONLY_COLUMNS = ['receipt_local_uri', 'sync_status'] as const;

export interface SyncCursor { serverUpdatedAt: number; id: string; }

export function encodeSyncCursor(serverUpdatedAt: number, id: string): string {
  if (!Number.isSafeInteger(serverUpdatedAt) || serverUpdatedAt < 0) throw new Error('Invalid serverUpdatedAt');
  return `${serverUpdatedAt}:${id}`;
}

export function decodeSyncCursor(cursor?: string | null): SyncCursor {
  if (!cursor) return { serverUpdatedAt: 0, id: '' };
  const sep = cursor.indexOf(':');
  const tsRaw = sep > 0 ? cursor.slice(0, sep) : '';
  if (!/^\d+$/.test(tsRaw)) throw new Error('Malformed sync cursor');
  const serverUpdatedAt = Number(tsRaw);
  if (!Number.isSafeInteger(serverUpdatedAt)) throw new Error('Sync cursor out of range');
  return { serverUpdatedAt, id: cursor.slice(sep + 1) };
}

export function stripLocalOnlyFields<T extends Record<string, unknown>>(
  row: T,
): Omit<T, 'receipt_local_uri' | 'sync_status'> {
  const copy: Record<string, unknown> = { ...row };
  for (const col of SYNC_LOCAL_ONLY_COLUMNS) delete copy[col];
  return copy as Omit<T, 'receipt_local_uri' | 'sync_status'>;
}

export const SyncMutationSchema = z.object({
  table: SyncTableNameSchema,
  id: z.string().min(1),
  updatedAt: z.number().int(),
  row: z.record(z.unknown()),
});
export type SyncMutation = z.infer<typeof SyncMutationSchema>;

export const SyncPushRequestSchema = z.object({
  mutations: z.array(SyncMutationSchema).max(MAX_SYNC_BATCH_SIZE),
});
export type SyncPushRequest = z.infer<typeof SyncPushRequestSchema>;

export const SyncPullChangeSchema = z.object({
  table: SyncTableNameSchema,
  id: z.string().min(1),
  serverUpdatedAt: z.number().int(),
  row: z.record(z.unknown()),
});
export type SyncPullChange = z.infer<typeof SyncPullChangeSchema>;

export const SyncPullResponseSchema = z.object({
  changes: z.array(SyncPullChangeSchema),
  nextCursor: z.string().nullable(),
  hasMore: z.boolean(),
});
export type SyncPullResponse = z.infer<typeof SyncPullResponseSchema>;

export const ExportBackupSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.number().int(),
  tables: z.record(z.array(z.record(z.unknown()))),
});
export type ExportBackup = z.infer<typeof ExportBackupSchema>;
