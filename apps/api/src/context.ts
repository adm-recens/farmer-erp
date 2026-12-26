import path from 'node:path';
import {
  createApp, createAuditService, createAuthService, createDb, createEventBusService,
  createIdempotencyService, createLocalStorage, createLogger, createSettingsService,
  loadConfig, loadModules, runMigrations, type KernelContext, type ModuleManifest,
} from '@farmer/core';

export async function buildAppContext(env: NodeJS.ProcessEnv, manifests: ModuleManifest[]) {
  const config = loadConfig(env);
  const logger = createLogger(config.logLevel);
  const db = await createDb(config.databaseUrl, logger);
  await runMigrations(db, { root: path.resolve(config.migrationsRoot), moduleIds: config.enabledModules, logger });
  const settings = createSettingsService(db, config);
  const storage = createLocalStorage(config.uploadDir);
  const auth = createAuthService({ pin: config.appPin, sessionSecret: config.sessionSecret });
  const audit = createAuditService(db);
  const idempotency = createIdempotencyService(db);
  const events = createEventBusService({ db, logger });
  const ctx: KernelContext = { config, logger, db, settings, storage, auth, audit, idempotency, events };
  const loaded = await loadModules({ manifests, enabledIds: config.enabledModules, ctx });
  for (const item of loaded.runtimes) await item.runtime.onBoot?.();
  const app = createApp({
    config, logger, db, settings, storage, auth,
    modules: { enabled: loaded.enabled, mounts: loaded.mounts },
  });
  return {
    app, ctx,
    shutdown: async () => {
      await events.stop();
      for (const item of [...loaded.runtimes].reverse()) await item.runtime.onShutdown?.();
      await db.close();
    },
  };
}
