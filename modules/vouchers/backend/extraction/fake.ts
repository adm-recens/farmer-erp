import type { ExtractionRawResult, ReceiptExtractor } from './types.js';

export const FIXTURE_214: ExtractionRawResult = {
  isVoucher: true,
  agent: { name: 'AHMED SHARIF & BROS', address: 'DARUSHAFA X ROAD, HYDERABAD 500024', phone: '040-24412139, 9949333786' },
  voucherNo: '214', voucherDate: '2024-04-26', supplierName: 'TK',
  items: [{ qty: '3', price: '2100.00', amount: '6300.00' }, { qty: '2', price: '2100.00', amount: '4200.00' }, { qty: '3', price: '1360.00', amount: '4080.00' }],
  deductions: [
    { label: 'Comm @ ? 4.00 %', ratePercent: '4.00', amount: '583.20' },
    { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
    { label: 'UnLoading', ratePercent: null, amount: '58.40' },
    { label: '', ratePercent: null, amount: '146.00' },
    { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
  ],
  printed: { totalQty: '8', grossTotal: '14580.00', grandTotal: '12624.00' }, uncertainFields: [],
  confidence: [
    { field: 'voucherNo', score: 0.98 }, { field: 'voucherDate', score: 0.97 },
    { field: 'supplierName', score: 0.96 }, { field: 'agent.name', score: 0.95 },
    { field: 'printed.grandTotal', score: 0.94 },
  ],
};
export function createFakeExtractor(script: Array<ExtractionRawResult | Error> = []): ReceiptExtractor {
  let index = 0;
  return {
    provider: 'fake', model: 'fake-v1',
    async extract() {
      const next = script[index] ?? FIXTURE_214; index += 1;
      if (next instanceof Error) throw next;
      return next;
    },
  };
}
