# Plan 2 — Vouchers Domain & API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the plug-in `vouchers` module: schema, images upload/serve, manual voucher create/edit/confirm/delete, list/detail, summary, duplicate handling, idempotency, audit, and outbox event emission — all tested against real Postgres.

**Architecture:** `modules/vouchers` owns schemas `mod_vouchers` and `mod_vouchers` endpoints under prefixes `vouchers` and `images`. Pure domain functions compute totals/warnings; service layer orchestrates SQL in transactions through kernel `ctx`; routes are thin HTTP adapters. AI scan route is added in Plan 3.

**Tech Stack:** existing kernel + `multer` (memory), `image-size`, pg SQL, zod contracts at `modules/vouchers/contracts.ts`.

## Global Constraints

- All Plan 1 constraints apply. No host Node/npm. Use compose test commands.
- Money as decimal strings; all arithmetic via `@farmer/shared` money helpers; server recomputes derived totals on every write.
- Normative spec sections: §5.2–§5.7, §6.7, §7, §10.
- Interfaces produced for Plan 3: `createVouchersService(ctx, opts)` returns `createDraftFromExtraction(extraction, image, requestId)`; `images` service `storeImage(bytes, originalFilename)`; `createVouchersModule(opts?: { extractor?: ReceiptExtractor })` keeps module manifest shape.

---

### Task 1: Module scaffold, schema migration, DB date parser check

**Files:**
- Create: `modules/vouchers/package.json`, `modules/vouchers/tsconfig.json`
- Create: `modules/vouchers/migrations/m_vouchers_0001_init.sql`
- Modify: `apps/api/src/moduleRegistry.ts` (register vouchers module)
- Modify: `apps/api/src/context.ts` only if needed (no signature change)
- Modify: `packages/core/test/helpers/testDb.ts` (already drops schema; verify)

- [ ] **Step 1: Module package**

`modules/vouchers/package.json`:
```json
{
  "name": "@farmer/module-vouchers",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./backend": "./backend/index.ts",
    "./frontend": "./frontend/index.ts"
  },
  "scripts": { "typecheck": "tsc --noEmit -p tsconfig.json" },
  "dependencies": {
    "@farmer/core": "*",
    "@farmer/shared": "*",
    "express": "^5.1.0",
    "image-size": "^1.2.1",
    "multer": "^2.0.0",
    "zod": "^3.24.2"
  }
}
```
`modules/vouchers/tsconfig.json`: `{ "extends": "../../tsconfig.base.json", "include": ["*.ts", "backend/**/*.ts", "frontend/**/*.ts", "frontend/**/*.tsx", "test/**/*.ts"], "compilerOptions": { "types": ["node"], "jsx": "react-jsx", "lib": ["ES2022", "DOM", "DOM.Iterable"] } }`

- [ ] **Step 2: Schema migration**

`modules/vouchers/migrations/m_vouchers_0001_init.sql`:
```sql
CREATE SCHEMA IF NOT EXISTS mod_vouchers;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.voucher_status AS ENUM ('draft', 'confirmed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.voucher_source AS ENUM ('ai', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE mod_vouchers.extraction_status AS ENUM ('success', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE mod_vouchers.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agents_identity_uidx ON mod_vouchers.agents (lower(name), coalesce(phone, ''));

CREATE TABLE mod_vouchers.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX suppliers_name_uidx ON mod_vouchers.suppliers (lower(name));

CREATE TABLE mod_vouchers.images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key text UNIQUE NOT NULL,
  original_filename text,
  mime text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  sha256 text UNIQUE NOT NULL,
  width integer,
  height integer,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mod_vouchers.vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_no text NOT NULL,
  voucher_date date NOT NULL,
  agent_id uuid NOT NULL REFERENCES mod_vouchers.agents(id),
  supplier_id uuid NOT NULL REFERENCES mod_vouchers.suppliers(id),
  status mod_vouchers.voucher_status NOT NULL DEFAULT 'draft',
  source mod_vouchers.voucher_source NOT NULL,
  image_id uuid REFERENCES mod_vouchers.images(id),
  notes text NOT NULL DEFAULT '',
  total_qty numeric(10,2) NOT NULL DEFAULT 0,
  gross_total numeric(12,2) NOT NULL DEFAULT 0,
  deductions_total numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  computed_grand_total numeric(12,2) NOT NULL DEFAULT 0,
  rounding_delta numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX vouchers_active_unique_uidx
  ON mod_vouchers.vouchers (agent_id, voucher_no, voucher_date) WHERE deleted_at IS NULL;
CREATE INDEX vouchers_date_idx ON mod_vouchers.vouchers (voucher_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX vouchers_status_idx ON mod_vouchers.vouchers (status);
CREATE INDEX vouchers_supplier_idx ON mod_vouchers.vouchers (supplier_id);
CREATE INDEX vouchers_agent_idx ON mod_vouchers.vouchers (agent_id);
CREATE INDEX vouchers_image_idx ON mod_vouchers.vouchers (image_id);

CREATE TABLE mod_vouchers.voucher_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES mod_vouchers.vouchers(id) ON DELETE CASCADE,
  position integer NOT NULL,
  qty numeric(10,2) NOT NULL CHECK (qty > 0),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  amount numeric(12,2) NOT NULL,
  UNIQUE (voucher_id, position)
);

CREATE TABLE mod_vouchers.voucher_deductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES mod_vouchers.vouchers(id) ON DELETE CASCADE,
  position integer NOT NULL,
  label text NOT NULL,
  rate_percent numeric(6,2),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (voucher_id, position)
);

CREATE TABLE mod_vouchers.extraction_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id uuid NOT NULL REFERENCES mod_vouchers.images(id),
  voucher_id uuid REFERENCES mod_vouchers.vouchers(id),
  status mod_vouchers.extraction_status NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  prompt_version text NOT NULL,
  latency_ms integer NOT NULL DEFAULT 0,
  request_hash text NOT NULL DEFAULT '',
  raw_response jsonb,
  error_code text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX extraction_runs_image_idx ON mod_vouchers.extraction_runs (image_id);
```

- [ ] **Step 3: Register module in API**

Update `apps/api/src/moduleRegistry.ts`:
```ts
import type { ModuleManifest } from '@farmer/core';
import { createVouchersModule } from '@farmer/module-vouchers/backend';
export const moduleManifests: ModuleManifest[] = [createVouchersModule()];
```
(If Plan 3 not yet present, `createVouchersModule` is created in Task 4 of this plan before this update; order this step after Task 4 in execution if needed.)

- [ ] **Step 4: Update lockfile**

Run: `docker compose -f docker-compose.tools.yml run --rm node install --package-lock-only --no-audit --no-fund`
Expected: lockfile updated with `modules/vouchers` workspace.
Commit: `git add modules/vouchers package-lock.json apps/api/src/moduleRegistry.ts && git commit -m "feat(vouchers): schema migration and module scaffold"`

---

### Task 2: Contracts + pure domain calculation/validation

**Files:**
- Create: `modules/vouchers/contracts.ts`
- Create: `modules/vouchers/backend/domain.ts`
- Test: `modules/vouchers/test/domain.test.ts`

- [ ] **Step 1: Write domain tests**

