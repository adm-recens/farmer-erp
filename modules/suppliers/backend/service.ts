import type { KernelContext } from '@farmer/core';
import type { SupplierProfileDto, SupplierProfilePatch } from '../contracts.js';
import * as repo from './repository.js';

export interface SuppliersService {
  listProfiles(): Promise<SupplierProfileDto[]>;
  getProfile(supplierId: string): Promise<SupplierProfileDto>;
  upsertProfile(supplierId: string, patch: SupplierProfilePatch): Promise<SupplierProfileDto>;
}

function toDto(row: repo.ProfileRow): SupplierProfileDto {
  return {
    supplierId: row.supplier_id,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    tags: row.tags,
    updatedAt: row.updated_at.toISOString(),
  };
}

export function createSuppliersService(ctx: KernelContext): SuppliersService {
  return {
    async listProfiles() {
      return (await repo.listProfiles(ctx.db)).map(toDto);
    },
    async getProfile(supplierId) {
      const row = await repo.getProfile(ctx.db, supplierId);
      return row ? toDto(row) : { supplierId, phone: '', address: '', notes: '', tags: [], updatedAt: null };
    },
    async upsertProfile(supplierId, patch) {
      return toDto(await repo.upsertProfile(ctx.db, supplierId, patch));
    },
  };
}
