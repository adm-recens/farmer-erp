import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildTestApp } from './helpers.js';
import * as repo from '../backend/repository.js';
import { backfillPhashes } from '../backend/phashBackfill.js';

async function seedImage(t: Awaited<ReturnType<typeof buildTestApp>>, suffix: string, withFile: boolean) {
  const bytes = await readFile(path.resolve(process.cwd(), 'fixtures/receipts', 'IMG-20240426-WA0033.jpg'));
  const storageKey = withFile
    ? (await t.ctx.storage.put(bytes, 'jpg')).storageKey
    : '00000000-0000-4000-8000-000000000000.jpg';
  return repo.insertImage(t.db, {
    storageKey,
    originalFilename: `${suffix}.jpg`,
    mime: 'image/jpeg',
    sizeBytes: bytes.length,
    sha256: `backfill-${suffix}`,
    width: 100,
    height: 100,
  });
}

describe('backfillPhashes', () => {
  it('hashes images once and is idempotent', async () => {
    const t = await buildTestApp();
    try {
      const a = await seedImage(t, 'a', true);
      const b = await seedImage(t, 'b', true);
      const first = await backfillPhashes({ db: t.db, storage: t.ctx.storage, logger: t.ctx.logger }, { batchSize: 1 });
      expect(first).toEqual({ scanned: 2, updated: 2, failed: 0 });

      const rows = await t.db.query<{ id: string; phash: string | null; phash_algo: string | null; phash256: string | null; phash256_algo: string | null }>(
        `SELECT id, phash, phash_algo, phash256, phash256_algo FROM mod_vouchers.images WHERE id = ANY($1) ORDER BY id`,
        [[a.id, b.id]],
      );
      for (const row of rows.rows) {
        expect(row.phash).toMatch(/^[0-9a-f]{16}$/);
        expect(row.phash_algo).toBe('dhash64-v1');
        expect(row.phash256).toMatch(/^[0-9a-f]{64}$/);
        expect(row.phash256_algo).toBe('dhash256-v1');
      }

      const second = await backfillPhashes({ db: t.db, storage: t.ctx.storage, logger: t.ctx.logger });
      expect(second).toEqual({ scanned: 0, updated: 0, failed: 0 });
    } finally {
      await t.close();
    }
  });

  it('reports missing files and leaves them null for a later retry', async () => {
    const t = await buildTestApp();
    try {
      const image = await seedImage(t, 'missing', false);
      const result = await backfillPhashes({ db: t.db, storage: t.ctx.storage, logger: t.ctx.logger }, { batchSize: 1 });
      expect(result).toEqual({ scanned: 1, updated: 0, failed: 1 });

      const row = await t.db.query<{ phash256: string | null }>(
        'SELECT phash256 FROM mod_vouchers.images WHERE id = $1', [image.id]);
      expect(row.rows[0]?.phash256).toBeNull();

      const retry = await backfillPhashes({ db: t.db, storage: t.ctx.storage, logger: t.ctx.logger }, { batchSize: 1 });
      expect(retry).toEqual({ scanned: 1, updated: 0, failed: 1 });
    } finally {
      await t.close();
    }
  });
});