```ts
import { describe, expect, it } from 'vitest';
import { calculateVoucher } from '../backend/domain';

describe('voucher domain', () => {
  it('reproduces fixture voucher 214 with printed total preserved', () => {
    const r = calculateVoucher({
      items: [
        { qty: '3', price: '2100.00', amount: '6300.00' },
        { qty: '2', price: '2100.00', amount: '4200.00' },
        { qty: '3', price: '1360.00', amount: '4080.00' },
      ],
      deductions: [
        { label: 'Comm @ ? 4.00 %', ratePercent: '4.00', amount: '583.20' },
        { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
        { label: 'UnLoading', ratePercent: null, amount: '58.40' },
        { label: '', ratePercent: null, amount: '146.00' },
        { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
      ],
      grandTotal: '12624.00', tolerancePaise: 100,
    });
    expect(r.derived.totalQty).toBe('8.00');
    expect(r.derived.grossTotal).toBe('14580.00');
    expect(r.derived.deductionsTotal).toBe('1956.60');
    expect(r.derived.computedGrandTotal).toBe('12623.40');
    expect(r.derived.roundingDelta).toBe('0.60');
    expect(r.grandTotal).toBe('12624.00');
    expect(r.warnings.map((w) => w.code)).toContain('UNLABELED_DEDUCTION');
    expect(r.warnings.map((w) => w.code)).not.toContain('GRAND_TOTAL_MISMATCH');
  });

  it('warns when delta exceeds tolerance and corrects item amount', () => {
    const r = calculateVoucher({
      items: [{ qty: '2', price: '10.00', amount: '999.00' }], deductions: [],
      grandTotal: '25.00', tolerancePaise: 0,
    });
    expect(r.items[0]?.amount).toBe('20.00');
    expect(r.suggestedGrandTotal).toBe('20.00');
    expect(r.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['ITEM_AMOUNT_ADJUSTED', 'GRAND_TOTAL_MISMATCH']),
    );
  });

  it('flags printed gross/qty mismatches when hints provided', () => {
    const r = calculateVoucher({
      items: [{ qty: '1', price: '100.00', amount: '100.00' }], deductions: [], grandTotal: '100.00',
      printed: { totalQty: '2', grossTotal: '200.00' }, tolerancePaise: 100,
    });
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['TOTAL_QTY_MISMATCH', 'GROSS_TOTAL_MISMATCH']));
  });
});
```

Run compose test with `modules/vouchers/test/domain.test.ts` → FAIL.

- [ ] **Step 2: Write contracts**

`modules/vouchers/contracts.ts`:
```ts
import { z } from 'zod';
import { isValidIsoDate } from '@farmer/shared';

export const decimalStringSchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Decimal string required').transform((v) => v);
export const signedDecimalStringSchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/);
export const positiveQtySchema = z.string().trim().regex(/^\d+(\.\d{1,2})?$/).refine((v) => Number(v) > 0, 'qty must be > 0');
export const isoDateSchema = z.string().refine(isValidIsoDate, 'Expected YYYY-MM-DD');

export const voucherItemInputSchema = z.object({
  qty: positiveQtySchema, price: decimalStringSchema, amount: decimalStringSchema.optional(),
}).strict();
export const voucherDeductionInputSchema = z.object({
  label: z.string().trim().max(120), ratePercent: signedDecimalStringSchema.nullish(), amount: decimalStringSchema,
}).strict();

const editableBase = {
  voucherNo: z.string().trim().min(1).max(64),
  voucherDate: isoDateSchema,
  agentName: z.string().trim().min(1).max(200),
  agentAddress: z.string().trim().max(500).default(''),
  agentPhone: z.string().trim().max(64).default(''),
  supplierName: z.string().trim().min(1).max(200),
  deductions: z.array(voucherDeductionInputSchema).max(50).default([]),
  grandTotal: decimalStringSchema,
  notes: z.string().trim().max(2000).default(''),
};
export const voucherCreateInputSchema = z.object({
  ...editableBase,
  items: z.array(voucherItemInputSchema).min(1).max(100),
  imageId: z.string().uuid().optional(),
}).strict();
export const voucherUpdateInputSchema = z.object({
  ...editableBase,
  items: z.array(voucherItemInputSchema).max(100),
}).strict();
export const voucherListQuerySchema = z.object({
  status: z.enum(['all', 'draft', 'confirmed']).default('all'),
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  agentId: z.string().uuid().optional(), supplierId: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();
export const voucherSummaryQuerySchema = z.object({
  from: isoDateSchema.optional(), to: isoDateSchema.optional(),
  agentId: z.string().uuid().optional(), supplierId: z.string().uuid().optional(),
  includeDrafts: z.coerce.boolean().default(false),
}).strict();

export type VoucherItemInput = z.infer<typeof voucherItemInputSchema>;
export type VoucherDeductionInput = z.infer<typeof voucherDeductionInputSchema>;
export type VoucherCreateInput = z.infer<typeof voucherCreateInputSchema>;
export type VoucherUpdateInput = z.infer<typeof voucherUpdateInputSchema>;

export type WarningCode =
  | 'ITEM_AMOUNT_ADJUSTED' | 'GROSS_TOTAL_MISMATCH' | 'TOTAL_QTY_MISMATCH' | 'GRAND_TOTAL_MISMATCH'
  | 'POSSIBLE_DUPLICATE_VOUCHER' | 'DATE_AMBIGUOUS' | 'UNCERTAIN_FIELD' | 'UNLABELED_DEDUCTION';
export interface VoucherWarning { code: WarningCode; message: string; field?: string; }
export interface VoucherTotals { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; roundingDelta: string; }
export interface VoucherImageDto { id: string; mime: string; sizeBytes: number; width: number | null; height: number | null; sha256: string; url: string; }
export interface VoucherDetailDto {
  id: string; voucherNo: string; voucherDate: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual';
  agent: { id: string; name: string; address: string; phone: string };
  supplier: { id: string; name: string; phone: string };
  items: { position: number; qty: string; price: string; amount: string }[];
  deductions: { position: number; label: string; ratePercent: string | null; amount: string }[];
  totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; computedGrandTotal: string; roundingDelta: string;
  notes: string; image: VoucherImageDto | null; warnings: VoucherWarning[];
  createdAt: string; updatedAt: string; confirmedAt: string | null;
}
```

- [ ] **Step 3: Implement domain `modules/vouchers/backend/domain.ts`**

```ts
import { moneyDelta, multiplyMoney, subtractMoney, sumMoney, withinTolerance } from '@farmer/shared';
import type { VoucherItemInput, VoucherDeductionInput, VoucherWarning } from '../contracts.js';

export interface CalculateVoucherInput {
  items: VoucherItemInput[];
  deductions: VoucherDeductionInput[];
  grandTotal: string;
  tolerancePaise: number;
  printed?: { totalQty?: string; grossTotal?: string };
}
export interface CalculatedVoucher {
  items: { position: number; qty: string; price: string; amount: string }[];
  deductions: { position: number; label: string; ratePercent: string | null; amount: string }[];
  derived: { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; roundingDelta: string };
  grandTotal: string;
  suggestedGrandTotal: string;
  warnings: VoucherWarning[];
}

export function calculateVoucher(input: CalculateVoucherInput): CalculatedVoucher {
  const warnings: VoucherWarning[] = [];
  const items = input.items.map((item, i) => {
    const computed = multiplyMoney(item.qty, item.price);
    if (item.amount !== undefined && item.amount !== computed) {
      warnings.push({ code: 'ITEM_AMOUNT_ADJUSTED', message: 'Item amount recalculated from qty × price', field: `items.${i}.amount` });
    }
    return { position: i, qty: item.qty, price: item.price, amount: computed };
  });
  const deductions = input.deductions.map((d, i) => {
    if (d.label.trim() === '') warnings.push({ code: 'UNLABELED_DEDUCTION', message: 'Deduction has no label', field: `deductions.${i}.label` });
    return { position: i, label: d.label.trim(), ratePercent: d.ratePercent ?? null, amount: d.amount };
  });
  const totalQty = sumMoney(items.map((i) => i.qty));
  const grossTotal = sumMoney(items.map((i) => i.amount));
  const deductionsTotal = sumMoney(deductions.map((d) => d.amount));
  const computedGrandTotal = subtractMoney(grossTotal, deductionsTotal);
  const roundingDelta = moneyDelta(input.grandTotal, computedGrandTotal);
  if (input.printed?.totalQty !== undefined && moneyDelta(input.printed.totalQty, totalQty) !== '0.00') {
    warnings.push({ code: 'TOTAL_QTY_MISMATCH', message: `Printed total qty ${input.printed.totalQty} differs from item sum ${totalQty}`, field: 'items' });
  }
  if (input.printed?.grossTotal !== undefined && moneyDelta(input.printed.grossTotal, grossTotal) !== '0.00') {
    warnings.push({ code: 'GROSS_TOTAL_MISMATCH', message: `Printed gross ${input.printed.grossTotal} differs from item sum ${grossTotal}`, field: 'items' });
  }
  if (!withinTolerance(input.grandTotal, computedGrandTotal, input.tolerancePaise)) {
    warnings.push({
      code: 'GRAND_TOTAL_MISMATCH',
      message: `Printed grand total ${input.grandTotal} differs from computed net ${computedGrandTotal} beyond tolerance`,
      field: 'grandTotal',
    });
  }
  return { items, deductions, derived: { totalQty, grossTotal, deductionsTotal, computedGrandTotal, roundingDelta }, grandTotal: input.grandTotal, suggestedGrandTotal: computedGrandTotal, warnings };
}
```

