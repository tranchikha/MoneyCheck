import { describe, expect, it } from 'vitest';
import { mapRevenueCatEventToEntitlement, RevenueCatWebhookEventSchema } from '../billing';

const NOW = 1_750_000_000_000;
const FUTURE = NOW + 30 * 86_400_000;
const PAST = NOW - 86_400_000;

describe('RevenueCat billing webhook mapping', () => {
  it('maps INITIAL_PURCHASE and RENEWAL to active pro entitlements', () => {
    const ev = RevenueCatWebhookEventSchema.parse({
      type: 'INITIAL_PURCHASE', app_user_id: 'user-1', product_id: 'moneycheck_pro_yearly',
      store: 'APP_STORE', expiration_at_ms: FUTURE, original_transaction_id: 'orig-1', event_timestamp_ms: NOW,
    });
    expect(mapRevenueCatEventToEntitlement(ev, NOW)).toEqual({
      userId: 'user-1', tier: 'pro', planType: 'yearly', store: 'APP_STORE',
      expiresAt: FUTURE, originalTransactionId: 'orig-1', status: 'active', lastVerifiedAt: NOW, updatedAt: NOW,
    });
    const renewal = mapRevenueCatEventToEntitlement({ ...ev, type: 'RENEWAL', product_id: 'mc_monthly' }, NOW);
    expect(renewal).toMatchObject({ tier: 'pro', planType: 'monthly', status: 'active' });
  });

  it('maps NON_RENEWING_PURCHASE to lifetime pro with null expiresAt', () => {
    const out = mapRevenueCatEventToEntitlement(
      { type: 'NON_RENEWING_PURCHASE', app_user_id: 'u2', product_id: 'mc_lifetime', store: 'PLAY_STORE', event_timestamp_ms: NOW },
      NOW,
    );
    expect(out).toMatchObject({ tier: 'pro', planType: 'lifetime', expiresAt: null, status: 'active' });
  });

  it('maps BILLING_ISSUE to grace_period and EXPIRATION to free/expired', () => {
    const issue = mapRevenueCatEventToEntitlement(
      { type: 'BILLING_ISSUE', app_user_id: 'u3', product_id: 'mc_yearly', expiration_at_ms: FUTURE, event_timestamp_ms: NOW },
      NOW,
    );
    expect(issue).toMatchObject({ tier: 'pro', status: 'grace_period' });

    const exp = mapRevenueCatEventToEntitlement(
      { type: 'EXPIRATION', app_user_id: 'u3', product_id: 'mc_yearly', expiration_at_ms: PAST, event_timestamp_ms: NOW },
      NOW,
    );
    expect(exp).toMatchObject({ tier: 'free', planType: null, status: 'expired' });
  });

  it('handles CANCELLATION with remaining period vs refund', () => {
    const kept = mapRevenueCatEventToEntitlement(
      { type: 'CANCELLATION', app_user_id: 'u4', product_id: 'mc_monthly', expiration_at_ms: FUTURE, event_timestamp_ms: NOW },
      NOW,
    );
    expect(kept).toMatchObject({ tier: 'pro', status: 'active' });

    const refunded = mapRevenueCatEventToEntitlement(
      { type: 'CANCELLATION', app_user_id: 'u4', product_id: 'mc_monthly', expiration_at_ms: FUTURE, cancel_reason: 'CUSTOMER_SUPPORT', event_timestamp_ms: NOW },
      NOW,
    );
    expect(refunded).toMatchObject({ tier: 'free', status: 'expired' });
  });

  it('maps INITIAL_PURCHASE with period_type TRIAL to trialing status', () => {
    const trial = mapRevenueCatEventToEntitlement(
      { type: 'INITIAL_PURCHASE', app_user_id: 'u-trial', product_id: 'mc_monthly', period_type: 'TRIAL', expiration_at_ms: NOW + 3 * 86_400_000, event_timestamp_ms: NOW },
      NOW,
    );
    expect(trial).toMatchObject({ tier: 'pro', planType: 'monthly', status: 'trialing' });
  });
});
