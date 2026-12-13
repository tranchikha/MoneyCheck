import type { BankParserRule, ParsedReceiptDraft } from '@moneycheck/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { signAccessToken } from '../jwt';
import { resetRateLimits } from '../middleware';
import type { Env } from '../types';
import { createMockD1, type MockD1Handle } from './mockD1';
import { createMockR2 } from './mockR2';

const SECRET = 'test-jwt-secret-32-chars-minimum!!';

describe('Smart config and OCR endpoints', () => {
  let d1: MockD1Handle;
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
    env = { DB: d1.db, RECEIPTS: createMockR2().bucket, JWT_SECRET: SECRET, JWT_ISSUER: 'moneycheck-api' };
  });

  it('serves public cached bank parser rules on GET /config/bank-parsers.json', async () => {
    const res = await app.request('/config/bank-parsers.json', {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    const body = (await res.json()) as { version: number; rules: BankParserRule[] };
    expect(body.version).toBe(1);
    expect(body.rules.map((r) => r.bankName)).toEqual(['VCB', 'TCB', 'MBBank', 'ACB', 'MoMo', 'ZaloPay']);
  });

  it('enforces JWT auth and Pro entitlement on POST /ocr/parse', async () => {
    const payload = JSON.stringify({ rawText: 'HIGHLANDS COFFEE\nTỔNG CỘNG: 95.000đ\n15/03/2026' });
    expect((await app.request('/ocr/parse', { method: 'POST', body: payload }, env)).status).toBe(401);

    const tok = await signAccessToken('user-ocr', SECRET);
    const forbidden = await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body: payload }, env);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toMatchObject({ error: 'PRO_REQUIRED', feature: 'ai_ocr' });

    grantPro('user-ocr');
    const ok = await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body: payload }, env);
    expect(ok.status).toBe(200);
    const draft = (await ok.json()) as ParsedReceiptDraft;
    expect(draft).toMatchObject({
      merchant: 'HIGHLANDS COFFEE', amountMinor: 95000, currency: 'VND',
      occurredDate: '2026-03-15', suggestedCategoryId: 'cat_exp_food', confidence: 'high',
    });
  });

  it('returns 400 on invalid JSON or empty rawText for POST /ocr/parse', async () => {
    grantPro('user-bad');
    const tok = await signAccessToken('user-bad', SECRET);
    expect((await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body: '{bad' }, env)).status).toBe(400);
    expect((await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body: JSON.stringify({ rawText: '   ' }) }, env)).status).toBe(400);
  });

  it('handles imageBase64 via Workers AI binding and returns 503 when AI is unbound', async () => {
    grantPro('user-vision');
    const tok = await signAccessToken('user-vision', SECRET);
    const body = JSON.stringify({ imageBase64: 'data:image/jpeg;base64,aGVsbG8=' });

    const unbound = await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body }, env);
    expect(unbound.status).toBe(503);
    expect(await unbound.json()).toEqual({ error: 'AI_BINDING_UNAVAILABLE' });

    const calls: Array<{ model: string; input: Record<string, unknown> }> = [];
    const envWithAi: Env = {
      ...env,
      AI: {
        run: async (model, input) => {
          calls.push({ model, input });
          return { description: 'PHUC LONG\n15/03/2026\nTỔNG CỘNG: 85.000đ' };
        },
      },
    };
    const ok = await app.request('/ocr/parse', { method: 'POST', headers: auth(tok), body }, envWithAi);
    expect(ok.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.model).toBe('@cf/meta/llama-3.2-11b-vision-instruct');
    expect(await ok.json()).toMatchObject({
      merchant: 'PHUC LONG',
      amountMinor: 85000,
      currency: 'VND',
      occurredDate: '2026-03-15',
    });

    const scanOk = await app.request('/scan/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }, envWithAi);
    expect(scanOk.status).toBe(200);
    expect(await scanOk.json()).toMatchObject({ merchant: 'PHUC LONG', amountMinor: 85000 });

    const envWithObjAi: Env = {
      ...env,
      AI: { run: async () => ({ response: { total: 410667, currency: 'VND', date: '12/12/2026', merchant: 'KARAOKE THAI ANH', category: 'entertainment' } }) },
    };
    const objRes = await app.request('/scan/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }, envWithObjAi);
    expect(objRes.status).toBe(200);
    expect(await objRes.json()).toMatchObject({ merchant: 'KARAOKE THAI ANH', amountMinor: 410667, occurredDate: '2026-12-12', suggestedCategoryId: 'cat_exp_entertainment' });
  });
});
