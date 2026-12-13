import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2 } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('Password reset via 6-digit OTP', () => {
  let d1: MockD1Handle;
  let env: Env;
  const app = createApp();
  const json = { 'Content-Type': 'application/json' };

  beforeEach(() => {
    resetRateLimits();
    d1 = createMockD1();
    env = { DB: d1.db, RECEIPTS: createMockR2().bucket, JWT_SECRET: SECRET, JWT_ISSUER: 'moneycheck-api' };
  });

  it('prevents email enumeration and resets password with valid 6-digit code', async () => {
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
    const { previewCode } = (await forgot.json()) as { ok: boolean; previewCode: string };
    expect(previewCode).toMatch(/^\d{6}$/);

    const badCode = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: '000000', newPassword: 'newPassword2' }),
    }, env);
    expect(badCode.status).toBe(400);

    const reset = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: previewCode, newPassword: 'newPassword2' }),
    }, env);
    expect(reset.status).toBe(200);

    const reuse = await app.request('/auth/reset-password', {
      method: 'POST', headers: json, body: JSON.stringify({ email: 'reset@example.com', code: previewCode, newPassword: 'newPassword3' }),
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
