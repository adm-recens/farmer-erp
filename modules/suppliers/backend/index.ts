import type { KernelContext, ModuleManifest } from '@farmer/core';
import { createSuppliersRouter } from './routes.js';
import { createSuppliersService } from './service.js';

export function createSuppliersModule(): ModuleManifest {
  return {
    id: 'suppliers',
    name: 'Suppliers',
    version: '0.1.0',
    kernelVersion: '^1.0.0',
    dependsOn: ['vouchers'],
    ui: {
      routes: [
        { path: '/suppliers', title: 'Suppliers' },
        { path: '/suppliers/:id', title: 'Supplier' },
        { path: '/suppliers/:id/details', title: 'Supplier details' },
        { path: '/suppliers/:id/insights', title: 'Supplier insights' },
      ],
      navItem: { label: 'Suppliers', icon: 'users', to: '/suppliers', order: 30 },
    },
    createModule(ctx: KernelContext) {
      const service = createSuppliersService(ctx);
      return { mounts: [{ prefix: 'suppliers', router: createSuppliersRouter(ctx, service) }] };
    },
  };
}
export const suppliersModule = createSuppliersModule();
