import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import {
  FREE_ENTITLEMENT_STATE,
  type EntitlementState,
} from '@moneycheck/shared';

const ENTITLEMENT_CACHE_KEY = 'moneycheck_entitlement_cache_v1';

export function createDefaultFreeEntitlement(): EntitlementState {
  return { ...FREE_ENTITLEMENT_STATE };
}

interface EntitlementStore {
  state: EntitlementState;
  hydrated: boolean;
  isRefreshing: boolean;
  hydrate: () => Promise<void>;
  refreshEntitlement: () => Promise<EntitlementState>;
  restorePurchases: () => Promise<EntitlementState>;
  setDevProOverride: (enabled: boolean) => Promise<void>;
  clearEntitlementCache: () => Promise<void>;
}

async function persistEntitlement(state: EntitlementState): Promise<void> {
  try {
    await SecureStore.setItemAsync(ENTITLEMENT_CACHE_KEY, JSON.stringify(state));
  } catch {
    // Ignore SecureStore failures on unsupported platforms (e.g. web preview)
  }
}

export const useEntitlementStore = create<EntitlementStore>((set, get) => ({
  state: createDefaultFreeEntitlement(),
  hydrated: false,
  isRefreshing: false,

  hydrate: async () => {
    try {
      const raw = await SecureStore.getItemAsync(ENTITLEMENT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EntitlementState;
        if (parsed && (parsed.tier === 'free' || parsed.tier === 'pro')) {
          set({ state: parsed, hydrated: true });
          return;
        }
      }
    } catch {
      // Fallback to free tier if cache cannot be read
    }
    set({ state: createDefaultFreeEntitlement(), hydrated: true });
  },

  refreshEntitlement: async () => {
    set({ isRefreshing: true });
    try {
      // Phase 1 reservation: RevenueCat SDK + Cloudflare Worker /billing/entitlement
      // verification will be wired here in Phase 7. For now, preserve cached state
      // and refresh lastVerifiedAt so the 14-day offline grace window stays valid.
      const current = get().state;
      const now = Date.now();
      const next: EntitlementState =
        current.tier === 'pro' &&
        (current.status === 'active' || current.status === 'grace_period')
          ? {
              ...current,
              lastVerifiedAt: now,
            }
          : current;

      await persistEntitlement(next);
      set({ state: next, isRefreshing: false });
      return next;
    } catch {
      set({ isRefreshing: false });
      return get().state;
    }
  },

  restorePurchases: async () => {
    // Phase 7 will call Purchases.restorePurchases() via RevenueCat
    return get().refreshEntitlement();
  },

  setDevProOverride: async (enabled: boolean) => {
    if (!__DEV__) {
      return;
    }
    const now = Date.now();
    const next: EntitlementState = enabled
      ? {
          tier: 'pro',
          planType: 'lifetime',
          status: 'active',
          expiresAt: null,
          lastVerifiedAt: now,
        }
      : createDefaultFreeEntitlement();

    await persistEntitlement(next);
    set({ state: next });
  },

  clearEntitlementCache: async () => {
    try {
      await SecureStore.deleteItemAsync(ENTITLEMENT_CACHE_KEY);
    } catch {
      // Ignore cleanup errors
    }
    set({ state: createDefaultFreeEntitlement() });
  },
}));
