import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://moneycheck-api.workers.dev';
const AUTH_KEY = 'moneycheck_auth_session_v1';

export type OidcProvider = 'google' | 'apple';
export type AuthProvider = OidcProvider | 'email';
export interface AuthSession { userId: string | null; email?: string | null; accessToken: string | null; refreshToken: string | null; provider: AuthProvider | null; isGuest: boolean; }
const GUEST: AuthSession = { userId: null, email: null, accessToken: null, refreshToken: null, provider: null, isGuest: true };
type AuthStore = AuthSession & { hydrated: boolean; setSession: (s: AuthSession) => Promise<void>; clearSession: () => Promise<void> };

async function saveSecure(session: AuthSession | null): Promise<void> {
  try { if (!session) await SecureStore.deleteItemAsync(AUTH_KEY); else await SecureStore.setItemAsync(AUTH_KEY, JSON.stringify(session)); }
  catch { /* SecureStore unavailable on web */ }
}

export const useAuthStore = create<AuthStore>((set) => ({
  ...GUEST, hydrated: false,
  setSession: async (s) => { await saveSecure(s); set({ ...s, hydrated: true }); },
  clearSession: async () => { await saveSecure(null); set({ ...GUEST, hydrated: true }); },
}));

export async function hydrateAuth(): Promise<AuthSession> {
  try {
    const raw = await SecureStore.getItemAsync(AUTH_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<AuthSession>) : null;
    if (p?.userId && p.accessToken) {
      const s: AuthSession = { userId: p.userId, email: p.email ?? null, accessToken: p.accessToken, refreshToken: p.refreshToken ?? null, provider: p.provider ?? null, isGuest: false };
      useAuthStore.setState({ ...s, hydrated: true });
      return s;
    }
  } catch { /* fallback to guest */ }
  useAuthStore.setState({ ...GUEST, hydrated: true });
  return GUEST;
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Request ${path} failed (${res.status})`);
  return (await res.json()) as T;
}

export async function signInWithOidc(provider: OidcProvider, idToken: string): Promise<AuthSession> {
  const data = await postJson<{ userId: string; accessToken: string; refreshToken: string }>('/auth/oidc', { provider, idToken });
  const next: AuthSession = { ...data, email: null, provider, isGuest: false };
  await useAuthStore.getState().setSession(next);
  return next;
}

export async function signInWithEmail(mode: 'login' | 'register', email: string, password: string): Promise<AuthSession> {
  const data = await postJson<{ userId: string; email: string; accessToken: string; refreshToken: string }>(
    mode === 'register' ? '/auth/register' : '/auth/login',
    { email: email.trim(), password },
  );
  const next: AuthSession = { ...data, provider: 'email', isGuest: false };
  await useAuthStore.getState().setSession(next);
  return next;
}

export async function activateServerTrial(): Promise<boolean> {
  const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  if (!token) return false;
  const res = await fetch(`${API_BASE_URL}/billing/start-trial`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok;
}

export async function requestPasswordReset(
  email: string,
): Promise<{ ok: boolean; delivery: 'email' | 'preview'; previewCode?: string }> {
  return postJson('/auth/forgot-password', { email: email.trim() });
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string,
): Promise<{ ok: boolean }> {
  return postJson('/auth/reset-password', { email: email.trim(), code: code.trim(), newPassword });
}

export async function refreshAccessToken(): Promise<string | null> {
  const { refreshToken, userId, email, provider, setSession, clearSession } = useAuthStore.getState();
  if (!refreshToken) return null;
  try {
    const data = await postJson<{ accessToken: string; refreshToken: string }>('/auth/refresh', { refreshToken });
    await setSession({ userId, email, ...data, provider, isGuest: false });
    return data.accessToken;
  } catch { await clearSession(); return null; }
}

export async function signOut(): Promise<void> {
  const { refreshToken, clearSession } = useAuthStore.getState();
  if (refreshToken) await postJson('/auth/logout', { refreshToken }).catch(() => undefined);
  await Promise.all([
    SecureStore.deleteItemAsync('moneycheck_sync_cursor_v1').catch(() => undefined),
    SecureStore.deleteItemAsync('moneycheck_last_synced_at_v1').catch(() => undefined),
  ]);
  await clearSession();
}

export async function deleteCloudAccount(): Promise<void> {
  const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  if (!token) throw new Error('Sign in required to delete cloud account');
  const res = await fetch(`${API_BASE_URL}/auth/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Account deletion failed (${res.status})`);
  await useAuthStore.getState().clearSession();
}