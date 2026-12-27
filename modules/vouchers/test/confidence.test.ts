import { describe, expect, it } from 'vitest';
import { buildConfidence } from '../backend/extraction/confidence.js';

describe('buildConfidence', () => {
  it('computes a weighted overall and field map', () => {
    const result = buildConfidence(
      [
        { field: 'voucherNo', present: true, score: 0.9 },
        { field: 'voucherDate', present: true, score: 1 },
        { field: 'supplierName', present: true, score: 1 },
        { field: 'agent.name', present: true, score: 1 },
        { field: 'printed.grandTotal', present: true, score: 0.8 },
        { field: 'items.0.qty', present: true, score: 0.7 },
        { field: 'items.0.price', present: true, score: 0.7 },
        { field: 'deductions.0.amount', present: true, score: 0.6 },
      ],
      [],
    );
    expect(result.fields.voucherNo).toBe(0.9);
    expect(result.overall).toBe(0.85);
  });

  it('caps uncertain fields and derived totals', () => {
    const result = buildConfidence(
      [
        { field: 'voucherNo', present: true, score: 0.99 },
        { field: 'printed.grandTotal', present: true, score: 0.99 },
      ],
      ['voucherNo', 'grandTotal'],
      { derivedGrandTotal: true },
    );
    expect(result.fields.voucherNo).toBe(0.4);
    expect(result.fields['printed.grandTotal']).toBe(0.4);
  });

  it('falls back, clamps and marks absent fields', () => {
    const result = buildConfidence(
      [
        { field: 'voucherNo', present: true, score: undefined },
        { field: 'voucherDate', present: true, score: 2 },
        { field: 'supplierName', present: true, score: -1 },
        { field: 'agent.name', present: true, score: Number.NaN },
        { field: 'printed.grandTotal', present: false, score: 0.99 },
      ],
      [],
      { derivedGrandTotal: true },
    );
    expect(result.fields.voucherNo).toBe(0.8);
    expect(result.fields.voucherDate).toBe(1);
    expect(result.fields.supplierName).toBe(0);
    expect(result.fields['agent.name']).toBe(0.8);
    expect(result.fields['printed.grandTotal']).toBe(0);
  });

  it('returns zero when there are no fields', () => {
    expect(buildConfidence([], []).overall).toBe(0);
  });
});
