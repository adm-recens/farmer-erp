import type { Db, DbClient } from './db.js';
export interface AuditEntry { actor: string; action: string; entityType: string; entityId: string; before?: unknown; after?: unknown; requestId?: string; }
export interface AuditService { record(entry: AuditEntry, client?: DbClient): Promise<void>; }
export function createAuditService(db: Db): AuditService {
  return {
    async record(entry, client = db) {
      await client.query(
        `INSERT INTO core.audit_log (actor, action, entity_type, entity_id, before, after, request_id)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)`,
        [entry.actor, entry.action, entry.entityType, entry.entityId,
         entry.before === undefined ? null : JSON.stringify(entry.before),
         entry.after === undefined ? null : JSON.stringify(entry.after),
         entry.requestId ?? null],
      );
    },
  };
}
