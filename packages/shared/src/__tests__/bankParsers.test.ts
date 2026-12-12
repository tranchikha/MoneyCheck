import { describe, expect, it } from 'vitest';
import { parseAmountTextToMinor, parseBankNotification } from '../bankParsers';
import { DEFAULT_BANK_PARSER_RULES } from '../bankRules';

describe('bank notification parsers', () => {
  it('parses VCB expense and income notifications with comma/dot VND formats', () => {
    const exp = parseBankNotification({
      packageName: 'com.VCB',
      body: 'SD TK 001100123 -50,000 VND luc 12:30 15/03/2026',
      today: '2026-03-15',
    });
    expect(exp).toMatchObject({
      bankName: 'VCB', type: 'expense', amountMinor: 50000, currency: 'VND',
      categoryId: 'cat_exp_shopping', occurredDate: '2026-03-15',
    });

    const inc = parseBankNotification({
      packageName: 'com.vietcombank.digibank',
      body: 'SD TK 001100123 +1,200,000d luong thang 3',
      today: '2026-03-15',
    });
    expect(inc).toMatchObject({
      bankName: 'VCB', type: 'income', amountMinor: 1200000, currency: 'VND', categoryId: 'cat_inc_salary',
    });
  });

  it('parses TCB, MBBank, and ACB notifications', () => {
    expect(parseBankNotification({ packageName: 'vn.com.techcombank.bb.app', body: 'TK 1903 - VND 120,000', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'TCB', type: 'expense', amountMinor: 120000 });
    expect(parseBankNotification({ packageName: 'com.mbmobile', body: 'TK 0123|GD: -85,000VND', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'MBBank', type: 'expense', amountMinor: 85000 });
    expect(parseBankNotification({ packageName: 'mobile.acb.com.vn', body: 'ACB: TK 123456 + 3.000.000 VND', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'ACB', type: 'income', amountMinor: 3000000 });
  });

  it('parses MoMo and ZaloPay e-wallet notifications', () => {
    expect(parseBankNotification({ packageName: 'com.mservice.momotransfer', body: 'Bạn đã thanh toán 45.000đ tại Highlands', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'MoMo', type: 'expense', amountMinor: 45000, categoryId: 'cat_exp_food' });
    expect(parseBankNotification({ packageName: 'com.mservice.momotransfer', body: 'Bạn đã nhận 500.000đ từ Nguyen A', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'MoMo', type: 'income', amountMinor: 500000, categoryId: 'cat_inc_salary' });
    expect(parseBankNotification({ packageName: 'vn.com.vng.zalopay', body: 'Thanh toán thành công 65.000đ', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'ZaloPay', type: 'expense', amountMinor: 65000 });
    expect(parseBankNotification({ packageName: 'vn.com.vng.zalopay', body: 'Bạn vừa nhận được 250.000đ', today: '2026-03-15' }))
      .toMatchObject({ bankName: 'ZaloPay', type: 'income', amountMinor: 250000 });
  });

  it('returns null for unknown packages, non-transaction alerts, or malformed custom rules', () => {
    expect(DEFAULT_BANK_PARSER_RULES.length).toBe(6);
    expect(parseBankNotification({ packageName: 'com.unknown.app', body: '-50,000 VND' })).toBeNull();
    expect(parseBankNotification({ packageName: 'com.VCB', body: 'Ma OTP cua ban la 123456' })).toBeNull();
    const badRule = [{ ...DEFAULT_BANK_PARSER_RULES[0]!, expensePattern: '[invalid(' }];
    expect(parseBankNotification({ packageName: 'com.VCB', body: '-50,000 VND' }, badRule)).toBeNull();
    expect(parseAmountTextToMinor('12.50', 'USD')).toBe(1250);
    expect(parseAmountTextToMinor('50.000', 'VND')).toBe(50000);
  });
});
