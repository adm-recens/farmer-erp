import { describe, expect, it } from 'vitest';
import { createAuthService } from '../src/auth';

describe('auth', () => {
  it('verifies PIN and round-trips session token', () => {
    const auth = createAuthService({ pin: '1234', sessionSecret: 'x'.repeat(32) });
    expect(auth.pinRequired).toBe(true);
    expect(auth.verifyPin('1234')).toBe(true);
    expect(auth.verifyPin('9999')).toBe(false);
    const token = auth.issueSessionToken(new Date('2026-01-01T00:00:00Z'));
    expect(auth.verifySessionToken(token, new Date('2026-01-02T00:00:00Z'))).toEqual({ sub: 'owner' });
    expect(auth.verifySessionToken(token, new Date('2026-03-01T00:00:00Z'))).toBeNull();
  });
  it('disables auth when no PIN configured', () => {
    const auth = createAuthService({});
    expect(auth.pinRequired).toBe(false);
    expect(auth.verifyPin('anything')).toBe(false);
  });
});
