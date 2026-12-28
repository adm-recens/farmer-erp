import { describe, expect, it } from 'vitest';
import { loadModules } from '@farmer/core';
import { createSuppliersModule } from '../backend/index.js';
import { buildSuppliersTestApp } from './helpers.js';

const fakeVouchers = {
  id: 'vouchers', name: 'Vouchers', version: '1.0.0', kernelVersion: '^1.0.0',
  createModule: () => ({ mounts: [] }),
};

describe('suppliers module manifest', () => {
  it('loads with vouchers and refuses to load without it', async () => {
    const t = await buildSuppliersTestApp();
    try {
      const loaded = await loadModules({
        manifests: [fakeVouchers, createSuppliersModule()],
        enabledIds: ['vouchers', 'suppliers'],
        ctx: t.ctx,
      });
      expect(loaded.enabled.map((m) => m.id)).toContain('suppliers');
      await expect(loadModules({
        manifests: [createSuppliersModule()],
        enabledIds: ['suppliers'],
        ctx: t.ctx,
      })).rejects.toThrow('missing dependency');
    } finally { await t.close(); }
  });

  it('migration creates the profile table', async () => {
    const t = await buildSuppliersTestApp();
    try {
      const res = await t.db.query<{ table: string | null }>("select to_regclass('mod_suppliers.supplier_profiles')::text as table");
      expect(res.rows[0]?.table).toBe('mod_suppliers.supplier_profiles');
    } finally { await t.close(); }
  });
});
