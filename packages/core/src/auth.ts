import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

export interface AuthService {
  pinRequired: boolean;
  cookieName: string;
  verifyPin(pin: string): boolean;
  issueSessionToken(now?: Date): string;
  verifySessionToken(token: string, now?: Date): { sub: 'owner' } | null;
  cookieOptions: { httpOnly: true; sameSite: 'lax'; path: '/'; maxAge: number };
}
const COOKIE_NAME = 'farmer_session';
const SESSION_TTL_SEC = 30 * 24 * 3600;
const PIN_SALT = 'farmerapp-pin-salt-v1';

export function createAuthService(opts: { pin?: string; sessionSecret?: string }): AuthService {
  const pinConfigured = Boolean(opts.pin);
  const secret = opts.sessionSecret;
  if (pinConfigured && (!secret || secret.length < 32)) throw new Error('SESSION_SECRET >= 32 chars required with APP_PIN');
  const storedPinHash = pinConfigured ? scryptSync(opts.pin as string, PIN_SALT, 32) : null;
  return {
    pinRequired: pinConfigured,
    cookieName: COOKIE_NAME,
    verifyPin(pin: string): boolean {
      if (!storedPinHash) return false;
      const candidate = scryptSync(pin, PIN_SALT, 32);
      return timingSafeEqual(storedPinHash, candidate);
    },
    issueSessionToken(now = new Date()): string {
      if (!secret) throw new Error('SESSION_SECRET is not configured');
      const exp = Math.floor(now.getTime() / 1000) + SESSION_TTL_SEC;
      const payload = Buffer.from(JSON.stringify({ sub: 'owner', exp })).toString('base64url');
      const sig = createHmac('sha256', secret).update(payload).digest('base64url');
      return `${payload}.${sig}`;
    },
    verifySessionToken(token: string, now = new Date()): { sub: 'owner' } | null {
      if (!secret) return null;
      const parts = token.split('.');
      if (parts.length !== 2) return null;
      const [payload, sig] = parts as [string, string];
      const expected = createHmac('sha256', secret).update(payload).digest('base64url');
      const a = Buffer.from(sig); const b = Buffer.from(expected);
      if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
      try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string; exp?: number };
        if (data.sub !== 'owner' || typeof data.exp !== 'number') return null;
        if (data.exp <= Math.floor(now.getTime() / 1000)) return null;
        return { sub: 'owner' };
      } catch { return null; }
    },
    cookieOptions: { httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_TTL_SEC * 1000 },
  };
}
