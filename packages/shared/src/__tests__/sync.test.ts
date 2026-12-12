import { describe, expect, it } from 'vitest';
import {
  ExportBackupSchema,
  MAX_SYNC_BATCH_SIZE,
  SYNC_PUSH_ORDER,
  SyncPullResponseSchema,
  SyncPushRequestSchema,
  decodeSyncCursor,
  encodeSyncCursor,
  stripLocalOnlyFields,
} from '../sync';

describe('sync contracts', () => {
  it('encodes and decodes composite sync cursors including ids with colons', () => {
    const encoded = encodeSyncCursor(1734000000123, 'tx:abc-123');
    expect(encoded).toBe('1734000000123:tx:abc-123');
    expect(decodeSyncCursor(encoded)).toEqual({ serverUpdatedAt: 1734000000123, id: 'tx:abc-123' });
    expect(decodeSyncCursor(null)).toEqual({ serverUpdatedAt: 0, id: '' });
    expect(decodeSyncCursor(undefined)).toEqual({ serverUpdatedAt: 0, id: '' });
    expect(() => decodeSyncCursor('bad-cursor')).toThrow();
    expect(() => encodeSyncCursor(-1, 'id')).toThrow();
  });

  it('enforces topological table push order', () => {
    expect(SYNC_PUSH_ORDER.indexOf('wallets')).toBeLessThan(SYNC_PUSH_ORDER.indexOf('transactions'));
    expect(SYNC_PUSH_ORDER.indexOf('categories')).toBeLessThan(SYNC_PUSH_ORDER.indexOf('transactions'));
    expect(SYNC_PUSH_ORDER.indexOf('debts')).toBeLessThan(SYNC_PUSH_ORDER.indexOf('transactions'));
    expect(SYNC_PUSH_ORDER.indexOf('transactions')).toBeLessThan(SYNC_PUSH_ORDER.indexOf('budgets'));
  });

  it('validates max batch size of 100 mutations', () => {
    const mk = (i: number) => ({
      table: 'wallets' as const,
      id: `w-${i}`,
      updatedAt: 1000 + i,
      row: { id: `w-${i}`, name: 'Cash' },
    });
    const okBatch = Array.from({ length: MAX_SYNC_BATCH_SIZE }, (_, i) => mk(i));
    const overBatch = Array.from({ length: MAX_SYNC_BATCH_SIZE + 1 }, (_, i) => mk(i));
    expect(SyncPushRequestSchema.safeParse({ mutations: okBatch }).success).toBe(true);
    expect(SyncPushRequestSchema.safeParse({ mutations: overBatch }).success).toBe(false);
  });

  it('strips local-only fields without mutating original row', () => {
    const row = {
      id: 'tx-1',
      amount_minor: 50000,
      receipt_local_uri: 'file:///receipt.jpg',
      sync_status: 'pending',
    };
    expect(stripLocalOnlyFields(row)).toEqual({ id: 'tx-1', amount_minor: 50000 });
    expect(row.receipt_local_uri).toBe('file:///receipt.jpg');
  });

  it('validates pull response and v1 export backup schemas', () => {
    const pull = {
      changes: [{ table: 'wallets', id: 'w-1', serverUpdatedAt: 10, row: { id: 'w-1' } }],
      nextCursor: '10:w-1',
      hasMore: false,
    };
    const backup = {
      schemaVersion: 1,
      exportedAt: 1734000000000,
      tables: { wallets: [{ id: 'w-1' }] },
    };
    expect(SyncPullResponseSchema.safeParse(pull).success).toBe(true);
    expect(ExportBackupSchema.safeParse(backup).success).toBe(true);
  });
});
