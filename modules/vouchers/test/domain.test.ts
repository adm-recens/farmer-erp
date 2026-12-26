import { describe, expect, it } from 'vitest';
import { calculateVoucher } from '../backend/domain';

describe('voucher domain', () => {
  it('reproduces fixture voucher 214 with printed total preserved', () => {
    const r = calculateVoucher({
      items: [
        { qty: '3', price: '2100.00', amount: '6300.00' },
        { qty: '2', price: '2100.00', amount: '4200.00' },
        { qty: '3', price: '1360.00', amount: '4080.00' },
      ],
      deductions: [
        { label: 'Comm @ ? 4.00 %', ratePercent: '4.00', amount: '583.20' },
        { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
        { label: 'UnLoading', ratePercent: null, amount: '58.40' },
        { label: '', ratePercent: null, amount: '146.00' },
        { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
      ],
      grandTotal: '12624.00', tolerancePaise: 100,
    });
    expect(r.derived.totalQty).toBe('8.00');
    expect(r.derived.grossTotal).toBe('14580.00');
    expect(r.derived.deductionsTotal).toBe('1956.60');
    expect(r.derived.computedGrandTotal).toBe('12623.40');
    expect(r.derived.roundingDelta).toBe('0.60');
    expect(r.grandTotal).toBe('12624.00');
    expect(r.warnings.map((w) => w.code)).not.toContain('UNLABELED_DEDUCTION');
    expect(r.deductions[3]?.label).toBe('');
    expect(r.warnings.map((w) => w.code)).not.toContain('GRAND_TOTAL_MISMATCH');
  });

  it('warns when delta exceeds tolerance and corrects item amount', () => {
    const r = calculateVoucher({
      items: [{ qty: '2', price: '10.00', amount: '999.00' }], deductions: [],
      grandTotal: '25.00', tolerancePaise: 0,
    });
    expect(r.items[0]?.amount).toBe('20.00');
    expect(r.suggestedGrandTotal).toBe('20.00');
    expect(r.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['ITEM_AMOUNT_ADJUSTED', 'GRAND_TOTAL_MISMATCH']),
    );
  });

  it('flags printed gross/qty mismatches when hints provided', () => {
    const r = calculateVoucher({
      items: [{ qty: '1', price: '100.00', amount: '100.00' }], deductions: [], grandTotal: '100.00',
      printed: { totalQty: '2', grossTotal: '200.00' }, tolerancePaise: 100,
    });
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['TOTAL_QTY_MISMATCH', 'GROSS_TOTAL_MISMATCH']));
  });
});
