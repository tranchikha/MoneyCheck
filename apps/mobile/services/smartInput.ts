import { DeviceEventEmitter } from 'react-native';
import {
  DEFAULT_BANK_PARSER_RULES, parseBankNotification, parseReceiptOcrText,
  type BankNotificationInput, type BankParserRule, type CurrencyCode,
  type ParsedBankDraft, type ParsedReceiptDraft,
} from '@moneycheck/shared';
import { createDraftTransaction } from '../db/drafts';
import { API_BASE_URL, refreshAccessToken, useAuthStore } from './auth';

let cachedRules: readonly BankParserRule[] = DEFAULT_BANK_PARSER_RULES;

export function getCachedBankParserRules(): readonly BankParserRule[] {
  return cachedRules;
}

export async function refreshBankParserRules(): Promise<{
  rules: readonly BankParserRule[]; fromRemote: boolean;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/config/bank-parsers.json`);
    if (!res.ok) return { rules: cachedRules, fromRemote: false };
    const data = (await res.json()) as { rules?: BankParserRule[] } | BankParserRule[];
    const list = Array.isArray(data) ? data : data?.rules;
    if (Array.isArray(list) && list.length > 0 && list.every((r) => r?.id && Array.isArray(r.packageNames))) {
      cachedRules = list;
      return { rules: cachedRules, fromRemote: true };
    }
  } catch { /* offline fallback */ }
  return { rules: cachedRules, fromRemote: false };
}

/** Parses banking notifications 100% on-device; raw text never leaves the device. */
export async function ingestBankNotificationLocally(
  input: BankNotificationInput,
  walletId?: string,
): Promise<{ draftId: string; parsed: ParsedBankDraft } | null> {
  const parsed = parseBankNotification(input, cachedRules);
  if (!parsed) return null;
  const draftId = await createDraftTransaction({
    type: parsed.type, amountMinor: parsed.amountMinor, currency: parsed.currency,
    categoryId: parsed.categoryId, walletId, occurredDate: parsed.occurredDate,
    note: `[${parsed.bankName}] ${parsed.note}`,
  });
  return { draftId, parsed };
}

export const ANDROID_BANK_NOTIFICATION_EVENT = 'com.moneycheck.app.BANK_NOTIFICATION';

export interface AndroidBankNotificationPayload {
  packageName?: string;
  title?: string;
  text?: string;
  body?: string;
  postedAt?: number;
}

export function subscribeToAndroidBankNotifications(
  onDraftCreated?: (result: { draftId: string; parsed: ParsedBankDraft }) => void,
  walletId?: string,
): () => void {
  const sub = DeviceEventEmitter.addListener(
    ANDROID_BANK_NOTIFICATION_EVENT,
    (payload?: AndroidBankNotificationPayload) => {
      const body = payload?.text ?? payload?.body ?? '';
      if (!payload?.packageName || !body.trim()) return;
      void ingestBankNotificationLocally(
        { packageName: payload.packageName, title: payload.title, body },
        walletId,
      ).then((res) => {
        if (res) onDraftCreated?.(res);
      }).catch(() => undefined);
    },
  );
  return () => sub.remove();
}

export async function parseReceiptLocallyOrPro(
  rawText: string,
  useProAi: boolean,
  currency: CurrencyCode = 'VND',
): Promise<{ draft: ParsedReceiptDraft; source: 'local' | 'pro_ai' }> {
  const localDraft = parseReceiptOcrText(rawText, currency);
  if (!useProAi) return { draft: localDraft, source: 'local' };

  const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  if (!token) return { draft: localDraft, source: 'local' };

  try {
    const res = await fetch(`${API_BASE_URL}/ocr/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rawText, currency }),
    });
    if (!res.ok) return { draft: localDraft, source: 'local' };
    const data = (await res.json()) as Partial<ParsedReceiptDraft>;
    if (typeof data.amountMinor === 'number' && data.amountMinor > 0 && data.occurredDate) {
      return { draft: data as ParsedReceiptDraft, source: 'pro_ai' };
    }
  } catch { /* offline fallback to on-device parser */ }
  return { draft: localDraft, source: 'local' };
}

export async function scanReceiptPhoto(
  imageBase64: string,
  currency: CurrencyCode = 'VND',
): Promise<{ draft: ParsedReceiptDraft; rawText: string; source: 'pro_ai' }> {
  const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  const endpoint = token ? `${API_BASE_URL}/ocr/parse` : `${API_BASE_URL}/scan/receipt`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const tryPost = async (url: string, hdrs: Record<string, string>) =>
    fetch(url, { method: 'POST', headers: hdrs, body: JSON.stringify({ imageBase64, currency }) });

  let res = await tryPost(endpoint, headers);
  if (token && (res.status === 401 || res.status === 403)) {
    res = await tryPost(`${API_BASE_URL}/scan/receipt`, { 'Content-Type': 'application/json' });
  }
  if (!res.ok) {
    throw new Error(`Receipt scan failed (${res.status})`);
  }
  const data = (await res.json()) as ParsedReceiptDraft & { rawText?: string };
  return { draft: data, rawText: data.rawText ?? '', source: 'pro_ai' };
}
