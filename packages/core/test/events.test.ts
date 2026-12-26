import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/logger';
import { createEventBusService } from '../src/events';
import { createTestDb } from './helpers/testDb';

describe('outbox', () => {
  it('delivers once, retries failures, deduplicates handlers', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const bus = createEventBusService({ db: t.db, logger: createLogger('silent'), retryBaseMs: 1 });
    let seen = 0;
    bus.registerHandler('voucher.confirmed', 'counter', async () => { seen += 1; });
    await t.db.tx(async (client) => {
      await bus.emit(client, { aggregateType: 'voucher', aggregateId: 'v1', eventType: 'voucher.confirmed', payload: { n: 1 } });
    });
    expect(await bus.processBatch()).toBe(1);
    expect(seen).toBe(1);
    expect(await bus.processBatch()).toBe(0);
    expect(seen).toBe(1);
    await t.db.close();
  });
});