- [ ] **Step 4: Run tests, commit**

Run compose test `modules/vouchers/test/domain.test.ts` → PASS.
Commit: `git add modules/vouchers/contracts.ts modules/vouchers/backend/domain.ts modules/vouchers/test/domain.test.ts && git commit -m "feat(vouchers): pure calculation domain and contracts"`

---

### Task 3: Image validation + image service

**Files:**
- Create: `modules/vouchers/backend/images.ts`
- Test: `modules/vouchers/test/images.test.ts`

- [ ] **Step 1: Test image sniff + validation**

```ts
import { describe, expect, it } from 'vitest';
import { sniffImage } from '../backend/images';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

describe('sniffImage', () => {
  it('accepts png and rejects text', () => {
    const out = sniffImage(PNG_1X1);
    expect(out.ext).toBe('png'); expect(out.width).toBe(1); expect(out.height).toBe(1);
    expect(() => sniffImage(Buffer.from('hello world'))).toThrow(/Unsupported/);
  });
});
```

- [ ] **Step 2: Implement `modules/vouchers/backend/images.ts`**

```ts
import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import { imageSize } from 'image-size';

export type SniffedImage = { mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp'; width: number; height: number };
export function sniffImage(bytes: Buffer): SniffedImage {
  if (bytes.length < 12) throw new AppError('INVALID_IMAGE', 'Image too small');
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) throw new AppError('INVALID_IMAGE', 'Unsupported image format');
  const mime = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : 'image/webp';
  const ext = isJpeg ? 'jpg' : isPng ? 'png' : 'webp';
  try {
    const dims = imageSize(bytes);
    if (!dims.width || !dims.height) throw new Error('no dimensions');
    return { mime, ext, width: dims.width, height: dims.height };
  } catch {
    throw new AppError('INVALID_IMAGE', 'Corrupt or unreadable image');
  }
}
export function sha256Hex(bytes: Buffer): string { return createHash('sha256').update(bytes).digest('hex'); }
```

Image service functions live in Task 4 `service.ts` (`storeImage`) because it touches DB; this task's pure helper tested. Run test → PASS; commit: `git add modules/vouchers/backend/images.ts modules/vouchers/test/images.test.ts && git commit -m "feat(vouchers): image signature sniffing"`.

---

### Task 4: Repository + service + routes + module manifest

**Files:**
- Create: `modules/vouchers/backend/repository.ts`
- Create: `modules/vouchers/backend/service.ts`
- Create: `modules/vouchers/backend/routes.ts`
- Create: `modules/vouchers/backend/index.ts`
- Test: `modules/vouchers/test/api.test.ts`

- [ ] **Step 1: Repository (`repository.ts`) — complete SQL functions**

