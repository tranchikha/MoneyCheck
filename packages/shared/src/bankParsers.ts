import { DEFAULT_BANK_PARSER_RULES, type BankParserRule } from './bankRules';
import { toCivilDate, type CivilDate } from './dates';
import { CURRENCIES, type CurrencyCode } from './money';

export interface ParsedBankDraft {
  bankName: string;
  type: 'expense' | 'income';
  amountMinor: number;
  currency: CurrencyCode;
  categoryId: string;
  note: string;
  occurredDate: CivilDate;
}

export interface BankNotificationInput {
  packageName: string;
  title?: string;
  body: string;
  today?: CivilDate;
}

export function parseAmountTextToMinor(raw: string, currency: CurrencyCode): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned || !/^[\d.,]+$/.test(cleaned)) return null;
  const { decimals } = CURRENCIES[currency];
  if (decimals === 0) {
    const digits = cleaned.replace(/[.,]/g, '');
    const val = Number(digits);
    return digits.length > 0 && Number.isSafeInteger(val) && val > 0 ? val : null;
  }
  const decMatch = /^([\d.,]*)([.,])(\d{1,2})$/.exec(cleaned);
  if (decMatch && decMatch[2] && decMatch[3] && !(decMatch[1] ?? '').includes(decMatch[2])) {
    const whole = (decMatch[1] ?? '').replace(/[.,]/g, '') || '0';
    const frac = decMatch[3].padEnd(decimals, '0').slice(0, decimals);
    const minor = Number(whole) * 10 ** decimals + Number(frac);
    return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
  }
  const whole = cleaned.replace(/[.,]/g, '');
  const minor = Number(whole) * 10 ** decimals;
  return whole.length > 0 && Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

function matchPattern(pattern: string | undefined, text: string): { raw: string; index: number } | null {
  if (!pattern) return null;
  try {
    const match = new RegExp(pattern, 'i').exec(text);
    const raw = match?.slice(1).find(Boolean);
    return match && raw ? { raw, index: match.index } : null;
  } catch {
    return null;
  }
}

export function parseBankNotification(
  input: BankNotificationInput,
  rules: readonly BankParserRule[] = DEFAULT_BANK_PARSER_RULES,
): ParsedBankDraft | null {
  const pkg = input.packageName.trim().toLowerCase();
  const rule = rules.find((r) => r.packageNames.some((p) => p.toLowerCase() === pkg));
  if (!rule) return null;
  const text = [input.title, input.body].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const exp = matchPattern(rule.expensePattern, text);
  const inc = matchPattern(rule.incomePattern, text);
  const chosen = exp && inc ? (exp.index <= inc.index ? { type: 'expense' as const, m: exp } : { type: 'income' as const, m: inc })
    : exp ? { type: 'expense' as const, m: exp } : inc ? { type: 'income' as const, m: inc } : null;
  const amountMinor = chosen ? parseAmountTextToMinor(chosen.m.raw, rule.currency) : null;
  if (!chosen || amountMinor === null) return null;
  return {
    bankName: rule.bankName, type: chosen.type, amountMinor, currency: rule.currency,
    categoryId: chosen.type === 'income' ? 'cat_inc_salary' : rule.defaultCategoryId,
    note: input.body.replace(/\s+/g, ' ').trim().slice(0, 140),
    occurredDate: input.today ?? toCivilDate(),
  };
}
