import {
  SYNC_PUSH_ORDER,
  SyncPushRequestSchema,
  decodeSyncCursor,
  encodeSyncCursor,
  type SyncCursor,
  type SyncPullChange,
  type SyncTableName,
} from '@moneycheck/shared';
import { Hono } from 'hono';
import { buildUpsertStatement } from '../syncColumns';
import type { AppBindings } from '../types';

const TABLE_RANK = new Map<SyncTableName, number>(SYNC_PUSH_ORDER.map((t, i) => [t, i]));
let lastServerTime = 0;
const nextMonotonicTime = (): number => (lastServerTime = Math.max(Date.now(), lastServerTime + 1));

export const syncRoutes = new Hono<AppBindings>();

syncRoutes.post('/push', async (c) => {
  const parsed = SyncPushRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_PAYLOAD', details: parsed.error.flatten() }, 400);

  const userId = c.get('userId');
  const ordered = [...parsed.data.mutations].sort(
    (a, b) => (TABLE_RANK.get(a.table) ?? 0) - (TABLE_RANK.get(b.table) ?? 0),
  );
  if (ordered.length === 0) return c.json({ applied: 0, serverTime: nextMonotonicTime() });

  if (ordered.some((m) => m.row.user_id !== undefined && m.row.user_id !== userId)) {
    return c.json({ error: 'FORBIDDEN_TENANT' }, 403);
  }
  const ownerChecks = await c.env.DB.batch<{ user_id: string }>(
    ordered.map((m) => c.env.DB.prepare(`SELECT user_id FROM ${m.table} WHERE id = ?`).bind(m.id)),
  );
  if (ownerChecks.some((res) => res.results[0] && res.results[0].user_id !== userId)) {
    return c.json({ error: 'FORBIDDEN_TENANT' }, 403);
  }

  const serverTime = nextMonotonicTime();
  await c.env.DB.batch(ordered.map((m) => buildUpsertStatement(c.env.DB, m, userId, serverTime)));
  return c.json({ applied: ordered.length, serverTime });
});

syncRoutes.get('/pull', async (c) => {
  let cursor: SyncCursor;
  try {
    cursor = decodeSyncCursor(c.req.query('cursor'));
  } catch {
    return c.json({ error: 'INVALID_CURSOR' }, 400);
  }
  const rawLimit = Number(c.req.query('limit') ?? 100);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 100;
  const userId = c.get('userId');

  const batches = await c.env.DB.batch<Record<string, unknown>>(
    SYNC_PUSH_ORDER.map((table) =>
      c.env.DB.prepare(
        `SELECT * FROM ${table} WHERE user_id = ? AND (server_updated_at > ? OR (server_updated_at = ? AND id > ?)) ORDER BY server_updated_at ASC, id ASC LIMIT ?`,
      ).bind(userId, cursor.serverUpdatedAt, cursor.serverUpdatedAt, cursor.id, limit + 1),
    ),
  );
  const merged: SyncPullChange[] = [];
  SYNC_PUSH_ORDER.forEach((table, idx) => {
    for (const row of batches[idx]?.results ?? []) {
      merged.push({ table, id: String(row.id), serverUpdatedAt: Number(row.server_updated_at), row });
    }
  });
  merged.sort((a, b) => a.serverUpdatedAt - b.serverUpdatedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const hasMore = merged.length > limit;
  const changes = merged.slice(0, limit);
  const last = changes[changes.length - 1];
  const nextCursor = last ? encodeSyncCursor(last.serverUpdatedAt, last.id) : (c.req.query('cursor') ?? null);
  return c.json({ changes, nextCursor, hasMore });
});
