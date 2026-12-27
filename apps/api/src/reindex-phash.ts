import { createDb, createLocalStorage, createLogger, loadConfig } from '@farmer/core';
import { backfillPhashes } from '@farmer/module-vouchers/backend';

const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);
const db = await createDb(config.databaseUrl, logger);
const storage = createLocalStorage(config.uploadDir);

try {
  const result = await backfillPhashes({ db, storage, logger });
  logger.info(result, 'phash backfill complete');
  if (result.failed > 0) process.exitCode = 1;
} finally {
  await db.close();
}
