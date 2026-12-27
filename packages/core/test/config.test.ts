import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

const base = { DATABASE_URL: 'postgres://u:p@db:5432/db' };
describe('loadConfig', () => {
  it('applies portable defaults', () => {
    const c = loadConfig(base);
    expect(c.port).toBe(3000);
    expect(c.timezone).toBe('Asia/Kolkata');
    expect(c.enabledModules).toEqual([]);
    expect(c.aiProvider).toBe('disabled');
    expect(c.scanRateLimitPerMin).toBe(120);
    expect(c.imagePhashBlockDistance).toBe(6);
    expect(c.imagePhashWarnDistance).toBe(10);
  });
  it('reads the scan rate limit override', () => {
    const c = loadConfig({ ...base, SCAN_RATE_LIMIT_PER_MIN: '30' });
    expect(c.scanRateLimitPerMin).toBe(30);
  });
  it('requires session secret when PIN set', () => {
    expect(() => loadConfig({ ...base, APP_PIN: '1234' })).toThrow(/SESSION_SECRET/);
  });
  it('rejects inverted phash thresholds', () => {
    expect(() => loadConfig({ ...base, IMAGE_PHASH_BLOCK_DISTANCE: '11', IMAGE_PHASH_WARN_DISTANCE: '10' })).toThrow(/IMAGE_PHASH_BLOCK_DISTANCE/);
  });
  it('rejects fake AI in production', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', AI_PROVIDER: 'fake' })).toThrow(/fake/);
  });
});
