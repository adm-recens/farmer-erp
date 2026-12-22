# Plan 3 — AI Extraction Pipeline

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add provider-agnostic AI receipt extraction (Gemini implementation, fake for tests, disabled manual-only), prompt + structured JSON schema, normalizer, scan endpoint (`POST /api/v1/vouchers/scan`), retry/timeout/concurrency controls, and `extraction_runs` audit.

**Architecture:** `modules/vouchers/backend/extraction/` owns provider interface, prompt/schema, normalizer, Gemini and fake providers, and scan orchestrator. Module manifest chooses provider from `ctx.config.aiProvider` unless test option injects an extractor. Scan stores image via existing image service, calls extractor with retries/timeouts, normalizes result, creates draft voucher transactionally through existing `createDraftFromScan`, and records every attempt in `extraction_runs`.

**Tech Stack:** `@google/genai` SDK (API verified against installed package types during implementation), zod, existing kernel/services.

## Global Constraints

- All Plan 1/2 constraints apply. Tests use fake/disabled providers only; live Gemini test env-gated `LIVE_AI_TEST=1`, never in CI.
- Do not assume Gemini model name: `GEMINI_MODEL` is env-only; implementation verifies current supported vision model from installed SDK types / official docs before documenting example value.
- Money/date normalization via `@farmer/shared`; never trust AI numbers; server recalculates totals.
- Spec normative: §6, §7, §9.

---

### Task 1: Extraction types, prompt, JSON schema, normalizer, fake provider

**Files:**
- Create: `modules/vouchers/backend/extraction/types.ts`, `prompt.ts`, `normalizer.ts`, `fake.ts`
- Modify: `modules/vouchers/connection?` no; modify `modules/vouchers/backend/service.ts` to import `ReceiptExtractor` from extraction/types (remove local interface)
- Test: `modules/vouchers/test/extraction-normalizer.test.ts`

- [ ] **Step 1: Failing test**

```ts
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
    };
    const out = normalizeExtraction(raw);
    expect(out.voucherDate).toBe('2024-04-26');
    expect(out.items[0]).toEqual({ qty: '3.00', price: '2100.00' });
    expect(out.grandTotal).toBe('12624.00');
    expect(out.printed).toEqual({ totalQty: '8.00', grossTotal: '14580.00' });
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
  });
});
```

- [ ] **Step 2: Implement**

`types.ts`:
```ts
export interface ExtractionInput { bytes: Buffer; mime: string; promptVersion: string; }
export interface ExtractionRawAgent { name: string; address?: string | null; phone?: string | null; }
export interface ExtractionRawItem { qty: string | number; price: string | number; amount?: string | number | null; }
export interface ExtractionRawDeduction { label: string; ratePercent?: string | number | null; amount: string | number; }
export interface ExtractionRawResult {
  isVoucher: boolean;
  agent?: ExtractionRawAgent; voucherNo?: string; voucherDate?: string; supplierName?: string;
  items?: ExtractionRawItem[]; deductions?: ExtractionRawDeduction[];
  printed?: { totalQty?: string | number | null; grossTotal?: string | number | null; grandTotal?: string | number | null };
  uncertainFields?: string[];
}
export interface NormalizedExtraction {
  voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string;
  items: { qty: string; price: string }[];
  deductions: { label: string; ratePercent: string | null; amount: string }[];
  grandTotal: string;
  printed?: { totalQty?: string; grossTotal?: string };
  uncertainFields: string[];
}
export interface ReceiptExtractor {
  readonly provider: string;
  readonly model: string;
  extract(input: ExtractionInput): Promise<ExtractionRawResult>;
}
export const PROMPT_VERSION = 'vouchers-extract-v1';
```

`prompt.ts`:
```ts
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
  },
  required: ['isVoucher', 'agent', 'voucherNo', 'voucherDate', 'supplierName', 'items', 'deductions', 'uncertainFields'],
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
    '- If the image is not a purchase voucher, return isVoucher=false with empty optional fields.',
  ].join('\n');
}
```

