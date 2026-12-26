import { describe, expect, it, beforeEach, afterAll } from 'vitest';
import path from 'node:path';
import { createLogger } from '../src/logger';
import { runMigrations } from '../src/migrations';
import { createTestDb } from './helpers/testDb';

const logger = createLogger('silent');
describe('migrations', () => {
  it('applies core schema and is idempotent', async () => {
    const t = await createTestDb();
    await t.reset();
    await runMigrations(t.db, { root: process.cwd(), moduleIds: [], logger });
    await runMigrations(t.db, { root: process.cwd(), moduleIds: [], logger });
    const res = await t.db.query<{ count: string }>('SELECT count(*)::text AS count FROM core.schema_migrations');
    expect(res.rows[0]?.count).toBe('1');
    const tables = await t.db.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'core' ORDER BY table_name",
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual([
      'audit_log', 'domain_events', 'event_deliveries', 'idempotency_keys', 'module_state', 'schema_migrations', 'settings',
    ]);
    await t.db.close();
  });
});
