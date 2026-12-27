export const RECEIPT_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    isVoucher: { type: 'boolean' },
    agent: { type: 'object', properties: { name: { type: 'string' }, address: { type: 'string' }, phone: { type: 'string' } }, required: ['name'] },
    voucherNo: { type: 'string' }, voucherDate: { type: 'string' }, supplierName: { type: 'string' },
    items: { type: 'array', items: { type: 'object', properties: { qty: { type: 'string' }, price: { type: 'string' }, amount: { type: 'string' } }, required: ['qty', 'price'] } },
    deductions: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, ratePercent: { type: 'string' }, amount: { type: 'string' } }, required: ['label', 'amount'] } },
    printed: { type: 'object', properties: { totalQty: { type: 'string' }, grossTotal: { type: 'string' }, grandTotal: { type: 'string' } } },
    uncertainFields: { type: 'array', items: { type: 'string' } },
    confidence: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, score: { type: 'number' } }, required: ['field', 'score'] } },
  },
  required: ['isVoucher', 'agent', 'voucherNo', 'voucherDate', 'supplierName', 'items', 'deductions', 'uncertainFields', 'confidence'],
} as const;

export function buildExtractionPrompt(): string {
  return [
    'You extract structured data from a photo of a lemon purchase voucher printed by a commission agent.',
    'Return ONLY JSON matching the provided schema.',
    'Rules:',
    '- All numeric fields must be decimal strings without currency symbols or commas (e.g. "14580.00").',
    '- Dates: convert DD/MM/YYYY to YYYY-MM-DD. Day is first. If ambiguous, use DD/MM/YYYY convention and add the field path to uncertainFields.',
    '- items: one entry per printed Qty/Price/Amount row; omit the printed Total row.',
    '- deductions: one entry per printed deduction row (commission, damages, unloading, unlabeled row, L/F and cash, etc.). Preserve label text as printed; an unlabeled deduction has label "".',
    '- If a printed grand total exists, put it in printed.grandTotal. Do not compute or invent missing values: use null/empty and add the field path to uncertainFields.',
    '- confidence: one entry per returned field path: voucherNo, voucherDate, supplierName, agent.name, agent.address, agent.phone, printed.totalQty, printed.grossTotal, printed.grandTotal, items.N.qty, items.N.price, items.N.amount, deductions.N.label, deductions.N.ratePercent, deductions.N.amount. Scores are 0–1; use lower scores for blur, ambiguity or partial visibility.',
    '- If the image is not a purchase voucher, return isVoucher=false with empty optional fields.',
  ].join('\n');
}
