import * as SecureStore from 'expo-secure-store';
import type { SQLiteBindValue } from 'expo-sqlite';
import { create } from 'zustand';
import { MAX_SYNC_BATCH_SIZE, SYNC_PUSH_ORDER, isFeatureEntitled, stripLocalOnlyFields, type SyncMutation, type SyncPullResponse, type SyncTableName } from '@moneycheck/shared';
import { DEFAULT_BANK_WALLET_ID, DEFAULT_CASH_WALLET_ID, DEFAULT_SETTINGS_ID, LOCAL_USER_ID, initDatabase, sqlite } from '../db';
import { API_BASE_URL, activateServerTrial, refreshAccessToken, useAuthStore } from './auth';
import { useEntitlementStore } from './entitlements';

const DEFAULT_AUTO_SYNC_MS = 30 * 60 * 1000; // 30 minutes (official default)
export const DEBOUNCED_PUSH_DELAY_MS = 10_000; // 10s auto-push after new/edited transaction
const envSyncMs = Number(process.env.EXPO_PUBLIC_AUTO_SYNC_MS ?? '');
export const AUTO_SYNC_INTERVAL_MS =
  Number.isFinite(envSyncMs) && envSyncMs >= 30_000 ? envSyncMs : DEFAULT_AUTO_SYNC_MS;
export const AUTO_SYNC_CHECK_MS = Math.min(15 * 60 * 1000, Math.max(15_000, Math.floor(AUTO_SYNC_INTERVAL_MS / 4)));

export const useSyncStore = create<{ lastSyncedAt: number | null; pendingCount: number; isSyncing: boolean }>(() => ({
  lastSyncedAt: null,
  pendingCount: 0,
  isSyncing: false,
}));

const CURSOR_KEY = 'moneycheck_sync_cursor_v1';
const LAST_SYNC_KEY = 'moneycheck_last_synced_at_v1';
const VALID_TABLES = new Set<string>(SYNC_PUSH_ORDER);
const SAFE_COL = /^[a-z0-9_]+$/;
const SHARED_DEFAULT_IDS = new Set<string>([DEFAULT_SETTINGS_ID, DEFAULT_CASH_WALLET_ID, DEFAULT_BANK_WALLET_ID]);
const FK_ID_COLS = ['id', 'wallet_id', 'to_wallet_id', 'linked_wallet_id'] as const;

const toRemoteId = (val: unknown, userId: string): unknown =>
  typeof val === 'string' && SHARED_DEFAULT_IDS.has(val) ? `${userId}::${val}` : val;

const toLocalId = (val: unknown, userId: string): unknown => {
  const prefix = `${userId}::`;
  if (typeof val === 'string' && val.startsWith(prefix)) {
    const base = val.slice(prefix.length);
    if (SHARED_DEFAULT_IDS.has(base)) return base;
  }
  return val;
};

export async function resetSyncCursor(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(CURSOR_KEY).catch(() => undefined),
    SecureStore.deleteItemAsync(LAST_SYNC_KEY).catch(() => undefined),
  ]);
}

export async function getLastSyncedAt(): Promise<number | null> {
  try { const v = await SecureStore.getItemAsync(LAST_SYNC_KEY); return v ? Number(v) : null; } catch { return null; }
}

export async function getPendingSyncCount(): Promise<number> {
  await initDatabase();
  const userId = useAuthStore.getState().userId;
  let total = 0;
  for (const table of SYNC_PUSH_ORDER) {
    const extra = table === 'categories' ? ' AND is_default = 0' : '';
    const row = userId
      ? await sqlite.getFirstAsync<{ n: number }>(
          `SELECT COUNT(*) AS n FROM ${table} WHERE sync_status = 'pending' AND user_id IN (?, ?, 'local_user')${extra}`,
          [userId, LOCAL_USER_ID],
        )
      : await sqlite.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE sync_status = 'pending'${extra}`);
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
  const row: Record<string, unknown> = { ...raw, sync_status: 'synced' };
  for (const col of FK_ID_COLS) if (col in row) row[col] = toLocalId(row[col], userId);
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
    const rows = await sqlite.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM ${table} WHERE sync_status = 'pending' AND user_id = ?${extra}`,
      [userId],
    );
    for (const r of rows) {
      const localId = String(r.id);
      const clean: Record<string, unknown> = { ...stripLocalOnlyFields(r), user_id: userId };
      for (const col of FK_ID_COLS) if (col in clean) clean[col] = toRemoteId(clean[col], userId);
      const remoteId = String(clean.id);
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
  const pendingCount = await getPendingSyncCount().catch(() => 0);
  useSyncStore.setState({ lastSyncedAt: syncedAt, pendingCount, isSyncing: false });
  return { pushed, pulled, syncedAt };
}

let autoSyncRunning = false;

/**
 * Checks whether at least `intervalMs` (default: 2 hours) has elapsed since the last sync,
 * and if the user is signed in with Pro cloud_sync entitlement, runs delta sync automatically.
 */
export async function syncIfDue(
  intervalMs: number = AUTO_SYNC_INTERVAL_MS,
): Promise<{ synced: boolean; pushed: number; pulled: number }> {
  if (autoSyncRunning) return { synced: false, pushed: 0, pulled: 0 };
  const { isGuest, accessToken } = useAuthStore.getState();
  const entitled = isFeatureEntitled('cloud_sync', useEntitlementStore.getState().state);
  if (isGuest || !accessToken || !entitled) return { synced: false, pushed: 0, pulled: 0 };
  const lastSyncedAt = await getLastSyncedAt();
  if (lastSyncedAt !== null && Date.now() - lastSyncedAt + 2_000 < intervalMs) {
    return { synced: false, pushed: 0, pulled: 0 };
  }
  autoSyncRunning = true;
  useSyncStore.setState({ isSyncing: true });
  try {
    const res = await runDeltaSync();
    return { synced: true, pushed: res.pushed, pulled: res.pulled };
  } finally {
    autoSyncRunning = false;
    useSyncStore.setState({ isSyncing: false });
  }
}

let debouncedPushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Schedules a debounced cloud push 10 seconds after a local transaction write
 * so new transactions back up promptly without spamming requests on rapid entries.
 */
export function scheduleDebouncedSync(
  onSynced?: (res: { pushed: number; pulled: number }) => void,
  delayMs: number = DEBOUNCED_PUSH_DELAY_MS,
): void {
  const { isGuest, accessToken } = useAuthStore.getState();
  const entitled = isFeatureEntitled('cloud_sync', useEntitlementStore.getState().state);
  if (isGuest || !accessToken || !entitled) return;
  if (debouncedPushTimer) clearTimeout(debouncedPushTimer);
  debouncedPushTimer = setTimeout(() => {
    debouncedPushTimer = null;
    if (autoSyncRunning) return;
    autoSyncRunning = true;
    useSyncStore.setState({ isSyncing: true });
    void runDeltaSync()
      .then((res) => onSynced?.(res))
      .catch(() => undefined)
      .finally(() => {
        autoSyncRunning = false;
        useSyncStore.setState({ isSyncing: false });
      });
  }, delayMs);
}