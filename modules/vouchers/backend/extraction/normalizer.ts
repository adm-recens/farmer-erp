import { AppError, isValidIsoDate, multiplyMoney, normalizeDecimalString, parseDdMmYyyy, subtractMoney, sumMoney } from '@farmer/shared';
import type { ExtractionRawResult, NormalizedExtraction } from './types.js';
import { buildConfidence, type ConfidenceFieldInput } from './confidence.js';

function num(raw: string | number | null | undefined, field: string, uncertain: string[]): string | null {
  if (raw === null || raw === undefined) return null;
  const normalized = normalizeDecimalString(String(raw));
  if (normalized === null) { uncertain.push(field); return null; }
  return normalized;
}
function requiredNum(raw: string | number | null | undefined, field: string, uncertain: string[]): string {
  const v = num(raw, field, uncertain);
  if (v === null) throw new AppError('UNPROCESSABLE_VOUCHER', `AI could not read a valid number for ${field}`);
  return v;
}
function parseDate(raw: string | undefined, uncertain: string[]): string {
  if (!raw) throw new AppError('UNPROCESSABLE_VOUCHER', 'Missing voucher date');
  if (isValidIsoDate(raw)) return raw;
  const iso = parseDdMmYyyy(raw);
  if (iso) return iso;
  uncertain.push('voucherDate');
  throw new AppError('UNPROCESSABLE_VOUCHER', `Invalid voucher date: ${raw}`);
}
export function normalizeExtraction(raw: unknown): NormalizedExtraction {
  const r = raw as ExtractionRawResult;
  if (!r || typeof r !== 'object') throw new AppError('UNPROCESSABLE_VOUCHER', 'AI returned malformed response');
  if (r.isVoucher === false) throw new AppError('NOT_A_VOUCHER', 'NOT_A_VOUCHER: Image does not appear to be a purchase voucher');
  const uncertain = [...(Array.isArray(r.uncertainFields) ? r.uncertainFields : [])];
  const items = (r.items ?? []).map((it, i) => ({
    qty: requiredNum(it.qty, `items.${i}.qty`, uncertain),
    price: requiredNum(it.price, `items.${i}.price`, uncertain),
  }));
  const deductions = (r.deductions ?? []).map((d, i) => ({
    label: (d.label ?? '').trim(),
    ratePercent: num(d.ratePercent, `deductions.${i}.ratePercent`, uncertain),
    amount: requiredNum(d.amount, `deductions.${i}.amount`, uncertain),
  }));
  let grandTotal = num(r.printed?.grandTotal, 'grandTotal', uncertain);
  const printedGrandTotalPresent = grandTotal !== null;
  if (grandTotal === null) {
    const gross = sumMoney(items.map((it) => multiplyMoney(it.qty, it.price)));
    grandTotal = subtractMoney(gross, sumMoney(deductions.map((d) => d.amount)));
    if (!uncertain.includes('grandTotal')) uncertain.push('grandTotal');
  }
  const printedTotalQty = num(r.printed?.totalQty, 'printed.totalQty', uncertain);
  const printedGross = num(r.printed?.grossTotal, 'printed.grossTotal', uncertain);
  const scoreMap = new Map<string, number | string>();
  for (const entry of Array.isArray(r.confidence) ? r.confidence : []) {
    if (entry && typeof entry.field === 'string') scoreMap.set(entry.field, entry.score);
  }
  const confidenceFields: ConfidenceFieldInput[] = [];
  const addConfidence = (field: string, present: boolean) => {
    confidenceFields.push({ field, present, score: scoreMap.get(field) });
  };
  addConfidence('voucherNo', Boolean(String(r.voucherNo ?? '').trim()));
  addConfidence('voucherDate', Boolean(r.voucherDate));
  addConfidence('supplierName', Boolean(String(r.supplierName ?? '').trim()));
  addConfidence('agent.name', Boolean(String(r.agent?.name ?? '').trim()));
  addConfidence('agent.address', Boolean(String(r.agent?.address ?? '').trim()));
  addConfidence('agent.phone', Boolean(String(r.agent?.phone ?? '').trim()));
  (r.items ?? []).forEach((item, index) => {
    addConfidence(`items.${index}.qty`, item.qty !== null && item.qty !== undefined);
    addConfidence(`items.${index}.price`, item.price !== null && item.price !== undefined);
    if (item.amount !== null && item.amount !== undefined) addConfidence(`items.${index}.amount`, true);
  });
  (r.deductions ?? []).forEach((deduction, index) => {
    addConfidence(`deductions.${index}.label`, true);
    if (deduction.ratePercent !== null && deduction.ratePercent !== undefined) addConfidence(`deductions.${index}.ratePercent`, true);
    addConfidence(`deductions.${index}.amount`, deduction.amount !== null && deduction.amount !== undefined);
  });
  addConfidence('printed.totalQty', Boolean(printedTotalQty));
  addConfidence('printed.grossTotal', Boolean(printedGross));
  addConfidence('printed.grandTotal', true);
  const confidence = buildConfidence(confidenceFields, uncertain, { derivedGrandTotal: !printedGrandTotalPresent });

  const extraction: NormalizedExtraction = {
    voucherNo: String(r.voucherNo ?? '').trim(), voucherDate: parseDate(r.voucherDate, uncertain),
    agentName: String(r.agent?.name ?? '').trim(), agentAddress: String(r.agent?.address ?? '').trim(),
    agentPhone: String(r.agent?.phone ?? '').trim(), supplierName: String(r.supplierName ?? '').trim(),
    items, deductions, grandTotal, uncertainFields: uncertain, confidence,
  };
  if (!extraction.voucherNo || !extraction.agentName || !extraction.supplierName) {
    throw new AppError('UNPROCESSABLE_VOUCHER', 'AI response missing required voucher header fields');
  }
  if (!printedTotalQty && !printedGross) return extraction;
  extraction.printed = { ...(printedTotalQty ? { totalQty: printedTotalQty } : {}), ...(printedGross ? { grossTotal: printedGross } : {}) };
  return extraction;
}
