export type CurrencyCode = 'VND' | 'USD' | 'EUR' | 'JPY';

export interface CurrencyMetadata {
  code: CurrencyCode;
  symbol: string;
  decimals: number;
  nameVi: string;
  nameEn: string;
  symbolPosition: 'prefix' | 'suffix';
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMetadata> = {
  VND: {
    code: 'VND',
    symbol: '₫',
    decimals: 0,
    nameVi: 'Đồng Việt Nam',
    nameEn: 'Vietnamese Dong',
    symbolPosition: 'suffix',
  },
  USD: {
    code: 'USD',
    symbol: '$',
    decimals: 2,
    nameVi: 'Đô la Mỹ',
    nameEn: 'US Dollar',
    symbolPosition: 'prefix',
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    decimals: 2,
    nameVi: 'Euro',
    nameEn: 'Euro',
    symbolPosition: 'prefix',
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    decimals: 0,
    nameVi: 'Yên Nhật',
    nameEn: 'Japanese Yen',
    symbolPosition: 'prefix',
  },
};

export const CURRENCY_CODES: readonly CurrencyCode[] = ['VND', 'USD', 'EUR', 'JPY'] as const;

function getScale(currency: CurrencyCode): number {
  const { decimals } = CURRENCIES[currency];
  return 10 ** decimals;
}

/**
 * Converts a major-unit numeric value (e.g., 12.99 USD) into integer minor units (1299).
 * Uses Math.round safely and normalizes -0 to 0.
 */
export function toMinorUnits(major: number, currency: CurrencyCode): number {
  if (!Number.isFinite(major)) {
    throw new RangeError(`Expected finite number for major amount, received ${String(major)}`);
  }
  const scaled = Math.round(major * getScale(currency));
  if (!Number.isSafeInteger(scaled)) {
    throw new RangeError(`Minor unit amount exceeds safe integer range: ${scaled}`);
  }
  return scaled === 0 ? 0 : scaled;
}

/**
 * Converts integer minor units (e.g., 1299 USD) back into major units (12.99).
 * Intended for display/input only; never perform ledger balance math in floating point.
 */
export function fromMinorUnits(minor: number, currency: CurrencyCode): number {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`Expected safe integer for minor amount, received ${String(minor)}`);
  }
  const result = minor / getScale(currency);
  return result === 0 ? 0 : result;
}

function groupDigits(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * Integer-safe currency formatter that avoids floating-point drift and host ICU inconsistencies.
 * Examples:
 * - formatMoney(50000, 'VND', 'vi') -> '50.000 ₫'
 * - formatMoney(50000, 'VND', 'en') -> '50,000 ₫'
 * - formatMoney(1299, 'USD', 'en') -> '$12.99'
 * - formatMoney(-1299, 'USD', 'en') -> '-$12.99'
 */
export function formatMoney(
  amountMinor: number,
  currency: CurrencyCode,
  locale: 'vi' | 'en' = 'vi',
): string {
  if (!Number.isFinite(amountMinor)) {
    throw new RangeError(`Expected finite number for amountMinor, received ${String(amountMinor)}`);
  }

  const meta = CURRENCIES[currency];
  const intMinor = Math.trunc(amountMinor);
  const isNegative = intMinor < 0;
  const absMinor = Math.abs(intMinor);

  const thousandsSep = locale === 'vi' ? '.' : ',';
  const decimalSep = locale === 'vi' ? ',' : '.';

  let formattedNumber: string;
  if (meta.decimals === 0) {
    formattedNumber = groupDigits(String(absMinor), thousandsSep);
  } else {
    const scale = 10 ** meta.decimals;
    const wholePart = Math.floor(absMinor / scale);
    const fracPart = absMinor % scale;
    const wholeStr = groupDigits(String(wholePart), thousandsSep);
    const fracStr = String(fracPart).padStart(meta.decimals, '0');
    formattedNumber = `${wholeStr}${decimalSep}${fracStr}`;
  }

  const sign = isNegative ? '-' : '';
  if (meta.symbolPosition === 'suffix') {
    return `${sign}${formattedNumber} ${meta.symbol}`;
  }
  return `${sign}${meta.symbol}${formattedNumber}`;
}
