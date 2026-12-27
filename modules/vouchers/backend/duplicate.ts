export type PhashDecision = 'block' | 'possible' | 'none';

export function decidePhash(distance: number, block: number, warn: number): PhashDecision {
  if (distance <= block) return 'block';
  if (distance <= warn) return 'possible';
  return 'none';
}
