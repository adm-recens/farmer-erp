import path from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import {
  createApp, createAuditService, createAuthService, createDb, createEventBusService,
  createIdempotencyService, createLocalStorage, createLogger, createSettingsService,
  loadConfig, runMigrations,
} from '@farmer/core';
import { createSuppliersModule } from '../backend/index.js';

export async function buildSuppliersTestApp() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL required');
  const config = loadConfig({
    NODE_ENV: 'test', DATABASE_URL: url, MIGRATIONS_ROOT: process.cwd(),
    UPLOAD_DIR: await mkdtemp(path.join(os.tmpdir(), 'farmer-suppliers-test-')),
    LOG_LEVEL: 'silent', ENABLED_MODULES: 'suppliers', AI_PROVIDER: 'disabled',
  });
  const logger = createLogger(config.logLevel);
  const db = await createDb(url, logger);
  await db.query('DROP SCHEMA IF EXISTS mod_suppliers CASCADE');
  await db.query('DROP SCHEMA IF EXISTS core CASCADE');
  await runMigrations(db, { root: process.cwd(), moduleIds: ['suppliers'], logger });
  const settings = createSettingsService(db, config);
  const storage = createLocalStorage(config.uploadDir);
  const auth = createAuthService({ pin: config.appPin, sessionSecret: config.sessionSecret });
  const audit = createAuditService(db);
  const idempotency = createIdempotencyService(db);
  const events = createEventBusService({ db, logger, retryBaseMs: 1 });
  const ctx = { config, logger, db, settings, storage, auth, audit, idempotency, events };
  const runtime = createSuppliersModule().createModule(ctx);
  const app = createApp({
    config, logger, db, settings, storage, auth,
    modules: { enabled: [{ id: 'suppliers', name: 'Suppliers', version: '0.1.0' }], mounts: runtime.mounts },
  });
  return { app, db, ctx, events, requestId: randomUUID(), async close() { await events.stop(); await db.close(); } };
}
