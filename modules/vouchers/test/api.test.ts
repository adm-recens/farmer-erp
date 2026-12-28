import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { buildTestApp } from './helpers';
import * as repo from '../backend/repository.js';
import { bandsFromHex256, computePhash } from '../backend/phash.js';

const fixture = (name: string) => readFile(path.resolve(process.cwd(), 'fixtures/receipts', name));

function flipHashBits(hex: string, bits: number): string {
  const buffer = Buffer.from(hex, 'hex');
  for (let i = 0; i < bits; i += 1) buffer[Math.floor(i / 8)]! ^= 1 << (7 - (i % 8));
  return buffer.toString('hex');
}

async function seedNearImage(t: Awaited<ReturnType<typeof buildTestApp>>, hex256: string, hex64: string, bands: [number, number, number, number]) {
  const image = await repo.insertImage(t.db, {
    storageKey: `near-${hex256.slice(0, 8)}.jpg`,
    originalFilename: 'near.jpg',
    mime: 'image/jpeg',
    sizeBytes: 100,
    sha256: `near-${hex256}`,
    width: 100,
    height: 100,
    phash: hex64,
    phashAlgo: 'dhash64-v1',
    bands,
    phash256: hex256,
    phash256Algo: 'dhash256-v1',
    bands256: bandsFromHex256(hex256),
  });
  await request(t.app).post('/api/v1/vouchers').send({ ...payload214, imageId: image.id }).expect(201);
  return image;
}

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const payload214 = {
  voucherNo: '214', voucherDate: '2024-04-26', agentName: 'AHMED SHARIF & BROS', agentAddress: 'DARUSHAFA X ROAD, HYDERABAD 500024', agentPhone: '040-24412139, 9949333786',
  supplierName: 'TK', grandTotal: '12624.00', notes: '', deductions: [
    { label: 'Comm @ ? 4.00 %', ratePercent: '4.00', amount: '583.20' },
    { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
    { label: 'UnLoading', ratePercent: null, amount: '58.40' },
    { label: '', ratePercent: null, amount: '146.00' },
    { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
  ],
  items: [{ qty: '3', price: '2100.00' }, { qty: '2', price: '2100.00' }, { qty: '3', price: '1360.00' }],
};
const sortedLower = (values: string[]): string[] =>
  [...values].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
describe('vouchers API', () => {
  it('creates draft from manual payload', async () => {
    const t = await buildTestApp();
    try {
      const res = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      expect(res.body.data).toMatchObject({ status: 'draft', totalQty: '8.00', grossTotal: '14580.00', deductionsTotal: '1956.60', grandTotal: '12624.00', computedGrandTotal: '12623.40', roundingDelta: '0.60', confidence: null });
      expect(res.body.data.warnings.map((w: { code: string }) => w.code)).not.toContain('UNLABELED_DEDUCTION');
    } finally { await t.close(); }
  });

  it('rejects a duplicate voucher with 409 DUPLICATE_VOUCHER', async () => {
    const t = await buildTestApp();
    try {
      const first = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const dup = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE_VOUCHER');
      expect(typeof dup.body.error.details.existingVoucherId).toBe('string');
      expect(dup.body.error.details.existingVoucherId).toBe(first.body.data.id);
    } finally { await t.close(); }
  });

  it('scopes duplicate identity to supplier + number + date', async () => {
    const t = await buildTestApp();
    try {
      const first = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const otherSupplier = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, supplierName: 'OTHER SUPPLIER' }).expect(201);
      expect(otherSupplier.body.data.warnings.map((w: { code: string }) => w.code))
        .not.toContain('POSSIBLE_DUPLICATE_VOUCHER');

      const dup = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, supplierName: 'OTHER SUPPLIER' }).expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE_VOUCHER');
      expect(dup.body.error.details.existingVoucherId).toBe(otherSupplier.body.data.id);

      const otherDate = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherDate: '2024-04-27' }).expect(201);
      expect(otherDate.body.data.warnings.map((w: { code: string }) => w.code))
        .not.toContain('POSSIBLE_DUPLICATE_VOUCHER');

      const detail = await request(t.app).get(`/api/v1/vouchers/${first.body.data.id}`).expect(200);
      expect(detail.body.data.warnings.map((w: { code: string }) => w.code))
        .not.toContain('POSSIBLE_DUPLICATE_VOUCHER');
    } finally { await t.close(); }
  });

  it('lists, reads, updates, and confirms a voucher with exactly one confirmed event', async () => {
    const t = await buildTestApp();
    try {
      const created = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const id = created.body.data.id as string;

      const list = await request(t.app).get('/api/v1/vouchers').expect(200);
      expect(list.body.meta.total).toBe(1);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].deductionsTotal).toBe('1956.60');

      const detail = await request(t.app).get(`/api/v1/vouchers/${id}`).expect(200);
      expect(detail.body.data.id).toBe(id);
      expect(detail.body.data.voucherNo).toBe('214');

      const patched = await request(t.app).patch(`/api/v1/vouchers/${id}`)
        .send({ ...payload214, items: [{ qty: '4', price: '2100.00' }, { qty: '2', price: '2100.00' }, { qty: '3', price: '1360.00' }] })
        .expect(200);
      expect(patched.body.data.totalQty).toBe('9.00');
      expect(patched.body.data.grossTotal).toBe('16680.00');

      const confirmed = await request(t.app).post(`/api/v1/vouchers/${id}/confirm`).expect(200);
      expect(confirmed.body.data.status).toBe('confirmed');
      expect(confirmed.body.data.confirmedAt).toBeTruthy();

      const again = await request(t.app).post(`/api/v1/vouchers/${id}/confirm`).expect(200);
      expect(again.body.data.status).toBe('confirmed');

      const events = await t.db.query<{ count: string }>("SELECT count(*)::text AS count FROM core.domain_events WHERE event_type = 'vouchers.voucher.confirmed'");
      expect(events.rows[0]?.count).toBe('1');
    } finally { await t.close(); }
  });

  it('searches vouchers by supplier, voucher number, and date', async () => {
    const t = await buildTestApp();
    try {
      await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const search = (q: string) =>
        request(t.app).get('/api/v1/vouchers').query({ q }).expect(200);

      expect((await search('TK')).body.meta.total).toBe(1);
      expect((await search('214')).body.meta.total).toBe(1);
      expect((await search('26/04/2024')).body.meta.total).toBe(1);
      expect((await search('2024-04-26')).body.meta.total).toBe(1);
      expect((await search('AHMED')).body.meta.total).toBe(0);
      expect((await search('NO-SUCH')).body.meta.total).toBe(0);
    } finally { await t.close(); }
  });

  it('ignores free-text q when the search setting is disabled', async () => {
    const t = await buildTestApp();
    try {
      await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: '215', voucherDate: '2024-04-27', supplierName: 'OTHER SUPPLIER' })
        .expect(201);
      const search = (q: string) =>
        request(t.app).get('/api/v1/vouchers').query({ q }).expect(200);

      await t.ctx.settings.update({ searchEnabled: false });
      expect((await search('TK')).body.meta.total).toBe(2);
      expect((await search('NO-SUCH')).body.meta.total).toBe(2);

      await t.ctx.settings.update({ searchEnabled: true });
      expect((await search('TK')).body.meta.total).toBe(1);
      expect((await search('NO-SUCH')).body.meta.total).toBe(0);
    } finally { await t.close(); }
  });

  it('filters the summary by free-text q when search is enabled', async () => {
    const t = await buildTestApp();
    try {
      const a = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      await request(t.app).post(`/api/v1/vouchers/${a.body.data.id}/confirm`).expect(200);
      const b = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: 'Q1', voucherDate: '2024-04-27', supplierName: 'OTHER SUPPLIER' })
        .expect(201);
      await request(t.app).post(`/api/v1/vouchers/${b.body.data.id}/confirm`).expect(200);

      expect((await request(t.app).get('/api/v1/vouchers/summary')).body.data.voucherCount).toBe(2);
      expect((await request(t.app).get('/api/v1/vouchers/summary?q=OTHER')).body.data.voucherCount).toBe(1);
      expect((await request(t.app).get('/api/v1/vouchers/summary?q=NO-SUCH')).body.data.voucherCount).toBe(0);
    } finally { await t.close(); }
  });

  it('summarizes confirmed vouchers', async () => {
    const t = await buildTestApp();
    try {
      const created = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const id = created.body.data.id as string;
      await request(t.app).post(`/api/v1/vouchers/${id}/confirm`).expect(200);

      const summary = await request(t.app).get('/api/v1/vouchers/summary').expect(200);
      expect(summary.body.data.voucherCount).toBe(1);
      expect(summary.body.data.grandTotal).toBe('12624.00');
    } finally { await t.close(); }
  });

  it('returns supplier overview and supplier insights scoped to one supplier', async () => {
    const t = await buildTestApp();
    try {
      const create = (voucherNo: string, voucherDate: string, supplierName: string, agentName: string, agentPhone: string) =>
        request(t.app).post('/api/v1/vouchers')
          .send({ ...payload214, voucherNo, voucherDate, supplierName, agentName, agentPhone })
          .expect(201);
      const a1 = await create('A1', '2024-04-26', 'TK', 'AGENT ONE', '111');
      const a2 = await create('A2', '2024-04-27', 'TK', 'AGENT TWO', '222');
      await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: 'A3', voucherDate: '2024-04-28', supplierName: 'TK', agentName: 'AGENT ONE', agentPhone: '111', grandTotal: '5000.00' })
        .expect(201);
      const b1 = await create('B1', '2024-04-26', 'OTHER SUPPLIER', 'AGENT ONE', '111');
      for (const id of [a1.body.data.id, a2.body.data.id, b1.body.data.id]) {
        await request(t.app).post(`/api/v1/vouchers/${id}/confirm`).expect(200);
      }
      await t.db.query("UPDATE mod_vouchers.vouchers SET source = 'ai', extraction_confidence = '0.55', field_confidence = '{}'::jsonb WHERE id = $1", [a1.body.data.id]);

      const overview = await request(t.app).get('/api/v1/vouchers/suppliers/overview').expect(200);
      const tk = overview.body.data.find((s: { name: string }) => s.name === 'TK');
      const other = overview.body.data.find((s: { name: string }) => s.name === 'OTHER SUPPLIER');
      expect(tk).toMatchObject({ confirmedCount: 2, draftCount: 1, grandTotal: '25248.00', lastVoucherDate: '2024-04-27' });
      expect(other).toMatchObject({ confirmedCount: 1, draftCount: 0, grandTotal: '12624.00', lastVoucherDate: '2024-04-26' });

      const insights = await request(t.app).get(`/api/v1/vouchers/suppliers/${tk.id}/insights`).expect(200);
      expect(insights.body.data.supplier).toMatchObject({ id: tk.id, name: 'TK' });
      expect(insights.body.data.kpis).toMatchObject({
        voucherCount: 2, confirmedCount: 2, draftCount: 1,
        grandTotal: '25248.00', avgGrandTotal: '12624.00',
        firstVoucherDate: '2024-04-26', lastVoucherDate: '2024-04-27',
      });
      expect(insights.body.data.monthly).toEqual([{ month: '2024-04', count: 2, grossTotal: '29160.00', grandTotal: '25248.00' }]);
      expect(insights.body.data.deductionsByLabel).toHaveLength(5);
      expect(insights.body.data.deductionsByLabel.find((d: { label: string }) => d.label === 'Less For Damages').total).toBe('1458.00');
      expect(insights.body.data.agents).toHaveLength(2);
      expect(insights.body.data.agents[0]).toMatchObject({ count: 1, grandTotal: '12624.00' });
      expect(insights.body.data.confidence).toEqual({ average: 0.55, lowCount: 1, total: 1 });

      const withDrafts = await request(t.app).get(`/api/v1/vouchers/suppliers/${tk.id}/insights?includeDrafts=true`).expect(200);
      expect(withDrafts.body.data.kpis).toMatchObject({ voucherCount: 3, confirmedCount: 2, draftCount: 1, grandTotal: '30248.00', avgGrandTotal: '10082.67' });

      const ranged = await request(t.app).get(`/api/v1/vouchers/suppliers/${tk.id}/insights?from=2024-04-27&to=2024-04-27`).expect(200);
      expect(ranged.body.data.kpis).toMatchObject({ voucherCount: 1, confirmedCount: 1, draftCount: 0, firstVoucherDate: '2024-04-27', lastVoucherDate: '2024-04-27' });

      await request(t.app).get(`/api/v1/vouchers/suppliers/${tk.id}/insights?from=2024-04-28&to=2024-04-27`).expect(400);
      await request(t.app).get('/api/v1/vouchers/suppliers/00000000-0000-4000-8000-000000000000/insights').expect(404);
    } finally { await t.close(); }
  });

  it('lists agents and suppliers sorted, without treating them as ids', async () => {
    const t = await buildTestApp();
    try {
      await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, agentName: 'ZZZ AGENT', supplierName: 'ZZZ SUPPLIER' }).expect(201);

      const agents = await request(t.app).get('/api/v1/vouchers/agents').expect(200);
      expect(Array.isArray(agents.body.data)).toBe(true);
      const agentNames = agents.body.data.map((a: { name: string }) => a.name);
      expect(agentNames).toContain('AHMED SHARIF & BROS');
      expect(agentNames).toContain('ZZZ AGENT');
      expect(agentNames).toEqual(sortedLower(agentNames));
      expect(agents.body.data[0]).toEqual(expect.objectContaining({ id: expect.any(String), name: expect.any(String), address: expect.any(String), phone: expect.any(String) }));

      const suppliers = await request(t.app).get('/api/v1/vouchers/suppliers').expect(200);
      expect(Array.isArray(suppliers.body.data)).toBe(true);
      const supplierNames = suppliers.body.data.map((s: { name: string }) => s.name);
      expect(supplierNames).toContain('TK');
      expect(supplierNames).toContain('ZZZ SUPPLIER');
      expect(supplierNames).toEqual(sortedLower(supplierNames));
      expect(suppliers.body.data[0]).toEqual(expect.objectContaining({ id: expect.any(String), name: expect.any(String), phone: expect.any(String) }));
    } finally { await t.close(); }
  });

  it('uploads an image, attaches it to a voucher, rejects duplicates, and serves content', async () => {
    const t = await buildTestApp();
    try {
      const upload = await request(t.app).post('/api/v1/images')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(201);
      const imageId = upload.body.data.image.id as string;
      expect(upload.body.data.image.mime).toBe('image/png');

      const created = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, imageId }).expect(201);
      expect(created.body.data.image.id).toBe(imageId);

      const dup = await request(t.app).post('/api/v1/images')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE_IMAGE');

      const content = await request(t.app).get(`/api/v1/images/${imageId}/content`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(String(content.headers['content-type'])).toContain('image/png');
      expect(Buffer.compare(content.body as Buffer, PNG_1X1)).toBe(0);
    } finally { await t.close(); }
  });

  it('serves a small webp thumbnail with long cache headers', async () => {
    const t = await buildTestApp();
    try {
      const upload = await request(t.app).post('/api/v1/images')
        .attach('image', PNG_1X1, 'receipt.png')
        .expect(201);
      const imageId = upload.body.data.image.id as string;
      const thumb = await request(t.app).get(`/api/v1/images/${imageId}/thumb?w=160`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(String(thumb.headers['content-type'])).toContain('image/webp');
      expect(String(thumb.headers['cache-control'])).toContain('max-age=86400');
      const meta = await sharp(thumb.body as Buffer).metadata();
      expect(meta.format).toBe('webp');
      await request(t.app).get('/api/v1/images/00000000-0000-0000-0000-000000000000/thumb').expect(404);
    } finally { await t.close(); }
  });

  it('rejects a re-encoded copy of an image already attached to a voucher', async () => {
    const t = await buildTestApp();
    try {
      const original = await fixture('IMG-20240426-WA0033.jpg');
      const upload = await request(t.app).post('/api/v1/images')
        .attach('image', original, 'receipt.jpg')
        .expect(201);
      const imageId = upload.body.data.image.id as string;
      const voucher = await request(t.app).post('/api/v1/vouchers').send({ ...payload214, imageId }).expect(201);

      const variant = await sharp(original).resize({ width: 600 }).jpeg({ quality: 70 }).toBuffer();
      const dup = await request(t.app).post('/api/v1/images')
        .attach('image', variant, 'receipt-copy.jpg')
        .expect(409);
      expect(dup.body.error.code).toBe('DUPLICATE_IMAGE');
      expect(dup.body.error.details).toMatchObject({
        existingVoucherId: voucher.body.data.id,
        existingVoucherNo: '214',
        existingVoucherDate: '2024-04-26',
        existingSupplierName: 'TK',
        match: 'visual',
      });
      expect(typeof dup.body.error.details.distance).toBe('number');

      const forced = await request(t.app).post('/api/v1/images')
        .set('X-Allow-Possible-Duplicate', '1')
        .attach('image', variant, 'receipt-copy.jpg')
        .expect(409);
      expect(forced.body.error.code).toBe('DUPLICATE_IMAGE');
    } finally { await t.close(); }
  });

  it('requires an override for a possible visual duplicate', async () => {
    const t = await buildTestApp();
    try {
      const original = await fixture('IMG-20240426-WA0033.jpg');
      const hash = await computePhash(original);
      const near = flipHashBits(hash.hex256, 13);
      await seedNearImage(t, near, hash.hex, hash.bands);

      const possible = await request(t.app).post('/api/v1/images')
        .attach('image', original, 'receipt.jpg')
        .expect(409);
      expect(possible.body.error.code).toBe('POSSIBLE_DUPLICATE_IMAGE');
      expect(possible.body.error.details).toMatchObject({ match: 'visual', distance: 13 });

      await request(t.app).post('/api/v1/images?allowPossibleDuplicate=1')
        .attach('image', original, 'receipt.jpg')
        .expect(201);

      const distinct = await fixture('IMG-20240615-WA0016.jpg');
      await request(t.app).post('/api/v1/images')
        .attach('image', distinct, 'distinct.jpg')
        .expect(201);
    } finally { await t.close(); }
  });

  it('allows the header override for a possible duplicate', async () => {
    const t = await buildTestApp();
    try {
      const original = await fixture('IMG-20240426-WA0033.jpg');
      const hash = await computePhash(original);
      const near = flipHashBits(hash.hex256, 14);
      await seedNearImage(t, near, hash.hex, hash.bands);

      await request(t.app).post('/api/v1/images')
        .set('X-Allow-Possible-Duplicate', '1')
        .attach('image', original, 'receipt.jpg')
        .expect(201);
    } finally { await t.close(); }
  });

  it('ignores visual matches on soft-deleted vouchers', async () => {
    const t = await buildTestApp();
    try {
      const original = await fixture('IMG-20240426-WA0033.jpg');
      const upload = await request(t.app).post('/api/v1/images')
        .attach('image', original, 'receipt.jpg')
        .expect(201);
      const voucher = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, imageId: upload.body.data.image.id })
        .expect(201);
      await request(t.app).delete(`/api/v1/vouchers/${voucher.body.data.id}`).expect(200);

      const variant = await sharp(original).jpeg({ quality: 60 }).toBuffer();
      await request(t.app).post('/api/v1/images')
        .attach('image', variant, 'copy.jpg')
        .expect(201);
    } finally { await t.close(); }
  });

  it('still rejects a second photo of the same receipt after extraction', async () => {
    const t = await buildTestApp();
    try {
      const first = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', await fixture('IMG-20240426-WA0033.jpg'), 'first.jpg')
        .expect(201);
      const second = await request(t.app).post('/api/v1/vouchers/scan')
        .attach('image', await fixture('IMG-20240615-WA0016.jpg'), 'second.jpg')
        .expect(409);
      expect(second.body.error.code).toBe('DUPLICATE_VOUCHER');
      expect(second.body.error.details.existingVoucherId).toBe(first.body.data.id);
    } finally { await t.close(); }
  });

  it('blocks concurrent near-identical copies without a 500', async () => {
    const t = await buildTestApp();
    try {
      const original = await fixture('IMG-20240426-WA0033.jpg');
      const upload = await request(t.app).post('/api/v1/images')
        .attach('image', original, 'receipt.jpg')
        .expect(201);
      await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, imageId: upload.body.data.image.id })
        .expect(201);

      const a = await sharp(original).resize({ width: 600 }).jpeg({ quality: 70 }).toBuffer();
      const b = await sharp(original).resize({ width: 500 }).jpeg({ quality: 60 }).toBuffer();
      const [first, second] = await Promise.all([
        request(t.app).post('/api/v1/images').attach('image', a, 'a.jpg'),
        request(t.app).post('/api/v1/images').attach('image', b, 'b.jpg'),
      ]);
      expect([first.status, second.status]).toEqual([409, 409]);
    } finally { await t.close(); }
  });

  it('does not fail concurrent exact uploads', async () => {
    const t = await buildTestApp();
    try {
      const bytes = await fixture('IMG-20240426-WA0033.jpg');
      const [a, b] = await Promise.all([
        request(t.app).post('/api/v1/images').attach('image', bytes, 'a.jpg'),
        request(t.app).post('/api/v1/images').attach('image', bytes, 'b.jpg'),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 201]);
    } finally { await t.close(); }
  });

  it('approves all drafts matching the current filters', async () => {
    const t = await buildTestApp();
    try {
      const create = (voucherNo: string, supplierName: string) =>
        request(t.app).post('/api/v1/vouchers')
          .send({ ...payload214, voucherNo, supplierName, voucherDate: '2024-05-01' })
          .expect(201);
      const a = await create('B1', 'BULK A');
      const b = await create('B2', 'BULK B');

      const result = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'approve' })
        .expect(200);
      expect(result.body.data).toMatchObject({ action: 'approve', matched: 2, succeeded: 2, failed: [] });
      expect((await request(t.app).get(`/api/v1/vouchers/${a.body.data.id}`)).body.data.status).toBe('confirmed');
      expect((await request(t.app).get(`/api/v1/vouchers/${b.body.data.id}`)).body.data.status).toBe('confirmed');

      const filtered = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'reject' })
        .expect(200);
      expect(filtered.body.data).toMatchObject({ matched: 0, succeeded: 0 });
    } finally { await t.close(); }
  });

  it('rejects only filtered drafts and reports partial failures', async () => {
    const t = await buildTestApp();
    try {
      const keep = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: 'KEEP', supplierName: 'KEEP SUPPLIER', voucherDate: '2024-05-01' })
        .expect(201);
      const reject = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: 'DROP', supplierName: 'DROP SUPPLIER', voucherDate: '2024-05-02' })
        .expect(201);
      const broken = await request(t.app).post('/api/v1/vouchers')
        .send({ ...payload214, voucherNo: 'BROKEN', supplierName: 'BROKEN SUPPLIER', voucherDate: '2024-05-03' })
        .expect(201);
      await request(t.app).patch(`/api/v1/vouchers/${broken.body.data.id}`)
        .send({ ...payload214, voucherNo: 'BROKEN', supplierName: 'BROKEN SUPPLIER', voucherDate: '2024-05-03', items: [] })
        .expect(200);

      const result = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'approve', q: 'BROKEN' })
        .expect(200);
      expect(result.body.data).toMatchObject({ matched: 1, succeeded: 0 });
      expect(result.body.data.failed[0]).toMatchObject({ voucherNo: 'BROKEN', code: 'UNPROCESSABLE_VOUCHER' });

      const rejectResult = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'reject', q: 'DROP' })
        .expect(200);
      expect(rejectResult.body.data).toMatchObject({ matched: 1, succeeded: 1 });
      await request(t.app).get(`/api/v1/vouchers/${reject.body.data.id}`).expect(404);
      await request(t.app).get(`/api/v1/vouchers/${keep.body.data.id}`).expect(200);
    } finally { await t.close(); }
  });

  it('ignores q for bulk actions when search is disabled', async () => {
    const t = await buildTestApp();
    try {
      await request(t.app).post('/api/v1/vouchers').send({ ...payload214, voucherNo: 'S1', supplierName: 'ONE', voucherDate: '2024-05-01' }).expect(201);
      await request(t.app).post('/api/v1/vouchers').send({ ...payload214, voucherNo: 'S2', supplierName: 'TWO', voucherDate: '2024-05-02' }).expect(201);
      await t.ctx.settings.update({ searchEnabled: false });

      const result = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'approve', q: 'NO-SUCH' })
        .expect(200);
      expect(result.body.data).toMatchObject({ matched: 2, succeeded: 2 });
    } finally { await t.close(); }
  });

  it('rejects bulk actions above the 200-draft cap', async () => {
    const t = await buildTestApp();
    try {
      const agent = await repo.upsertAgent(t.db, 'Cap Agent', '', '');
      const supplier = await repo.upsertSupplier(t.db, 'Cap Supplier');
      await t.db.query(
        `INSERT INTO mod_vouchers.vouchers (voucher_no, voucher_date, agent_id, supplier_id, status, source, image_id, notes,
           total_qty, gross_total, deductions_total, grand_total, computed_grand_total, rounding_delta, confirmed_at)
         SELECT 'CAP-' || g, '2024-06-01', $1, $2, 'draft', 'manual', NULL, '', 0, 0, 0, 0, 0, 0, NULL
         FROM generate_series(1, 201) g`,
        [agent.id, supplier.id],
      );
      const result = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .send({ action: 'approve' })
        .expect(400);
      expect(result.body.error.code).toBe('VALIDATION_ERROR');
      expect(result.body.error.details).toMatchObject({ matched: 201, max: 200 });
    } finally { await t.close(); }
  });

  it('replays an idempotent bulk action', async () => {
    const t = await buildTestApp();
    try {
      await request(t.app).post('/api/v1/vouchers').send({ ...payload214, voucherNo: 'IDEM', supplierName: 'IDEM SUPPLIER', voucherDate: '2024-05-01' }).expect(201);
      const key = 'bulk-idem-1';
      const first = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .set('Idempotency-Key', key)
        .send({ action: 'approve' })
        .expect(200);
      const second = await request(t.app).post('/api/v1/vouchers/bulk-actions')
        .set('Idempotency-Key', key)
        .send({ action: 'approve' })
        .expect(200);
      expect(second.body).toEqual(first.body);
    } finally { await t.close(); }
  });

  it('soft deletes a voucher and allows re-creating the same number and date', async () => {
    const t = await buildTestApp();
    try {
      const created = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      const id = created.body.data.id as string;

      const del = await request(t.app).delete(`/api/v1/vouchers/${id}`).expect(200);
      expect(del.body.data.deleted).toBe(true);

      await request(t.app).get(`/api/v1/vouchers/${id}`).expect(404);

      const recreated = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      expect(recreated.body.data.status).toBe('draft');
      expect(recreated.body.data.id).not.toBe(id);
    } finally { await t.close(); }
  });

  it('rejects empty items on create with 400 VALIDATION_ERROR', async () => {
    const t = await buildTestApp();
    try {
      const res = await request(t.app).post('/api/v1/vouchers').send({ ...payload214, items: [] }).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    } finally { await t.close(); }
  });

  it('replays a create request with the same Idempotency-Key without duplicating', async () => {
    const t = await buildTestApp();
    try {
      const first = await request(t.app).post('/api/v1/vouchers').set('Idempotency-Key', 'k-1').send(payload214).expect(201);
      const second = await request(t.app).post('/api/v1/vouchers').set('Idempotency-Key', 'k-1').send(payload214).expect(201);
      expect(second.body).toEqual(first.body);

      const count = await t.db.query<{ count: string }>('SELECT count(*)::text AS count FROM mod_vouchers.vouchers');
      expect(count.rows[0]?.count).toBe('1');
    } finally { await t.close(); }
  });
});
