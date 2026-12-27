export interface ExtractionInput { bytes: Buffer; mime: string; promptVersion: string; }
export interface ExtractionRawAgent { name: string; address?: string | null; phone?: string | null; }
export interface ExtractionRawItem { qty: string | number; price: string | number; amount?: string | number | null; }
export interface ExtractionRawDeduction { label: string; ratePercent?: string | number | null; amount: string | number; }
export interface ExtractionRawConfidence { field: string; score: number | string; }
export interface ExtractionRawResult {
  isVoucher: boolean;
  agent?: ExtractionRawAgent; voucherNo?: string; voucherDate?: string; supplierName?: string;
  items?: ExtractionRawItem[]; deductions?: ExtractionRawDeduction[];
  printed?: { totalQty?: string | number | null; grossTotal?: string | number | null; grandTotal?: string | number | null };
  uncertainFields?: string[];
  confidence?: ExtractionRawConfidence[];
}
export interface NormalizedExtraction {
  voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string;
  items: { qty: string; price: string }[];
  deductions: { label: string; ratePercent: string | null; amount: string }[];
  grandTotal: string;
  printed?: { totalQty?: string; grossTotal?: string };
  uncertainFields: string[];
  confidence: import('./confidence.js').ExtractionConfidence;
}
export interface ReceiptExtractor {
  readonly provider: string;
  readonly model: string;
  extract(input: ExtractionInput): Promise<ExtractionRawResult>;
}
export const PROMPT_VERSION = 'vouchers-extract-v2';
