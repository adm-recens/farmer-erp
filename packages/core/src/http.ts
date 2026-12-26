import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { ZodError, z } from 'zod';
import { AppError } from '@farmer/shared';
import type { AppConfig } from './config.js';
import { coreSettingsPatchSchema, type SettingsService } from './settings.js';
import type { StorageService } from './storage.js';
import type { AuthService } from './auth.js';
import type { Db } from './db.js';
import type { Logger } from './logger.js';
import type { ModuleUiMeta } from './moduleRegistry.js';

export interface AppDeps {
  config: AppConfig; logger: Logger; db: Db; settings: SettingsService; storage: StorageService;
  auth: AuthService;
  modules: { enabled: { id: string; name: string; version: string; ui?: ModuleUiMeta }[];
    mounts: { moduleId: string; prefix: string; router: express.Router }[] };
}
export function requestMeta(res: Response): { requestId: string; logger: Logger } {
  return { requestId: res.locals.requestId as string, logger: res.locals.logger as Logger };
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = req.header('x-request-id') ?? randomUUID();
    const logger = deps.logger.child({ requestId });
    res.locals.requestId = requestId; res.locals.logger = logger;
    res.setHeader('x-request-id', requestId);
    const started = Date.now();
    res.on('finish', () => logger.info({ method: req.method, path: req.originalUrl, status: res.statusCode, durationMs: Date.now() - started }, 'request completed'));
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/healthz', (_req, res) => { res.json({ status: 'ok' }); });
  app.get('/readyz', async (_req, res) => {
    try { await deps.db.query('SELECT 1'); if (!(await deps.storage.checkWritable())) throw new Error('storage not writable'); res.json({ status: 'ready' }); }
    catch { res.status(503).json({ status: 'not_ready' }); }
  });

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true });
  app.post('/api/v1/auth/pin', authLimiter, (req, res, next) => {
    try {
      const { pin } = z.object({ pin: z.string().min(1).max(32) }).parse(req.body);
      if (!deps.auth.pinRequired) { res.json({ data: { authenticated: true, pinRequired: false } }); return; }
      if (!deps.auth.verifyPin(pin)) throw new AppError('UNAUTHORIZED', 'Incorrect PIN');
      res.cookie(deps.auth.cookieName, deps.auth.issueSessionToken(), deps.auth.cookieOptions);
      res.json({ data: { authenticated: true, pinRequired: true } });
    } catch (err) { next(err); }
  });
  app.post('/api/v1/auth/logout', (_req, res) => {
    res.clearCookie(deps.auth.cookieName, { path: '/' });
    res.json({ data: { authenticated: false } });
  });
  app.get('/api/v1/auth/me', (req, res) => {
    if (!deps.auth.pinRequired) { res.json({ data: { authenticated: true, pinRequired: false } }); return; }
    const token = req.cookies?.[deps.auth.cookieName] as string | undefined;
    const valid = Boolean(token && deps.auth.verifySessionToken(token));
    res.json({ data: { authenticated: valid, pinRequired: true } });
  });

  app.use('/api/v1', (req, res, next) => {
    if (req.path.startsWith('/auth/')) { next(); return; }
    if (!deps.auth.pinRequired) { next(); return; }
    const token = req.cookies?.[deps.auth.cookieName] as string | undefined;
    if (!token || !deps.auth.verifySessionToken(token)) { next(new AppError('UNAUTHORIZED', 'Authentication required')); return; }
    next();
  });

  app.get('/api/v1/modules', (_req, res) => { res.json({ data: { modules: deps.modules.enabled } }); });
  app.get('/api/v1/settings', async (_req, res, next) => {
    try { res.json({ data: await deps.settings.getAll() }); } catch (err) { next(err); }
  });
  app.patch('/api/v1/settings', async (req, res, next) => {
    try {
      const patch = coreSettingsPatchSchema.parse(req.body);
      res.json({ data: await deps.settings.update(patch) });
    } catch (err) { next(err); }
  });

  for (const mount of deps.modules.mounts) app.use(`/api/v1/${mount.prefix}`, mount.router);
  app.use((_req, _res, next) => { next(new AppError('NOT_FOUND', 'Route not found')); });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const meta = requestMeta(res);
    if (err instanceof ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: err.issues, requestId: meta.requestId } });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details, requestId: meta.requestId } });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body', requestId: meta.requestId } });
      return;
    }
    meta.logger.error({ err: err instanceof Error ? err.stack : String(err) }, 'unhandled error');
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId: meta.requestId } });
  });
  return app;
}