```ts
export type DbClient = import('@farmer/core').DbClient;
export interface AgentRow { id: string; name: string; address: string; phone: string; }
export interface SupplierRow { id: string; name: string; phone: string; }
export interface ImageRow { id: string; storage_key: string; mime: string; size_bytes: number; sha256: string; width: number | null; height: number | null; }
export interface VoucherRow {
  id: string; voucher_no: string; voucher_date: string; agent_id: string; supplier_id: string;
  status: 'draft' | 'confirmed'; source: 'ai' | 'manual'; image_id: string | null; notes: string;
  total_qty: string; gross_total: string; deductions_total: string; grand_total: string;
  computed_grand_total: string; rounding_delta: string; created_at: Date; updated_at: Date;
  confirmed_at: Date | null; deleted_at: Date | null;
}
export interface ItemRow { position: number; qty: string; price: string; amount: string; }
export interface DeductionRow { position: number; label: string; rate_percent: string | null; amount: string; }

export async function upsertAgent(client: DbClient, name: string, address: string, phone: string): Promise<AgentRow> {
  const found = await client.query<AgentRow>(
    `SELECT id, name, address, phone FROM mod_vouchers.agents
     WHERE lower(name) = lower($1) AND coalesce(phone, '') = coalesce($2, '')`, [name, phone]);
  if (found.rows[0]) {
    if (!found.rows[0].address && address) {
      const upd = await client.query<AgentRow>(
        `UPDATE mod_vouchers.agents SET address = $2, updated_at = now() WHERE id = $1 RETURNING id, name, address, phone`,
        [found.rows[0].id, address]);
      return upd.rows[0]!;
    }
    return found.rows[0];
  }
  const ins = await client.query<AgentRow>(
    `INSERT INTO mod_vouchers.agents (name, address, phone) VALUES ($1,$2,$3) RETURNING id, name, address, phone`,
    [name, address, phone]);
  return ins.rows[0]!;
}
export async function upsertSupplier(client: DbClient, name: string, phone = ''): Promise<SupplierRow> {
  const found = await client.query<SupplierRow>(
    `SELECT id, name, phone FROM mod_vouchers.suppliers WHERE lower(name) = lower($1)`, [name]);
  if (found.rows[0]) return found.rows[0];
  const ins = await client.query<SupplierRow>(
    `INSERT INTO mod_vouchers.suppliers (name, phone) VALUES ($1,$2) RETURNING id, name, phone`, [name, phone]);
  return ins.rows[0]!;
}
export async function findImageBySha(client: DbClient, sha256: string): Promise<ImageRow | undefined> {
  const r = await client.query<ImageRow>(
    `SELECT id, storage_key, mime, size_bytes, sha256, width, height FROM mod_vouchers.images WHERE sha256 = $1`, [sha256]);
  return r.rows[0];
}
export async function getImageById(client: DbClient, id: string): Promise<ImageRow | undefined> {
  const r = await client.query<ImageRow>(
    `SELECT id, storage_key, mime, size_bytes, sha256, width, height FROM mod_vouchers.images WHERE id = $1`, [id]);
  return r.rows[0];
}
export async function insertImage(client: DbClient, row: { storageKey: string; originalFilename: string | null; mime: string; sizeBytes: number; sha256: string; width: number | null; height: number | null }): Promise<ImageRow> {
  const r = await client.query<ImageRow>(
    `INSERT INTO mod_vouchers.images (storage_key, original_filename, mime, size_bytes, sha256, width, height)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, storage_key, mime, size_bytes, sha256, width, height`,
    [row.storageKey, row.originalFilename, row.mime, row.sizeBytes, row.sha256, row.width, row.height]);
  return r.rows[0]!;
}
export async function findActiveVoucherByImage(client: DbClient, imageId: string): Promise<{ id: string } | undefined> {
  const r = await client.query<{ id: string }>(
    `SELECT id FROM mod_vouchers.vouchers WHERE image_id = $1 AND deleted_at IS NULL LIMIT 1`, [imageId]);
  return r.rows[0];
}
export async function findDuplicateVoucher(client: DbClient, agentId: string, voucherNo: string, voucherDate: string, excludeId?: string): Promise<{ id: string } | undefined> {
  const r = await client.query<{ id: string }>(
    `SELECT id FROM mod_vouchers.vouchers WHERE agent_id = $1 AND voucher_no = $2 AND voucher_date = $3 AND deleted_at IS NULL AND ($4::uuid IS NULL OR id <> $4) LIMIT 1`,
    [agentId, voucherNo, voucherDate, excludeId ?? null]);
  return r.rows[0];
}
export async function findPossibleDuplicates(client: DbClient, agentId: string, voucherNo: string, voucherDate: string, excludeId?: string): Promise<string[]> {
  const r = await client.query<{ id: string }>(
    `SELECT id FROM mod_vouchers.vouchers WHERE agent_id = $1 AND voucher_no = $2 AND voucher_date <> $3 AND deleted_at IS NULL AND ($4::uuid IS NULL OR id <> $4)`,
    [agentId, voucherNo, voucherDate, excludeId ?? null]);
  return r.rows.map((x) => x.id);
}
export async function insertVoucher(client: DbClient, row: {
  voucherNo: string; voucherDate: string; agentId: string; supplierId: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual';
  imageId: string | null; notes: string; totals: { totalQty: string; grossTotal: string; deductionsTotal: string; computedGrandTotal: string; grandTotal: string; roundingDelta: string };
  items: { qty: string; price: string; amount: string }[];
  deductions: { label: string; ratePercent: string | null; amount: string }[];
}): Promise<VoucherRow> {
  const v = await client.query<VoucherRow>(
    `INSERT INTO mod_vouchers.vouchers (voucher_no, voucher_date, agent_id, supplier_id, status, source, image_id, notes,
       total_qty, gross_total, deductions_total, grand_total, computed_grand_total, rounding_delta, confirmed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING *`,
    [row.voucherNo, row.voucherDate, row.agentId, row.supplierId, row.status, row.source, row.imageId, row.notes,
     row.totals.totalQty, row.totals.grossTotal, row.totals.deductionsTotal, row.totals.grandTotal,
     row.totals.computedGrandTotal, row.totals.roundingDelta, row.status === 'confirmed' ? new Date() : null]);
  await replaceChildren(client, v.rows[0]!.id, row.items, row.deductions);
  return v.rows[0]!;
}
export async function replaceChildren(client: DbClient, voucherId: string, items: { qty: string; price: string; amount: string }[], deductions: { label: string; ratePercent: string | null; amount: string }[]): Promise<void> {
  await client.query('DELETE FROM mod_vouchers.voucher_items WHERE voucher_id = $1', [voucherId]);
  await client.query('DELETE FROM mod_vouchers.voucher_deductions WHERE voucher_id = $1', [voucherId]);
  for (const [i, item] of items.entries()) {
    await client.query(`INSERT INTO mod_vouchers.voucher_items (voucher_id, position, qty, price, amount) VALUES ($1,$2,$3,$4,$5)`,
      [voucherId, i, item.qty, item.price, item.amount]);
  }
  for (const [i, d] of deductions.entries()) {
    await client.query(`INSERT INTO mod_vouchers.voucher_deductions (voucher_id, position, label, rate_percent, amount) VALUES ($1,$2,$3,$4,$5)`,
      [voucherId, i, d.label, d.ratePercent, d.amount]);
  }
}
export async function getVoucherRow(client: DbClient, id: string, opts: { forUpdate?: boolean; includeDeleted?: boolean } = {}): Promise<VoucherRow | undefined> {
  const r = await client.query<VoucherRow>(
    `SELECT * FROM mod_vouchers.vouchers WHERE id = $1 ${opts.includeDeleted ? '' : 'AND deleted_at IS NULL'} ${opts.forUpdate ? 'FOR UPDATE' : ''}`, [id]);
  return r.rows[0];
}
export async function listItems(client: DbClient, voucherId: string): Promise<ItemRow[]> {
  const r = await client.query<ItemRow>(`SELECT position, qty, price, amount FROM mod_vouchers.voucher_items WHERE voucher_id = $1 ORDER BY position`, [voucherId]);
  return r.rows;
}
export async function listDeductions(client: DbClient, voucherId: string): Promise<DeductionRow[]> {
  const r = await client.query<DeductionRow>(`SELECT position, label, rate_percent, amount FROM mod_vouchers.voucher_deductions WHERE voucher_id = $1 ORDER BY position`, [voucherId]);
  return r.rows;
}
export async function getAgent(client: DbClient, id: string): Promise<AgentRow> {
  const r = await client.query<AgentRow>(`SELECT id, name, address, phone FROM mod_vouchers.agents WHERE id = $1`, [id]);
  return r.rows[0]!;
}
export async function getSupplier(client: DbClient, id: string): Promise<SupplierRow> {
  const r = await client.query<SupplierRow>(`SELECT id, name, phone FROM mod_vouchers.suppliers WHERE id = $1`, [id]);
  return r.rows[0]!;
}
```

- [ ] **Step 2: Service (`service.ts`) — full orchestration**

```ts
import { AppError } from '@farmer/shared';
import type { KernelContext } from '@farmer/core';
import {
  calculateVoucher, type CalculatedVoucher,
} from './domain.js';
import type { VoucherCreateInput, VoucherUpdateInput, VoucherDetailDto, VoucherSummaryResponse, VoucherListResponse, VoucherWarning, VoucherImageDto } from '../contracts.js';
import * as repo from './repository.js';
import { sniffImage, sha256Hex } from './images.js';

export interface ReceiptExtractor { readonly provider: string; readonly model: string; extract(input: { bytes: Buffer; mime: string }): Promise<unknown>; }
export interface VouchersService {
  storeImage(bytes: Buffer, filename?: string): Promise<{ image: VoucherImageDto; created: boolean }>;
  getImageContent(imageId: string): Promise<{ bytes: Buffer; mime: string }>;
  createManual(input: VoucherCreateInput, requestId: string): Promise<VoucherDetailDto>;
  createDraftFromScan(input: { extraction: { voucherNo: string; voucherDate: string; agentName: string; agentAddress: string; agentPhone: string; supplierName: string; items: { qty: string; price: string }[]; deductions: { label: string; ratePercent: string | null; amount: string }[]; grandTotal: string; printed?: { totalQty?: string; grossTotal?: string }; uncertainFields?: string[] }; imageId: string }, requestId: string): Promise<VoucherDetailDto>;
  getDetail(id: string): Promise<VoucherDetailDto>;
  list(query: unknown): Promise<{ data: VoucherListItemDto[]; meta: { page: number; limit: number; total: number; totalPages: number } }>;
  listAgents(): Promise<VoucherAgentOption[]>;
  listSuppliers(): Promise<VoucherSupplierOption[]>;
  update(id: string, input: VoucherUpdateInput, requestId: string): Promise<VoucherDetailDto>;
  confirm(id: string, requestId: string): Promise<VoucherDetailDto>;
  remove(id: string, requestId: string): Promise<{ id: string; deleted: true }>;
  summary(query: unknown): Promise<VoucherSummaryResponse>;
}
// Note: `VoucherListItemDto`, `VoucherSummaryResponse` are added to contracts.ts in the same step (see below).

export function createVouchersService(ctx: KernelContext, opts: { extractor?: ReceiptExtractor } = {}): VouchersService {
  const { db, logger, storage, settings, audit, events, config } = ctx;
  async function tolerance(): Promise<number> { return (await settings.getAll()).roundingTolerancePaise; }
  function imageDto(row: repo.ImageRow): VoucherImageDto {
    return { id: row.id, mime: row.mime, sizeBytes: row.size_bytes, width: row.width, height: row.height, sha256: row.sha256, url: `/api/v1/images/${row.id}/content` };
  }
  async function buildDetail(voucherId: string, extraWarnings: VoucherWarning[] = [], client?: repo.DbClient): Promise<VoucherDetailDto> {
    const c = client ?? db;
    const v = await repo.getVoucherRow(c, voucherId);
    if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
    const [agent, supplier, items, deductions, image] = await Promise.all([
      repo.getAgent(c, v.agent_id), repo.getSupplier(c, v.supplier_id), repo.listItems(c, v.id), repo.listDeductions(c, v.id),
      v.image_id ? repo.getImageById(c, v.image_id) : Promise.resolve(undefined),
    ]);
    const calc = calculateVoucher({
      items: items.map((i) => ({ qty: i.qty, price: i.price, amount: i.amount })),
      deductions: deductions.map((d) => ({ label: d.label, ratePercent: d.rate_percent, amount: d.amount })),
      grandTotal: v.grand_total, tolerancePaise: await tolerance(),
    });
    const warnings = [...calc.warnings, ...extraWarnings];
    return {
      id: v.id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, status: v.status, source: v.source,
      agent: { id: agent.id, name: agent.name, address: agent.address, phone: agent.phone },
      supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
      items, deductions: deductions.map((d) => ({ position: d.position, label: d.label, ratePercent: d.rate_percent, amount: d.amount })),
      totalQty: calc.derived.totalQty, grossTotal: calc.derived.grossTotal, deductionsTotal: calc.derived.deductionsTotal,
      grandTotal: v.grand_total, computedGrandTotal: calc.derived.computedGrandTotal, roundingDelta: calc.derived.roundingDelta,
      notes: v.notes, image: image ? imageDto(image) : null, warnings,
      createdAt: v.created_at.toISOString(), updatedAt: v.updated_at.toISOString(), confirmedAt: v.confirmed_at ? v.confirmed_at.toISOString() : null,
    };
  }

  async function storeImage(bytes: Buffer, filename?: string): Promise<{ image: VoucherImageDto; created: boolean }> {
    if (bytes.length > config.uploadMaxBytes) throw new AppError('INVALID_IMAGE', `Image exceeds ${config.uploadMaxBytes} bytes`);
    const sniff = sniffImage(bytes);
    const sha = sha256Hex(bytes);
    const existing = await repo.findImageBySha(db, sha);
    if (existing) {
      const linked = await repo.findActiveVoucherByImage(db, existing.id);
      if (linked) throw new AppError('DUPLICATE_IMAGE', 'This receipt photo is already attached to a voucher', { existingVoucherId: linked.id });
      return { image: imageDto(existing), created: false };
    }
    const stored = await storage.put(bytes, sniff.ext);
    let row: repo.ImageRow;
    try {
      row = await repo.insertImage(db, { storageKey: stored.storageKey, originalFilename: filename ?? null, mime: sniff.mime, sizeBytes: bytes.length, sha256: sha, width: sniff.width, height: sniff.height });
    } catch (err) {
      await storage.delete(stored.storageKey).catch(() => undefined);
      throw err;
    }
    return { image: imageDto(row), created: true };
  }

  async function persistEditable(client: repo.DbClient, voucherId: string | null, input: VoucherCreateInput | VoucherUpdateInput, opts: { source: 'ai' | 'manual'; imageId: string | null; printed?: { totalQty?: string; grossTotal?: string } }): Promise<{ id: string; calc: CalculatedVoucher; possibleDuplicates: string[] }> {
    const tol = await tolerance();
    const calc = calculateVoucher({
      items: input.items.map((i) => ({ ...i })), deductions: input.deductions.map((d) => ({ ...d })),
      grandTotal: input.grandTotal, tolerancePaise: tol, printed: opts.printed,
    });
    const agent = await repo.upsertAgent(client, input.agentName, input.agentAddress, input.agentPhone);
    const supplier = await repo.upsertSupplier(client, input.supplierName, '');
    const duplicate = await repo.findDuplicateVoucher(client, agent.id, input.voucherNo, input.voucherDate, voucherId ?? undefined);
    if (duplicate) throw new AppError('DUPLICATE_VOUCHER', 'Voucher already exists for this agent, number, and date', { existingVoucherId: duplicate.id });
    const possibleDuplicates = await repo.findPossibleDuplicates(client, agent.id, input.voucherNo, input.voucherDate, voucherId ?? undefined);
    if (voucherId) {
      await client.query(
        `UPDATE mod_vouchers.vouchers SET voucher_no=$2, voucher_date=$3, agent_id=$4, supplier_id=$5, notes=$6,
          total_qty=$7, gross_total=$8, deductions_total=$9, grand_total=$10, computed_grand_total=$11, rounding_delta=$12, updated_at=now()
         WHERE id=$1`,
        [voucherId, input.voucherNo, input.voucherDate, agent.id, supplier.id, input.notes,
         calc.derived.totalQty, calc.derived.grossTotal, calc.derived.deductionsTotal, calc.grandTotal,
         calc.derived.computedGrandTotal, calc.derived.roundingDelta]);
      await repo.replaceChildren(client, voucherId, calc.items, calc.deductions);
      return { id: voucherId, calc, possibleDuplicates };
    }
    const inserted = await repo.insertVoucher(client, {
      voucherNo: input.voucherNo, voucherDate: input.voucherDate, agentId: agent.id, supplierId: supplier.id,
      status: 'draft', source: opts.source, imageId: opts.imageId, notes: input.notes,
      totals: { ...calc.derived, grandTotal: calc.grandTotal }, items: calc.items, deductions: calc.deductions,
    });
    return { id: inserted.id, calc, possibleDuplicates };
  }

  function dupWarnings(ids: string[]): VoucherWarning[] {
    return ids.length === 0 ? [] : [{ code: 'POSSIBLE_DUPLICATE_VOUCHER', message: `Voucher number found on ${ids.length} other date(s)`, field: 'voucherNo' }];
  }
  function mapUniqueError(err: unknown): never {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505') {
      throw new AppError('DUPLICATE_VOUCHER', 'Voucher already exists for this agent, number, and date');
    }
    throw err;
  }

  return {
    storeImage,
    async getImageContent(imageId) {
      const img = await repo.getImageById(db, imageId);
      if (!img) throw new AppError('NOT_FOUND', 'Image not found');
      return { bytes: await storage.get(img.storage_key), mime: img.mime };
    },
    async createManual(input, requestId) {
      try {
        return await db.tx(async (client) => {
          let imageId: string | null = null;
          if (input.imageId) {
            const img = await repo.getImageById(client, input.imageId);
            if (!img) throw new AppError('VALIDATION_ERROR', 'Unknown imageId');
            const linked = await repo.findActiveVoucherByImage(client, input.imageId);
            if (linked) throw new AppError('DUPLICATE_IMAGE', 'Image already attached to a voucher', { existingVoucherId: linked.id });
            imageId = input.imageId;
          }
          const res = await persistEditable(client, null, input, { source: 'manual', imageId });
          await audit.record({ actor: 'owner', action: 'voucher.create', entityType: 'voucher', entityId: res.id, after: { source: 'manual' }, requestId }, client);
          return buildDetail(res.id, dupWarnings(res.possibleDuplicates), client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    async createDraftFromScan({ extraction, imageId }, requestId) {
      try {
        return await db.tx(async (client) => {
          const img = await repo.getImageById(client, imageId);
          if (!img) throw new AppError('VALIDATION_ERROR', 'Unknown imageId');
          if (await repo.findActiveVoucherByImage(client, imageId)) throw new AppError('DUPLICATE_IMAGE', 'Image already attached to a voucher');
          const input = {
            voucherNo: extraction.voucherNo, voucherDate: extraction.voucherDate,
            agentName: extraction.agentName, agentAddress: extraction.agentAddress, agentPhone: extraction.agentPhone,
            supplierName: extraction.supplierName, notes: '',
            items: extraction.items.map((i) => ({ qty: i.qty, price: i.price })),
            deductions: extraction.deductions.map((d) => ({ label: d.label, ratePercent: d.ratePercent, amount: d.amount })),
            grandTotal: extraction.grandTotal, imageId,
          };
          const res = await persistEditable(client, null, input as VoucherCreateInput, {
            source: 'ai', imageId, printed: extraction.printed,
          });
          const uncertainWarnings: VoucherWarning[] = (extraction.uncertainFields ?? []).map((field) => ({ code: 'UNCERTAIN_FIELD', message: `AI was uncertain about ${field}`, field }));
          await audit.record({ actor: 'ai', action: 'voucher.create', entityType: 'voucher', entityId: res.id, after: { source: 'ai', imageId }, requestId }, client);
          return buildDetail(res.id, [...dupWarnings(res.possibleDuplicates), ...uncertainWarnings], client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    async getDetail(id) {
      const v = await repo.getVoucherRow(db, id);
      if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
      const dups = await repo.findPossibleDuplicates(db, v.agent_id, v.voucher_no, v.voucher_date, v.id);
      return buildDetail(id, dupWarnings(dups));
    },
    async list(query) {
      // query is parsed by route with voucherListQuerySchema; re-import type inline
      const q = query as import('../contracts.js').VoucherListQuery;
      const conditions: string[] = ['deleted_at IS NULL']; const params: unknown[] = [];
      if (q.status !== 'all') { params.push(q.status); conditions.push(`status = $${params.length}`); }
      if (q.from) { params.push(q.from); conditions.push(`voucher_date >= $${params.length}::date`); }
      if (q.to) { params.push(q.to); conditions.push(`voucher_date <= $${params.length}::date`); }
      if (q.agentId) { params.push(q.agentId); conditions.push(`agent_id = $${params.length}`); }
      if (q.supplierId) { params.push(q.supplierId); conditions.push(`supplier_id = $${params.length}`); }
      if (q.q) {
        params.push(q.q); const p = params.length;
        conditions.push(`(voucher_no ILIKE '%' || $${p} || '%' OR notes ILIKE '%' || $${p} || '%' OR EXISTS (SELECT 1 FROM mod_vouchers.agents a WHERE a.id = vouchers.agent_id AND a.name ILIKE '%' || $${p} || '%') OR EXISTS (SELECT 1 FROM mod_vouchers.suppliers s WHERE s.id = vouchers.supplier_id AND s.name ILIKE '%' || $${p} || '%'))`);
      }
      const finalWhere = conditions.join(' AND ');
      const count = await db.query<{ count: string }>(`SELECT count(*)::text AS count FROM mod_vouchers.vouchers WHERE ${finalWhere}`, params);
      const total = Number(count.rows[0]?.count ?? '0');
      const offset = (q.page - 1) * q.limit;
      const rows = await db.query<repo.VoucherRow>(
        `SELECT * FROM mod_vouchers.vouchers WHERE ${finalWhere} ORDER BY voucher_date DESC, created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, offset]);
      const data = [] as VoucherListItemDto[];
      for (const v of rows.rows) {
        const [agent, supplier] = await Promise.all([repo.getAgent(db, v.agent_id), repo.getSupplier(db, v.supplier_id)]);
        data.push({ id: v.id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, status: v.status, source: v.source,
          agentName: agent.name, supplierName: supplier.name, totalQty: v.total_qty, grossTotal: v.gross_total,
          grandTotal: v.grand_total, imageId: v.image_id, createdAt: v.created_at.toISOString() });
      }
      return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) } };
    },
    async listAgents() {
      const r = await db.query<repo.AgentRow>('SELECT id, name, address, phone FROM mod_vouchers.agents ORDER BY lower(name)');
      return r.rows;
    },
    async listSuppliers() {
      const r = await db.query<repo.SupplierRow>('SELECT id, name, phone FROM mod_vouchers.suppliers ORDER BY lower(name)');
      return r.rows;
    },
    async update(id, input, requestId) {
      try {
        return await db.tx(async (client) => {
          const before = await repo.getVoucherRow(client, id, { forUpdate: true });
          if (!before) throw new AppError('NOT_FOUND', 'Voucher not found');
          const res = await persistEditable(client, id, input, { source: before.source, imageId: before.image_id });
          await audit.record({ actor: 'owner', action: 'voucher.update', entityType: 'voucher', entityId: id, before: { voucherNo: before.voucher_no, grandTotal: before.grand_total }, after: { voucherNo: input.voucherNo, grandTotal: input.grandTotal }, requestId }, client);
          if (before.status === 'confirmed') {
            await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.updated', payload: { voucherId: id } });
          }
          return buildDetail(id, dupWarnings(res.possibleDuplicates), client);
        });
      } catch (err) { mapUniqueError(err); }
    },
    async confirm(id, requestId) {
      return db.tx(async (client) => {
        const v = await repo.getVoucherRow(client, id, { forUpdate: true });
        if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
        if (v.status === 'confirmed') return buildDetail(id, [], client);
        const items = await repo.listItems(client, id);
        if (items.length === 0) throw new AppError('UNPROCESSABLE_VOUCHER', 'Cannot confirm voucher with no items');
        await client.query(`UPDATE mod_vouchers.vouchers SET status = 'confirmed', confirmed_at = now(), updated_at = now() WHERE id = $1`, [id]);
        await audit.record({ actor: 'owner', action: 'voucher.confirm', entityType: 'voucher', entityId: id, after: { status: 'confirmed' }, requestId }, client);
        await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.confirmed', payload: { voucherId: id, voucherNo: v.voucher_no, voucherDate: v.voucher_date, grandTotal: v.grand_total } });
        return buildDetail(id, [], client);
      });
    },
    async remove(id, requestId) {
      return db.tx(async (client) => {
        const v = await repo.getVoucherRow(client, id, { forUpdate: true });
        if (!v) throw new AppError('NOT_FOUND', 'Voucher not found');
        await client.query('UPDATE mod_vouchers.vouchers SET deleted_at = now(), updated_at = now() WHERE id = $1', [id]);
        await audit.record({ actor: 'owner', action: 'voucher.delete', entityType: 'voucher', entityId: id, before: { status: v.status }, requestId }, client);
        if (v.status === 'confirmed') {
          await events.emit(client, { aggregateType: 'voucher', aggregateId: id, eventType: 'vouchers.voucher.deleted', payload: { voucherId: id } });
        }
        return { id, deleted: true as const };
      });
    },
    async summary(query) {
      const q = query as import('../contracts.js').VoucherSummaryQuery;
      const conditions = ['deleted_at IS NULL', q.includeDrafts ? '1=1' : "status = 'confirmed'"];
      const params: unknown[] = [];
      if (q.from) { params.push(q.from); conditions.push(`voucher_date >= $${params.length}::date`); }
      if (q.to) { params.push(q.to); conditions.push(`voucher_date <= $${params.length}::date`); }
      if (q.agentId) { params.push(q.agentId); conditions.push(`agent_id = $${params.length}`); }
      if (q.supplierId) { params.push(q.supplierId); conditions.push(`supplier_id = $${params.length}`); }
      const where = conditions.join(' AND ');
      const tot = await db.query<{ voucher_count: string; total_qty: string; gross_total: string; deductions_total: string; grand_total: string; computed_grand_total: string; rounding_delta_total: string }>(
        `SELECT count(*)::text AS voucher_count, coalesce(sum(total_qty),0)::text AS total_qty, coalesce(sum(gross_total),0)::text AS gross_total,
          coalesce(sum(deductions_total),0)::text AS deductions_total, coalesce(sum(grand_total),0)::text AS grand_total,
          coalesce(sum(computed_grand_total),0)::text AS computed_grand_total, coalesce(sum(rounding_delta),0)::text AS rounding_delta_total
         FROM mod_vouchers.vouchers WHERE ${where}`, params);
      const daily = await db.query<{ date: string; count: string; gross_total: string; grand_total: string }>(
        `SELECT voucher_date::text AS date, count(*)::text AS count, sum(gross_total)::text AS gross_total, sum(grand_total)::text AS grand_total
         FROM mod_vouchers.vouchers WHERE ${where} GROUP BY voucher_date ORDER BY voucher_date`, params);
      const monthly = await db.query<{ month: string; count: string; gross_total: string; grand_total: string }>(
        `SELECT to_char(voucher_date, 'YYYY-MM') AS month, count(*)::text AS count, sum(gross_total)::text AS gross_total, sum(grand_total)::text AS grand_total
         FROM mod_vouchers.vouchers WHERE ${where} GROUP BY 1 ORDER BY 1`, params);
      const byLabel = await db.query<{ label: string; total: string }>(
        `SELECT d.label, sum(d.amount)::text AS total FROM mod_vouchers.voucher_deductions d
         JOIN mod_vouchers.vouchers v ON v.id = d.voucher_id WHERE ${where.replace(/deleted_at|status|voucher_date|agent_id|supplier_id/g, (m) => `v.${m}`)}
         GROUP BY d.label ORDER BY total DESC`, params);
      const t = tot.rows[0]!;
      return {
        voucherCount: Number(t.voucher_count), totalQty: t.total_qty, grossTotal: t.gross_total, deductionsTotal: t.deductions_total,
        grandTotal: t.grand_total, computedGrandTotal: t.computed_grand_total, roundingDeltaTotal: t.rounding_delta_total,
        deductionsByLabel: byLabel.rows.map((r) => ({ label: r.label, total: r.total })),
        daily: daily.rows.map((r) => ({ date: r.date, count: Number(r.count), grossTotal: r.gross_total, grandTotal: r.grand_total })),
        monthly: monthly.rows.map((r) => ({ month: r.month, count: Number(r.count), grossTotal: r.gross_total, grandTotal: r.grand_total })),
      };
    },
  };
}
```

> Type note: repository exports `export type DbClient = import('@farmer/core').DbClient;` (added at top of `repository.ts`); service uses `repo.DbClient` for transaction helpers.

Add to `contracts.ts`:
```ts
export interface VoucherListQuery { status: 'all' | 'draft' | 'confirmed'; from?: string; to?: string; agentId?: string; supplierId?: string; q?: string; page: number; limit: number; }
export interface VoucherAgentOption { id: string; name: string; address: string; phone: string; }
export interface VoucherSupplierOption { id: string; name: string; phone: string; }
export interface VoucherListItemDto { id: string; voucherNo: string; voucherDate: string; status: 'draft' | 'confirmed'; source: 'ai' | 'manual'; agentName: string; supplierName: string; totalQty: string; grossTotal: string; grandTotal: string; imageId: string | null; createdAt: string; }
export interface VoucherSummaryResponse { voucherCount: number; totalQty: string; grossTotal: string; deductionsTotal: string; grandTotal: string; computedGrandTotal: string; roundingDeltaTotal: string; deductionsByLabel: { label: string; total: string }[]; daily: { date: string; count: number; grossTotal: string; grandTotal: string }[]; monthly: { month: string; count: number; grossTotal: string; grandTotal: string }[]; }
export interface VoucherSummaryQuery { from?: string; to?: string; agentId?: string; supplierId?: string; includeDrafts: boolean; }
```

- [ ] **Step 3: Routes (`routes.ts`)**

```ts
import express, { type Response } from 'express';
import multer from 'multer';
import { AppError } from '@farmer/shared';
import { requestMeta, stableRequestHash, type KernelContext } from '@farmer/core';
import { voucherCreateInputSchema, voucherListQuerySchema, voucherSummaryQuerySchema, voucherUpdateInputSchema } from '../contracts.js';
import type { VouchersService } from './service.js';

