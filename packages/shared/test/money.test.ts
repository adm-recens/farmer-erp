import { describe, expect, it } from 'vitest';
import { multiplyMoney, normalizeDecimalString, roundMoney, sumMoney, withinTolerance } from '../src/index';

describe('money', () => {
  it('multiplies qty and price with half-up 2dp', () => {
    expect(multiplyMoney('3', '2100')).toBe('6300.00');
    expect(multiplyMoney('1', '1100.00')).toBe('1100.00');
  });
  it('sums decimal strings exactly', () => {
    expect(sumMoney(['583.20', '729.00', '58.40', '146.00', '440.00'])).toBe('1956.60');
  });
  it('rounds half up', () => { expect(roundMoney('2.345')).toBe('2.35'); });
  it('normalizes dirty receipt numbers', () => {
    expect(normalizeDecimalString('₹ 14,580.00')).toBe('14580.00');
    expect(normalizeDecimalString('abc')).toBeNull();
  });
  it('compares tolerance in paise', () => {
    expect(withinTolerance('12624.00', '12623.40', 100)).toBe(true);
    expect(withinTolerance('12624.00', '12622.40', 100)).toBe(false);
  });
});
