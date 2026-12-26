import { buildAppContext } from './context.js';
import { moduleManifests } from './moduleRegistry.js';

const built = await buildAppContext(process.env, moduleManifests);
const server = built.app.listen(built.ctx.config.port, () => {
  built.ctx.logger.info({ port: built.ctx.config.port }, 'api listening');
});
built.ctx.events.start(2000);
let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return; stopping = true;
  built.ctx.logger.info({ signal }, 'shutting down');
  server.close(async () => { await built.shutdown(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
