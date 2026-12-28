export interface VoucherWarning { code: string; message: string; field?: string; }
export interface VoucherSummary {
  voucherCount: number; totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string;
  computedGrandTotal: string; roundingDeltaTotal: string;
  deductionsByLabel: { label: string; total: string }[];
  daily: { date: string; count: number; grossTotal: string; grandTotal: string }[];
  monthly: { month: string; count: number; grossTotal: string; grandTotal: string }[];
}
export interface VoucherListItem { id: string; voucherNo: string; voucherDate: string; status: 'draft'|'confirmed'; source: 'ai'|'manual'; agentName: string; supplierName: string; totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; imageId: string | null; createdAt: string; extractionConfidence: number | null; }
export interface VoucherImage { id: string; mime: string; sizeBytes: number; width: number | null; height: number | null; sha256: string; url: string; }
export interface VoucherConfidence { overall: number; fields: Record<string, number>; }
export interface VoucherDetail {
  id: string; voucherNo: string; voucherDate: string; status: 'draft'|'confirmed'; source: 'ai'|'manual';
  agent: { id: string; name: string; address: string; phone: string };
  supplier: { id: string; name: string; phone: string };
  items: { position: number; qty: string; price: string; amount: string }[];
  deductions: { position: number; label: string; ratePercent: string | null; amount: string }[];
  totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; computedGrandTotal: string; roundingDelta: string;
  notes: string; image: VoucherImage | null; warnings: VoucherWarning[]; confidence: VoucherConfidence | null; createdAt: string; updatedAt: string; confirmedAt: string | null;
}
export interface VoucherItemInput { qty: string; price: string; amount?: string; }
export interface VoucherDeductionInput { label: string; ratePercent?: string | null; amount: string; }
export interface VoucherCreateInput { voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string; items: VoucherItemInput[]; deductions: VoucherDeductionInput[]; grandTotal: string; notes: string; imageId?: string; }
export interface VoucherUpdateInput { voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string; items: VoucherItemInput[]; deductions: VoucherDeductionInput[]; grandTotal: string; notes: string; }
export interface AgentOption { id: string; name: string; address: string; phone: string; }
export interface SupplierOption { id: string; name: string; phone: string; }
export interface CoreSettings { timezone: string; currency: string; roundingTolerancePaise: number; searchEnabled: boolean; voucherMaxUploadItems: number; }
export interface AuthMe { authenticated: boolean; pinRequired: boolean; }

export interface SupplierOverviewDto {
  id: string; name: string; phone: string;
  confirmedCount: number; draftCount: number;
  grandTotal: string; lastVoucherDate: string | null;
}
export interface SupplierProfileDto {
  supplierId: string; phone: string; address: string; notes: string; tags: string[]; updatedAt: string | null;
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
