import { DDMMYYYY_RE, ISO_DATE_RE } from './constants.js';
import { AppError } from './errors.js';

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function parseDdMmYyyy(input: string): string | null {
  const m = DDMMYYYY_RE.exec(input.trim());
  if (!m) return null;
  const day = Number(m[1]); const month = Number(m[2]); const year = Number(m[3]);
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}
export function formatIsoDate(iso: string): string {
  if (!isValidIsoDate(iso)) throw new AppError('VALIDATION_ERROR', `Invalid ISO date: ${iso}`);
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
