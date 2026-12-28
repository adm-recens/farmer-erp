import type { ModuleManifest } from '@farmer/core';
import { createVouchersModule } from '@farmer/module-vouchers/backend';
import { createSuppliersModule } from '@farmer/module-suppliers/backend';
export const moduleManifests: ModuleManifest[] = [createVouchersModule(), createSuppliersModule()];
