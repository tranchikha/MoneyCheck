import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../index';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2 } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('Password reset via 6-digit email OTP', () => {
  let d1: MockD1Handle;
  let env: Env;
  let sentCode = '';
  const app = createApp();
  const json = { 'Content-Type': 'application/json' };

  beforeEach(() => {
    resetRateLimits();
    sentCode = '';
    d1 = createMockD1();
    env = {
      DB: d1.db, RECEIPTS: createMockR2().bucket, JWT_SECRET: SECRET,
      JWT_ISSUER: 'moneycheck-api', RESEND_API_KEY: 're_test_key',
    };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as { text?: string };
      sentCode = /\b(\d{6})\b/.exec(payload.text ?? '')?.[1] ?? '';
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    }));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('never leaks OTP in HTTP response, emails code via Resend, and resets password', async () => {
    const noKey = await app.request('/auth/forgot-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'nobody@example.com' }),
    }, { ...env, RESEND_API_KEY: undefined });
    expect(noKey.status).toBe(503);

    const unknown = await app.request('/auth/forgot-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'nobody@example.com' }),
    }, env);
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toEqual({ ok: true, delivery: 'email' });

    await app.request('/auth/register', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', password: 'oldPassword1' }),
    }, env);

    const forgot = await app.request('/auth/forgot-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com' }),
    }, env);
    expect(forgot.status).toBe(200);
    expect(await forgot.json()).toEqual({ ok: true, delivery: 'email' });
    expect(sentCode).toMatch(/^\d{6}$/);

    const badCode = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: '000000', newPassword: 'newPassword2' }),
    }, env);
    expect(badCode.status).toBe(400);

    const reset = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: sentCode, newPassword: 'newPassword2' }),
    }, env);
    expect(reset.status).toBe(200);

    const reuse = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: sentCode, newPassword: 'newPassword3' }),
    }, env);
    expect(reuse.status).toBe(400);

    const oldLogin = await app.request('/auth/login', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', password: 'oldPassword1' }),
    }, env);
    expect(oldLogin.status).toBe(401);

    const newLogin = await app.request('/auth/login', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', password: 'newPassword2' }),
    }, env);
    expect(newLogin.status).toBe(200);
  });
});
