import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Db } from './db.js';
import type { Logger } from './logger.js';

const LOCK_KEY = 478123;
const BOOTSTRAP_SQL = `
CREATE SCHEMA IF NOT EXISTS core;
CREATE TABLE IF NOT EXISTS core.schema_migrations (
  module_id text NOT NULL, version text NOT NULL, filename text NOT NULL,
  checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_id, version)
);`;

export function migrationDirFor(root: string, moduleId: string): string {
  return moduleId === 'core'
    ? path.join(root, 'packages', 'core', 'migrations')
    : path.join(root, 'modules', moduleId, 'migrations');
}

export async function runMigrations(db: Db, opts: { root: string; moduleIds: string[]; logger: Logger }): Promise<void> {
  await db.tx(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await client.query(BOOTSTRAP_SQL);
    for (const moduleId of ['core', ...opts.moduleIds]) {
      const dir = migrationDirFor(opts.root, moduleId);
      const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
      for (const filename of files) {
        const version = filename.replace(/\.sql$/, '');
        const sql = await readFile(path.join(dir, filename), 'utf8');
        const checksum = createHash('sha256').update(sql).digest('hex');
        const existing = await client.query<{ checksum: string }>(
          'SELECT checksum FROM core.schema_migrations WHERE module_id = $1 AND version = $2',
          [moduleId, version],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].checksum !== checksum) {
            throw new Error(`Applied migration changed: ${moduleId}/${filename}`);
          }
          continue;
        }
        await client.query(sql);
        await client.query(
          'INSERT INTO core.schema_migrations (module_id, version, filename, checksum) VALUES ($1,$2,$3,$4)',
          [moduleId, version, filename, checksum],
        );
        opts.logger.info({ moduleId, version }, 'migration applied');
      }
    }
  });
}
