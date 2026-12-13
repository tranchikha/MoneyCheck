import { SYNC_PUSH_ORDER } from '@moneycheck/shared';
import { Hono } from 'hono';
import { z } from 'zod';
import { sha256Hex, signAccessToken } from '../jwt';
import { requireAuth } from '../middleware';
import { verifyOidcIdToken, type VerifyOidcOptions, type VerifiedOidcUser } from '../oidc';
import { generateSaltHex, hashPassword, verifyPassword } from '../password';
import { registerPasswordResetRoutes } from './passwordReset';
import type { AppBindings, Env } from '../types';

export type OidcVerifier = (opts: VerifyOidcOptions) => Promise<VerifiedOidcUser>;
const OidcBody = z.object({ provider: z.enum(['google', 'apple']), idToken: z.string().min(1) });
const CredentialsBody = z.object({ email: z.string().trim().email().max(160), password: z.string().min(6).max(128) });
const RefreshBody = z.object({ refreshToken: z.string().min(1) });
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const INSERT_SESSION =
  'INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, revoked_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)';

async function issueSession(env: Env, userId: string, revokeId?: string) {
  const now = Date.now();
  const refreshToken = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  const insert = env.DB.prepare(INSERT_SESSION).bind(
    crypto.randomUUID(), userId, await sha256Hex(refreshToken), now + REFRESH_TTL_MS, now,
  );
  const revoke = revokeId ? [env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').bind(now, revokeId)] : [];
  await env.DB.batch([...revoke, insert]);
  return { accessToken: await signAccessToken(userId, env.JWT_SECRET, 900, env.JWT_ISSUER), refreshToken, userId, expiresIn: 900 };
}

export function createAuthRoutes(oidcVerifier: OidcVerifier = verifyOidcIdToken): Hono<AppBindings> {
  const app = new Hono<AppBindings>();
  app.post('/oidc', async (c) => {
    const parsed = OidcBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    const expectedAudience = parsed.data.provider === 'google' ? c.env.GOOGLE_CLIENT_ID : c.env.APPLE_BUNDLE_ID;
    if (!expectedAudience) return c.json({ error: 'OIDC_NOT_CONFIGURED' }, 500);
    try {
      const user = await oidcVerifier({ ...parsed.data, expectedAudience });
      return c.json(await issueSession(c.env, `${parsed.data.provider}:${user.sub}`));
    } catch {
      return c.json({ error: 'INVALID_OIDC_TOKEN' }, 401);
    }
  });
  app.post('/register', async (c) => {
    const parsed = CredentialsBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    const email = parsed.data.email.toLowerCase();
    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
    if (existing) return c.json({ error: 'EMAIL_EXISTS' }, 409);
    const userId = `email:${crypto.randomUUID()}`;
    const salt = generateSaltHex();
    const hash = await hashPassword(parsed.data.password, salt);
    await c.env.DB.prepare('INSERT INTO users (id, email, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(userId, email, hash, salt, Date.now()).run();
    return c.json({ ...(await issueSession(c.env, userId)), email }, 201);
  });
  app.post('/login', async (c) => {
    const parsed = CredentialsBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    const email = parsed.data.email.toLowerCase();
    const user = await c.env.DB.prepare('SELECT id, password_hash, salt FROM users WHERE email = ?')
      .bind(email).first<{ id: string; password_hash: string; salt: string }>();
    if (!user || !(await verifyPassword(parsed.data.password, user.salt, user.password_hash))) {
      return c.json({ error: 'INVALID_CREDENTIALS' }, 401);
    }
    return c.json({ ...(await issueSession(c.env, user.id)), email });
  });
  registerPasswordResetRoutes(app);
  app.post('/refresh', async (c) => {
    const parsed = RefreshBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    const hash = await sha256Hex(parsed.data.refreshToken);
    const s = await c.env.DB.prepare('SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ?')
      .bind(hash).first<{ id: string; user_id: string; expires_at: number; revoked_at: number | null }>();
    if (!s || s.revoked_at !== null || s.expires_at <= Date.now()) return c.json({ error: 'INVALID_REFRESH_TOKEN' }, 401);
    return c.json(await issueSession(c.env, s.user_id, s.id));
  });
  app.post('/logout', async (c) => {
    const parsed = RefreshBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE refresh_token_hash = ?')
      .bind(Date.now(), await sha256Hex(parsed.data.refreshToken)).run();
    return c.json({ ok: true });
  });
  app.delete('/account', requireAuth, async (c) => {
    const userId = c.get('userId');
    await c.env.DB.batch([
      ...SYNC_PUSH_ORDER.map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId)),
      c.env.DB.prepare('DELETE FROM entitlements WHERE user_id = ?').bind(userId),
      c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      c.env.DB.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(userId),
      c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
    ]);
    for (let cursor: string | undefined = ''; c.env.RECEIPTS && cursor !== undefined; ) {
      const page = await c.env.RECEIPTS.list({ prefix: `users/${userId}/`, cursor: cursor || undefined });
      if (page.objects.length > 0) await c.env.RECEIPTS.delete(page.objects.map((o) => o.key));
      cursor = page.truncated ? page.cursor : undefined;
    }
    return c.json({ deleted: true });
  });
  return app;
}
