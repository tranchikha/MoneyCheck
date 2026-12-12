import { useCallback, useMemo } from 'react';
import { useRouter } from 'expo-router';
import {
  isFeatureEntitled,
  type EntitlementState,
  type ProFeatureKey,
} from '@moneycheck/shared';
import { useEntitlementStore } from '../services/entitlements';

export interface UseEntitlementResult {
  isPro: boolean;
  isEntitled: boolean;
  state: EntitlementState;
  hydrated: boolean;
  isRefreshing: boolean;
  refreshEntitlement: () => Promise<EntitlementState>;
  restorePurchases: () => Promise<EntitlementState>;
  openPaywall: (sourceFeature?: ProFeatureKey) => void;
}

export function useEntitlement(feature?: ProFeatureKey): UseEntitlementResult {
  const router = useRouter();
  const state = useEntitlementStore((s) => s.state);
  const hydrated = useEntitlementStore((s) => s.hydrated);
  const isRefreshing = useEntitlementStore((s) => s.isRefreshing);
  const refreshEntitlement = useEntitlementStore((s) => s.refreshEntitlement);
  const restorePurchases = useEntitlementStore((s) => s.restorePurchases);

  const isPro = useMemo(() => {
    return isFeatureEntitled('cloud_sync', state);
  }, [state]);

  const isEntitled = useMemo(() => {
    if (!feature) {
      return isPro;
    }
    return isFeatureEntitled(feature, state);
  }, [state, feature, isPro]);

  const openPaywall = useCallback(
    (sourceFeature?: ProFeatureKey) => {
      if (sourceFeature) {
        router.push({
          pathname: '/paywall',
          params: { feature: sourceFeature },
        });
      } else {
        router.push('/paywall');
      }
    },
    [router],
  );

  return {
    isPro,
    isEntitled,
    state,
    hydrated,
    isRefreshing,
    refreshEntitlement,
    restorePurchases,
    openPaywall,
  };
}
