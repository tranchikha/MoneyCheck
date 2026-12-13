import {
  FREE_ENTITLEMENT_STATE,
  isFeatureEntitled,
  type EntitlementPlanType,
  type EntitlementState,
  type EntitlementStatus,
  type EntitlementTier,
} from '@moneycheck/shared';
import type { Env } from './types';

interface DbEntitlementRow {
  tier: EntitlementTier;
  plan_type: EntitlementPlanType;
  store: string | null;
  status: EntitlementStatus;
  expires_at: number | null;
  last_verified_at: number | null;
}

export interface PromoConfigResponse {
  active: boolean;
  expiresAt: number | null;
  label: string | null;
}

export function getActivePromoConfig(env: Env, nowMs: number = Date.now()): PromoConfigResponse {
  if (String(env.PROMO_PRO_ENABLED ?? '').toLowerCase() !== 'true') {
    return { active: false, expiresAt: null, label: null };
  }
  const untilRaw = (env.PROMO_PRO_UNTIL ?? '').trim();
  const expiresAt = untilRaw ? Date.parse(untilRaw) : Number.NaN;
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) {
    return { active: false, expiresAt: null, label: null };
  }
  return { active: true, expiresAt, label: (env.PROMO_PRO_LABEL ?? '').trim() || 'Special Event Pro' };
}

function parseVipEmailSet(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(raw.split(/[,;\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean));
}

export async function resolveEffectiveEntitlement(
  env: Env,
  userId: string,
  nowMs: number = Date.now(),
): Promise<EntitlementState> {
  const row = await env.DB.prepare(
    'SELECT tier, plan_type, store, status, expires_at, last_verified_at FROM entitlements WHERE user_id = ?',
  ).bind(userId).first<DbEntitlementRow>();

  const rowState: EntitlementState | null = row
    ? {
        tier: row.tier, planType: row.plan_type, status: row.status,
        expiresAt: row.expires_at, lastVerifiedAt: row.last_verified_at,
        source: row.store === 'trial' ? 'trial' : 'store',
      }
    : null;

  // 1. Paid store purchase (Google Play / App Store) always takes highest priority
  if (rowState && row?.store !== 'trial' && isFeatureEntitled('cloud_sync', rowState, nowMs)) {
    return rowState;
  }

  // 2. Manual VIP Pro Forever grant via Cloudflare VIP_PRO_EMAILS
  const vipEmails = parseVipEmailSet(env.VIP_PRO_EMAILS);
  if (vipEmails.size > 0) {
    const userRow = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(userId).first<{ email: string }>();
    if (userRow?.email && vipEmails.has(userRow.email.toLowerCase())) {
      return {
        tier: 'pro', planType: 'lifetime', status: 'active',
        expiresAt: null, lastVerifiedAt: nowMs, source: 'vip_grant', promoLabel: 'VIP Lifetime',
      };
    }
  }

  // 3. Active timed global event promo via Cloudflare PROMO_PRO_*
  const promo = getActivePromoConfig(env, nowMs);
  if (promo.active && promo.expiresAt !== null) {
    return {
      tier: 'pro', planType: 'monthly', status: 'active',
      expiresAt: promo.expiresAt, lastVerifiedAt: nowMs, source: 'promo_event', promoLabel: promo.label,
    };
  }

  // 4. Active 3-day trial or fallback D1 row
  if (rowState) return rowState;
  return { ...FREE_ENTITLEMENT_STATE, source: 'free' };
}
