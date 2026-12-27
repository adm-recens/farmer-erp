import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { AppError } from '@farmer/shared';
import { buildTestApp } from './helpers';
import { createFakeExtractor, FIXTURE_214 } from '../backend/extraction/fake';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

interface RunRow { status: 'success' | 'failed'; voucher_id: string | null; image_id: string; error_code: string | null; }

describe('voucher scan', () => {
  it('extracts a fake voucher into a draft and records a success run', async () => {
    const t = await buildTestApp({ extractor: createFakeExtractor() });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png').expect(201);
      const data = res.body.data;
      expect(data).toMatchObject({
        status: 'draft', source: 'ai', totalQty: '8.00', grossTotal: '14580.00', deductionsTotal: '1956.60',
        grandTotal: '12624.00', computedGrandTotal: '12623.40', roundingDelta: '0.60',
      });
      expect(data.warnings.map((w: { code: string }) => w.code)).not.toContain('UNLABELED_DEDUCTION');
      expect(typeof data.image.id).toBe('string');
      expect(data.confidence.overall).toBeGreaterThan(0.7);
      expect(data.confidence.fields.voucherNo).toBe(0.98);

      const list = await request(t.app).get('/api/v1/vouchers?status=draft').expect(200);
      expect(list.body.data[0].extractionConfidence).toBe(data.confidence.overall);

      const update = await request(t.app).patch(`/api/v1/vouchers/${data.id}`)
        .send({
          voucherNo: '214', voucherDate: '2024-04-26',
          agentName: 'AHMED SHARIF & BROS', agentAddress: 'X', agentPhone: '1',
          supplierName: 'TK', grandTotal: '12624.00', notes: '',
          items: [{ qty: '3', price: '2100' }], deductions: [],
        })
        .expect(200);
      expect(update.body.data.confidence).toEqual(data.confidence);

      const runs = await t.db.query<RunRow>('SELECT status, voucher_id, image_id, error_code FROM mod_vouchers.extraction_runs');
      expect(runs.rows).toHaveLength(1);
      expect(runs.rows[0]!.status).toBe('success');
      expect(runs.rows[0]!.voucher_id).toBe(data.id);
      expect(runs.rows[0]!.image_id).toBe(data.image.id);
    } finally { await t.close(); }
  });

  it('rejects a non-voucher, keeps the image for manual entry, and records a failed run', async () => {
    const t = await buildTestApp({ extractor: createFakeExtractor([{ isVoucher: false }]) });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png').expect(422);
      expect(res.body.error.code).toBe('NOT_A_VOUCHER');
      const imageId = res.body.error.details.imageId;
      expect(typeof imageId).toBe('string');

      const reuse = await request(t.app).post('/api/v1/images').attach('image', PNG_1X1, 'receipt.png').expect(200);
      expect(reuse.body.data.image.id).toBe(imageId);

      const runs = await t.db.query<RunRow>('SELECT status, voucher_id, image_id, error_code FROM mod_vouchers.extraction_runs');
      expect(runs.rows).toHaveLength(1);
      expect(runs.rows[0]!.status).toBe('failed');
      expect(runs.rows[0]!.voucher_id).toBeNull();
      expect(runs.rows[0]!.error_code).toBe('NOT_A_VOUCHER');
      expect(runs.rows[0]!.image_id).toBe(imageId);
    } finally { await t.close(); }
  });

  it('retries a transient failure and records one failed plus one success run', async () => {
    const t = await buildTestApp({ extractor: createFakeExtractor([new AppError('AI_UNAVAILABLE', 'transient'), FIXTURE_214]) });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png').expect(201);
      expect(typeof res.body.data.id).toBe('string');

      const runs = await t.db.query<RunRow>('SELECT status, voucher_id, image_id, error_code FROM mod_vouchers.extraction_runs');
      expect(runs.rows).toHaveLength(2);
      expect(runs.rows.filter((r) => r.status === 'failed')).toHaveLength(1);
      expect(runs.rows.filter((r) => r.status === 'success')).toHaveLength(1);
    } finally { await t.close(); }
  });

  it('returns 502 AI_UNAVAILABLE after exhausting AI_MAX_ATTEMPTS', async () => {
    const t = await buildTestApp({
      env: { AI_MAX_ATTEMPTS: '2' },
      extractor: createFakeExtractor([new AppError('AI_UNAVAILABLE', 'down'), new AppError('AI_UNAVAILABLE', 'down')]),
    });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png').expect(502);
      expect(res.body.error.code).toBe('AI_UNAVAILABLE');
      expect(typeof res.body.error.details.imageId).toBe('string');

      const runs = await t.db.query<RunRow>('SELECT status, voucher_id, image_id, error_code FROM mod_vouchers.extraction_runs');
      expect(runs.rows).toHaveLength(2);
      expect(runs.rows.every((r) => r.status === 'failed')).toBe(true);
      expect(runs.rows.every((r) => r.error_code === 'AI_UNAVAILABLE')).toBe(true);
    } finally { await t.close(); }
  });

  it('returns 503 AI_DISABLED when no extractor is configured and AI is disabled', async () => {
    const t = await buildTestApp({ env: { AI_PROVIDER: 'disabled' } });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', PNG_1X1, 'receipt.png').expect(503);
      expect(res.body.error.code).toBe('AI_DISABLED');
    } finally { await t.close(); }
  });

  it('rejects scanning a photo already attached to a voucher with 409 DUPLICATE_IMAGE', async () => {
    const t = await buildTestApp({ extractor: createFakeExtractor() });
    try {
      await request(t.app).post('/api/v1/vouchers/scan').attach('image', PNG_1X1, 'receipt.png').expect(201);
      const dup = await request(t.app).post('/api/v1/vouchers/scan').attach('image', PNG_1X1, 'receipt.png').expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE_IMAGE');
    } finally { await t.close(); }
  });

  it('accepts both the extractor and legacy moduleOpts build options', async () => {
    const t = await buildTestApp({ extractor: createFakeExtractor([{ isVoucher: false }]) });
    try {
      const res = await request(t.app).post('/api/v1/vouchers/scan').attach('image', PNG_1X1, 'receipt.png').expect(422);
      expect(res.body.error.code).toBe('NOT_A_VOUCHER');
    } finally { await t.close(); }

    const t2 = await buildTestApp({ moduleOpts: { extractor: createFakeExtractor([{ isVoucher: false }]) } });
    try {
      const res = await request(t2.app).post('/api/v1/vouchers/scan').attach('image', PNG_1X1, 'receipt.png').expect(422);
      expect(res.body.error.code).toBe('NOT_A_VOUCHER');
    } finally { await t2.close(); }
  });
});