`normalizer.ts`:
```ts
import { AppError, decimal, isValidIsoDate, multiplyMoney, normalizeDecimalString, parseDdMmYyyy, subtractMoney, sumMoney } from '@farmer/shared';
import type { ExtractionRawResult, NormalizedExtraction } from './types.js';

function num(raw: string | number | null | undefined, field: string, uncertain: string[]): string | null {
  if (raw === null || raw === undefined) return null;
  const normalized = normalizeDecimalString(String(raw));
  if (normalized === null) { uncertain.push(field); return null; }
  return normalized;
}
function requiredNum(raw: string | number | null | undefined, field: string, uncertain: string[]): string {
  const v = num(raw, field, uncertain);
  if (v === null) throw new AppError('UNPROCESSABLE_VOUCHER', `AI could not read a valid number for ${field}`);
  return v;
}
function parseDate(raw: string | undefined, uncertain: string[]): string {
  if (!raw) throw new AppError('UNPROCESSABLE_VOUCHER', 'Missing voucher date');
  if (isValidIsoDate(raw)) return raw;
  const iso = parseDdMmYyyy(raw);
  if (iso) return iso;
  uncertain.push('voucherDate');
  throw new AppError('UNPROCESSABLE_VOUCHER', `Invalid voucher date: ${raw}`);
}
export function normalizeExtraction(raw: unknown): NormalizedExtraction {
  const r = raw as ExtractionRawResult;
  if (!r || typeof r !== 'object') throw new AppError('UNPROCESSABLE_VOUCHER', 'AI returned malformed response');
  if (r.isVoucher === false) throw new AppError('NOT_A_VOUCHER', 'Image does not appear to be a purchase voucher');
  const uncertain = [...(Array.isArray(r.uncertainFields) ? r.uncertainFields : [])];
  const items = (r.items ?? []).map((it, i) => ({
    qty: requiredNum(it.qty, `items.${i}.qty`, uncertain),
    price: requiredNum(it.price, `items.${i}.price`, uncertain),
  }));
  const deductions = (r.deductions ?? []).map((d, i) => ({
    label: (d.label ?? '').trim(),
    ratePercent: num(d.ratePercent, `deductions.${i}.ratePercent`, uncertain),
    amount: requiredNum(d.amount, `deductions.${i}.amount`, uncertain),
  }));
  let grandTotal = num(r.printed?.grandTotal, 'grandTotal', uncertain);
  if (grandTotal === null) {
    const gross = sumMoney(items.map((it) => multiplyMoney(it.qty, it.price)));
    grandTotal = subtractMoney(gross, sumMoney(deductions.map((d) => d.amount)));
    if (!uncertain.includes('grandTotal')) uncertain.push('grandTotal');
  }
  const printedTotalQty = num(r.printed?.totalQty, 'printed.totalQty', uncertain);
  const printedGross = num(r.printed?.grossTotal, 'printed.grossTotal', uncertain);
  const extraction: NormalizedExtraction = {
    voucherNo: String(r.voucherNo ?? '').trim(), voucherDate: parseDate(r.voucherDate, uncertain),
    agentName: String(r.agent?.name ?? '').trim(), agentAddress: String(r.agent?.address ?? '').trim(),
    agentPhone: String(r.agent?.phone ?? '').trim(), supplierName: String(r.supplierName ?? '').trim(),
    items, deductions, grandTotal, uncertainFields: uncertain,
  };
  if (!extraction.voucherNo || !extraction.agentName || !extraction.supplierName) {
    throw new AppError('UNPROCESSABLE_VOUCHER', 'AI response missing required voucher header fields');
  }
  if (!printedTotalQty && !printedGross) return extraction;
  extraction.printed = { ...(printedTotalQty ? { totalQty: printedTotalQty } : {}), ...(printedGross ? { grossTotal: printedGross } : {}) };
  return extraction;
}
```
(Remove unused `decimal` import; keep compile clean.)

`fake.ts`:
```ts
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
```

- [ ] **Step 3: Run test and commit**

Run compose test `modules/vouchers/test/extraction-normalizer.test.ts` → PASS.
Commit: `git add modules/vouchers/backend/extraction modules/vouchers/backend/service.ts modules/vouchers/test/extraction-normalizer.test.ts && git commit -m "feat(vouchers): extraction contracts, prompt, normalizer, fake provider"`.

---

### Task 2: Gemini provider + provider selection

**Files:**
- Create: `modules/vouchers/backend/extraction/gemini.ts`, `provider.ts`
- Modify: `modules/vouchers/package.json` (add `@google/genai`), regenerate lockfile
- Test: `modules/vouchers/test/gemini.test.ts` (unit with injected client; live test env-gated)

- [ ] **Step 1: Implement Gemini adapter with injectable client**

