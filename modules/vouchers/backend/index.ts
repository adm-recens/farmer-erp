import type { KernelContext, ModuleManifest } from '@farmer/core';
import { createImagesRouter, createVouchersRouter } from './routes.js';
import { createVouchersService, type ReceiptExtractor } from './service.js';
import { createExtractorFromConfig } from './extraction/provider.js';
import { Semaphore } from './extraction/scan.js';

export interface VouchersModuleOptions { extractor?: ReceiptExtractor; }
export function createVouchersModule(opts: VouchersModuleOptions = {}): ModuleManifest {
  return {
    id: 'vouchers', name: 'Vouchers', version: '1.0.0', kernelVersion: '^1.0.0',
    eventsPublished: ['vouchers.voucher.confirmed', 'vouchers.voucher.updated', 'vouchers.voucher.deleted'],
    ui: { routes: [{ path: '/vouchers', title: 'Vouchers' }], widgets: [{ id: 'voucher-summary', title: 'Voucher summary', order: 10 }],
      navItem: { label: 'Vouchers', icon: 'receipt', to: '/vouchers', order: 20 } },
    createModule(ctx: KernelContext) {
      const service = createVouchersService(ctx, { extractor: opts.extractor });
      const extractor = opts.extractor ?? createExtractorFromConfig(ctx.config, ctx.logger);
      const sem = new Semaphore(ctx.config.aiConcurrency);
      return { mounts: [
        { prefix: 'vouchers', router: createVouchersRouter(ctx, service, { extractor, sem }) },
        { prefix: 'images', router: createImagesRouter(ctx, service) },
      ], eventHandlers: [] };
    },
  };
}
export const vouchersModule = createVouchersModule();
export { backfillPhashes } from './phashBackfill.js';
