import { NativeModules, Platform } from 'react-native';
import { FREE_ENTITLEMENT_STATE, type EntitlementPlanType, type EntitlementState } from '@moneycheck/shared';

interface RcEntitlementInfo { expirationDateMillis?: number | null; periodType?: string; }
interface RcCustomerInfo { entitlements?: { active?: Record<string, RcEntitlementInfo> }; }
interface RcPackage { identifier?: string; packageType?: string; }
interface RcSdk {
  configure: (opts: { apiKey: string; appUserID?: string }) => void;
  getOfferings: () => Promise<{ current?: { availablePackages?: RcPackage[] } | null }>;
  purchasePackage: (pkg: RcPackage) => Promise<{ customerInfo?: RcCustomerInfo }>;
  restorePurchases: () => Promise<RcCustomerInfo>;
}

export interface BillingActionResult {
  available: boolean; entitled: boolean; entitlement?: EntitlementState; reason?: string;
}

const RC_PKG = 'react-native-purchases';
let configured = false;

function getPurchasesSdk(): RcSdk | null {
  if (!NativeModules?.RNPurchases) return null;
  try {
    const dynRequire = (globalThis as { require?: (id: string) => unknown }).require;
    const mod = dynRequire?.(RC_PKG) as { default?: RcSdk } | RcSdk | undefined;
    const sdk = (mod && 'default' in mod && mod.default ? mod.default : mod) as RcSdk | undefined;
    return sdk && typeof sdk.configure === 'function' ? sdk : null;
  } catch { return null; }
}

function mapCustomerInfo(info?: RcCustomerInfo): EntitlementState {
  const pro = info?.entitlements?.active?.pro;
  if (!pro) return { ...FREE_ENTITLEMENT_STATE };
  return {
    tier: 'pro',
    planType: pro.expirationDateMillis ? 'monthly' : 'lifetime',
    status: pro.periodType === 'TRIAL' ? 'trialing' : 'active',
    expiresAt: pro.expirationDateMillis ?? null,
    lastVerifiedAt: Date.now(),
  };
}

export function initBillingSdk(appUserId?: string): boolean {
  const sdk = getPurchasesSdk();
  const apiKey = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_APPLE_KEY : process.env.EXPO_PUBLIC_RC_GOOGLE_KEY;
  if (!sdk || !apiKey) return false;
  if (!configured) { sdk.configure({ apiKey, appUserID: appUserId }); configured = true; }
  return true;
}

export async function purchaseProPackage(plan: Exclude<EntitlementPlanType, null> = 'monthly'): Promise<BillingActionResult> {
  const sdk = getPurchasesSdk();
  if (!sdk || !configured) return { available: false, entitled: false, reason: 'native_sdk_unavailable' };
  const pkgs = (await sdk.getOfferings()).current?.availablePackages ?? [];
  const target = pkgs.find((p) => p.packageType?.toLowerCase().includes(plan) || p.identifier?.toLowerCase().includes(plan)) ?? pkgs[0];
  if (!target) return { available: true, entitled: false, reason: 'no_package_found' };
  const entitlement = mapCustomerInfo((await sdk.purchasePackage(target)).customerInfo);
  return { available: true, entitled: entitlement.tier === 'pro', entitlement };
}

export async function restoreStorePurchases(): Promise<BillingActionResult> {
  const sdk = getPurchasesSdk();
  if (!sdk || !configured) return { available: false, entitled: false, reason: 'native_sdk_unavailable' };
  const entitlement = mapCustomerInfo(await sdk.restorePurchases());
  return { available: true, entitled: entitlement.tier === 'pro', entitlement };
}
