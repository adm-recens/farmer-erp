import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import type { KernelContext } from '@farmer/core';
import type { VouchersService } from '../service.js';
import type { ReceiptExtractor } from './types.js';
import { normalizeExtraction } from './normalizer.js';
import { PROMPT_VERSION } from './types.js';
import * as repo from '../repository.js';

export class Semaphore {
  private queue: Array<() => void> = [];
  private active = 0;
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((resolve) => this.queue.push(resolve));
    this.active += 1;
    try { return await fn(); } finally { this.active -= 1; const next = this.queue.shift(); if (next) next(); }
  }
}
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new AppError('AI_UNAVAILABLE', `AI timed out after ${ms} ms`)), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
function isRetryable(err: unknown): boolean {
  if (err instanceof AppError) return err.code === 'AI_UNAVAILABLE' || err.code === 'AI_RATE_LIMITED';
  const status = Number((err as { status?: number; code?: number })?.status ?? (err as { code?: number })?.code ?? 0);
  return status === 429 || status >= 500 || status === 0;
}
export async function scanVoucher(ctx: KernelContext, service: VouchersService, extractor: ReceiptExtractor, bytes: Buffer, filename: string | undefined, requestId: string, sem: Semaphore, opts: { allowPossibleDuplicate?: boolean } = {}) {
  if (ctx.config.aiProvider === 'disabled' && extractor.provider === 'disabled') throw new AppError('AI_DISABLED', 'AI extraction is disabled; use manual entry');
  const stored = await service.storeImage(bytes, filename, opts);
  const imageId = stored.image.id;
  const imageRow = await repo.getImageById(ctx.db, imageId);
  if (!imageRow) throw new AppError('INTERNAL_ERROR', 'Stored image missing');
  const requestHash = createHash('sha256').update(`${PROMPT_VERSION}:${imageRow.sha256}`).digest('hex');
  const maxAttempts = ctx.config.aiMaxAttempts;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const started = Date.now();
    try {
      const raw = await sem.run(() => withTimeout(extractor.extract({ bytes, mime: imageRow.mime, promptVersion: PROMPT_VERSION }), ctx.config.aiTimeoutMs));
      const normalized = normalizeExtraction(raw);
      const draft = await service.createDraftFromScan({ extraction: normalized, imageId }, requestId);
      await repo.insertExtractionRun(ctx.db, {
        imageId, voucherId: draft.id, status: 'success', provider: extractor.provider, model: extractor.model,
        promptVersion: PROMPT_VERSION, latencyMs: Date.now() - started, requestHash, rawResponse: raw, errorCode: null, errorMessage: null,
      });
      return draft;
    } catch (err) {
      lastError = err;
      const appErr = err instanceof AppError ? err : null;
      const code = appErr?.code ?? 'AI_UNAVAILABLE';
      const message = err instanceof Error ? err.message : String(err);
      await repo.insertExtractionRun(ctx.db, {
        imageId, voucherId: null, status: 'failed', provider: extractor.provider, model: extractor.model,
        promptVersion: PROMPT_VERSION, latencyMs: Date.now() - started, requestHash, rawResponse: null,
        errorCode: code, errorMessage: message.slice(0, 1000),
      }).catch(() => undefined);
      if (appErr && (appErr.code === 'NOT_A_VOUCHER' || appErr.code === 'UNPROCESSABLE_VOUCHER' || appErr.code === 'VALIDATION_ERROR' || appErr.code === 'DUPLICATE_IMAGE' || appErr.code === 'DUPLICATE_VOUCHER' || appErr.code === 'POSSIBLE_DUPLICATE_IMAGE')) {
        throw new AppError(appErr.code, appErr.message, { ...(appErr.details as object | undefined ?? {}), imageId });
      }
      if (!isRetryable(err) || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 4000)));
    }
  }
  throw new AppError('AI_UNAVAILABLE', 'AI extraction failed; you can enter manually with the uploaded photo',
    { imageId, cause: lastError instanceof Error ? lastError.message : String(lastError) });
}