`gemini.ts`:
```ts
import { AppError } from '@farmer/shared';
import type { ReceiptExtractor, ExtractionRawResult } from './types.js';
import { buildExtractionPrompt, RECEIPT_RESPONSE_JSON_SCHEMA } from './prompt.js';

export interface GeminiClientLike {
  generate(input: { model: string; bytes: Buffer; mime: string; prompt: string }): Promise<string>;
}
export function createGeminiExtractor(opts: { model: string; client: GeminiClientLike; timeoutMs: number }): ReceiptExtractor {
  return {
    provider: 'gemini', model: opts.model,
    async extract({ bytes, mime }) {
      const text = await opts.client.generate({ model: opts.model, bytes, mime, prompt: buildExtractionPrompt() });
      if (!text.trim()) throw new AppError('AI_UNAVAILABLE', 'Empty response from Gemini');
      try { return JSON.parse(text) as ExtractionRawResult; }
      catch { throw new AppError('AI_UNAVAILABLE', 'Gemini returned invalid JSON'); }
    },
  };
}
export function createSdkGeminiClient(apiKey: string): GeminiClientLike {
  return {
    async generate({ model, bytes, mime, prompt }) {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: bytes.toString('base64') } }, { text: prompt }] }],
        config: { responseMimeType: 'application/json', responseSchema: RECEIPT_RESPONSE_JSON_SCHEMA as never, temperature: 0 },
      });
      return response.text ?? '';
    },
  };
}
```
Implementation step must verify `GoogleGenAI` constructor and `response.text` against installed `@google/genai` type definitions (`docker compose ... exec/run ... grep` inside container) and adjust the adapter only if types differ.

`provider.ts`:
```ts
import { AppError } from '@farmer/shared';
import type { AppConfig, Logger } from '@farmer/core';
import type { ReceiptExtractor } from './types.js';
import { createGeminiExtractor, createSdkGeminiClient } from './gemini.js';
import { createFakeExtractor } from './fake.js';

export function createExtractorFromConfig(config: AppConfig, _logger: Logger): ReceiptExtractor {
  if (config.aiProvider === 'disabled') {
    return { provider: 'disabled', model: 'none', async extract() { throw new AppError('AI_DISABLED', 'AI extraction is disabled; use manual entry'); } };
  }
  if (config.aiProvider === 'fake') return createFakeExtractor();
  if (!config.geminiApiKey || !config.geminiModel) throw new AppError('AI_DISABLED', 'Gemini is not configured');
  return createGeminiExtractor({
    model: config.geminiModel,
    client: createSdkGeminiClient(config.geminiApiKey),
    timeoutMs: config.aiTimeoutMs,
  });
}
```

`gemini.test.ts`: unit test `createGeminiExtractor` with stub client returning fixture JSON → parses; returning `''` → throws AI_UNAVAILABLE; returning `'not json'` → throws AI_UNAVAILABLE. Live describe block guarded by `process.env.LIVE_AI_TEST === '1'` and env key, marked skipped in CI:
```ts
const live = process.env.LIVE_AI_TEST === '1';
const liveImage = process.env.LIVE_AI_IMAGE ?? 'IMG-20240426-WA0033.jpg'; // Plan 5 later copies fixtures into fixtures/receipts/
describe.skipIf(!live)('live gemini smoke', () => { /* reads liveImage, calls createGeminiExtractor with env key/model, expects isVoucher true */ });
```

- [ ] **Step 2: Dependency + test**

Run: `docker compose -f docker-compose.tools.yml run --rm node install @google/genai -w @farmer/module-vouchers --package-lock-only` then confirm lockfile changed (`npm install` exact in container; if npm requires workspace install use `npm install @google/genai --workspace @farmer/module-vouchers --no-audit --no-fund`; lockfile updated).
Run compose test `modules/vouchers/test/gemini.test.ts` → PASS.

**R-02 preflight gate (required before P3 signoff, human-run):**
1. Verify installed `@google/genai` export/constructor/`generateContent`/`response.text` shapes against its installed type definitions; adjust adapter only for verified type differences. Do not guess model names: choose `GEMINI_MODEL` from current official Google docs.
2. With a real key configured in container env, run the env-gated live smoke (`LIVE_AI_TEST=1`, `LIVE_AI_IMAGE` pointing at a real receipt photo) and record exact command + result in report/journal. At minimum one real fixture must return `isVoucher:true` with sane header/items/deductions; if accuracy is poor, iterate prompt `vouchers-extract-v1` → bumped version within task or record blocker — never fake a pass.
3. If key/network unavailable, complete fake/unit tests but mark P3 signoff `DONE_WITH_CONCERNS` and record release-readiness blocker in `decisions.md`/journal; live smoke must pass before final release acceptance.
Commit: `git add modules/vouchers && git commit -m "feat(vouchers): Gemini extraction adapter"`.

