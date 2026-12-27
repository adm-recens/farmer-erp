export interface ConfidenceFieldInput {
  field: string;
  present: boolean;
  score?: number | string;
}

export interface ExtractionConfidence {
  overall: number;
  fields: Record<string, number>;
}

const CORE_WEIGHTS: { field: string; weight: number }[] = [
  { field: 'voucherNo', weight: 1 },
  { field: 'voucherDate', weight: 1 },
  { field: 'supplierName', weight: 1 },
  { field: 'agent.name', weight: 1 },
  { field: 'printed.grandTotal', weight: 2 },
];

function clampScore(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return Math.min(1, Math.max(0, raw));
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return Math.min(1, Math.max(0, parsed));
  }
  return null;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function buildConfidence(
  inputs: readonly ConfidenceFieldInput[],
  uncertainFields: readonly string[],
  opts: { derivedGrandTotal?: boolean } = {},
): ExtractionConfidence {
  const fields: Record<string, number> = {};
  for (const input of inputs) {
    if (!input.present) {
      fields[input.field] = 0;
      continue;
    }
    let score = clampScore(input.score) ?? 0.8;
    if (uncertainFields.includes(input.field) || (input.field === 'printed.grandTotal' && uncertainFields.includes('grandTotal'))) {
      score = Math.min(score, 0.4);
    }
    if (opts.derivedGrandTotal && input.field === 'printed.grandTotal') {
      score = Math.min(score, 0.6);
    }
    fields[input.field] = round3(score);
  }

  let weighted = 0;
  let totalWeight = 0;
  for (const { field, weight } of CORE_WEIGHTS) {
    if (!(field in fields)) continue;
    weighted += (fields[field] ?? 0) * weight;
    totalWeight += weight;
  }

  for (const prefix of ['items.', 'deductions.']) {
    const scores = Object.entries(fields)
      .filter(([field]) => field.startsWith(prefix))
      .map(([, score]) => score);
    if (scores.length === 0) continue;
    const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    weighted += average;
    totalWeight += 1;
  }

  return {
    overall: totalWeight === 0 ? 0 : round3(weighted / totalWeight),
    fields,
  };
}