function idem<T>(ctx: KernelContext, req: express.Request, res: Response, scope: string, body: unknown, run: () => Promise<{ statusCode: number; body: unknown }>): Promise<T | unknown> {
  return ctx.idempotency.execute({ key: req.header('idempotency-key') ?? undefined, scope, requestHash: stableRequestHash(body), run })
    .then((r) => { res.status(r.statusCode).json(r.body); return r.body; });
}
export function createImagesRouter(ctx: KernelContext, service: VouchersService): express.Router {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ctx.config.uploadMaxBytes, files: 1 } });
  router.post('/', (req, res, next) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) { next(new AppError('INVALID_IMAGE', err instanceof Error ? err.message : 'Upload failed')); return; }
      if (!req.file) { next(new AppError('INVALID_IMAGE', 'Missing multipart field image')); return; }
      service.storeImage(req.file.buffer, req.file.originalname).then(({ image, created }) => {
        res.status(created ? 201 : 200).json({ data: { image } });
      }).catch(next);
    });
  });
  router.get('/:id/content', (req, res, next) => {
    service.getImageContent(String(req.params.id)).then(({ bytes, mime }) => {
      res.setHeader('Content-Type', mime); res.setHeader('Cache-Control', 'private, max-age=3600'); res.send(bytes);
    }).catch(next);
  });
  return router;
}
export function createVouchersRouter(ctx: KernelContext, service: VouchersService): express.Router {
  const router = express.Router();
  router.get('/summary', (req, res, next) => {
    const q = voucherSummaryQuerySchema.parse(req.query);
    service.summary(q).then((data) => res.json({ data })).catch(next);
  });
  router.get('/agents', (_req, res, next) => {
    service.listAgents().then((data) => res.json({ data })).catch(next);
  });
  router.get('/suppliers', (_req, res, next) => {
    service.listSuppliers().then((data) => res.json({ data })).catch(next);
  });
  router.get('/', (req, res, next) => {
    const q = voucherListQuerySchema.parse(req.query);
    service.list(q).then(({ data, meta }) => res.json({ data, meta })).catch(next);
  });
  router.post('/', async (req, res, next) => {
    try {
      const input = voucherCreateInputSchema.parse(req.body);
      const meta = requestMeta(res);
      await idem(ctx, req, res, 'POST:/api/v1/vouchers', input, async () => {
        const data = await service.createManual(input, meta.requestId);
        return { statusCode: 201, body: { data } };
      });
    } catch (err) { next(err); }
  });
  router.get('/:id', (req, res, next) => {
    service.getDetail(String(req.params.id)).then((data) => res.json({ data })).catch(next);
  });
  router.patch('/:id', async (req, res, next) => {
    try {
      const input = voucherUpdateInputSchema.parse(req.body);
      const meta = requestMeta(res);
      const data = await service.update(String(req.params.id), input, meta.requestId);
      res.json({ data });
    } catch (err) { next(err); }
  });
  router.post('/:id/confirm', async (req, res, next) => {
    try {
      const meta = requestMeta(res);
      await idem(ctx, req, res, `POST:/api/v1/vouchers/${String(req.params.id)}/confirm`, { id: req.params.id }, async () => {
        const data = await service.confirm(String(req.params.id), meta.requestId);
        return { statusCode: 200, body: { data } };
      });
    } catch (err) { next(err); }
  });
  router.delete('/:id', async (req, res, next) => {
    try {
      const meta = requestMeta(res);
      const data = await service.remove(String(req.params.id), meta.requestId);
      res.json({ data });
    } catch (err) { next(err); }
  });
  return router;
}
```

- [ ] **Step 4: Module manifest (`backend/index.ts`)**

```ts
import type { KernelContext, ModuleManifest } from '@farmer/core';
import { createImagesRouter, createVouchersRouter } from './routes.js';
import { createVouchersService, type ReceiptExtractor } from './service.js';

