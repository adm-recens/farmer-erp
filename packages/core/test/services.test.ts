import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config';
import { createSettingsService } from '../src/settings';
import { createLocalStorage } from '../src/storage';
import { createAuditService } from '../src/audit';
import { createIdempotencyService } from '../src/idempotency';
import { createTestDb } from './helpers/testDb';

describe('kernel services', () => {
  it('reads defaults and updates settings with audit', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const cfg = loadConfig({ DATABASE_URL: 'postgres://x', APP_TIMEZONE: 'Asia/Kolkata', ROUNDING_TOLERANCE_PAISE: '100' });
    const settings = createSettingsService(t.db, cfg);
    expect((await settings.getAll()).roundingTolerancePaise).toBe(100);
    expect((await settings.getAll()).searchEnabled).toBe(true);
    expect((await settings.getAll()).voucherMaxUploadItems).toBe(25);
    await settings.update({ roundingTolerancePaise: 250 });
    expect((await settings.getAll()).roundingTolerancePaise).toBe(250);
    await settings.update({ searchEnabled: false });
    expect((await settings.getAll()).searchEnabled).toBe(false);
    await settings.update({ voucherMaxUploadItems: 100 });
    expect((await settings.getAll()).voucherMaxUploadItems).toBe(100);
    const audit = createAuditService(t.db);
    await audit.record({ actor: 'owner', action: 'settings.update', entityType: 'settings', entityId: 'core', after: { roundingTolerancePaise: 250 } });
    const rows = await t.db.query('SELECT action FROM core.audit_log');
    expect(rows.rowCount).toBe(1);
    await t.db.close();
  });

  it('stores, reads, blocks traversal, and deletes files', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'farmer-storage-'));
    const storage = createLocalStorage(dir);
    const put = await storage.put(Buffer.from('abc'), 'jpg');
    expect(Buffer.from(await storage.get(put.storageKey)).toString()).toBe('abc');
    await expect(storage.get('../../etc/passwd')).rejects.toThrow();
    expect(await storage.checkWritable()).toBe(true);
    await storage.delete(put.storageKey);
    await expect(storage.get(put.storageKey)).rejects.toThrow();
    await rm(dir, { recursive: true, force: true });
  });

  it('replays idempotent responses and rejects mismatched hash', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const idem = createIdempotencyService(t.db);
    let calls = 0;
    const run = async () => { calls += 1; return { statusCode: 201, body: { id: 'v1' } }; };
    const first = await idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h1', run });
    const second = await idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h1', run });
    expect(first.replayed).toBe(false); expect(second.replayed).toBe(true); expect(calls).toBe(1);
    await expect(idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h2', run })).rejects.toThrow(/IDEMPOTENCY_CONFLICT/);
    await t.db.close();
  });
});
