import { describe, expect, it } from 'vitest';
import { buildTestApp } from './helpers.js';
import * as repo from '../backend/repository.js';

const zeros = { totalQty: '0', grossTotal: '0', deductionsTotal: '0', computedGrandTotal: '0', grandTotal: '0', roundingDelta: '0' };

async function insertImage(
  t: Awaited<ReturnType<typeof buildTestApp>>,
  suffix: string,
  phash?: { hex: string; bands: [number, number, number, number] },
) {
  return repo.insertImage(t.db, {
    storageKey: `image-${suffix}.jpg`,
    originalFilename: `image-${suffix}.jpg`,
    mime: 'image/jpeg',
    sizeBytes: 100,
    sha256: `sha-${suffix}`,
    width: 100,
    height: 100,
    phash: phash?.hex,
    phashAlgo: phash ? 'dhash64-v1' : undefined,
    bands: phash?.bands,
  });
}

async function insertVoucher(t: Awaited<ReturnType<typeof buildTestApp>>, imageId: string, voucherNo: string, deleted = false) {
  const agent = await repo.upsertAgent(t.db, 'Agent A', '', '');
  const supplier = await repo.upsertSupplier(t.db, 'Supplier A');
  const voucher = await repo.insertVoucher(t.db, {
    voucherNo,
    voucherDate: '2024-04-26',
    agentId: agent.id,
    supplierId: supplier.id,
    status: 'draft',
    source: 'manual',
    imageId,
    notes: '',
    totals: zeros,
    items: [],
    deductions: [],
  });
  if (deleted) {
    await t.db.query('UPDATE mod_vouchers.vouchers SET deleted_at = now() WHERE id = $1', [voucher.id]);
  }
  return voucher;
}

