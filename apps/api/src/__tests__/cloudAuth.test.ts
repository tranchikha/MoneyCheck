import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2 } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('Email/password cloud auth & 3-day trial sync', () => {
  let d1: MockD1Handle;
  let env: Env;
  const app = createApp();
  const json = { 'Content-Type': 'application/json' };

  beforeEach(() => {
    resetRateLimits();
    d1 = createMockD1();
    env = { DB: d1.db, RECEIPTS: createMockR2().bucket, JWT_SECRET: SECRET, JWT_ISSUER: 'moneycheck-api' };
  });

  it('registers, logs in, starts 3-day trial, and unlocks cloud sync', async () => {
    const reg = await app.request('/auth/register', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'User@Example.com', password: 'secret123' }),
    }, env);
    expect(reg.status).toBe(201);
    const regData = (await reg.json()) as { userId: string; accessToken: string; email: string };
    expect(regData.email).toBe('user@example.com');

    const dup = await app.request('/auth/register', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'user@example.com', password: 'secret123' }),
    }, env);
    expect(dup.status).toBe(409);

    const bad = await app.request('/auth/login', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'user@example.com', password: 'wrong123' }),
    }, env);
    expect(bad.status).toBe(401);

    const login = await app.request('/auth/login', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'user@example.com', password: 'secret123' }),
    }, env);
    expect(login.status).toBe(200);
    const { accessToken, userId } = (await login.json()) as { accessToken: string; userId: string };
    const authHdr = { ...json, Authorization: `Bearer ${accessToken}` };

    const trial = await app.request('/billing/start-trial', { method: 'POST', headers: authHdr }, env);
    expect(trial.status).toBe(201);
    expect(await trial.json()).toMatchObject({ tier: 'pro', status: 'trialing' });

    const push = await app.request('/sync/push', {
      method: 'POST',
      headers: authHdr,
      body: JSON.stringify({
        mutations: [{
          table: 'wallets', id: 'w1', updatedAt: Date.now(),
          row: {
            id: 'w1', user_id: userId, created_at: Date.now(), updated_at: Date.now(),
            name: 'Cash', type: 'cash', currency: 'VND', initial_balance_minor: 100000,
            icon: 'wallet', color: '#0F766E', include_in_total: 1, is_archived: 0,
          },
        }],
      }),
    }, env);
    expect(push.status).toBe(200);
    expect(await push.json()).toMatchObject({ applied: 1 });

    const pull = await app.request('/sync/pull', { method: 'GET', headers: authHdr }, env);
    expect(pull.status).toBe(200);
    const pulled = (await pull.json()) as { changes: Array<{ id: string }> };
    expect(pulled.changes.map((c) => c.id)).toEqual(['w1']);
  });
});
