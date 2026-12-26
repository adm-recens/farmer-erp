import { describe, expect, it, vi, afterEach } from 'vitest';
import { ApiError, apiRequest, idempotencyKey } from './client.js';
import { userMessage } from './errors.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('returns data from an ok envelope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { x: 1 } }), { status: 200 })));
    await expect(apiRequest('/v1/x')).resolves.toEqual({ x: 1 });
  });

  it('throws ApiError with code, status, and requestId from an error envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: 'DUPLICATE_VOUCHER', message: 'dup', requestId: 'r1' } }),
          { status: 409 },
        ),
      ),
    );
    const err = await apiRequest('/v1/x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'DUPLICATE_VOUCHER', status: 409, requestId: 'r1' });
  });

  it('maps known error codes to user messages', () => {
    expect(userMessage(new ApiError('AI_DISABLED', 'x', 503))).toBe('AI is disabled. Enter manually.');
  });
});

describe('idempotencyKey', () => {
  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' });
    expect(idempotencyKey()).toBe('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  });

  it('falls back to a UUIDv4 when randomUUID is unavailable (insecure context)', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = i;
        return bytes;
      },
    });
    expect(idempotencyKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
