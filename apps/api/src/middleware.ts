import {
  isFeatureEntitled,
  type ProFeatureKey,
} from '@moneycheck/shared';
import type { MiddlewareHandler } from 'hono';
import { resolveEffectiveEntitlement } from './entitlementResolver';
import { verifyAccessToken } from './jwt';
import type { AppBindings } from './types';

export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  const match = /^Bearer\s+(.+)$/i.exec((c.req.header('authorization') ?? '').trim());
  const token = match?.[1];
  if (!token) return c.json({ error: 'UNAUTHORIZED' }, 401);
  const payload = await verifyAccessToken(token, c.env.JWT_SECRET);
  if (!payload) return c.json({ error: 'UNAUTHORIZED' }, 401);
  c.set('userId', payload.sub);
  await next();
};

export function requireProEntitlement(
  feature: ProFeatureKey = 'cloud_sync',
): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const state = await resolveEffectiveEntitlement(c.env, c.get('userId'));
    if (!isFeatureEntitled(feature, state)) return c.json({ error: 'PRO_REQUIRED', feature }, 403);
    await next();
  };
}

const buckets = new Map<string, { count: number; resetAt: number }>();
export const resetRateLimits = (): void => buckets.clear();

export function rateLimit(opts: { maxRequests: number; windowMs: number }): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const key = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'anonymous';
    const now = Date.now();
    const cur = buckets.get(key);
    if (!cur || now >= cur.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      return next();
    }
    if (cur.count >= opts.maxRequests) {
      c.header('Retry-After', String(Math.ceil((cur.resetAt - now) / 1000)));
      return c.json({ error: 'RATE_LIMITED' }, 429);
    }
    cur.count += 1;
    return next();
  };
}
