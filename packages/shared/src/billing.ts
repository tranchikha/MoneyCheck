import { z } from 'zod';
import type { EntitlementPlanType, EntitlementStatus, EntitlementTier } from './entitlements';

export const RevenueCatEventTypeSchema = z.enum([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'NON_RENEWING_PURCHASE',
  'CANCELLATION',
  'UNCANCELLATION',
  'BILLING_ISSUE',
  'EXPIRATION',
  'PRODUCT_CHANGE',
]);
export type RevenueCatEventType = z.infer<typeof RevenueCatEventTypeSchema>;

export const RevenueCatWebhookEventSchema = z.object({
  id: z.string().min(1).optional(),
  type: RevenueCatEventTypeSchema,
  app_user_id: z.string().min(1),
  product_id: z.string().min(1),
  store: z.string().min(1).nullable().optional(),
  expiration_at_ms: z.number().int().nullable().optional(),
  original_transaction_id: z.string().min(1).nullable().optional(),
  event_timestamp_ms: z.number().int().optional(),
  period_type: z.enum(['TRIAL', 'INTRO', 'NORMAL', 'PROMOTIONAL']).optional(),
  cancel_reason: z.string().nullable().optional(),
});
export type RevenueCatWebhookEvent = z.infer<typeof RevenueCatWebhookEventSchema>;

export const RevenueCatWebhookPayloadSchema = z.object({
  api_version: z.string().optional(),
  event: RevenueCatWebhookEventSchema,
});

export interface EntitlementUpsertPayload {
  userId: string;
  tier: EntitlementTier;
  planType: EntitlementPlanType;
  store: string | null;
  expiresAt: number | null;
  originalTransactionId: string | null;
  status: EntitlementStatus;
  lastVerifiedAt: number;
  updatedAt: number;
}

export function inferPlanType(productId: string, eventType: RevenueCatEventType): EntitlementPlanType {
  if (eventType === 'NON_RENEWING_PURCHASE') return 'lifetime';
  const id = productId.toLowerCase();
  if (id.includes('lifetime')) return 'lifetime';
  return id.includes('year') || id.includes('annual') ? 'yearly' : 'monthly';
}

export function mapRevenueCatEventToEntitlement(
  event: RevenueCatWebhookEvent,
  nowMs: number = Date.now(),
): EntitlementUpsertPayload {
  const ts = event.event_timestamp_ms ?? nowMs;
  const expiresAt = event.expiration_at_ms ?? null;
  const base = {
    userId: event.app_user_id, store: event.store ?? null,
    originalTransactionId: event.original_transaction_id ?? null, lastVerifiedAt: ts, updatedAt: ts,
  };
  if (event.type === 'NON_RENEWING_PURCHASE') return { ...base, tier: 'pro', planType: 'lifetime', status: 'active', expiresAt: null };
  if (event.type === 'EXPIRATION') return { ...base, tier: 'free', planType: null, status: 'expired', expiresAt };
  const planType = inferPlanType(event.product_id, event.type);
  if (event.type === 'BILLING_ISSUE') return { ...base, tier: 'pro', planType, status: 'grace_period', expiresAt };
  if (event.type === 'CANCELLATION') {
    const active = event.cancel_reason !== 'CUSTOMER_SUPPORT' && expiresAt !== null && expiresAt > ts;
    return active ? { ...base, tier: 'pro', planType, status: 'active', expiresAt } : { ...base, tier: 'free', planType: null, status: 'expired', expiresAt };
  }
  const status: EntitlementStatus = event.type === 'INITIAL_PURCHASE' && event.period_type === 'TRIAL' ? 'trialing' : 'active';
  return { ...base, tier: 'pro', planType, status, expiresAt };
}
