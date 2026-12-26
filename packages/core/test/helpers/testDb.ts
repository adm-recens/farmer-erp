import path from 'node:path';
import { createDb, type Db } from '../../src/db';
import { createLogger } from '../../src/logger';
import { runMigrations } from '../../src/migrations';

export async function createTestDb(): Promise<{ db: Db; reset: () => Promise<void>; migrate: (moduleIds?: string[]) => Promise<void> }> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is required');
  const db = await createDb(url, createLogger('silent'));
  const root = path.resolve(process.cwd());
  return {
    db,
    reset: async () => { await db.query('DROP SCHEMA IF EXISTS core CASCADE'); await db.query('DROP SCHEMA IF EXISTS mod_vouchers CASCADE'); },
    migrate: async (moduleIds = []) => { await runMigrations(db, { root, moduleIds, logger: createLogger('silent') }); },
  };
}
