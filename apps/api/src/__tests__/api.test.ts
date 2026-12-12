import type { SyncPullResponse } from '@moneycheck/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { signAccessToken } from '../jwt';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2, type MockR2Handle } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('MoneyCheck Worker API', () => {
  let d1: MockD1Handle;
  let r2: MockR2Handle;
  let env: Env;
  const app = createApp();
  const auth = (t: string) => ({ Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' });
  const grantPro = (userId: string) =>
    d1.seed('entitlements', {
      user_id: userId, tier: 'pro', plan_type: 'yearly', status: 'active',
      expires_at: Date.now() + 86_400_000, last_verified_at: Date.now(), updated_at: Date.now(),
    });

  beforeEach(() => {
    resetRateLimits();
    d1 = createMockD1();
    r2 = createMockR2();
    env = { DB: d1.db, RECEIPTS: r2.bucket, JWT_SECRET: SECRET, JWT_ISSUER: 'moneycheck-api' };
  });

  it('enforces JWT auth and Pro tier gating on /sync/*', async () => {
    expect((await app.request('/sync/pull', {}, env)).status).toBe(401);
    const tok = await signAccessToken('user-free', SECRET);
    expect((await app.request('/sync/pull', { headers: auth(tok) }, env)).status).toBe(403);
    grantPro('user-free');
    expect((await app.request('/sync/pull', { headers: auth(tok) }, env)).status).toBe(200);
  });

  it('rejects IDOR cross-user push and paginates composite-cursor ties', async () => {
    grantPro('user-a');
    grantPro('user-b');
    const tokA = await signAccessToken('user-a', SECRET);
    const tokB = await signAccessToken('user-b', SECRET);
    const body = JSON.stringify({
      mutations: [
        { table: 'wallets', id: 'w-2', updatedAt: 100, row: { name: 'Bank', type: 'bank', icon: 'b', color: '#000', sync_status: 'pending' } },
        { table: 'wallets', id: 'w-1', updatedAt: 100, row: { name: 'Cash', type: 'cash', icon: 'c', color: '#111' } },
      ],
    });
    expect((await app.request('/sync/push', { method: 'POST', headers: auth(tokA), body }, env)).status).toBe(200);
    const idorBody = JSON.stringify({ mutations: [{ table: 'wallets', id: 'w-1', updatedAt: 999, row: { name: 'Hijacked' } }] });
    expect((await app.request('/sync/push', { method: 'POST', headers: auth(tokB), body: idorBody }, env)).status).toBe(403);
    expect(d1.tables.get('wallets')?.get('w-1')?.name).toBe('Cash');

    const p1 = (await (await app.request('/sync/pull?limit=1', { headers: auth(tokA) }, env)).json()) as SyncPullResponse;
    expect(p1.changes.map((c) => c.id)).toEqual(['w-1']);
    expect(p1.hasMore).toBe(true);
    const p2 = (await (await app.request(`/sync/pull?limit=1&cursor=${encodeURIComponent(p1.nextCursor ?? '')}`, { headers: auth(tokA) }, env)).json()) as SyncPullResponse;
    expect(p2.changes.map((c) => c.id)).toEqual(['w-2']);
    expect(p2.hasMore).toBe(false);
  });

  it('purges all D1 rows and R2 objects on DELETE /auth/account', async () => {
    grantPro('user-del');
    d1.seed('wallets', { id: 'w-del', user_id: 'user-del', name: 'Cash', server_updated_at: 10 });
    d1.seed('sessions', { id: 's-1', user_id: 'user-del', refresh_token_hash: 'h', expires_at: 9e12, revoked_at: null, created_at: 1 });
    r2.store.set('users/user-del/receipts/r1', { data: new ArrayBuffer(4), contentType: 'image/webp' });
    const tok = await signAccessToken('user-del', SECRET);
    expect((await app.request('/auth/account', { method: 'DELETE', headers: auth(tok) }, env)).status).toBe(200);
    expect(d1.tables.get('wallets')?.size ?? 0).toBe(0);
    expect(d1.tables.get('sessions')?.size ?? 0).toBe(0);
    expect(d1.tables.get('entitlements')?.size ?? 0).toBe(0);
    expect(r2.store.size).toBe(0);
  });
});
