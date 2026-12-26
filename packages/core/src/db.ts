import pg from 'pg';
import type { Logger } from './logger.js';

pg.types.setTypeParser(1082, (value: string) => value); // keep DATE as YYYY-MM-DD string

export interface DbClient {
  query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: readonly unknown[]): Promise<pg.QueryResult<T>>;
}
export interface Db extends DbClient {
  tx<T>(fn: (client: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export async function createDb(databaseUrl: string, logger: Logger): Promise<Db> {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    try { await pool.query('select 1'); lastError = null; break; }
    catch (err) { lastError = err; logger.warn({ attempt, error: String(err) }, 'database connect retry'); await new Promise((r) => setTimeout(r, 2000)); }
  }
  if (lastError) { await pool.end(); throw new Error(`Database unreachable after retries: ${String(lastError)}`); }
  return {
    query: (text, params) => pool.query(text, params as unknown[] | undefined),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({ query: (text, params) => client.query(text, params as unknown[] | undefined) });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally { client.release(); }
    },
    close: () => pool.end(),
  };
}
