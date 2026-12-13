import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import {
  FREE_ENTITLEMENT_STATE,
  PRO_TRIAL_DURATION_MS,
  type EntitlementState,
} from '@moneycheck/shared';
import { API_BASE_URL, refreshAccessToken, useAuthStore } from './auth';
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
      const current = get().state;
      const now = Date.now();
      if (current.source === 'dev_override') {
        set({ isRefreshing: false });
        return current;
      }
      let token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
      let next: EntitlementState | null = null;
      if (token) {
        let res = await fetch(`${API_BASE_URL}/billing/entitlement`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401) {
          token = await refreshAccessToken();
          if (token) res = await fetch(`${API_BASE_URL}/billing/entitlement`, { headers: { Authorization: `Bearer ${token}` } });
        }
        if (res.ok) {
          const remote = (await res.json()) as EntitlementState;
          if (remote.tier === 'pro' || remote.tier === 'free') {
            next = remote.tier === 'pro' ? remote : (current.status === 'trialing' && (current.expiresAt ?? 0) > now ? current : remote);
          }
        }
      } else {
        const res = await fetch(`${API_BASE_URL}/config/promo`);
        if (res.ok) {
          const promo = (await res.json()) as { active?: boolean; expiresAt?: number | null; label?: string | null };
          if (promo.active && promo.expiresAt && promo.expiresAt > now) {
            next = { tier: 'pro', planType: 'monthly', status: 'active', expiresAt: promo.expiresAt, lastVerifiedAt: now, source: 'promo_event', promoLabel: promo.label ?? 'Special Event Pro' };
          } else if (current.source === 'promo_event') {
            next = createDefaultFreeEntitlement();
          }
        }
      }
      const resolved: EntitlementState = next ?? (
        current.tier === 'pro' && (current.status === 'active' || current.status === 'grace_period')
          ? { ...current, lastVerifiedAt: now }
          : current
      );
      await persistEntitlement(resolved);
      set({ state: resolved, isRefreshing: false });
      return resolved;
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
          source: 'dev_override',
          promoLabel: 'Dev Pro Mode',
        }
      : createDefaultFreeEntitlement();

    if (!enabled) {
      await SecureStore.deleteItemAsync(TRIAL_META_KEY).catch(() => undefined);
    }
    await persistEntitlement(next);
    set(enabled ? { state: next } : { state: next, trialUsed: false, trialPromptDismissedAt: null });
    if (!enabled) {
      void get().refreshEntitlement();
    }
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
