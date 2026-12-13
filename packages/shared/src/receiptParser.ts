import { parseAmountTextToMinor } from './bankParsers';
import { formatCivilDateParts, isValidCivilDate, toCivilDate, type CivilDate } from './dates';
import type { CurrencyCode } from './money';

export interface ParsedReceiptDraft {
  merchant: string;
  amountMinor: number;
  currency: CurrencyCode;
  occurredDate: CivilDate;
  suggestedCategoryId: string;
  confidence: 'high' | 'medium' | 'low';
}

const TOTAL_RE = /(?:t[ổo]ng\s*(?:c[ộo]ng|ti[ềe]n|thanh\s*to[áa]n)|th[àa]nh\s*ti[ềe]n|thanh\s*to[áa]n|ph[ảa]i\s*tr[ảa]|grand\s*total|amount\s*due|total\s*due|\btotal\b)/i;
const SUBTOTAL_RE = /sub\s*total|t[ạa]m\s*t[íi]nh/i;
const SKIP_HEADER_RE = /^(?:h[óo]a\s*đ[ơo]n|phi[ếe]u\s*thanh\s*to[áa]n|bi[êe]n\s*lai|receipt|invoice|ng[àa]y|date|tel|sđt|mst|đ\/c|address)\b/i;
const AMT_RE = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;

const CATEGORY_RULES: readonly [RegExp, string][] = [
  [/(?:coffee|cafe|cà phê|ca phe|highlands|phuc long|starbucks|phở|bún|cơm|nhà hàng|restaurant|bakery|pizza|kfc|trà sữa|bistro|food|quán ăn)/i, 'cat_exp_food'],
  [/(?:grab|xanh sm|taxi|petrolimex|pvoil|xăng|fuel|parking|gửi xe|vietjet|airline|vé xe)/i, 'cat_exp_transport'],
  [/(?:evn|điện lực|tiền điện|tiền nước|internet|vnpt|viettel|fpt telecom|mobifone|vinaphone|utility|electric)/i, 'cat_exp_bills'],
  [/(?:nhà thuốc|pharmacy|long châu|pharmacity|bệnh viện|hospital|clinic|phòng khám)/i, 'cat_exp_health'],
  [/(?:karaoke|cinema|cgv|lotte cinema|galaxy|billiards|bi-a|bowling|pub|bar|entertainment|giải trí)/i, 'cat_exp_entertainment'],
  [/(?:winmart|vinmart|coopmart|bách hóa xanh|circle k|gs25|familymart|7-eleven|aeon|lotte|uniqlo|shopee|siêu thị|mart|store|mall)/i, 'cat_exp_shopping'],
];

function detectCurrency(text: string, fallback: CurrencyCode): CurrencyCode {
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/¥|\bJPY\b/i.test(text)) return 'JPY';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  if (/₫|\bVND\b|VNĐ/i.test(text)) return 'VND';
  return fallback;
}

function extractDate(text: string, fallback: CivilDate): CivilDate {
  const iso = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(text);
  if (iso && iso[1] && iso[2] && iso[3]) {
    const d = formatCivilDateParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (isValidCivilDate(d)) return d;
  }
  const dmy = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/.exec(text);
  if (dmy && dmy[1] && dmy[2] && dmy[3]) {
    const d = formatCivilDateParts(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    if (isValidCivilDate(d)) return d;
  }
  return fallback;
}

function lineAmounts(line: string, currency: CurrencyCode): number[] {
  const clean = line.replace(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g, ' ').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
  return (clean.match(AMT_RE) ?? []).map((t) => parseAmountTextToMinor(t, currency)).filter((n): n is number => n !== null);
}

export function parseReceiptOcrText(rawText: string, defaultCurrency: CurrencyCode = 'VND', today: CivilDate = toCivilDate()): ParsedReceiptDraft {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const currency = detectCurrency(rawText, defaultCurrency);
  const occurredDate = extractDate(rawText, today);
  const merchant = (lines.find((l) => l.length >= 2 && /\p{L}/u.test(l) && !SKIP_HEADER_RE.test(l) && !TOTAL_RE.test(l)) ?? '').slice(0, 60);
  let matchedTotal: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (!TOTAL_RE.test(line) || SUBTOTAL_RE.test(line)) continue;
    const nums = lineAmounts(line, currency);
    const nextNums = nums.length ? nums : lineAmounts(lines[i + 1] ?? '', currency);
    if (nextNums.length) matchedTotal = nextNums[nextNums.length - 1] ?? null;
  }
  const fallbackMax = lines.flatMap((l) => lineAmounts(l, currency)).reduce((max, n) => (n > max ? n : max), 0);
  const amountMinor = matchedTotal ?? fallbackMax;
  const suggestedCategoryId = CATEGORY_RULES.find(([re]) => re.test(rawText))?.[1] ?? 'cat_exp_shopping';
  const confidence = matchedTotal && merchant ? 'high' : amountMinor > 0 ? 'medium' : 'low';
  return { merchant, amountMinor, currency, occurredDate, suggestedCategoryId, confidence };
}
