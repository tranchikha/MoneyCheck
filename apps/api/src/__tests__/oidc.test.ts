import { describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { base64UrlEncode, signAccessToken } from '../jwt';
import { resetRateLimits } from '../middleware';
import { verifyOidcIdToken, type OidcJwk } from '../oidc';
import { MAX_RECEIPT_BYTES } from '../routes/media';
import type { Env } from '../types';
import { createMockD1 } from './mockD1';
import { createMockR2 } from './mockR2';

describe('OIDC RS256 verification and Media endpoints', () => {
  it('verifies a WebCrypto RS256 OIDC token offline with injectable JWKS', async () => {
    const keyPair = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const pubJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as OidcJwk;
    pubJwk.kid = 'kid-test-1';

    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', kid: 'kid-test-1' }));
    const payload = base64UrlEncode(
      JSON.stringify({ iss: 'https://accounts.google.com', aud: 'google-client-id', sub: '12345', exp: 2_000_000_000, email: 'a@b.com' }),
    );
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(`${header}.${payload}`));
    const token = `${header}.${payload}.${base64UrlEncode(new Uint8Array(sig))}`;

    const verified = await verifyOidcIdToken({
      provider: 'google',
      idToken: token,
      expectedAudience: 'google-client-id',
      nowSec: 1_700_000_000,
      jwksFetcher: async () => ({ keys: [pubJwk] }),
    });
    expect(verified).toEqual({ provider: 'google', sub: '12345', email: 'a@b.com' });
  });

  it('enforces MIME, 2MB limit, tenant prefix, and 503 when R2 is unbound', async () => {
    resetRateLimits();
    const d1 = createMockD1();
    const r2 = createMockR2();
    d1.seed('entitlements', {
      user_id: 'u1', tier: 'pro', plan_type: 'lifetime', status: 'active',
      expires_at: null, last_verified_at: Date.now(), updated_at: Date.now(),
    });
    const secret = 'test-secret';
    const tok = await signAccessToken('u1', secret);
    const app = createApp();
    const unboundEnv: Env = { DB: d1.db, JWT_SECRET: secret };
    expect((await app.request('/media/receipts/r1', { method: 'GET', headers: { Authorization: `Bearer ${tok}` } }, unboundEnv)).status).toBe(503);

    const env: Env = { DB: d1.db, RECEIPTS: r2.bucket, JWT_SECRET: secret };
    const badMime = await app.request('/media/receipts/r1', {
      method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'image/png' }, body: new Uint8Array([1, 2]),
    }, env);
    expect(badMime.status).toBe(415);

    const tooBig = await app.request('/media/receipts/r1', {
      method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'image/webp' }, body: new Uint8Array(MAX_RECEIPT_BYTES + 1),
    }, env);
    expect(tooBig.status).toBe(413);

    const okPut = await app.request('/media/receipts/r1', {
      method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'image/webp' }, body: new Uint8Array([9, 8, 7]),
    }, env);
    expect(okPut.status).toBe(201);
    expect(r2.store.has('users/u1/receipts/r1')).toBe(true);
    const okGet = await app.request('/media/receipts/r1', { headers: { Authorization: `Bearer ${tok}` } }, env);
    expect(okGet.status).toBe(200);
  });
});
