import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { AppError } from '@farmer/shared';
import { computePhash, hammingDistanceHex, PHASH_ALGO } from '../backend/phash.js';

const receipts = path.resolve(process.cwd(), 'fixtures/receipts');
const read = (name: string) => readFile(path.join(receipts, name));

describe('computePhash', () => {
  it('returns a stable 16-hex dHash and matching bands', async () => {
    const bytes = await read('IMG-20240426-WA0033.jpg');
    const first = await computePhash(bytes);
    const second = await computePhash(bytes);

    expect(PHASH_ALGO).toBe('dhash64-v1');
    expect(first.hex).toMatch(/^[0-9a-f]{16}$/);
    expect(second.hex).toBe(first.hex);
    expect(first.bands).toEqual([
      parseInt(first.hex.slice(0, 4), 16),
      parseInt(first.hex.slice(4, 8), 16),
      parseInt(first.hex.slice(8, 12), 16),
      parseInt(first.hex.slice(12, 16), 16),
    ]);
  });

  it('matches re-encoded and resized copies of the same photo', async () => {
    const bytes = await read('IMG-20240426-WA0033.jpg');
    const reencoded = await sharp(bytes).jpeg({ quality: 60 }).toBuffer();
    const resized = await sharp(bytes).resize({ width: 600 }).jpeg({ quality: 70 }).toBuffer();

    const original = await computePhash(bytes);
    expect(hammingDistanceHex(original.hex, (await computePhash(reencoded)).hex)).toBeLessThanOrEqual(4);
    expect(hammingDistanceHex(original.hex, (await computePhash(resized)).hex)).toBeLessThanOrEqual(4);
  });

  it('separates different receipt photos', async () => {
    const a = await computePhash(await read('IMG-20240426-WA0033.jpg'));
    const b = await computePhash(await read('IMG-20240615-WA0016.jpg'));
    expect(hammingDistanceHex(a.hex, b.hex)).toBeGreaterThanOrEqual(12);
  });

  it('rejects unreadable bytes', async () => {
    const promise = computePhash(Buffer.from('not an image'));
    await expect(promise).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
    await expect(promise).rejects.toBeInstanceOf(AppError);
  });
});

describe('hammingDistanceHex', () => {
  it('counts differing bits', () => {
    expect(hammingDistanceHex('0000000000000000', '0000000000000000')).toBe(0);
    expect(hammingDistanceHex('0000000000000000', '0000000000000001')).toBe(1);
    expect(hammingDistanceHex('000000000000000f', '0000000000000000')).toBe(4);
  });

  it('rejects malformed hashes', () => {
    expect(() => hammingDistanceHex('abc', '0000000000000000')).toThrow(/16/);
  });
});
