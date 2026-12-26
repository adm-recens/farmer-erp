import path from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import {
  createApp, createAuditService, createAuthService, createDb, createEventBusService,
  createIdempotencyService, createLocalStorage, createLogger, createSettingsService,
  loadConfig, loadModules, runMigrations,
} from '@farmer/core';
import { createVouchersModule, type VouchersModuleOptions } from '../backend/index.js';
import type { ReceiptExtractor } from '../backend/extraction/types.js';

export async function buildTestApp(overrides: { env?: Record<string, string>; extractor?: ReceiptExtractor; moduleOpts?: VouchersModuleOptions } = {}) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL required');
  const config = loadConfig({
    NODE_ENV: 'test', DATABASE_URL: url, MIGRATIONS_ROOT: process.cwd(),
    UPLOAD_DIR: await mkdtemp(path.join(os.tmpdir(), 'farmer-test-')),
    LOG_LEVEL: 'silent', ENABLED_MODULES: 'vouchers', AI_PROVIDER: 'fake', ...overrides.env,
  });
  const logger = createLogger(config.logLevel);
  const db = await createDb(url, logger);
  await db.query('DROP SCHEMA IF EXISTS mod_vouchers CASCADE');
  await db.query('DROP SCHEMA IF EXISTS core CASCADE');
  await runMigrations(db, { root: process.cwd(), moduleIds: ['vouchers'], logger });
  const settings = createSettingsService(db, config);
  const storage = createLocalStorage(config.uploadDir);
  const auth = createAuthService({ pin: config.appPin, sessionSecret: config.sessionSecret });
  const audit = createAuditService(db);
  const idempotency = createIdempotencyService(db);
  const events = createEventBusService({ db, logger, retryBaseMs: 1 });
  const ctx = { config, logger, db, settings, storage, auth, audit, idempotency, events };
  const moduleOpts: VouchersModuleOptions = { ...overrides.moduleOpts, ...(overrides.extractor ? { extractor: overrides.extractor } : {}) };
  const loaded = await loadModules({
    manifests: [createVouchersModule(moduleOpts)], enabledIds: config.enabledModules, ctx,
  });
  const app = createApp({ config, logger, db, settings, storage, auth, modules: { enabled: loaded.enabled, mounts: loaded.mounts } });
  return { app, db, ctx, events, requestId: randomUUID(), async close() { await events.stop(); await db.close(); } };
}
