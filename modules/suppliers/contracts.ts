import { z } from 'zod';

export const supplierProfilePatchSchema = z.object({
  phone: z.string().trim().max(64).optional(),
  address: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
}).strict();

export type SupplierProfilePatch = z.infer<typeof supplierProfilePatchSchema>;

export interface SupplierProfileDto {
  supplierId: string;
  phone: string;
  address: string;
  notes: string;
  tags: string[];
  updatedAt: string | null;
}