---

### Task 3: Extraction runs repository + scan orchestrator + route + module wiring

**Files:**
- Modify: `modules/vouchers/backend/repository.ts` (add extraction run functions)
- Create: `modules/vouchers/backend/extraction/scan.ts`
- Modify: `modules/vouchers/backend/routes.ts` (add scan route with multer)
- Modify: `modules/vouchers/backend/index.ts` (wire extractor default from config)
- Test: `modules/vouchers/test/scan.test.ts`

- [ ] **Step 1: Repository additions**

```ts
export interface ExtractionRunRow { id: string; image_id: string; voucher_id: string | null; status: 'success' | 'failed'; provider: string; model: string; prompt_version: string; latency_ms: number; request_hash: string; raw_response: unknown; error_code: string | null; error_message: string | null; created_at: Date; }
export async function insertExtractionRun(client: DbClient, row: {
  imageId: string; voucherId: string | null; status: 'success' | 'failed'; provider: string; model: string;
  promptVersion: string; latencyMs: number; requestHash: string;
  rawResponse: unknown; errorCode: string | null; errorMessage: string | null;
}): Promise<ExtractionRunRow> {
  const r = await client.query<ExtractionRunRow>(
    `INSERT INTO mod_vouchers.extraction_runs (image_id, voucher_id, status, provider, model, prompt_version, latency_ms, request_hash, raw_response, error_code, error_message)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING *`,
    [row.imageId, row.voucherId, row.status, row.provider, row.model, row.promptVersion, row.latencyMs, row.requestHash,
     row.rawResponse === null || row.rawResponse === undefined ? null : JSON.stringify(row.rawResponse), row.errorCode, row.errorMessage]);
  return r.rows[0]!;
}
export async function linkExtractionRunToVoucher(client: DbClient, runId: string, voucherId: string): Promise<void> {
  await client.query('UPDATE mod_vouchers.extraction_runs SET voucher_id = $2 WHERE id = $1', [runId, voucherId]);
}
```

- [ ] **Step 2: Scan orchestrator (`extraction/scan.ts`)**

```ts
import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import type { KernelContext } from '@farmer/core';
import type { VouchersService } from '../service.js';
import type { ReceiptExtractor } from './types.js';
import { normalizeExtraction } from './normalizer.js';
import { PROMPT_VERSION } from './types.js';
import * as repo from '../repository.js';
import { sha256Hex } from '../images.js';

class Semaphore {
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
export async function scanVoucher(ctx: KernelContext, service: VouchersService, extractor: ReceiptExtractor, bytes: Buffer, filename: string | undefined, requestId: string, sem: Semaphore) {
  if (ctx.config.aiProvider === 'disabled' && extractor.provider === 'disabled') throw new AppError('AI_DISABLED', 'AI extraction is disabled; use manual entry');
  const stored = await service.storeImage(bytes, filename);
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
      if (appErr && (appErr.code === 'NOT_A_VOUCHER' || appErr.code === 'UNPROCESSABLE_VOUCHER' || appErr.code === 'VALIDATION_ERROR' || appErr.code === 'DUPLICATE_IMAGE' || appErr.code === 'DUPLICATE_VOUCHER')) {
        throw new AppError(appErr.code, appErr.message, { ...(appErr.details as object | undefined ?? {}), imageId });
      }
      if (!isRetryable(err) || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** (attempt - 1), 4000)));
    }
  }
  throw new AppError('AI_UNAVAILABLE', 'AI extraction failed; you can enter manually with the uploaded photo',
    { imageId, cause: lastError instanceof Error ? lastError.message : String(lastError) });
}
```

> Invariant: success `extraction_runs` row links `voucher_id = draft.id`; every failed attempt stores status `failed`, error code/message, no voucher. The scan orchestrator loop above is the complete implementation.

- [ ] **Step 3: Route + module wiring**