export interface VouchersModuleOptions { extractor?: ReceiptExtractor; }
export function createVouchersModule(opts: VouchersModuleOptions = {}): ModuleManifest {
  return {
    id: 'vouchers', name: 'Vouchers', version: '1.0.0', kernelVersion: '^1.0.0',
    eventsPublished: ['vouchers.voucher.confirmed', 'vouchers.voucher.updated', 'vouchers.voucher.deleted'],
    ui: { routes: [{ path: '/vouchers', title: 'Vouchers' }], widgets: [{ id: 'voucher-summary', title: 'Voucher summary', order: 10 }],
      navItem: { label: 'Vouchers', icon: 'receipt', to: '/vouchers', order: 20 } },
    createModule(ctx: KernelContext) {
      const service = createVouchersService(ctx, { extractor: opts.extractor });
      return { mounts: [
        { prefix: 'vouchers', router: createVouchersRouter(ctx, service) },
        { prefix: 'images', router: createImagesRouter(ctx, service) },
      ] };
    },
  };
}
export const vouchersModule = createVouchersModule();
```

- [ ] **Step 5: Integration test (`modules/vouchers/test/api.test.ts`)**

Build helper boots kernel with test DB + migrations including module `vouchers`.

`modules/vouchers/test/helpers.ts`:
```ts
import path from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import {
  createApp, createAuditService, createAuthService, createDb, createEventBusService,
  createIdempotencyService, createLocalStorage, createLogger, createSettingsService,
  loadConfig, loadModules, runMigrations,
} from '@farmer/core';
import { createVouchersModule, type VouchersModuleOptions } from '../backend/index.js';

