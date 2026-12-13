import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2 } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('VIP Lifetime Pro & Timed Event Promo config', () => {
  let d1: MockD1Handle;
  let baseEnv: Env;
  const app = createApp();
  const json = { 'Content-Type': 'application/json' };

  beforeEach(() => {
    resetRateLimits();
    d1 = createMockD1();
    baseEnv = { DB: d1.db, RECEIPTS: createMockR2().bucket, JWT_SECRET: SECRET, JWT_ISSUER: 'moneycheck-api' };
  });

  async function registerAndToken(email: string, env: Env) {
    const res = await app.request('/auth/register', {
      method: 'POST', headers: json, body: JSON.stringify({ email, password: 'Password123' }),
    }, env);
    return (await res.json()) as { userId: string; accessToken: string };
  }

  it('grants Lifetime Pro to VIP_PRO_EMAILS and timed Pro during PROMO_PRO_UNTIL', async () => {
    const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const promoEnv: Env = {
      ...baseEnv,
      VIP_PRO_EMAILS: 'vip@example.com, friend@example.com',
      PROMO_PRO_ENABLED: 'true',
      PROMO_PRO_UNTIL: future,
      PROMO_PRO_LABEL: '7-Day Launch Event',
    };

    const pub = await app.request('/config/promo', {}, promoEnv);
    expect(pub.status).toBe(200);
    expect(await pub.json()).toMatchObject({ active: true, label: '7-Day Launch Event' });

    const vip = await registerAndToken('vip@example.com', promoEnv);
    const vipEnt = await app.request('/billing/entitlement', { headers: { Authorization: `Bearer ${vip.accessToken}` } }, promoEnv);
    expect(await vipEnt.json()).toMatchObject({ tier: 'pro', planType: 'lifetime', expiresAt: null, source: 'vip_grant' });

    const reg = await registerAndToken('normal@example.com', promoEnv);
    const regEnt = await app.request('/billing/entitlement', { headers: { Authorization: `Bearer ${reg.accessToken}` } }, promoEnv);
    expect(await regEnt.json()).toMatchObject({ tier: 'pro', source: 'promo_event', promoLabel: '7-Day Launch Event' });
    expect((await app.request('/sync/pull', { headers: { Authorization: `Bearer ${reg.accessToken}` } }, promoEnv)).status).toBe(200);

    const expiredEnv: Env = { ...promoEnv, PROMO_PRO_UNTIL: '2020-01-01T00:00:00Z' };
    expect(await (await app.request('/config/promo', {}, expiredEnv)).json()).toMatchObject({ active: false });
    expect((await app.request('/sync/pull', { headers: { Authorization: `Bearer ${reg.accessToken}` } }, expiredEnv)).status).toBe(403);
    expect((await app.request('/sync/pull', { headers: { Authorization: `Bearer ${vip.accessToken}` } }, expiredEnv)).status).toBe(200);

    // Paid Play Store buyer always stays entitled with source='store' even when promo is active
    d1.seed('entitlements', {
      user_id: reg.userId, tier: 'pro', plan_type: 'monthly', store: 'play_store',
      status: 'active', expires_at: Date.now() + 30 * 86_400_000, last_verified_at: Date.now(), updated_at: Date.now(),
    });
    const paidEnt = await app.request('/billing/entitlement', { headers: { Authorization: `Bearer ${reg.accessToken}` } }, promoEnv);
    expect(await paidEnt.json()).toMatchObject({ tier: 'pro', planType: 'monthly', source: 'store' });
  });
});