`routes.ts` add scan route. Imports: `createHash` from `node:crypto`, `AppError` from `@farmer/shared`, `requestMeta`/`stableRequestHash` from `@farmer/core`, `scanVoucher`, `Semaphore` from `./extraction/scan.js`:
```ts
export function createVouchersRouter(ctx: KernelContext, service: VouchersService, scan: { extractor: ReceiptExtractor | null; sem: Semaphore | null }): express.Router {
  // ...
  const scanUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ctx.config.uploadMaxBytes, files: 1 } });
  router.post('/scan', (req, res, next) => {
    scanUpload.single('image')(req, res, async (err: unknown) => {
      try {
        if (err) throw new AppError('INVALID_IMAGE', err instanceof Error ? err.message : 'Upload failed');
        if (!req.file) throw new AppError('INVALID_IMAGE', 'Missing multipart field image');
        if (!scan.extractor || !scan.sem) throw new AppError('AI_DISABLED', 'AI extraction is not configured');
        const meta = requestMeta(res);
        const file = req.file;
        const fileHash = createHash('sha256').update(file.buffer).digest('hex');
        const data = await ctx.idempotency.execute({
          key: req.header('idempotency-key') ?? undefined,
          scope: 'POST:/api/v1/vouchers/scan',
          requestHash: stableRequestHash([file.size, file.originalname, fileHash]),
          run: async () => ({ statusCode: 201, body: { data: await scanVoucher(ctx, service, scan.extractor!, file.buffer, file.originalname, meta.requestId, scan.sem!) } }),
        });
        res.status(data.statusCode).json(data.body);
      } catch (e) { next(e); }
    });
  });
```
(The final line above replaces the note about buffer hashing: request hash includes `sha256(file.buffer)`.)

`index.ts`: create extractor and semaphore in `createModule`:
```ts
const extractor = opts.extractor ?? createExtractorFromConfig(ctx.config, ctx.logger);
const sem = new Semaphore(ctx.config.aiConcurrency);
return { mounts: [
  { prefix: 'vouchers', router: createVouchersRouter(ctx, service, { extractor, sem }) },
  { prefix: 'images', router: createImagesRouter(ctx, service) },
], eventHandlers: [] };
```
Export Semaphore from scan.ts.

- [ ] **Step 4: Tests (`scan.test.ts`)**

Use same kernel helper as Plan 2 with `createVouchersModule({ extractor })`; test cases:
1. Extract success with fake extractor FIXTURE_214 + PNG upload → 201 draft totals per fixture, `extraction_runs` has 1 success row with voucher_id set, image linked, warnings include UNLABELED_DEDUCTION.
2. Fake extractor returns `{ isVoucher:false }` → 422 `NOT_A_VOUCHER` details.imageId; image remains uploadable via `POST /api/v1/images` dedupe reuse returns 200 with same image id; run failed row exists.
3. Fake extractor throws transient `new AppError('AI_UNAVAILABLE', ...)` first then returns fixture → 201; 2 runs rows: 1 failed + 1 success.
4. Fake extractor always throws AI_UNAVAILABLE, `AI_MAX_ATTEMPTS=2` → 502 `AI_UNAVAILABLE` details.imageId; 2 failed runs.
5. Module created with no extractor override and `AI_PROVIDER=disabled` → 503 `AI_DISABLED`.
6. Duplicate photo scan after voucher created → 409 `DUPLICATE_IMAGE`.
7. Test harness update: allow build options `{ env?, extractor? }`; export helper in `modules/vouchers/test/helpers.ts` (shared with Plan 2).

Run compose test `modules/vouchers/test/scan.test.ts` → PASS; typecheck/lint → PASS.
Commit: `git add modules/vouchers && git commit -m "feat(vouchers): AI scan pipeline with retries, audit, and manual fallback errors"`.

---

## Plan 3 Acceptance Checklist

- [ ] Prompt/schema versioned (`vouchers-extract-v1`), every attempt audited in `extraction_runs`.
- [ ] Gemini key/model only from env; disabled mode gives 503 `AI_DISABLED` with manual fallback path.
- [ ] Transient errors retried up to `AI_MAX_ATTEMPTS` with timeout `AI_TIMEOUT_MS` and concurrency `AI_CONCURRENCY`.
- [ ] Non-voucher/unparseable/non-4xx mapping returns proper 422/502/503 with `details.imageId`; image preserved for manual entry.
- [ ] Successful scan creates draft voucher linked to image + success run with raw response stored.
- [ ] No live AI required in normal tests/CI; `LIVE_AI_TEST=1` smoke is env-gated and required for P3/release signoff per R-02 (recorded in journal), with `GEMINI_MODEL`/SDK verified against installed types/docs.
