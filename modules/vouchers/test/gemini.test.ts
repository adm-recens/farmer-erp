import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createGeminiExtractor, createSdkGeminiClient, type GeminiClientLike } from '../backend/extraction/gemini';
import { FIXTURE_214 } from '../backend/extraction/fake';

function stubClient(response: string): GeminiClientLike {
  return { async generate() { return response; } };
}

describe('createGeminiExtractor', () => {
  it('parses JSON returned by the client', async () => {
    const extractor = createGeminiExtractor({ model: 'stub-model', client: stubClient(JSON.stringify(FIXTURE_214)), timeoutMs: 1000 });
    const result = await extractor.extract({ bytes: Buffer.from('x'), mime: 'image/jpeg', promptVersion: 'test' });
    expect(result.isVoucher).toBe(true);
    expect(result.voucherNo).toBe('214');
    expect(result.agent?.name).toBe('AHMED SHARIF & BROS');
    expect(result.items?.length).toBe(3);
  });

  it('throws AI_UNAVAILABLE on empty response', async () => {
    const extractor = createGeminiExtractor({ model: 'stub-model', client: stubClient(''), timeoutMs: 1000 });
    await expect(extractor.extract({ bytes: Buffer.from('x'), mime: 'image/jpeg', promptVersion: 'test' }))
      .rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });

  it('throws AI_UNAVAILABLE on non-JSON response', async () => {
    const extractor = createGeminiExtractor({ model: 'stub-model', client: stubClient('not json'), timeoutMs: 1000 });
    await expect(extractor.extract({ bytes: Buffer.from('x'), mime: 'image/jpeg', promptVersion: 'test' }))
      .rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });
});

const live = process.env.LIVE_AI_TEST === '1';
const liveImage = process.env.LIVE_AI_IMAGE ?? 'IMG-20240426-WA0033.jpg';

describe.skipIf(!live)('live gemini smoke', () => {
  it('extracts a real receipt photo via the installed SDK', async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL;
    if (!apiKey || !model) throw new Error('GEMINI_API_KEY and GEMINI_MODEL are required for live smoke');
    const bytes = await readFile(liveImage);
    const extractor = createGeminiExtractor({ model, client: createSdkGeminiClient(apiKey), timeoutMs: 60000 });
    const result = await extractor.extract({ bytes, mime: 'image/jpeg', promptVersion: 'live-smoke' });
    expect(result.isVoucher).toBe(true);
    expect(result.agent?.name?.trim().length ?? 0).toBeGreaterThan(0);
    expect(result.voucherNo?.trim().length ?? 0).toBeGreaterThan(0);
    expect(Array.isArray(result.items) && result.items.length > 0).toBe(true);
  });
});
