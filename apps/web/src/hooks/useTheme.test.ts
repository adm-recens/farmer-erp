import { describe, expect, it } from 'vitest';
import { resolveTheme } from './useTheme.js';

describe('resolveTheme', () => {
  it('resolves system to the device preference and keeps explicit choices', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
