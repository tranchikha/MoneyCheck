import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import {
  FREE_ENTITLEMENT_STATE,
  PRO_TRIAL_DURATION_MS,
  type EntitlementState,
} from '@moneycheck/shared';
import { IS_TEST_MODE } from './testMode';

const ENTITLEMENT_CACHE_KEY = 'moneycheck_entitlement_cache_v1';
const TRIAL_META_KEY = 'moneycheck_trial_meta_v1';
const TRIAL_PROMPT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

interface TrialMeta {
  trialUsed: boolean;
  dismissedAt: number | null;
}

export function createDefaultFreeEntitlement(): EntitlementState {
  return { ...FREE_ENTITLEMENT_STATE };
}

interface EntitlementStore {
  state: EntitlementState;
  hydrated: boolean;
  isRefreshing: boolean;
  trialUsed: boolean;
  trialPromptDismissedAt: number | null;
  hydrate: () => Promise<void>;
  refreshEntitlement: () => Promise<EntitlementState>;
  restorePurchases: () => Promise<EntitlementState>;
  startFreeTrial: () => Promise<EntitlementState>;
  dismissTrialPrompt: () => Promise<void>;
  shouldShowTrialPrompt: (nowMs?: number) => boolean;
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
  trialUsed: false,
  trialPromptDismissedAt: null,

  hydrate: async () => {
    let loadedState = createDefaultFreeEntitlement();
    let trialMeta: TrialMeta = { trialUsed: false, dismissedAt: null };
    try {
      const raw = await SecureStore.getItemAsync(ENTITLEMENT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EntitlementState;
        if (parsed && (parsed.tier === 'free' || parsed.tier === 'pro')) loadedState = parsed;
      }
      const rawMeta = await SecureStore.getItemAsync(TRIAL_META_KEY);
      if (rawMeta) trialMeta = { ...trialMeta, ...(JSON.parse(rawMeta) as Partial<TrialMeta>) };
    } catch {
      // Fallback to defaults if SecureStore is unavailable
    }
    set({
      state: loadedState,
      trialUsed: trialMeta.trialUsed,
      trialPromptDismissedAt: trialMeta.dismissedAt,
      hydrated: true,
    });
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

  startFreeTrial: async () => {
    const now = Date.now();
    const next: EntitlementState = {
      tier: 'pro',
      planType: 'monthly',
      status: 'trialing',
      expiresAt: now + PRO_TRIAL_DURATION_MS,
      lastVerifiedAt: now,
    };
    const meta: TrialMeta = { trialUsed: true, dismissedAt: now };
    await persistEntitlement(next);
    await SecureStore.setItemAsync(TRIAL_META_KEY, JSON.stringify(meta)).catch(() => undefined);
    set({ state: next, trialUsed: true, trialPromptDismissedAt: now });
    return next;
  },

  dismissTrialPrompt: async () => {
    const now = Date.now();
    const meta: TrialMeta = { trialUsed: get().trialUsed, dismissedAt: now };
    await SecureStore.setItemAsync(TRIAL_META_KEY, JSON.stringify(meta)).catch(() => undefined);
    set({ trialPromptDismissedAt: now });
  },

  shouldShowTrialPrompt: (nowMs = Date.now()) => {
    const { hydrated, state, trialUsed, trialPromptDismissedAt } = get();
    if (!hydrated || trialUsed || state.tier === 'pro') return false;
    if (trialPromptDismissedAt !== null && nowMs - trialPromptDismissedAt < TRIAL_PROMPT_COOLDOWN_MS) {
      return false;
    }
    return true;
  },

  setDevProOverride: async (enabled: boolean) => {
    if (!IS_TEST_MODE) {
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

    if (!enabled) {
      await SecureStore.deleteItemAsync(TRIAL_META_KEY).catch(() => undefined);
    }
    await persistEntitlement(next);
    set(enabled ? { state: next } : { state: next, trialUsed: false, trialPromptDismissedAt: null });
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
