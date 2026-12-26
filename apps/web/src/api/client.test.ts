import { describe, expect, it, vi, afterEach } from 'vitest';
import { ApiError, apiRequest } from './client.js';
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
