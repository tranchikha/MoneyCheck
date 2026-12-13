import type { Hono } from 'hono';
import { z } from 'zod';
import { sha256Hex } from '../jwt';
import { generateSaltHex, hashPassword } from '../password';
import type { AppBindings, Env } from '../types';

const RESET_TTL_MS = 15 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;
const ForgotBody = z.object({ email: z.string().trim().email().max(160) });
const ResetBody = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().regex(/^\d{6}$/),
  newPassword: z.string().min(6).max(128),
});

function generateSixDigitCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100_000 + ((arr[0] ?? 0) % 900_000));
}

async function sendResetEmail(env: Env, email: string, code: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = env.RESEND_FROM_EMAIL ?? 'MoneyCheck <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.RESEND_API_KEY}` },
    body: JSON.stringify({
      from, to: [email], subject: 'MoneyCheck Password Reset Code',
      text: `Your MoneyCheck password reset code is: ${code}\n\nThis code expires in 15 minutes. If you did not request a reset, you can ignore this email.`,
    }),
  });
  return res.ok;
}

export function registerPasswordResetRoutes(app: Hono<AppBindings>): void {
  app.post('/forgot-password', async (c) => {
    const parsed = ForgotBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    if (!c.env.RESEND_API_KEY) return c.json({ error: 'EMAIL_NOT_CONFIGURED' }, 503);
    const email = parsed.data.email.toLowerCase();
    const user = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
    if (!user) return c.json({ ok: true, delivery: 'email' });
    const now = Date.now();
    const code = generateSixDigitCode();
    await c.env.DB.prepare(
      'INSERT INTO password_resets (id, user_id, email, code_hash, expires_at, attempts, used_at, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)',
    ).bind(crypto.randomUUID(), user.id, email, await sha256Hex(code), now + RESET_TTL_MS, 0, now).run();
    const emailed = await sendResetEmail(c.env, email, code).catch(() => false);
    if (!emailed) return c.json({ error: 'EMAIL_SEND_FAILED' }, 502);
    return c.json({ ok: true, delivery: 'email' });
  });

  app.post('/reset-password', async (c) => {
    const parsed = ResetBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400);
    const email = parsed.data.email.toLowerCase();
    const rows = await c.env.DB.prepare(
      'SELECT id, user_id, code_hash, expires_at, attempts, used_at, created_at FROM password_resets WHERE email = ?',
    ).bind(email).all<{ id: string; user_id: string; code_hash: string; expires_at: number; attempts: number; used_at: number | null; created_at: number }>();
    const latest = [...(rows.results ?? [])].sort((a, b) => b.created_at - a.created_at)[0];
    const now = Date.now();
    if (!latest || latest.used_at !== null || latest.expires_at <= now || latest.attempts >= MAX_RESET_ATTEMPTS) {
      return c.json({ error: 'INVALID_OR_EXPIRED_CODE' }, 400);
    }
    if ((await sha256Hex(parsed.data.code)) !== latest.code_hash) {
      await c.env.DB.prepare('UPDATE password_resets SET attempts = ? WHERE id = ?').bind(latest.attempts + 1, latest.id).run();
      return c.json({ error: 'INVALID_OR_EXPIRED_CODE' }, 400);
    }
    const salt = generateSaltHex();
    const hash = await hashPassword(parsed.data.newPassword, salt);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(hash, latest.user_id),
      c.env.DB.prepare('UPDATE users SET salt = ? WHERE id = ?').bind(salt, latest.user_id),
      c.env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').bind(now, latest.id),
      c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ?').bind(now, latest.user_id),
    ]);
    return c.json({ ok: true });
  });
}
