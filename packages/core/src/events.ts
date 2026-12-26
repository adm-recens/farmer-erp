import type { Db, DbClient } from './db.js';
import type { Logger } from './logger.js';

export interface DomainEventInput { aggregateType: string; aggregateId: string; eventType: string; payload: unknown; }
export type EventHandler = (payload: unknown, meta: { eventId: string; eventType: string }) => Promise<void>;
export interface EventBusService {
  emit(client: DbClient, event: DomainEventInput): Promise<string>;
  registerHandler(eventType: string, handlerId: string, handler: EventHandler): void;
  processBatch(): Promise<number>;
  start(intervalMs?: number): void;
  stop(): Promise<void>;
}

export function createEventBusService(deps: { db: Db; logger: Logger; maxAttempts?: number; retryBaseMs?: number }): EventBusService {
  const handlers = new Map<string, { handlerId: string; handler: EventHandler }[]>();
  const maxAttempts = deps.maxAttempts ?? 5;
  const retryBaseMs = deps.retryBaseMs ?? 1000;
  let timer: NodeJS.Timeout | null = null;
  let inFlight: Promise<unknown> | null = null;

  const service: EventBusService = {
    registerHandler(eventType, handlerId, handler) {
      const list = handlers.get(eventType) ?? [];
      if (!list.some((h) => h.handlerId === handlerId)) list.push({ handlerId, handler });
      handlers.set(eventType, list);
    },
    async emit(client, event) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO core.domain_events (aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1,$2,$3,$4::jsonb) RETURNING id`,
        [event.aggregateType, event.aggregateId, event.eventType, JSON.stringify(event.payload)],
      );
      return res.rows[0]!.id;
    },
    async processBatch() {
      let processed = 0;
      await deps.db.tx(async (client) => {
        const due = await client.query<{ id: string; event_type: string; payload: unknown; attempts: number }>(
          `SELECT id, event_type, payload, attempts FROM core.domain_events
           WHERE status = 'pending' AND available_at <= now()
           ORDER BY created_at ASC FOR UPDATE SKIP LOCKED LIMIT 10`,
        );
        for (const ev of due.rows) {
          const eventHandlers = handlers.get(ev.event_type) ?? [];
          let failed = false; let lastError: string | null = null;
          for (const h of eventHandlers) {
            const delivered = await client.query(
              'SELECT 1 FROM core.event_deliveries WHERE event_id = $1 AND handler_id = $2', [ev.id, h.handlerId]);
            if (delivered.rowCount && delivered.rowCount > 0) continue;
            try {
              await h.handler(ev.payload, { eventId: ev.id, eventType: ev.event_type });
              await client.query('INSERT INTO core.event_deliveries (event_id, handler_id) VALUES ($1,$2)', [ev.id, h.handlerId]);
            } catch (err) { failed = true; lastError = String(err); break; }
          }
          if (!failed) {
            await client.query(`UPDATE core.domain_events SET status = 'processed', processed_at = now(), last_error = NULL WHERE id = $1`, [ev.id]);
          } else {
            const attempts = ev.attempts + 1;
            if (attempts >= maxAttempts) {
              await client.query(`UPDATE core.domain_events SET status = 'failed', attempts = $2, last_error = $3, processed_at = now() WHERE id = $1`, [ev.id, attempts, lastError]);
            } else {
              await client.query(
                `UPDATE core.domain_events SET attempts = $2, last_error = $3, available_at = now() + ($4 || ' milliseconds')::interval WHERE id = $1`,
                [ev.id, attempts, lastError, String(retryBaseMs * 2 ** (attempts - 1))],
              );
            }
            deps.logger.warn({ eventId: ev.id, eventType: ev.event_type, attempts, error: lastError }, 'event handler failed');
          }
          processed += 1;
        }
      });
      return processed;
    },
    start(intervalMs = 2000) {
      if (timer) return;
      timer = setInterval(() => {
        if (inFlight) return;
        inFlight = service.processBatch().catch((err) => deps.logger.error({ err: String(err) }, 'outbox batch failed')).finally(() => { inFlight = null; });
      }, intervalMs);
    },
    async stop() {
      if (timer) { clearInterval(timer); timer = null; }
      if (inFlight) await inFlight;
    },
  };
  return service;
}
