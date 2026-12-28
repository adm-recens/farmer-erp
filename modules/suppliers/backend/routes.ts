import express from 'express';
import { z } from 'zod';
import { AppError } from '@farmer/shared';
import type { KernelContext } from '@farmer/core';
import { supplierProfilePatchSchema } from '../contracts.js';
import type { SuppliersService } from './service.js';

const supplierIdSchema = z.string().uuid();

export function createSuppliersRouter(_ctx: KernelContext, service: SuppliersService): express.Router {
  const router = express.Router();

  router.get('/profiles', (_req, res, next) => {
    service.listProfiles().then((data) => res.json({ data })).catch(next);
  });

  router.get('/profiles/:supplierId', (req, res, next) => {
    try {
      const supplierId = supplierIdSchema.parse(req.params.supplierId);
      service.getProfile(supplierId).then((data) => res.json({ data })).catch(next);
    } catch (err) { next(err); }
  });

  router.patch('/profiles/:supplierId', (req, res, next) => {
    try {
      const supplierId = supplierIdSchema.parse(req.params.supplierId);
      const patch = supplierProfilePatchSchema.parse(req.body);
      if (Object.keys(patch).length === 0) throw new AppError('VALIDATION_ERROR', 'No profile fields supplied');
      service.upsertProfile(supplierId, patch).then((data) => res.json({ data })).catch(next);
    } catch (err) { next(err); }
  });

  return router;
}
