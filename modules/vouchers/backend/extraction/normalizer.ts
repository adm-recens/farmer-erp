import { AppError, isValidIsoDate, multiplyMoney, normalizeDecimalString, parseDdMmYyyy, subtractMoney, sumMoney } from '@farmer/shared';
import type { ExtractionRawResult, NormalizedExtraction } from './types.js';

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
  if (grandTotal === null) {
    const gross = sumMoney(items.map((it) => multiplyMoney(it.qty, it.price)));
    grandTotal = subtractMoney(gross, sumMoney(deductions.map((d) => d.amount)));
    if (!uncertain.includes('grandTotal')) uncertain.push('grandTotal');
  }
  const printedTotalQty = num(r.printed?.totalQty, 'printed.totalQty', uncertain);
  const printedGross = num(r.printed?.grossTotal, 'printed.grossTotal', uncertain);
  const extraction: NormalizedExtraction = {
    voucherNo: String(r.voucherNo ?? '').trim(), voucherDate: parseDate(r.voucherDate, uncertain),
    agentName: String(r.agent?.name ?? '').trim(), agentAddress: String(r.agent?.address ?? '').trim(),
    agentPhone: String(r.agent?.phone ?? '').trim(), supplierName: String(r.supplierName ?? '').trim(),
    items, deductions, grandTotal, uncertainFields: uncertain,
  };
  if (!extraction.voucherNo || !extraction.agentName || !extraction.supplierName) {
    throw new AppError('UNPROCESSABLE_VOUCHER', 'AI response missing required voucher header fields');
  }
  if (!printedTotalQty && !printedGross) return extraction;
  extraction.printed = { ...(printedTotalQty ? { totalQty: printedTotalQty } : {}), ...(printedGross ? { grossTotal: printedGross } : {}) };
  return extraction;
}
