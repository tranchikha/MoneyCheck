import { describe, expect, it } from 'vitest';
import { appendCalculatorToken, evaluateCalculatorExpression } from '../index';

describe('evaluateCalculatorExpression', () => {
  it('respects operator precedence and left-to-right associativity', () => {
    expect(evaluateCalculatorExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateCalculatorExpression('20 - 12 / 4 + 1')).toBe(18);
    expect(evaluateCalculatorExpression('100 - 30 - 20')).toBe(50);
    expect(evaluateCalculatorExpression('100 / 4 / 5')).toBe(5);
    expect(evaluateCalculatorExpression('(2 + 3) * 4')).toBe(20);
  });

  it('supports Unicode multiply (×) and divide (÷) symbols', () => {
    expect(evaluateCalculatorExpression('35000 × 3')).toBe(105000);
    expect(evaluateCalculatorExpression('150000 ÷ 3')).toBe(50000);
    expect(evaluateCalculatorExpression('50000 + 25000 × 2 ÷ 5')).toBe(60000);
  });

  it('handles decimals, leading unary minus, and rounds to 4 decimal places', () => {
    expect(evaluateCalculatorExpression('0.1 + 0.2')).toBe(0.3);
    expect(evaluateCalculatorExpression('10 / 3')).toBe(3.3333);
    expect(evaluateCalculatorExpression('-50 + 20')).toBe(-30);
    expect(evaluateCalculatorExpression('-12.5 * 2')).toBe(-25);
    expect(evaluateCalculatorExpression('10 * -2')).toBe(-20);
    expect(evaluateCalculatorExpression('-0')).toBe(0);
    expect(Object.is(evaluateCalculatorExpression('-0'), 0)).toBe(true);
  });

  it('returns null on division by zero and invalid expressions', () => {
    expect(evaluateCalculatorExpression('100 / 0')).toBeNull();
    expect(evaluateCalculatorExpression('100 ÷ (5 - 5)')).toBeNull();
    expect(evaluateCalculatorExpression('')).toBeNull();
    expect(evaluateCalculatorExpression('   ')).toBeNull();
    expect(evaluateCalculatorExpression('50 +')).toBeNull();
    expect(evaluateCalculatorExpression('50 ++ 10')).toBeNull();
    expect(evaluateCalculatorExpression('50 */ 10')).toBeNull();
    expect(evaluateCalculatorExpression('12.3.4')).toBeNull();
    expect(evaluateCalculatorExpression('.')).toBeNull();
    expect(evaluateCalculatorExpression('alert(1)')).toBeNull();
    expect(evaluateCalculatorExpression('(5 + 2')).toBeNull();
  });
});

describe('appendCalculatorToken', () => {
  it('handles digits and 000 shortcut cleanly', () => {
    let expr = '0';
    expr = appendCalculatorToken(expr, '5');
    expect(expr).toBe('5');
    expr = appendCalculatorToken(expr, '0');
    expect(expr).toBe('50');
    expr = appendCalculatorToken(expr, '000');
    expect(expr).toBe('50000');

    // 000 on zero stays 0
    expect(appendCalculatorToken('0', '000')).toBe('0');
    // 000 after operator appends single 0
    expect(appendCalculatorToken('50+', '000')).toBe('50+0');
    // 000 after non-zero second operand appends 000
    expect(appendCalculatorToken('50000+35', '000')).toBe('50000+35000');
  });

  it('handles decimal points without duplicates', () => {
    expect(appendCalculatorToken('0', '.')).toBe('0.');
    expect(appendCalculatorToken('12', '.')).toBe('12.');
    expect(appendCalculatorToken('12.', '.')).toBe('12.');
    expect(appendCalculatorToken('12.5', '.')).toBe('12.5');
    expect(appendCalculatorToken('12.5+', '.')).toBe('12.5+0.');
    expect(appendCalculatorToken('12.5+3', '.')).toBe('12.5+3.');
  });

  it('handles chained operators, backspace, clear, and evaluation', () => {
    let expr = '0';
    for (const token of ['3', '5', '000', '+', '5', '0', '000', '=']) {
      expr = appendCalculatorToken(expr, token);
    }
    expect(expr).toBe('85000');

    // Replace trailing operator instead of duplicating
    expect(appendCalculatorToken('50+', '-')).toBe('50-');
    expect(appendCalculatorToken('50×', '÷')).toBe('50/');
    expect(appendCalculatorToken('50.', '+')).toBe('50+');

    // Backspace & clear
    expect(appendCalculatorToken('50+25', 'BS')).toBe('50+2');
    expect(appendCalculatorToken('5', 'BS')).toBe('0');
    expect(appendCalculatorToken('-5', 'BS')).toBe('0');
    expect(appendCalculatorToken('50+25', 'C')).toBe('0');

    // Division by zero leaves expression intact on '='
    expect(appendCalculatorToken('10/0', '=')).toBe('10/0');
  });
});
