import { describe, expect, it } from 'vitest';
import { parseReceiptOcrText } from '../receiptParser';

describe('parseReceiptOcrText', () => {
  it('parses Vietnamese coffee receipt with total, DD/MM/YYYY date, and food category', () => {
    const raw = [
      'HÓA ĐƠN BÁN HÀNG',
      'HIGHLANDS COFFEE',
      'Ngày: 15/03/2026 09:45',
      'Phin Sua Da x1   45.000',
      'Tra Sen Vang x1  50.000',
      'TẠM TÍNH: 95.000đ',
      'TỔNG CỘNG: 95.000đ',
    ].join('\n');

    expect(parseReceiptOcrText(raw, 'VND', '2026-01-01')).toEqual({
      merchant: 'HIGHLANDS COFFEE',
      amountMinor: 95000,
      currency: 'VND',
      occurredDate: '2026-03-15',
      suggestedCategoryId: 'cat_exp_food',
      confidence: 'high',
    });
  });

  it('parses English USD receipt with ISO date and multi-line total', () => {
    const raw = [
      'RECEIPT',
      'TARGET STORE #104',
      'Date: 2026-04-02',
      'Subtotal $22.00',
      'GRAND TOTAL',
      '$24.50',
    ].join('\n');

    expect(parseReceiptOcrText(raw, 'VND', '2026-01-01')).toEqual({
      merchant: 'TARGET STORE #104',
      amountMinor: 2450,
      currency: 'USD',
      occurredDate: '2026-04-02',
      suggestedCategoryId: 'cat_exp_shopping',
      confidence: 'high',
    });
  });

  it('classifies transport, bills, and health receipts deterministically', () => {
    expect(parseReceiptOcrText('PETROLIMEX\nTHANH TOÁN 150.000đ', 'VND', '2026-03-15').suggestedCategoryId)
      .toBe('cat_exp_transport');
    expect(parseReceiptOcrText('EVN HCMC\nTỔNG TIỀN: 820,000 VND', 'VND', '2026-03-15').suggestedCategoryId)
      .toBe('cat_exp_bills');
    expect(parseReceiptOcrText('NHÀ THUỐC LONG CHÂU\nTỔNG CỘNG 185.000đ', 'VND', '2026-03-15').suggestedCategoryId)
      .toBe('cat_exp_health');
    expect(parseReceiptOcrText('KARAOKE THÁI ANH\n12/12/2026\nThành tiền: 410,667', 'VND', '2026-03-15'))
      .toMatchObject({ amountMinor: 410667, occurredDate: '2026-12-12', suggestedCategoryId: 'cat_exp_entertainment', confidence: 'high' });
  });

  it('assigns medium confidence on fallback max amount and low on unparseable text', () => {
    const medium = parseReceiptOcrText('WINMART\nSua tuoi 35.000\nBanh mi 20.000', 'VND', '2026-03-15');
    expect(medium).toMatchObject({ merchant: 'WINMART', amountMinor: 35000, confidence: 'medium', suggestedCategoryId: 'cat_exp_shopping' });

    const low = parseReceiptOcrText('   ', 'VND', '2026-03-15');
    expect(low).toMatchObject({ merchant: '', amountMinor: 0, occurredDate: '2026-03-15', confidence: 'low' });
  });
});