describe('image phash schema and repository', () => {
  it('adds hash columns and band indexes', async () => {
    const t = await buildTestApp();
    try {
      const columns = await t.db.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'mod_vouchers' AND table_name = 'images'
           AND column_name = ANY($1) ORDER BY column_name`,
        [['phash', 'phash_algo', 'phash_b0', 'phash_b1', 'phash_b2', 'phash_b3', 'phash_computed_at']],
      );
      expect(columns.rows.map((row) => row.column_name)).toEqual([
        'phash', 'phash_algo', 'phash_b0', 'phash_b1', 'phash_b2', 'phash_b3', 'phash_computed_at',
      ]);
      const indexes = await t.db.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes
         WHERE schemaname = 'mod_vouchers' AND tablename = 'images' AND indexname LIKE 'images_phash_b%_idx'`,
      );
      expect(indexes.rows.map((row) => row.indexname).sort()).toEqual([
        'images_phash_b0_idx', 'images_phash_b1_idx', 'images_phash_b2_idx', 'images_phash_b3_idx',
      ]);
    } finally {
      await t.close();
    }
  });

  it('adds nullable extraction-confidence columns', async () => {
    const t = await buildTestApp();
    try {
      const columns = await t.db.query<{ column_name: string; is_nullable: string }>(
        `SELECT column_name, is_nullable FROM information_schema.columns
         WHERE table_schema = 'mod_vouchers' AND table_name = 'vouchers'
           AND column_name = ANY($1) ORDER BY column_name`,
        [['extraction_confidence', 'field_confidence']],
      );
      expect(columns.rows).toEqual([
        { column_name: 'extraction_confidence', is_nullable: 'YES' },
        { column_name: 'field_confidence', is_nullable: 'YES' },
      ]);
    } finally {
      await t.close();
    }
  });

  it('adds phash256 storage and a GIN band index', async () => {
    const t = await buildTestApp();
    try {
      const columns = await t.db.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'mod_vouchers' AND table_name = 'images'
           AND column_name = ANY($1) ORDER BY column_name`,
        [['phash256', 'phash256_algo', 'phash256_bands']],
      );
      expect(columns.rows.map((row) => row.column_name)).toEqual(['phash256', 'phash256_algo', 'phash256_bands']);
      const indexes = await t.db.query<{ indexname: string }>(
        `SELECT indexname FROM pg_indexes
         WHERE schemaname = 'mod_vouchers' AND tablename = 'images'
           AND indexname = 'images_phash256_bands_gin'`,
      );
      expect(indexes.rows).toEqual([{ indexname: 'images_phash256_bands_gin' }]);
    } finally {
      await t.close();
    }
  });

  it('finds the nearest active 256-bit hash and ignores deleted vouchers', async () => {
    const t = await buildTestApp();
    try {
      const incoming = '0'.repeat(64);
      const near = '0'.repeat(62) + '0f';
      const bands = [0, ...Array.from({ length: 15 }, () => 0)];
      const image = await insertImage(t, 'phash256', { hex: '0000000000000000', bands: [0, 0, 0, 0] });
      await t.db.query('UPDATE mod_vouchers.images SET phash256=$2, phash256_algo=$3, phash256_bands=$4 WHERE id=$1', [image.id, near, 'dhash256-v1', bands]);
      await insertVoucher(t, image.id, '256');
      const closest = await repo.findClosestActiveImage256(t.db, incoming, bands, 15);
      expect(closest).toMatchObject({ imageId: image.id, voucherNo: '256', distance: 4 });

      const tooFar = await repo.findClosestActiveImage256(t.db, incoming, bands, 3);
      expect(tooFar).toBeUndefined();
    } finally {
      await t.close();
    }
  });

  it('finds active-voucher candidates by any band and ignores soft-deleted or null hashes', async () => {
    const t = await buildTestApp();
    try {
      const activeImage = await insertImage(t, 'active', { hex: 'aaaa0000bbbb0001', bands: [0xaaaa, 0, 0xbbbb, 1] });
      const nullImage = await insertImage(t, 'null');
      const deletedImage = await insertImage(t, 'deleted', { hex: 'cccc0000dddd0002', bands: [0xcccc, 0, 0xdddd, 2] });
      await insertVoucher(t, activeImage.id, '100');
      await insertVoucher(t, deletedImage.id, '101', true);

      const byFirstBand = await repo.findImageCandidatesByBands(t.db, [0xaaaa, 0xffff, 0xffff, 0xffff]);
      expect(byFirstBand).toHaveLength(1);
      expect(byFirstBand[0]).toMatchObject({
        imageId: activeImage.id,
        phash: 'aaaa0000bbbb0001',
        voucherNo: '100',
        voucherDate: '2024-04-26',
        supplierName: 'Supplier A',
      });

      const bySecondBand = await repo.findImageCandidatesByBands(t.db, [0xffff, 0, 0xffff, 0xffff]);
      expect(bySecondBand.map((row) => row.imageId)).toEqual([activeImage.id]);
      const byThirdBand = await repo.findImageCandidatesByBands(t.db, [0xffff, 0xffff, 0xbbbb, 0xffff]);
      expect(byThirdBand.map((row) => row.imageId)).toEqual([activeImage.id]);
      const byFourthBand = await repo.findImageCandidatesByBands(t.db, [0xffff, 0xffff, 0xffff, 1]);
      expect(byFourthBand.map((row) => row.imageId)).toEqual([activeImage.id]);

      const deletedOnly = await repo.findImageCandidatesByBands(t.db, [0xcccc, 0xffff, 0xffff, 0xffff]);
      expect(deletedOnly).toEqual([]);

      expect(nullImage.phash).toBeNull();
    } finally {
      await t.close();
    }
  });

  it('computes the closest active image distance in SQL', async () => {
    const t = await buildTestApp();
    try {
      const image = await insertImage(t, 'close', { hex: '000000000000000f', bands: [0, 0, 0, 15] });
      const voucher = await insertVoucher(t, image.id, '77');
      const closest = await repo.findClosestActiveImage(t.db, '0000000000000000');
      expect(closest).toMatchObject({
        imageId: image.id,
        voucherId: voucher.id,
        voucherNo: '77',
        distance: 4,
      });
    } finally {
      await t.close();
    }
  });

  it('returns voucher summary for an exact image lookup', async () => {
    const t = await buildTestApp();
    try {
      const image = await insertImage(t, 'exact', { hex: '0000000000000000', bands: [0, 0, 0, 0] });
      const voucher = await insertVoucher(t, image.id, '214');
      await expect(repo.findActiveVoucherByImage(t.db, image.id)).resolves.toEqual({
        id: voucher.id,
        voucherNo: '214',
        voucherDate: '2024-04-26',
        supplierName: 'Supplier A',
      });
    } finally {
      await t.close();
    }
  });

  it('respects the candidate limit and lists rows missing hashes', async () => {
    const t = await buildTestApp();
    try {
      const first = await insertImage(t, 'one', { hex: '1111111111111111', bands: [0x1111, 0x1111, 0x1111, 0x1111] });
      const second = await insertImage(t, 'two', { hex: '1111111111111112', bands: [0x1111, 0x1111, 0x1111, 0x1112] });
      await insertImage(t, 'null');
      await insertVoucher(t, first.id, '1');
      await insertVoucher(t, second.id, '2');
      const limited = await repo.findImageCandidatesByBands(t.db, [0x1111, 0xffff, 0xffff, 0xffff], 1);
      expect(limited).toHaveLength(1);

      const missing = await repo.listImagesMissingPhash(t.db, 10);
      expect(missing.map((row) => row.storage_key)).toEqual(['image-null.jpg']);
    } finally {
      await t.close();
    }
  });
});
