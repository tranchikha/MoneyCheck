import {
  FREE_ENTITLEMENT_STATE,
  mapRevenueCatEventToEntitlement,
  PRO_TRIAL_DURATION_MS,
  RevenueCatWebhookEventSchema,
  type EntitlementPlanType,
  type EntitlementState,
  type EntitlementStatus,
  type EntitlementTier,
} from '@moneycheck/shared';
import { Hono } from 'hono';
import { requireAuth } from '../middleware';
import type { AppBindings } from '../types';

interface EntitlementRow {
  tier: EntitlementTier;
  plan_type: EntitlementPlanType;
  status: EntitlementStatus;
  expires_at: number | null;
  last_verified_at: number | null;
}

const encoder = new TextEncoder();

function constantTimeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

const UPSERT_ENTITLEMENT_SQL =
  'INSERT INTO entitlements (user_id, tier, plan_type, store, expires_at, original_transaction_id, status, last_verified_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, plan_type = excluded.plan_type, store = excluded.store, expires_at = excluded.expires_at, original_transaction_id = excluded.original_transaction_id, status = excluded.status, last_verified_at = excluded.last_verified_at, updated_at = excluded.updated_at WHERE excluded.updated_at >= entitlements.updated_at';

export const billingRoutes = new Hono<AppBindings>();

billingRoutes.post('/webhook', async (c) => {
  const secret = c.env.REVENUECAT_WEBHOOK_SECRET;
  const match = /^Bearer\s+(.+)$/i.exec((c.req.header('authorization') ?? '').trim());
  if (!secret || !match?.[1] || !constantTimeEqual(match[1], secret)) {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }
  const raw = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const candidate = raw && typeof raw === 'object' && 'event' in raw ? raw.event : raw;
  const parsed = RevenueCatWebhookEventSchema.safeParse(candidate);
  if (!parsed.success) return c.json({ error: 'INVALID_PAYLOAD' }, 400);

  const ent = mapRevenueCatEventToEntitlement(parsed.data);
  await c.env.DB.prepare(UPSERT_ENTITLEMENT_SQL)
    .bind(ent.userId, ent.tier, ent.planType, ent.store, ent.expiresAt, ent.originalTransactionId, ent.status, ent.lastVerifiedAt, ent.updatedAt)
    .run();

  const state: EntitlementState = {
    tier: ent.tier, planType: ent.planType, status: ent.status, expiresAt: ent.expiresAt, lastVerifiedAt: ent.lastVerifiedAt,
  };
  return c.json({ ok: true, entitlement: state });
});

billingRoutes.get('/entitlement', requireAuth, async (c) => {
  const row = await c.env.DB.prepare(
    'SELECT tier, plan_type, status, expires_at, last_verified_at FROM entitlements WHERE user_id = ?',
  )
    .bind(c.get('userId'))
    .first<EntitlementRow>();
  const state: EntitlementState = row
    ? { tier: row.tier, planType: row.plan_type, status: row.status, expiresAt: row.expires_at, lastVerifiedAt: row.last_verified_at }
    : FREE_ENTITLEMENT_STATE;
  return c.json(state);
});

billingRoutes.post('/start-trial', requireAuth, async (c) => {
  const userId = c.get('userId');
  const existing = await c.env.DB.prepare(
    'SELECT tier, plan_type, status, expires_at, last_verified_at FROM entitlements WHERE user_id = ?',
  ).bind(userId).first<EntitlementRow>();
  if (existing) {
    return c.json({
      tier: existing.tier, planType: existing.plan_type, status: existing.status,
      expiresAt: existing.expires_at, lastVerifiedAt: existing.last_verified_at,
    } satisfies EntitlementState);
  }
  const now = Date.now();
  const expiresAt = now + PRO_TRIAL_DURATION_MS;
  await c.env.DB.prepare(UPSERT_ENTITLEMENT_SQL)
    .bind(userId, 'pro', 'monthly', 'trial', expiresAt, `trial_${userId}`, 'trialing', now, now)
    .run();
  return c.json({
    tier: 'pro', planType: 'monthly', status: 'trialing', expiresAt, lastVerifiedAt: now,
  } satisfies EntitlementState, 201);
});
