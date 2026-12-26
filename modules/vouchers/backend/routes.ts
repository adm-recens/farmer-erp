import express, { type Response } from 'express';
import multer from 'multer';
import { AppError } from '@farmer/shared';
import { requestMeta, stableRequestHash, type KernelContext } from '@farmer/core';
import { voucherCreateInputSchema, voucherListQuerySchema, voucherSummaryQuerySchema, voucherUpdateInputSchema } from '../contracts.js';
import type { VouchersService } from './service.js';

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
      service.storeImage(req.file.buffer, req.file.originalname).then(({ image, created }) => {
        res.status(created ? 201 : 200).json({ data: { image } });
      }).catch(next);
    });
  });
  router.get('/:id/content', (req, res, next) => {
    service.getImageContent(String(req.params.id)).then(({ bytes, mime }) => {
      res.setHeader('Content-Type', mime); res.setHeader('Cache-Control', 'private, max-age=3600'); res.send(bytes);
    }).catch(next);
  });
  return router;
}
export function createVouchersRouter(ctx: KernelContext, service: VouchersService): express.Router {
  const router = express.Router();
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
  router.get('/', (req, res, next) => {
    const q = voucherListQuerySchema.parse(req.query);
    service.list(q).then(({ data, meta }) => res.json({ data, meta })).catch(next);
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
