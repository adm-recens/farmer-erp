import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import type { Db } from './db.js';

export interface IdempotencyService {
  execute<T>(params: {
    key: string | undefined; scope: string; requestHash: string;
    run: () => Promise<{ statusCode: number; body: T }>;
  }): Promise<{ statusCode: number; body: T; replayed: boolean }>;
}
export function stableRequestHash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export function createIdempotencyService(db: Db): IdempotencyService {
  return {
    async execute({ key, scope, requestHash, run }) {
      if (!key) { const res = await run(); return { ...res, replayed: false }; }
      const existing = await db.query<{ request_hash: string; status_code: number; response: unknown }>(
        'SELECT request_hash, status_code, response FROM core.idempotency_keys WHERE key = $1 AND scope = $2', [key, scope]);
      if (existing.rows[0]) {
        if (existing.rows[0].request_hash !== requestHash) throw new AppError('IDEMPOTENCY_CONFLICT', 'IDEMPOTENCY_CONFLICT: Idempotency key reused with different request');
        return { statusCode: existing.rows[0].status_code, body: existing.rows[0].response as never, replayed: true };
      }
      const result = await run();
      await db.query(
        `INSERT INTO core.idempotency_keys (key, scope, request_hash, status_code, response)
         VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (key, scope) DO NOTHING`,
        [key, scope, requestHash, result.statusCode, JSON.stringify(result.body)],
      );
      return { ...result, replayed: false };
    },
  };
}
