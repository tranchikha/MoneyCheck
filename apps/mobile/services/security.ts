import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

const SECURITY_KEY = 'moneycheck_security_v1';
const PIN_REGEX = /^\d{4}$/;

interface PersistedSecurity { pinHash: string | null; lockEnabled: boolean; privacyBlurEnabled: boolean }
interface SecurityStore extends PersistedSecurity {
  isLocked: boolean; hydrated: boolean; hydrateSecurity: () => Promise<void>;
  setPin: (pin: string) => Promise<boolean>; disableLock: () => Promise<void>;
  verifyPin: (pin: string) => boolean; lockApp: () => void; togglePrivacyBlur: (enabled?: boolean) => Promise<void>;
}

export function hashPin(pin: string): string {
  const input = `mc_pin_v1:${pin}:moneycheck`;
  let h1 = 0x811c9dc5, h2 = 0x9e3779b1;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

async function persist(data: PersistedSecurity): Promise<void> {
  try { await SecureStore.setItemAsync(SECURITY_KEY, JSON.stringify(data)); }
  catch { /* SecureStore unavailable on web */ }
}

export const useSecurityStore = create<SecurityStore>((set, get) => ({
  pinHash: null, lockEnabled: false, privacyBlurEnabled: false, isLocked: false, hydrated: false,
  hydrateSecurity: async () => {
    try {
      const raw = await SecureStore.getItemAsync(SECURITY_KEY);
      const p = raw ? (JSON.parse(raw) as Partial<PersistedSecurity>) : null;
      const pinHash = typeof p?.pinHash === 'string' ? p.pinHash : null;
      const lockEnabled = Boolean(p?.lockEnabled && pinHash);
      set({ pinHash, lockEnabled, privacyBlurEnabled: Boolean(p?.privacyBlurEnabled), isLocked: lockEnabled, hydrated: true });
      return;
    } catch { /* fallback to unlocked defaults */ }
    set({ pinHash: null, lockEnabled: false, privacyBlurEnabled: false, isLocked: false, hydrated: true });
  },
  setPin: async (pin) => {
    if (!PIN_REGEX.test(pin)) return false;
    const next: PersistedSecurity = { pinHash: hashPin(pin), lockEnabled: true, privacyBlurEnabled: get().privacyBlurEnabled };
    await persist(next);
    set({ ...next, isLocked: false });
    return true;
  },
  disableLock: async () => {
    const next: PersistedSecurity = { pinHash: null, lockEnabled: false, privacyBlurEnabled: get().privacyBlurEnabled };
    await persist(next); set({ ...next, isLocked: false });
  },
  verifyPin: (pin) => {
    const { pinHash } = get();
    if (!pinHash || hashPin(pin) !== pinHash) return false;
    set({ isLocked: false }); return true;
  },
  lockApp: () => { if (get().lockEnabled && get().pinHash) set({ isLocked: true }); },
  togglePrivacyBlur: async (enabled) => {
    const { pinHash, lockEnabled, privacyBlurEnabled } = get();
    const nextBlur = typeof enabled === 'boolean' ? enabled : !privacyBlurEnabled;
    await persist({ pinHash, lockEnabled, privacyBlurEnabled: nextBlur });
    set({ privacyBlurEnabled: nextBlur });
  },
}));

export const hydrateSecurity = () => useSecurityStore.getState().hydrateSecurity();
export const setPin = (pin: string) => useSecurityStore.getState().setPin(pin);
export const disableLock = () => useSecurityStore.getState().disableLock();
export const verifyPin = (pin: string) => useSecurityStore.getState().verifyPin(pin);
export const lockApp = () => useSecurityStore.getState().lockApp();
export const togglePrivacyBlur = (enabled?: boolean) => useSecurityStore.getState().togglePrivacyBlur(enabled);

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(promptMessage = 'Unlock MoneyCheck'): Promise<boolean> {
  try {
    if (!(await isBiometricAvailable())) return false;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    if (result.success) {
      useSecurityStore.setState({ isLocked: false });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