export async function buildTestApp(overrides: { env?: Record<string, string>; moduleOpts?: VouchersModuleOptions } = {}) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL required');
  const config = loadConfig({
    NODE_ENV: 'test', DATABASE_URL: url, MIGRATIONS_ROOT: process.cwd(),
    UPLOAD_DIR: await mkdtemp(path.join(os.tmpdir(), 'farmer-test-')),
    LOG_LEVEL: 'silent', ENABLED_MODULES: 'vouchers', AI_PROVIDER: 'fake', ...overrides.env,
  });
  const logger = createLogger(config.logLevel);
  const db = await createDb(url, logger);
  await db.query('DROP SCHEMA IF EXISTS mod_vouchers CASCADE');
  await db.query('DROP SCHEMA IF EXISTS core CASCADE');
  await runMigrations(db, { root: process.cwd(), moduleIds: ['vouchers'], logger });
  const settings = createSettingsService(db, config);
  const storage = createLocalStorage(config.uploadDir);
  const auth = createAuthService({ pin: config.appPin, sessionSecret: config.sessionSecret });
  const audit = createAuditService(db);
  const idempotency = createIdempotencyService(db);
  const events = createEventBusService({ db, logger, retryBaseMs: 1 });
  const ctx = { config, logger, db, settings, storage, auth, audit, idempotency, events };
  const loaded = await loadModules({
    manifests: [createVouchersModule(overrides.moduleOpts)], enabledIds: config.enabledModules, ctx,
  });
  const app = createApp({ config, logger, db, settings, storage, auth, modules: { enabled: loaded.enabled, mounts: loaded.mounts } });
  return { app, db, ctx, events, requestId: randomUUID(), async close() { await events.stop(); await db.close(); } };
}
```

`modules/vouchers/test/api.test.ts` imports `buildTestApp` from `./helpers`, `request` from `supertest`, and `PNG_1X1_B64` fixture constant; test fixtures use the exact payloads/totals listed below. Example first test:
```ts
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from './helpers';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const payload214 = {
  voucherNo: '214', voucherDate: '2024-04-26', agentName: 'AHMED SHARIF & BROS', agentAddress: 'DARUSHAFA X ROAD, HYDERABAD 500024', agentPhone: '040-24412139, 9949333786',
  supplierName: 'TK', grandTotal: '12624.00', notes: '', deductions: [
    { label: 'Comm @ ? 4.00 %', ratePercent: '4.00', amount: '583.20' },
    { label: 'Less For Damages', ratePercent: null, amount: '729.00' },
    { label: 'UnLoading', ratePercent: null, amount: '58.40' },
    { label: '', ratePercent: null, amount: '146.00' },
    { label: 'L/F And Cash', ratePercent: null, amount: '440.00' },
  ],
  items: [{ qty: '3', price: '2100.00' }, { qty: '2', price: '2100.00' }, { qty: '3', price: '1360.00' }],
};
describe('vouchers API', () => {
  it('creates draft from manual payload', async () => {
    const t = await buildTestApp();
    try {
      const res = await request(t.app).post('/api/v1/vouchers').send(payload214).expect(201);
      expect(res.body.data).toMatchObject({ status: 'draft', totalQty: '8.00', grossTotal: '14580.00', deductionsTotal: '1956.60', grandTotal: '12624.00', computedGrandTotal: '12623.40', roundingDelta: '0.60' });
      expect(res.body.data.warnings.map((w: { code: string }) => w.code)).toContain('UNLABELED_DEDUCTION');
    } finally { await t.close(); }
  });
});
```

Assertions:
- POST `/api/v1/vouchers` with fixture 214 payload (no `amount` on items) → 201; body has `status:'draft'`, totals `14580.00`, `1956.60`, `12623.40`, `roundingDelta:'0.60'`, warnings contain `UNLABELED_DEDUCTION` not `GRAND_TOTAL_MISMATCH`.
- Duplicate same payload (without idempotency key) → 409 `DUPLICATE_VOUCHER` with existingVoucherId.
- GET `/api/v1/vouchers` → list meta total 1; GET `/api/v1/vouchers/:id` → detail; PATCH change qty → recompute; POST `/confirm` → confirmed; second confirm → 200 same, exactly 1 `vouchers.voucher.confirmed` outbox row (`SELECT count(*) FROM core.domain_events`).
- GET `/api/v1/vouchers/summary` → `voucherCount:1`, grandTotal matches.
- GET `/api/v1/vouchers/agents` → `[{id,name,address,phone}]` includes created agent; GET `/api/v1/vouchers/suppliers` → `[{id,name,phone}]` includes created supplier; both sorted by name; no auth bypass (auth middleware applies); registered before `/:id` so `/agents`/`/suppliers` are not treated as ids (R-01).
- POST `/api/v1/images` with 1x1 PNG (base64 constant in test) → 201; create voucher with imageId; second POST same PNG → 409 `DUPLICATE_IMAGE`; GET image content returns bytes + content-type.
- DELETE voucher → 200 `{deleted:true}`; GET detail → 404; second create same voucherNo/date now allowed (partial unique excludes deleted).
- Validation: empty items on create → 400 `VALIDATION_ERROR`.
- Idempotency: POST create with `Idempotency-Key: k-1` twice → first 201, second same 201 body and only 1 voucher in DB.
- Auth disabled by default in helper; separate test with PIN is covered in core tests.

Run compose test `modules/vouchers/test/domain.test.ts modules/vouchers/test/images.test.ts modules/vouchers/test/api.test.ts` → PASS.
Run typecheck/lint → PASS.
Commit: `git add modules/vouchers && git commit -m "feat(vouchers): domain API, images, list/detail/summary"`

---

## Plan 2 Acceptance Checklist

- [ ] Fixture 214 manual create matches computed values and preserves printed grand total with ₹0.60 delta.
- [ ] Duplicate voucher/image handled with 409 + existing id; duplicates on different date warn.
- [ ] Confirm idempotent, emits outbox event once, sets confirmed_at.
- [ ] Edit replaces items/deductions atomically, recomputes totals, audits, emits updated event for confirmed.
- [ ] Soft delete hides voucher, frees unique key, emits deleted event if confirmed.
- [ ] Summary totals/daily/monthly/deductions-by-label correct for confirmed-only and includeDrafts.
- [ ] Lookup endpoints `/api/v1/vouchers/agents` and `/suppliers` (R-01) registered before `/:id`, tested, return option lists.
- [ ] Image upload validates magic bytes/size/dimensions, content served via authorized API route.
- [ ] Tests, lint, typecheck green via compose.
