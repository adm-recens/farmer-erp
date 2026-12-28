import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildSuppliersTestApp } from './helpers.js';

const SUPPLIER_ID = '11111111-1111-4111-8111-111111111111';

describe('suppliers profile API', () => {
  it('returns empty defaults for a supplier without a profile', async () => {
    const t = await buildSuppliersTestApp();
    try {
      const res = await request(t.app).get(`/api/v1/suppliers/profiles/${SUPPLIER_ID}`).expect(200);
      expect(res.body.data).toEqual({
        supplierId: SUPPLIER_ID, phone: '', address: '', notes: '', tags: [], updatedAt: null,
      });
    } finally { await t.close(); }
  });

  it('upserts and merges profile fields', async () => {
    const t = await buildSuppliersTestApp();
    try {
      const created = await request(t.app)
        .patch(`/api/v1/suppliers/profiles/${SUPPLIER_ID}`)
        .send({ phone: ' 98765 43210 ', address: 'Market Road', notes: 'Pays on delivery', tags: ['grain', 'priority'] })
        .expect(200);
      expect(created.body.data).toMatchObject({
        supplierId: SUPPLIER_ID, phone: '98765 43210', address: 'Market Road', notes: 'Pays on delivery', tags: ['grain', 'priority'],
      });
      expect(created.body.data.updatedAt).toEqual(expect.any(String));

      const updated = await request(t.app)
        .patch(`/api/v1/suppliers/profiles/${SUPPLIER_ID}`)
        .send({ address: 'New Market Road' })
        .expect(200);
      expect(updated.body.data).toMatchObject({ phone: '98765 43210', address: 'New Market Road', tags: ['grain', 'priority'] });

      const list = await request(t.app).get('/api/v1/suppliers/profiles').expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].supplierId).toBe(SUPPLIER_ID);
    } finally { await t.close(); }
  });

  it('rejects invalid ids and fields', async () => {
    const t = await buildSuppliersTestApp();
    try {
      await request(t.app).get('/api/v1/suppliers/profiles/not-a-uuid').expect(400);
      await request(t.app).patch(`/api/v1/suppliers/profiles/${SUPPLIER_ID}`).send({ phone: 'x'.repeat(65) }).expect(400);
      await request(t.app).patch(`/api/v1/suppliers/profiles/${SUPPLIER_ID}`).send({}).expect(400);
    } finally { await t.close(); }
  });
});
