import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config';
import { createLogger } from '../src/logger';
import { createSettingsService } from '../src/settings';
import { createLocalStorage } from '../src/storage';
import { createAuthService } from '../src/auth';
import { createApp } from '../src/http';
import { createTestDb } from './helpers/testDb';

async function build(extraEnv: Record<string, string> = {}) {
  const t = await createTestDb(); await t.reset(); await t.migrate();
  const cfg = loadConfig({ DATABASE_URL: 'postgres://x', ...extraEnv });
  const router = express.Router(); router.get('/ping', (_req, res) => { res.json({ data: { pong: true } }); });
  const app = createApp({
    config: cfg, logger: createLogger('silent'), db: t.db,
    settings: createSettingsService(t.db, cfg), storage: createLocalStorage(await mkdtemp(path.join(os.tmpdir(), 'http-'))),
    auth: createAuthService({ pin: cfg.appPin, sessionSecret: cfg.sessionSecret }),
    modules: { enabled: [{ id: 'vouchers', name: 'Vouchers', version: '1.0.0' }], mounts: [{ moduleId: 'vouchers', prefix: 'vouchers', router }] },
  });
  return { app, t };
}

describe('core http', () => {
  it('serves health, modules, settings, mounted module, and error envelope', async () => {
    const { app, t } = await build();
    expect((await request(app).get('/healthz')).status).toBe(200);
    expect((await request(app).get('/readyz')).status).toBe(200);
    const mods = await request(app).get('/api/v1/modules');
    expect(mods.body.data.modules[0].id).toBe('vouchers');
    expect((await request(app).get('/api/v1/vouchers/ping')).body).toEqual({ data: { pong: true } });
    const patched = await request(app).patch('/api/v1/settings').send({ roundingTolerancePaise: 250 });
    expect(patched.body.data.roundingTolerancePaise).toBe(250);
    const initial = await request(app).get('/api/v1/settings');
    expect(initial.body.data.searchEnabled).toBe(true);
    expect(initial.body.data.voucherMaxUploadItems).toBe(25);
    const searchOff = await request(app).patch('/api/v1/settings').send({ searchEnabled: false });
    expect(searchOff.body.data.searchEnabled).toBe(false);
    const invalidSearch = await request(app).patch('/api/v1/settings').send({ searchEnabled: 'no' });
    expect(invalidSearch.status).toBe(400);
    expect(invalidSearch.body.error.code).toBe('VALIDATION_ERROR');
    const uploadCap = await request(app).patch('/api/v1/settings').send({ voucherMaxUploadItems: 100 });
    expect(uploadCap.body.data.voucherMaxUploadItems).toBe(100);
    const invalidCap = await request(app).patch('/api/v1/settings').send({ voucherMaxUploadItems: 101 });
    expect(invalidCap.status).toBe(400);
    const missing = await request(app).get('/api/v1/nope');
    expect(missing.status).toBe(404); expect(missing.body.error.code).toBe('NOT_FOUND'); expect(missing.body.error.requestId).toBeTruthy();
    await t.db.close();
  });
  it('protects API when PIN is configured', async () => {
    const { app, t } = await build({ APP_PIN: '1234', SESSION_SECRET: 's'.repeat(32) });
    expect((await request(app).get('/api/v1/modules')).status).toBe(401);
    const login = await request(app).post('/api/v1/auth/pin').send({ pin: '1234' });
    expect(login.status).toBe(200);
    const cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
    expect((await request(app).get('/api/v1/modules').set('Cookie', cookie)).status).toBe(200);
    await t.db.close();
  });
});
