import { describe, expect, it } from 'vitest';
import {
  BULK_MAX_FILE_BYTES,
  BULK_MAX_ITEMS,
} from './bulkConfig.js';
import {
  classifySelection,
  fileFingerprint,
  mapWithConcurrency,
} from './bulkQueue.js';

function fakeFile(partial: Partial<File> & { name: string }): File {
  return {
    name: partial.name,
    size: partial.size ?? 1024,
    type: partial.type ?? 'image/jpeg',
    lastModified: partial.lastModified ?? 1,
  } as File;
}

describe('fileFingerprint', () => {
  it('combines name, size, and lastModified', () => {
    expect(fileFingerprint(fakeFile({ name: 'a.jpg', size: 12, lastModified: 34 }))).toBe('a.jpg:12:34');
  });
});

describe('classifySelection', () => {
  it('rejects non-images, oversize files, and duplicates', () => {
    const existing = new Set([fileFingerprint(fakeFile({ name: 'dup.jpg', size: 10, lastModified: 1 }))]);
    const result = classifySelection(
      [
        fakeFile({ name: 'ok.jpg' }),
        fakeFile({ name: 'notes.txt', type: 'text/plain' }),
        fakeFile({ name: 'big.jpg', size: BULK_MAX_FILE_BYTES + 1 }),
        fakeFile({ name: 'dup.jpg', size: 10, lastModified: 1 }),
        fakeFile({ name: 'ok.jpg' }),
      ],
      existing,
      BULK_MAX_ITEMS,
    );
    expect(result.accepted.map((f) => f.name)).toEqual(['ok.jpg']);
    expect(result.skippedType).toEqual(['notes.txt']);
    expect(result.skippedSize).toEqual(['big.jpg']);
    expect(result.skippedDuplicate).toEqual(['dup.jpg', 'ok.jpg']);
    expect(result.truncated).toBe(0);
  });

  it('accepts a known extension when MIME type is empty', () => {
    const result = classifySelection([fakeFile({ name: 'photo.JPG', type: '' })], new Set(), BULK_MAX_ITEMS);
    expect(result.accepted).toHaveLength(1);
  });

  it('keeps the first 25 and reports truncation', () => {
    const files = Array.from({ length: 26 }, (_, i) => fakeFile({ name: `r-${i}.jpg`, lastModified: i }));
    const result = classifySelection(files, new Set(), 25);
    expect(result.accepted).toHaveLength(25);
    expect(result.truncated).toBe(1);
  });
});

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('mapWithConcurrency', () => {
  it('never exceeds the limit and preserves input order', async () => {
    const gates = Array.from({ length: 5 }, () => deferred<number>());
    let active = 0;
    let maxActive = 0;
    const run = mapWithConcurrency([0, 1, 2, 3, 4], 2, async (item) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      const value = await gates[item]!.promise;
      active -= 1;
      return value;
    });

    await Promise.resolve();
    expect(maxActive).toBe(2);
    for (let i = 0; i < gates.length; i += 1) gates[i]!.resolve(i * 10);
    await expect(run).resolves.toEqual([0, 10, 20, 30, 40]);
    expect(maxActive).toBe(2);
  });

  it('returns an empty array without starting work', async () => {
    await expect(mapWithConcurrency([], 2, async () => 1)).resolves.toEqual([]);
  });

  it('rejects when the worker rejects', async () => {
    await expect(
      mapWithConcurrency([1], 1, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
