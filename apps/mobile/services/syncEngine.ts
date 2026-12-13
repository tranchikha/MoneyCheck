import * as SecureStore from 'expo-secure-store';
import type { SQLiteBindValue } from 'expo-sqlite';
import { MAX_SYNC_BATCH_SIZE, SYNC_PUSH_ORDER, stripLocalOnlyFields, type SyncMutation, type SyncPullResponse, type SyncTableName } from '@moneycheck/shared';
import { LOCAL_USER_ID, initDatabase, sqlite } from '../db';
import { API_BASE_URL, activateServerTrial, refreshAccessToken, useAuthStore } from './auth';

const CURSOR_KEY = 'moneycheck_sync_cursor_v1';
const LAST_SYNC_KEY = 'moneycheck_last_synced_at_v1';
const VALID_TABLES = new Set<string>(SYNC_PUSH_ORDER);
const SAFE_COL = /^[a-z0-9_]+$/;

export async function getLastSyncedAt(): Promise<number | null> {
  try { const v = await SecureStore.getItemAsync(LAST_SYNC_KEY); return v ? Number(v) : null; } catch { return null; }
}

export async function getPendingSyncCount(): Promise<number> {
  await initDatabase();
  let total = 0;
  for (const table of SYNC_PUSH_ORDER) {
    const extra = table === 'categories' ? ' AND is_default = 0' : '';
    const row = await sqlite.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE sync_status = 'pending'${extra}`);
    total += Number(row?.n ?? 0);
  }
  return total;
}

export async function upgradeGuestToUser(userId: string): Promise<void> {
  await initDatabase();
  const now = Date.now();
  for (const table of SYNC_PUSH_ORDER) {
    const extra = table === 'categories' ? ' AND is_default = 0' : '';
    await sqlite.runAsync(`UPDATE ${table} SET user_id = ?, sync_status = 'pending', updated_at = ? WHERE user_id IN (?, 'local_user')${extra}`, [userId, now, LOCAL_USER_ID]);
  }
}

async function authFetch(path: string, init: RequestInit): Promise<Response> {
  let token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  if (!token) throw new Error('Sign in required for cloud sync');
  const send = (t: string) => fetch(`${API_BASE_URL}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, ...(init.headers ?? {}) } });
  let res = await send(token);
  if (res.status === 401) { token = await refreshAccessToken(); if (!token) throw new Error('Session expired'); res = await send(token); }
  if (res.status === 403 && (await activateServerTrial())) { res = await send(token); }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Sync ${path} failed (${res.status})${body ? `: ${body.slice(0, 80)}` : ''}`);
  }
  return res;
}

async function upsertPulledRow(table: SyncTableName, raw: Record<string, unknown>, userId: string): Promise<void> {
  const localId = table === 'user_settings' && raw.id === `settings_${userId}` ? 'settings_local' : raw.id;
  const row: Record<string, unknown> = { ...raw, id: localId, sync_status: 'synced' };
  const cols = Object.keys(row).filter((k) => SAFE_COL.test(k));
  if (!cols.includes('id')) return;
  const vals = cols.map((k) => { const v = row[k]; return typeof v === 'boolean' ? (v ? 1 : 0) : ((v ?? null) as SQLiteBindValue); });
  const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
  await sqlite.runAsync(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updates}`, vals);
}

export async function runDeltaSync(): Promise<{ pushed: number; pulled: number; syncedAt: number }> {
  await initDatabase();
  const userId = useAuthStore.getState().userId;
  if (!userId) throw new Error('Sign in required for cloud sync');
  await upgradeGuestToUser(userId);
  const pending: Array<SyncMutation & { localId: string }> = [];
  for (const table of SYNC_PUSH_ORDER) {
    const extra = table === 'categories' ? ' AND is_default = 0' : '';
    const rows = await sqlite.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table} WHERE sync_status = 'pending'${extra}`);
    for (const r of rows) {
      const localId = String(r.id);
      const remoteId = table === 'user_settings' && localId === 'settings_local' ? `settings_${userId}` : localId;
      const clean = { ...stripLocalOnlyFields(r), id: remoteId, user_id: userId };
      pending.push({ table, id: remoteId, localId, updatedAt: Number(r.updated_at ?? Date.now()), row: clean });
    }
  }
  let pushed = 0;
  for (let i = 0; i < pending.length; i += MAX_SYNC_BATCH_SIZE) {
    const chunk = pending.slice(i, i + MAX_SYNC_BATCH_SIZE);
    const payload = chunk.map(({ localId: _localId, ...m }) => m);
    const data = (await (await authFetch('/sync/push', { method: 'POST', body: JSON.stringify({ mutations: payload }) })).json()) as { serverUpdatedAt?: number; serverTime?: number; rejected?: Array<string | { id?: string }> };
    const rejectedIds = new Set((data.rejected ?? []).map((x) => (typeof x === 'string' ? x : x.id ?? '')));
    const ts = data.serverUpdatedAt ?? data.serverTime ?? Date.now();
    for (const m of chunk) {
      if (rejectedIds.has(m.id)) continue;
      await sqlite.runAsync(`UPDATE ${m.table} SET sync_status = 'synced', server_updated_at = ? WHERE id = ?`, [ts, m.localId]);
      pushed += 1;
    }
  }
  let cursor = (await SecureStore.getItemAsync(CURSOR_KEY).catch(() => null)) ?? '';
  let pulled = 0;
  for (let hasMore = true; hasMore; ) {
    const page = (await (await authFetch(`/sync/pull?cursor=${encodeURIComponent(cursor)}&limit=100`, { method: 'GET' })).json()) as SyncPullResponse;
    for (const ch of page.changes) { if (VALID_TABLES.has(ch.table)) { await upsertPulledRow(ch.table, ch.row, userId); pulled += 1; } }
    if (page.nextCursor) { cursor = page.nextCursor; await SecureStore.setItemAsync(CURSOR_KEY, cursor).catch(() => undefined); }
    hasMore = Boolean(page.hasMore && page.nextCursor);
  }
  const syncedAt = Date.now();
  await SecureStore.setItemAsync(LAST_SYNC_KEY, String(syncedAt)).catch(() => undefined);
  return { pushed, pulled, syncedAt };
}