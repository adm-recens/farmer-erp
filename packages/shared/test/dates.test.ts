import { describe, expect, it } from 'vitest';
import { formatIsoDate, isValidIsoDate, parseDdMmYyyy } from '../src/index';

describe('dates', () => {
  it('parses DD/MM/YYYY fixtures', () => {
    expect(parseDdMmYyyy('26/04/2024')).toBe('2024-04-26');
    expect(parseDdMmYyyy('01/04/2024')).toBe('2024-04-01');
    expect(parseDdMmYyyy('31/02/2024')).toBeNull();
  });
  it('formats ascending', () => { expect(formatIsoDate('2024-04-26')).toBe('26/04/2024'); });
  it('validates iso dates', () => { expect(isValidIsoDate('2024-02-29')).toBe(true); expect(isValidIsoDate('2023-02-29')).toBe(false); });
});
