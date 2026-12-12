import type { EntitlementState } from '@moneycheck/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { signAccessToken } from '../jwt';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';

const JWT_SECRET = 'test-jwt-secret-32-chars-minimum!!';
const WEBHOOK_SECRET = 'rc-webhook-secret-token-2026';

describe('Billing routes (/billing/webhook & /billing/entitlement)', () => {
  let d1: MockD1Handle;
  let env: Env;
  const app = createApp();

  beforeEach(() => {
    resetRateLimits();
    d1 = createMockD1();
    env = { DB: d1.db, JWT_SECRET, REVENUECAT_WEBHOOK_SECRET: WEBHOOK_SECRET };
  });

  const postWebhook = (body: unknown, secret = WEBHOOK_SECRET) =>
    app.request('/billing/webhook', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, env);

  it('rejects invalid webhook authorization and malformed payloads', async () => {
    expect((await postWebhook({}, 'wrong-secret')).status).toBe(401);
    expect((await app.request('/billing/webhook', { method: 'POST', body: '{}' }, env)).status).toBe(401);
    expect((await postWebhook({ event: { type: 'UNKNOWN' } })).status).toBe(400);
    expect((await app.request('/billing/entitlement', {}, env)).status).toBe(401);
  });

  it('upserts Pro entitlement via webhook and serves it via GET /billing/entitlement', async () => {
    const tok = await signAccessToken('u-pro', JWT_SECRET);
    const freeRes = await app.request('/billing/entitlement', { headers: { Authorization: `Bearer ${tok}` } }, env);
    expect(((await freeRes.json()) as EntitlementState).tier).toBe('free');

    const now = Date.now();
    const res = await postWebhook({
      api_version: '1.0',
      event: {
        type: 'INITIAL_PURCHASE', app_user_id: 'u-pro', product_id: 'mc_pro_yearly',
        store: 'APP_STORE', expiration_at_ms: now + 86_400_000, event_timestamp_ms: now,
      },
    });
    expect(res.status).toBe(200);
    const entRes = await app.request('/billing/entitlement', { headers: { Authorization: `Bearer ${tok}` } }, env);
    expect((await entRes.json()) as EntitlementState).toMatchObject({ tier: 'pro', planType: 'yearly', status: 'active' });
    expect((await app.request('/sync/pull', { headers: { Authorization: `Bearer ${tok}` } }, env)).status).toBe(200);
  });

  it('handles BILLING_ISSUE and EXPIRATION without touching ledger tables', async () => {
    d1.seed('wallets', { id: 'w-1', user_id: 'u-exp', name: 'Cash', updated_at: 1, server_updated_at: 1 });
    const now = Date.now();
    await postWebhook({ event: { type: 'BILLING_ISSUE', app_user_id: 'u-exp', product_id: 'mc_monthly', expiration_at_ms: now + 10_000, event_timestamp_ms: now } });
    expect(d1.tables.get('entitlements')?.get('u-exp')?.status).toBe('grace_period');
    await postWebhook({ event: { type: 'EXPIRATION', app_user_id: 'u-exp', product_id: 'mc_monthly', expiration_at_ms: now - 1000, event_timestamp_ms: now + 100 } });
    expect(d1.tables.get('entitlements')?.get('u-exp')?.tier).toBe('free');
    expect(d1.tables.get('wallets')?.get('w-1')?.name).toBe('Cash');
  });
});
