import { describe, expect, it } from 'vitest';
import { translate } from '../i18n';
import { scrubFinancialPii } from '../piiScrubber';

describe('scrubFinancialPii & i18n', () => {
  it('recursively redacts sensitive financial and auth keys', () => {
    const payload = {
      screen: 'Transactions',
      tx: { id: 'tx-1', amount: 50000, amountMinor: 50000, note: 'Lunch', walletName: 'VCB', personName: 'Minh' },
      headers: { Authorization: 'Bearer sec', refreshToken: 'rt-1', email: 'a@b.com', pin: '1234', balance: 999 },
    };
    const scrubbed = scrubFinancialPii(payload) as typeof payload;
    expect(scrubbed.screen).toBe('Transactions');
    expect(scrubbed.tx).toEqual({
      id: 'tx-1', amount: '[REDACTED]', amountMinor: '[REDACTED]',
      note: '[REDACTED]', walletName: '[REDACTED]', personName: '[REDACTED]',
    });
    expect(scrubbed.headers).toEqual({
      Authorization: '[REDACTED]', refreshToken: '[REDACTED]',
      email: '[REDACTED]', pin: '[REDACTED]', balance: '[REDACTED]',
    });
  });

  it('masks currency amounts, emails, and bearer tokens inside strings', () => {
    const msg = 'Failed saving 50,000 VND and $12.99 (100.000đ) for alice@mail.com with Bearer abc.def';
    const out = scrubFinancialPii(msg) as string;
    expect(out).not.toContain('50,000');
    expect(out).not.toContain('12.99');
    expect(out).not.toContain('100.000');
    expect(out).not.toContain('alice@mail.com');
    expect(out).not.toContain('abc.def');
    expect(out).toContain('[REDACTED_AMOUNT]');
    expect(out).toContain('[REDACTED_EMAIL]');
  });

  it('handles circular references, Error objects, and vi/en translations', () => {
    const cyclic: Record<string, unknown> = { ok: true };
    cyclic.self = cyclic;
    expect((scrubFinancialPii(cyclic) as Record<string, unknown>).self).toBe('[Circular]');
    const errOut = scrubFinancialPii(new Error('Charge failed for $99.50')) as { message: string };
    expect(errOut.message).toBe('Charge failed for [REDACTED_AMOUNT]');
    expect(translate('vi', 'tabs.home')).toBe('Tổng quan');
    expect(translate('en', 'tabs.home')).toBe('Overview');
  });
});
