const REDACTED = '[REDACTED]';

const SENSITIVE_KEYS = new Set([
  'amount', 'amountminor', 'reportingamountminor', 'toamountminor', 'principalamountminor',
  'initialbalanceminor', 'balance', 'note', 'walletname', 'personname', 'token', 'accesstoken',
  'refreshtoken', 'idtoken', 'authorization', 'email', 'pin', 'pinhash', 'password', 'secret', 'cookie',
]);

const PREFIX_CURRENCY_RE = /(?:[$€£¥₫]|\b(?:VND|USD|EUR|JPY)\s+)[+-]?\d[\d.,]*/gi;
const SUFFIX_CURRENCY_RE = /[+-]?\d[\d.,]*\s*(?:(?:VND|USD|EUR|JPY)\b|[đ₫])/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

function isSensitiveKey(key: string): boolean {
  const norm = key.toLowerCase().replace(/[_-]/g, '');
  return (
    SENSITIVE_KEYS.has(norm) ||
    norm.endsWith('amountminor') ||
    norm.endsWith('balance') ||
    norm.endsWith('token') ||
    norm.endsWith('secret') ||
    norm.endsWith('password')
  );
}

function scrubString(value: string): string {
  return value
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(EMAIL_RE, '[REDACTED_EMAIL]')
    .replace(PREFIX_CURRENCY_RE, '[REDACTED_AMOUNT]')
    .replace(SUFFIX_CURRENCY_RE, '[REDACTED_AMOUNT]');
}

function walk(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (value instanceof Error) return { name: value.name, message: scrubString(value.message) };
  if (Array.isArray(value)) return value.map((item) => walk(item, seen));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = isSensitiveKey(k) ? REDACTED : walk(v, seen);
  }
  return out;
}

export function scrubFinancialPii(input: unknown): unknown {
  return walk(input, new WeakSet<object>());
}
