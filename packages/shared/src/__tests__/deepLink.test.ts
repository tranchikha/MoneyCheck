import { describe, expect, it } from 'vitest';
import { buildQuickAddDeepLink, parseQuickAddDeepLink } from '../deepLink';

describe('quick-add deep links', () => {
  it('parses VND quick-add deep links with note and categoryId', () => {
    const url = 'moneycheck://quick-add?amount=50000&type=expense&note=Bun%20bo%20Hue&currency=VND&categoryId=cat_exp_food';
    expect(parseQuickAddDeepLink(url)).toEqual({
      amountMinor: 50000,
      type: 'expense',
      currency: 'VND',
      note: 'Bun bo Hue',
      categoryId: 'cat_exp_food',
    });
  });

  it('defaults type to expense and currency to VND, and parses USD decimals cleanly', () => {
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=45,000')).toEqual({
      amountMinor: 45000,
      type: 'expense',
      currency: 'VND',
    });
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=12.50&type=income&currency=usd&occurredDate=2026-03-15')).toEqual({
      amountMinor: 1250,
      type: 'income',
      currency: 'USD',
      occurredDate: '2026-03-15',
    });
  });

  it('round-trips buildQuickAddDeepLink -> parseQuickAddDeepLink for VND and USD', () => {
    const vnd = {
      amountMinor: 125000,
      type: 'expense' as const,
      currency: 'VND' as const,
      note: 'Coffee with team',
      categoryId: 'cat_exp_food',
      walletId: 'wallet_cash',
      occurredDate: '2026-03-20',
    };
    expect(parseQuickAddDeepLink(buildQuickAddDeepLink(vnd))).toEqual(vnd);

    const usd = { amountMinor: 1995, type: 'income' as const, currency: 'USD' as const, note: 'Refund' };
    const built = buildQuickAddDeepLink(usd);
    expect(built).toContain('amount=19.95');
    expect(parseQuickAddDeepLink(built)).toEqual(usd);
  });

  it('rejects invalid schemes, routes, amounts, currencies, types, and dates', () => {
    expect(parseQuickAddDeepLink('https://example.com/quick-add?amount=50000')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://settings?amount=50000')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=0')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=-500')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=500&currency=BTC')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=500&type=transfer')).toBeNull();
    expect(parseQuickAddDeepLink('moneycheck://quick-add?amount=500&occurredDate=2026-02-30')).toBeNull();
    expect(() => buildQuickAddDeepLink({ amountMinor: 0, type: 'expense', currency: 'VND' })).toThrow();
  });
});
