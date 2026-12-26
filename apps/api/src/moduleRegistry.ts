import type { ModuleManifest } from '@farmer/core';
import { createVouchersModule } from '@farmer/module-vouchers/backend';
export const moduleManifests: ModuleManifest[] = [createVouchersModule()];
