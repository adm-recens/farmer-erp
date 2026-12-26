import Decimal from 'decimal.js';
import { DECIMAL_STRING_RE } from './constants.js';
import { AppError } from './errors.js';

const MoneyDecimal = Decimal.clone({ rounding: Decimal.ROUND_HALF_UP });

export function decimal(value: string | number | Decimal): Decimal {
  try {
    if (typeof value === 'string' && !DECIMAL_STRING_RE.test(value.trim())) throw new Error('bad');
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('bad');
    return new MoneyDecimal(value instanceof Decimal ? value.toString() : value);
  } catch {
    throw new AppError('VALIDATION_ERROR', `Invalid decimal value: ${String(value)}`);
  }
}
export function roundMoney(value: string | number | Decimal): string {
  return decimal(value).toFixed(2);
}
export function multiplyMoney(qty: string, price: string): string {
  return decimal(qty).times(decimal(price)).toFixed(2);
}
export function subtractMoney(a: string, b: string): string {
  return decimal(a).minus(decimal(b)).toFixed(2);
}
export function sumMoney(values: readonly string[]): string {
  return values.reduce((acc, v) => acc.plus(decimal(v)), new MoneyDecimal(0)).toFixed(2);
}
export function moneyDelta(a: string, b: string): string {
  return decimal(a).minus(decimal(b)).toFixed(2);
}
export function withinTolerance(a: string, b: string, tolerancePaise: number): boolean {
  return decimal(a).minus(decimal(b)).abs().times(100).lte(tolerancePaise);
}
export function normalizeDecimalString(raw: string): string | null {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  try { return new MoneyDecimal(cleaned).toFixed(2); } catch { return null; }
}
