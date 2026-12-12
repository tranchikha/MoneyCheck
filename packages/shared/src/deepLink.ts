import { parseAmountTextToMinor } from './bankParsers';
import { isValidCivilDate, type CivilDate } from './dates';
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from './money';

export interface QuickAddLinkParams {
  amountMinor: number;
  type: 'expense' | 'income';
  currency: CurrencyCode;
  note?: string;
  categoryId?: string;
  walletId?: string;
  occurredDate?: CivilDate;
}

function isCurrencyCode(value: string): value is CurrencyCode {
  return (CURRENCY_CODES as readonly string[]).includes(value);
}

export function parseQuickAddDeepLink(url: string): QuickAddLinkParams | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol.toLowerCase() !== 'moneycheck:') return null;
  const route = parsed.hostname.toLowerCase() || parsed.pathname.replace(/^\/+/, '').toLowerCase();
  if (route !== 'quick-add') return null;

  const rawCurrency = (parsed.searchParams.get('currency') ?? 'VND').trim().toUpperCase();
  if (!isCurrencyCode(rawCurrency)) return null;

  const rawType = (parsed.searchParams.get('type') ?? 'expense').trim().toLowerCase();
  if (rawType !== 'expense' && rawType !== 'income') return null;

  const rawAmount = parsed.searchParams.get('amount') ?? '';
  const amountMinor = parseAmountTextToMinor(rawAmount, rawCurrency);
  if (amountMinor === null) return null;

  const occurredDate = parsed.searchParams.get('occurredDate')?.trim() || undefined;
  if (occurredDate && !isValidCivilDate(occurredDate)) return null;

  const note = parsed.searchParams.get('note')?.trim().slice(0, 200) || undefined;
  const categoryId = parsed.searchParams.get('categoryId')?.trim().slice(0, 64) || undefined;
  const walletId = parsed.searchParams.get('walletId')?.trim().slice(0, 64) || undefined;

  return { amountMinor, type: rawType, currency: rawCurrency, ...(note ? { note } : {}), ...(categoryId ? { categoryId } : {}), ...(walletId ? { walletId } : {}), ...(occurredDate ? { occurredDate } : {}) };
}

export function buildQuickAddDeepLink(params: QuickAddLinkParams): string {
  if (!Number.isSafeInteger(params.amountMinor) || params.amountMinor <= 0) {
    throw new RangeError(`Expected positive safe integer amountMinor, received ${String(params.amountMinor)}`);
  }
  const { decimals } = CURRENCIES[params.currency];
  const scale = 10 ** decimals;
  const amount = decimals === 0
    ? String(params.amountMinor)
    : `${Math.floor(params.amountMinor / scale)}.${String(params.amountMinor % scale).padStart(decimals, '0')}`;
  const qs = new URLSearchParams({ amount, type: params.type, currency: params.currency });
  if (params.note?.trim()) qs.set('note', params.note.trim());
  if (params.categoryId?.trim()) qs.set('categoryId', params.categoryId.trim());
  if (params.walletId?.trim()) qs.set('walletId', params.walletId.trim());
  if (params.occurredDate) qs.set('occurredDate', params.occurredDate);
  return `moneycheck://quick-add?${qs.toString()}`;
}
