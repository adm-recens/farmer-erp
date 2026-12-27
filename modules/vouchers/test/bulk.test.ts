import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from './helpers';
import { createVouchersService } from '../backend/service.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('bulk scan hardening', () => {
  it('rate-limits scan requests with a RATE_LIMITED envelope', async () => {
    const t = await buildTestApp({ env: { SCAN_RATE_LIMIT_PER_MIN: '2' } });
    try {
      await request(t.app).post('/api/v1/vouchers/scan').expect(400);
      await request(t.app).post('/api/v1/vouchers/scan').expect(400);
      const limited = await request(t.app).post('/api/v1/vouchers/scan').expect(429);
      expect(limited.body.error.code).toBe('RATE_LIMITED');
    } finally {
      await t.close();
    }
  });

  it('dedupes concurrent identical image uploads without failing', async () => {
    const t = await buildTestApp();
    try {
      const service = createVouchersService(t.ctx);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => service.storeImage(PNG_1X1, 'receipt.png')),
      );
      expect(results.filter((r) => r.created)).toHaveLength(1);
      expect(new Set(results.map((r) => r.image.id)).size).toBe(1);
    } finally {
      await t.close();
    }
  });

  it('returns existingVoucherId when scanning an already-linked image', async () => {
    const t = await buildTestApp();
    try {
      const first = await request(t.app)
        .post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(201);
      const duplicate = await request(t.app)
        .post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(409);
      expect(duplicate.body.error.code).toBe('DUPLICATE_IMAGE');
      expect(duplicate.body.error.details.existingVoucherId).toBe(first.body.data.id);
    } finally {
      await t.close();
    }
  });


  it('returns 404 when stored image content is missing', async () => {
    const t = await buildTestApp();
    try {
      const upload = await request(t.app)
        .post('/api/v1/images')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(201);
      const imageId = upload.body.data.image.id as string;
      const row = await t.db.query<{ storage_key: string }>(
        'SELECT storage_key FROM mod_vouchers.images WHERE id = $1',
        [imageId],
      );
      await t.ctx.storage.delete(row.rows[0]!.storage_key);
      const missing = await request(t.app).get(`/api/v1/images/${imageId}/content`).expect(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');
    } finally {
      await t.close();
    }
  });

});
