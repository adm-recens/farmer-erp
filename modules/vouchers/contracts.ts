import { z } from 'zod';
import { isValidIsoDate } from '@farmer/shared';

export const decimalStringSchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Decimal string required').transform((v) => v);
export const signedDecimalStringSchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/);
export const positiveQtySchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/).refine((v) => Number(v) > 0, 'qty must be > 0');
export const isoDateSchema = z.string().refine(isValidIsoDate, 'Expected YYYY-MM-DD');

export const voucherItemInputSchema = z.object({
  qty: positiveQtySchema, price: decimalStringSchema, amount: decimalStringSchema.optional(),
}).strict();
export const voucherDeductionInputSchema = z.object({
  label: z.string().trim().max(120), ratePercent: signedDecimalStringSchema.nullish(), amount: decimalStringSchema,
}).strict();

const editableBase = {
  voucherNo: z.string().trim().min(1).max(64),
  voucherDate: isoDateSchema,
  agentName: z.string().trim().min(1).max(200),
  agentAddress: z.string().trim().max(500).default(''),
  agentPhone: z.string().trim().max(64).default(''),
  supplierName: z.string().trim().min(1).max(200),
  deductions: z.array(voucherDeductionInputSchema).max(50).default([]),
  grandTotal: decimalStringSchema,
  notes: z.string().trim().max(2000).default(''),
};
export const voucherCreateInputSchema = z.object({
  ...editableBase,
  items: z.array(voucherItemInputSchema).min(1).max(100),
  imageId: z.string().uuid().optional(),
}).strict();
export const voucherUpdateInputSchema = z.object({
  ...editableBase,
  items: z.array(voucherItemInputSchema).max(100),
}).strict();
export const voucherListQuerySchema = z.object({
  status: z.enum(['all', 'draft', 'confirmed']).default('all'),
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  agentId: z.string().uuid().optional(), supplierId: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();
export const voucherBulkActionSchema = z.object({
  action: z.enum(['approve', 'reject']),
  q: z.string().trim().max(100).optional(),
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  agentId: z.string().uuid().optional(), supplierId: z.string().uuid().optional(),
}).strict();
export interface VoucherBulkActionFilters { q?: string; from?: string; to?: string; agentId?: string; supplierId?: string; }
export interface VoucherBulkActionFailure { id: string; voucherNo: string; code: string; message: string; }
export interface VoucherBulkActionResponse {
  action: 'approve' | 'reject'; matched: number; succeeded: number; failed: VoucherBulkActionFailure[];
}
export const voucherSummaryQuerySchema = z.object({
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  agentId: z.string().uuid().optional(), supplierId: z.string().uuid().optional(),
  includeDrafts: z.coerce.boolean().default(false),
  q: z.string().trim().max(100).optional(),
}).strict();

export const supplierInsightsQuerySchema = z.object({
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  includeDrafts: z.coerce.boolean().default(false),
}).strict();

export type VoucherItemInput = z.infer<typeof voucherItemInputSchema>;
export type VoucherDeductionInput = z.infer<typeof voucherDeductionInputSchema>;
export type VoucherCreateInput = z.infer<typeof voucherCreateInputSchema>;
export type VoucherUpdateInput = z.infer<typeof voucherUpdateInputSchema>;

export type WarningCode =
  | 'ITEM_AMOUNT_ADJUSTED' | 'GROSS_TOTAL_MISMATCH' | 'TOTAL_QTY_MISMATCH' | 'GRAND_TOTAL_MISMATCH'
  | 'DATE_AMBIGUOUS' | 'UNCERTAIN_FIELD';
export interface VoucherWarning { code: WarningCode; message: string; field?: string; }
export interface VoucherTotals { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; roundingDelta: string; }
export interface VoucherImageDto { id: string; mime: string; sizeBytes: number; width: number | null; height: number | null; sha256: string; url: string; }
export interface VoucherConfidenceDto { overall: number; fields: Record<string, number>; }
export interface VoucherDetailDto {
  id: string; voucherNo: string; voucherDate: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual';
  agent: { id: string; name: string; address: string; phone: string };
  supplier: { id: string; name: string; phone: string };
  items: { position: number; qty: string; price: string; amount: string }[];
  deductions: { position: number; label: string; ratePercent: string | null; amount: string }[];
  totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; computedGrandTotal: string; roundingDelta: string;
  notes: string; image: VoucherImageDto | null; warnings: VoucherWarning[]; confidence: VoucherConfidenceDto | null;
  createdAt: string; updatedAt: string; confirmedAt: string | null;
}

export interface VoucherListQuery { status: 'all' | 'draft' | 'confirmed'; from?: string; to?: string; agentId?: string; supplierId?: string; q?: string; page: number; limit: number; }
export interface VoucherAgentOption { id: string; name: string; address: string; phone: string; }
export interface VoucherSupplierOption { id: string; name: string; phone: string; }
export interface VoucherListItemDto { id: string; voucherNo: string; voucherDate: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual'; agentName: string; supplierName: string; totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; imageId: string | null; createdAt: string; extractionConfidence: number | null; }
export interface VoucherSummaryResponse { voucherCount: number; totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; computedGrandTotal: string; roundingDeltaTotal: string; deductionsByLabel: { label: string; total: string }[]; daily: { date: string; count: number; grossTotal: string; grandTotal: string }[]; monthly: { month: string; count: number; grossTotal: string; grandTotal: string }[]; }
export interface VoucherSummaryQuery { from?: string; to?: string; agentId?: string; supplierId?: string; includeDrafts: boolean; q?: string; }
export interface SupplierInsightsQuery { from?: string; to?: string; includeDrafts: boolean; }
export interface SupplierOverviewDto {
  id: string; name: string; phone: string;
  confirmedCount: number; draftCount: number;
  grandTotal: string; lastVoucherDate: string | null;
}
export interface SupplierInsightsDto {
  supplier: { id: string; name: string; phone: string };
  range: { from: string | null; to: string | null; includeDrafts: boolean };
  kpis: {
    voucherCount: number; confirmedCount: number; draftCount: number;
    totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string;
    avgGrandTotal: string; firstVoucherDate: string | null; lastVoucherDate: string | null;
  };
  monthly: { month: string; count: number; grossTotal: string; grandTotal: string }[];
  daily: { date: string; count: number; grossTotal: string; grandTotal: string }[];
  deductionsByLabel: { label: string; total: string }[];
  agents: { id: string; name: string; count: number; grandTotal: string }[];
  confidence: { average: number | null; lowCount: number; total: number };
}
