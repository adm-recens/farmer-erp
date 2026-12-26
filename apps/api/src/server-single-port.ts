import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { buildAppContext } from './context.js';
import { moduleManifests } from './moduleRegistry.js';

const built = await buildAppContext(process.env, moduleManifests);
const webDist = process.env.WEB_DIST_DIR ?? path.resolve('web');
const indexHtml = path.join(webDist, 'index.html');
const hasWeb = existsSync(indexHtml);

const app = express();
app.disable('x-powered-by');

app.get('/healthz', async (_req, res) => {
  try {
    await built.ctx.db.query('SELECT 1');
    if (!(await built.ctx.storage.checkWritable())) throw new Error('storage not writable');
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'not_ready' });
  }
});

if (hasWeb) {
  app.use(express.static(webDist, { index: 'index.html' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api/') || req.path === '/readyz' || req.path === '/healthz') return next();
    res.sendFile(indexHtml);
  });
} else {
  built.ctx.logger.warn({ webDist }, 'web dist not found; static UI disabled');
}

app.use(built.app);

const server = app.listen(built.ctx.config.port, '0.0.0.0', () => {
  built.ctx.logger.info({ port: built.ctx.config.port, webDist, hasWeb }, 'testbox app listening');
});
built.ctx.events.start(2000);

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  built.ctx.logger.info({ signal }, 'shutting down');
  server.close(async () => {
    await built.shutdown();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
