import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { calculateVoucher } from '../backend/domain';

interface FixtureItem {
  qty: string;
  price: string;
}

interface FixtureDeduction {
  label: string;
  ratePercent: string | null;
  amount: string;
}

interface Fixture {
  items: FixtureItem[];
  deductions: FixtureDeduction[];
  grandTotal: string;
  printed: { totalQty: string; grossTotal: string };
  expectedTotals: {
    totalQty: string;
    grossTotal: string;
    deductionsTotal: string;
    computedGrandTotal: string;
    roundingDelta: string;
  };
}

const dir = path.join(process.cwd(), 'fixtures/expected');
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort();

describe('fixture contracts', () => {
  it('contains exactly seven receipt fixtures', () => {
    expect(files).toHaveLength(7);
  });

  it.each(files.map((f) => [f, JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Fixture]))(
    '%s matches computed totals',
    (_name, fx: Fixture) => {
      const calc = calculateVoucher({
        items: fx.items.map((i) => ({ qty: i.qty, price: i.price })),
        deductions: fx.deductions,
        grandTotal: fx.grandTotal,
        tolerancePaise: 100,
        printed: { totalQty: fx.printed.totalQty, grossTotal: fx.printed.grossTotal },
      });
      expect(calc.derived.totalQty).toBe(fx.expectedTotals.totalQty);
      expect(calc.derived.grossTotal).toBe(fx.expectedTotals.grossTotal);
      expect(calc.derived.deductionsTotal).toBe(fx.expectedTotals.deductionsTotal);
      expect(calc.derived.computedGrandTotal).toBe(fx.expectedTotals.computedGrandTotal);
      expect(calc.derived.roundingDelta).toBe(fx.expectedTotals.roundingDelta);
      expect(calc.warnings.map((w) => w.code)).not.toContain('GRAND_TOTAL_MISMATCH');
      expect(calc.warnings.map((w) => w.code)).not.toContain('ITEM_AMOUNT_ADJUSTED');
    },
  );
});
