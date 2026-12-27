import { describe, expect, it } from 'vitest';
import { normalizeExtraction } from '../backend/extraction/normalizer';

describe('normalizeExtraction', () => {
  it('normalizes fixture 214 shape and computes missing grand total fallback', () => {
    const raw = {
      isVoucher: true,
      agent: { name: 'AHMED SHARIF & BROS', address: 'DARUSHAFA X ROAD, HYDERABAD 500024', phone: '040-24412139, 9949333786' },
      voucherNo: '214', voucherDate: '2024-04-26', supplierName: 'TK',
      items: [
        { qty: 3, price: '2100.00', amount: '6300.00' },
        { qty: 2, price: '2100', amount: '4200' },
        { qty: 3, price: '1360.00', amount: '4080.00' },
      ],
      deductions: [
        { label: 'Comm @ ? 4.00 %', ratePercent: 4, amount: '583.20' },
        { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
        { label: 'UnLoading', ratePercent: null, amount: '58.40' },
        { label: '', ratePercent: null, amount: '146.00' },
        { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
      ],
      printed: { totalQty: '8', grossTotal: '14580.00', grandTotal: '12624.00' },
      uncertainFields: [],
      confidence: [
        { field: 'voucherNo', score: 0.98 }, { field: 'voucherDate', score: 0.97 },
        { field: 'supplierName', score: 0.96 }, { field: 'agent.name', score: 0.95 },
        { field: 'printed.grandTotal', score: 0.94 },
      ],
    };
    const out = normalizeExtraction(raw);
    expect(out.voucherDate).toBe('2024-04-26');
    expect(out.items[0]).toEqual({ qty: '3.00', price: '2100.00' });
    expect(out.grandTotal).toBe('12624.00');
    expect(out.printed).toEqual({ totalQty: '8.00', grossTotal: '14580.00' });
    expect(out.confidence.overall).toBeGreaterThan(0.85);
    expect(out.confidence.fields.voucherNo).toBe(0.98);
    expect(out.confidence.fields['printed.grandTotal']).toBe(0.94);
  });

  it('rejects non-voucher and missing grand total falls back to computed net', () => {
    expect(() => normalizeExtraction({ isVoucher: false })).toThrow(/NOT_A_VOUCHER/);
    const out = normalizeExtraction({
      isVoucher: true, agent: { name: 'A' }, voucherNo: '1', voucherDate: '01/04/2024', supplierName: 'S',
      items: [{ qty: '2', price: '10' }], deductions: [{ label: 'Comm', amount: '1' }], uncertainFields: [],
    });
    expect(out.voucherDate).toBe('2024-04-01');
    expect(out.grandTotal).toBe('19.00');
    expect(out.uncertainFields).toContain('grandTotal');
    expect(out.confidence.overall).toBeGreaterThan(0);
    expect(out.confidence.fields['printed.grandTotal']).toBeLessThanOrEqual(0.6);
  });
});
