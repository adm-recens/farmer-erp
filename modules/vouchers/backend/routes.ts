import express, { type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import { requestMeta, stableRequestHash, type KernelContext } from '@farmer/core';
import { z } from 'zod';
import { supplierInsightsQuerySchema, voucherBulkActionSchema, voucherCreateInputSchema, voucherListQuerySchema, voucherSummaryQuerySchema, voucherUpdateInputSchema } from '../contracts.js';
import type { VouchersService } from './service.js';
import type { ReceiptExtractor } from './extraction/types.js';
import { scanVoucher, Semaphore } from './extraction/scan.js';

function allowPossibleDuplicate(req: express.Request): boolean {
  return req.query.allowPossibleDuplicate === '1' || req.header('x-allow-possible-duplicate') === '1';
}
function idem<T>(ctx: KernelContext, req: express.Request, res: Response, scope: string, body: unknown, run: () => Promise<{ statusCode: number; body: unknown }>): Promise<T | unknown> {
  return ctx.idempotency.execute({ key: req.header('idempotency-key') ?? undefined, scope, requestHash: stableRequestHash(body), run })
    .then((r) => { res.status(r.statusCode).json(r.body); return r.body; });
}
export function createImagesRouter(ctx: KernelContext, service: VouchersService): express.Router {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ctx.config.uploadMaxBytes, files: 1 } });
  router.post('/', (req, res, next) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) { next(new AppError('INVALID_IMAGE', err instanceof Error ? err.message : 'Upload failed')); return; }
      if (!req.file) { next(new AppError('INVALID_IMAGE', 'Missing multipart field image')); return; }
      service.storeImage(req.file.buffer, req.file.originalname, { allowPossibleDuplicate: allowPossibleDuplicate(req) }).then(({ image, created }) => {
        res.status(created ? 201 : 200).json({ data: { image } });
      }).catch(next);
    });
  });
  router.get('/:id/content', (req, res, next) => {
    service.getImageContent(String(req.params.id)).then(({ bytes, mime }) => {
      res.setHeader('Content-Type', mime); res.setHeader('Cache-Control', 'private, max-age=3600'); res.send(bytes);
    }).catch(next);
  });
  router.get('/:id/thumb', (req, res, next) => {
    const width = Number(req.query.w);
    const safeWidth = Number.isFinite(width) ? Math.min(Math.max(Math.trunc(width), 80), 640) : 160;
    service.getImageThumbnail(String(req.params.id), safeWidth).then(({ bytes, mime }) => {
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
      res.send(bytes);
    }).catch(next);
  });
  return router;
}
export function createVouchersRouter(ctx: KernelContext, service: VouchersService, scan: { extractor: ReceiptExtractor | null; sem: Semaphore | null }): express.Router {
  const router = express.Router();
  const scanUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ctx.config.uploadMaxBytes, files: 1 } });
  const scanLimiter = rateLimit({
    windowMs: 60_000,
    limit: ctx.config.scanRateLimitPerMin,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many scan requests; retry shortly'));
    },
  });
  router.post('/scan', scanLimiter, (req, res, next) => {
    scanUpload.single('image')(req, res, async (err: unknown) => {
      try {
        if (err) throw new AppError('INVALID_IMAGE', err instanceof Error ? err.message : 'Upload failed');
        if (!req.file) throw new AppError('INVALID_IMAGE', 'Missing multipart field image');
        if (!scan.extractor || !scan.sem) throw new AppError('AI_DISABLED', 'AI extraction is not configured');
        const meta = requestMeta(res);
        const file = req.file;
        const fileHash = createHash('sha256').update(file.buffer).digest('hex');
        const allow = allowPossibleDuplicate(req);
        const data = await ctx.idempotency.execute({
          key: req.header('idempotency-key') ?? undefined,
          scope: 'POST:/api/v1/vouchers/scan',
          requestHash: stableRequestHash([file.size, file.originalname, fileHash, allow]),
          run: async () => ({ statusCode: 201, body: { data: await scanVoucher(ctx, service, scan.extractor!, file.buffer, file.originalname, meta.requestId, scan.sem!, { allowPossibleDuplicate: allow }) } }),
        });
        res.status(data.statusCode).json(data.body);
      } catch (e) { next(e); }
    });
  });
  router.post('/bulk-actions', async (req, res, next) => {
    try {
      const input = voucherBulkActionSchema.parse(req.body);
      const meta = requestMeta(res);
      const { action, ...filters } = input;
      await idem(ctx, req, res, 'POST:/api/v1/vouchers/bulk-actions', input, async () => ({
        statusCode: 200,
        body: { data: await service.bulkAction(action, filters, meta.requestId) },
      }));
    } catch (err) { next(err); }
  });
  router.get('/summary', (req, res, next) => {
    const q = voucherSummaryQuerySchema.parse(req.query);
    service.summary(q).then((data) => res.json({ data })).catch(next);
  });
  router.get('/agents', (_req, res, next) => {
    service.listAgents().then((data) => res.json({ data })).catch(next);
  });
  router.get('/suppliers', (_req, res, next) => {
    service.listSuppliers().then((data) => res.json({ data })).catch(next);
  });
  router.get('/suppliers/overview', (_req, res, next) => {
    service.supplierOverview().then((data) => res.json({ data })).catch(next);
  });
  router.get('/suppliers/:id/insights', (req, res, next) => {
    try {
      const id = z.string().uuid().parse(req.params.id);
      const q = supplierInsightsQuerySchema.parse(req.query);
      service.supplierInsights(id, q).then((data) => res.json({ data })).catch(next);
    } catch (err) { next(err); }
  });
  router.get('/', async (req, res, next) => {
    try {
      const q = voucherListQuerySchema.parse(req.query);
      if (!(await ctx.settings.getAll()).searchEnabled) q.q = undefined;
      const { data, meta } = await service.list(q);
      res.json({ data, meta });
    } catch (err) { next(err); }
  });
  router.post('/', async (req, res, next) => {
    try {
      const input = voucherCreateInputSchema.parse(req.body);
      const meta = requestMeta(res);
      await idem(ctx, req, res, 'POST:/api/v1/vouchers', input, async () => {
        const data = await service.createManual(input, meta.requestId);
        return { statusCode: 201, body: { data } };
      });
    } catch (err) { next(err); }
  });
  router.get('/:id', (req, res, next) => {
    service.getDetail(String(req.params.id)).then((data) => res.json({ data })).catch(next);
  });
  router.patch('/:id', async (req, res, next) => {
    try {
      const input = voucherUpdateInputSchema.parse(req.body);
      const meta = requestMeta(res);
      const data = await service.update(String(req.params.id), input, meta.requestId);
      res.json({ data });
    } catch (err) { next(err); }
  });
  router.post('/:id/confirm', async (req, res, next) => {
    try {
      const meta = requestMeta(res);
      await idem(ctx, req, res, `POST:/api/v1/vouchers/${String(req.params.id)}/confirm`, { id: req.params.id }, async () => {
        const data = await service.confirm(String(req.params.id), meta.requestId);
        return { statusCode: 200, body: { data } };
      });
    } catch (err) { next(err); }
  });
  router.delete('/:id', async (req, res, next) => {
    try {
      const meta = requestMeta(res);
      const data = await service.remove(String(req.params.id), meta.requestId);
      res.json({ data });
    } catch (err) { next(err); }
  });
  return router;
}
