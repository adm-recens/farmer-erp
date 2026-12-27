import { describe, expect, it } from 'vitest';
import { decidePhash } from '../backend/duplicate.js';

describe('decidePhash', () => {
  it('blocks at or below the block threshold', () => {
    expect(decidePhash(0, 6, 10)).toBe('block');
    expect(decidePhash(6, 6, 10)).toBe('block');
  });

  it('marks the possible band and allows above the warn threshold', () => {
    expect(decidePhash(7, 6, 10)).toBe('possible');
    expect(decidePhash(10, 6, 10)).toBe('possible');
    expect(decidePhash(11, 6, 10)).toBe('none');
  });
});
