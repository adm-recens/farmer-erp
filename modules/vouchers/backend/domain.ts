import { moneyDelta, multiplyMoney, subtractMoney, sumMoney, withinTolerance } from '@farmer/shared';
import type { VoucherItemInput, VoucherDeductionInput, VoucherWarning } from '../contracts.js';

export interface CalculateVoucherInput {
  items: VoucherItemInput[];
  deductions: VoucherDeductionInput[];
  grandTotal: string;
  tolerancePaise: number;
  printed?: { totalQty?: string; grossTotal?: string };
}
export interface CalculatedVoucher {
  items: { position: number; qty: string; price: string; amount: string }[];
  deductions: { position: number; label: string; ratePercent: string | null; amount: string }[];
  derived: { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; roundingDelta: string };
  grandTotal: string;
  suggestedGrandTotal: string;
  warnings: VoucherWarning[];
}

export function calculateVoucher(input: CalculateVoucherInput): CalculatedVoucher {
  const warnings: VoucherWarning[] = [];
  const items = input.items.map((item, i) => {
    const computed = multiplyMoney(item.qty, item.price);
    if (item.amount !== undefined && item.amount !== computed) {
      warnings.push({ code: 'ITEM_AMOUNT_ADJUSTED', message: 'Item amount recalculated from qty × price', field: `items.${i}.amount` });
    }
    return { position: i, qty: item.qty, price: item.price, amount: computed };
  });
  const deductions = input.deductions.map((d, i) => {
    if (d.label.trim() === '') warnings.push({ code: 'UNLABELED_DEDUCTION', message: 'Deduction has no label', field: `deductions.${i}.label` });
    return { position: i, label: d.label.trim(), ratePercent: d.ratePercent ?? null, amount: d.amount };
  });
  const totalQty = sumMoney(items.map((i) => i.qty));
  const grossTotal = sumMoney(items.map((i) => i.amount));
  const deductionsTotal = sumMoney(deductions.map((d) => d.amount));
  const computedGrandTotal = subtractMoney(grossTotal, deductionsTotal);
  const roundingDelta = moneyDelta(input.grandTotal, computedGrandTotal);
  if (input.printed?.totalQty !== undefined && moneyDelta(input.printed.totalQty, totalQty) !== '0.00') {
    warnings.push({ code: 'TOTAL_QTY_MISMATCH', message: `Printed total qty ${input.printed.totalQty} differs from item sum ${totalQty}`, field: 'items' });
  }
  if (input.printed?.grossTotal !== undefined && moneyDelta(input.printed.grossTotal, grossTotal) !== '0.00') {
    warnings.push({ code: 'GROSS_TOTAL_MISMATCH', message: `Printed gross ${input.printed.grossTotal} differs from item sum ${grossTotal}`, field: 'items' });
  }
  if (!withinTolerance(input.grandTotal, computedGrandTotal, input.tolerancePaise)) {
    warnings.push({
      code: 'GRAND_TOTAL_MISMATCH',
      message: `Printed grand total ${input.grandTotal} differs from computed net ${computedGrandTotal} beyond tolerance`,
      field: 'grandTotal',
    });
  }
  return { items, deductions, derived: { totalQty, grossTotal, deductionsTotal, computedGrandTotal, roundingDelta }, grandTotal: input.grandTotal, suggestedGrandTotal: computedGrandTotal, warnings };
}
