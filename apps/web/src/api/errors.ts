import { ApiError } from './client.js';
const MAP: Record<string, string> = {
  DUPLICATE_VOUCHER: 'This voucher already exists.',
  DUPLICATE_IMAGE: 'This photo is already attached to a voucher.',
  POSSIBLE_DUPLICATE_IMAGE: 'This photo may already be attached to a voucher.',
  AI_DISABLED: 'AI is disabled. Enter manually.',
  AI_UNAVAILABLE: 'AI temporarily unavailable. Retry or enter manually.',
  AI_RATE_LIMITED: 'AI temporarily unavailable. Retry or enter manually.',
  NOT_A_VOUCHER: 'Photo does not look like a voucher.',
  UNAUTHORIZED: 'Please sign in with PIN.',
  VALIDATION_ERROR: 'Please fix highlighted fields.',
  NOT_FOUND: 'Not found.',
};
export function userMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const base = MAP[err.code] ?? err.message;
    return err.requestId ? `${base} (ref ${err.requestId})` : base;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}
