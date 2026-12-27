import type { Db, Logger, StorageService } from '@farmer/core';
import { computePhash, PHASH_ALGO, PHASH256_ALGO } from './phash.js';
import * as repo from './repository.js';

export interface PhashBackfillContext {
  db: Db;
  storage: StorageService;
  logger: Logger;
}

export async function backfillPhashes(
  ctx: PhashBackfillContext,
  opts: { batchSize?: number } = {},
): Promise<{ scanned: number; updated: number; failed: number }> {
  const batchSize = Math.max(1, Math.floor(opts.batchSize ?? 50));
  let scanned = 0;
  let updated = 0;
  let failed = 0;
  let after: { uploadedAt: string; id: string } | undefined;

  for (;;) {
    const rows = await repo.listImagesMissingPhash256(ctx.db, batchSize, after);
    if (rows.length === 0) break;
    for (const row of rows) {
      scanned += 1;
      try {
        const bytes = await ctx.storage.get(row.storage_key);
        const phash = await computePhash(bytes);
        await ctx.db.query(
          `UPDATE mod_vouchers.images
           SET phash = $2, phash_algo = $3, phash_b0 = $4, phash_b1 = $5, phash_b2 = $6, phash_b3 = $7,
               phash_computed_at = now(), phash256 = $8, phash256_algo = $9, phash256_bands = $10
           WHERE id = $1`,
          [row.id, phash.hex, PHASH_ALGO, phash.bands[0], phash.bands[1], phash.bands[2], phash.bands[3],
           phash.hex256, PHASH256_ALGO, phash.bands256],
        );
        updated += 1;
      } catch (err) {
        failed += 1;
        ctx.logger.error({ imageId: row.id, storageKey: row.storage_key, code: (err as { code?: string }).code ?? 'BACKFILL_FAILED' }, 'phash backfill failed');
      }
      after = { uploadedAt: row.uploaded_at, id: row.id };
    }
    if (rows.length < batchSize) break;
  }

  return { scanned, updated, failed };
}
